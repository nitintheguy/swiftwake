
const { performance } = require('perf_hooks');
const redisClient = require('../config/redis');
const { SCAN_STREAM_KEY } = require('../services/scanStream');
const { sendShipmentEmail } = require('../utils/mailer');

const NOTIFICATION_TTL_SECONDS = 60 * 60 * 24 * 30;

function parseStreamFields(fieldArray) {
  const entry = {};

  for (let i = 0; i < fieldArray.length; i += 2) {
    entry[fieldArray[i]] = fieldArray[i + 1];
  }

  return entry;
}

async function sendShipmentNotification(workerRedis, event, status) {
  if (!event.recipient_email) return;

  const notificationKey =
    `shipment:notification:sent:${event.shipment_id}:${status}`;

  const alreadySent = await workerRedis.get(notificationKey);

  if (alreadySent) return;

  await sendShipmentEmail({
    to: event.recipient_email,
    recipient_name: event.recipient_name,
    tracking_number: event.tracking_number,
    destination_address: event.destination_address,
    status,
  });

  await workerRedis.set(
    notificationKey,
    'sent',
    'EX',
    NOTIFICATION_TTL_SECONDS
  );
}

async function handleScanEvent(workerRedis, messageId, fields, options = {}) {
  const event = parseStreamFields(fields);
  const eventType = event.event_type || 'scan';

  if (eventType === 'shipment_created') {
    if (!options.disableNotifications) {
      await sendShipmentNotification(workerRedis, event, 'shipment_created');
    }
    return;
  }

  const trackingKey = event.tracking_number
    ? `shipment:latest-scan:${event.tracking_number}`
    : `shipment:latest-scan:id:${event.shipment_id}`;

  const summary = {
    messageId,
    scan_id: event.scan_id,
    shipment_id: event.shipment_id,
    tracking_number: event.tracking_number,
    scan_status: event.scan_status,
    location_hub: event.location_hub,
    scanned_by: event.scanned_by,
    occurred_at: event.occurred_at,
    published_at_ms: Number(event.published_at_ms || 0),
    processed_at_ms: Date.now(),
    processed_at: new Date().toISOString(),
  };

  await workerRedis.set(
    trackingKey,
    JSON.stringify(summary),
    'EX',
    options.latestScanTtlSeconds || 86400
  );

  if (
    !options.disableNotifications &&
    (
      event.scan_status === 'Out for Delivery' ||
      event.scan_status === 'Delivered'
    )
  ) {
    await sendShipmentNotification(
      workerRedis,
      event,
      event.scan_status
    );
  }

  if (!options.quiet) {
    console.log('[Consumer] Processed scan event:', {
      scan_id: summary.scan_id,
      shipment_id: summary.shipment_id,
      tracking_number: summary.tracking_number,
    });
  }
}

async function startConsumer(options = {}) {
  const streamKey = options.streamKey || SCAN_STREAM_KEY;

  const consumerGroup =
    options.consumerGroup ||
    process.env.SCAN_STREAM_GROUP ||
    'swiftwake-scan-workers';

  const consumerName =
    options.consumerName ||
    process.env.SCAN_STREAM_CONSUMER ||
    `worker-${process.pid}`;

  const blockMs = Number(options.blockMs ?? process.env.SCAN_STREAM_BLOCK_MS ?? 5000);
  const batchCount = Number(options.batchCount ?? process.env.SCAN_STREAM_COUNT ?? 10);
  const idleClaimMs = Number(options.idleClaimMs ?? process.env.SCAN_STREAM_IDLE_MS ?? 30000);
  const claimIntervalMs = Number(options.claimIntervalMs ?? process.env.SCAN_STREAM_CLAIM_INTERVAL_MS ?? 15000);

  const workerRedis = redisClient.duplicate();

  try {
    await workerRedis.xgroup(
      'CREATE',
      streamKey,
      consumerGroup,
      options.startId || '$',
      'MKSTREAM'
    );
  } catch (err) {
    if (!err.message?.includes('BUSYGROUP')) {
      await workerRedis.quit();
      throw err;
    }
  }

  let running = true;

  async function processMessage(messageId, fields) {
    const startedAt = performance.now();

    await handleScanEvent(workerRedis, messageId, fields, options);

    const ackResult = await workerRedis.xack(
      streamKey,
      consumerGroup,
      messageId
    );

    if (ackResult === 1 && options.onProcessed) {
      const event = parseStreamFields(fields);

      options.onProcessed({
        messageId,
        publishedAt: Number(event.published_at_ms || 0),
        processedAt: Date.now(),
        processingDurationMs: performance.now() - startedAt,
      });
    }

    return ackResult;
  }

  async function claimStalledMessages() {
    try {
      const result = await workerRedis.xautoclaim(
        streamKey,
        consumerGroup,
        consumerName,
        idleClaimMs,
        '0-0',
        'COUNT',
        batchCount
      );

      const claimed = Array.isArray(result) && Array.isArray(result[1])
        ? result[1]
        : [];

      for (const [messageId, fields] of claimed) {
        if (!running || !fields) continue;
        await processMessage(messageId, fields);
      }
    } catch (err) {
      console.error('[Consumer] Reclaim error:', err.message);
    }
  }

  const claimTimer = setInterval(() => {
    if (running) claimStalledMessages();
  }, claimIntervalMs);

  const consumeLoop = async () => {
    while (running) {
      try {
        const response = await workerRedis.xreadgroup(
          'GROUP',
          consumerGroup,
          consumerName,
          'COUNT',
          batchCount,
          'BLOCK',
          blockMs,
          'STREAMS',
          streamKey,
          '>'
        );

        if (!response) continue;

        for (const [, messages] of response) {
          for (const [messageId, fields] of messages) {
            if (!running) break;
            await processMessage(messageId, fields);
          }
        }
      } catch (err) {
        if (!running) break;

        console.error('[Consumer] Processing error:', err.message);
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
  };

  const loopPromise = consumeLoop();

  console.log(
    `[Consumer] Listening on "${streamKey}" as "${consumerName}"`
  );

  return async function stopConsumer() {
    running = false;
    clearInterval(claimTimer);

    await loopPromise;
    await workerRedis.quit();

    console.log('[Consumer] Stopped');
  };
}

module.exports = { startConsumer };
