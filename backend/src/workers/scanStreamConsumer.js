
const redisClient = require('../config/redis');
const workerRedis = redisClient.duplicate();
const { SCAN_STREAM_KEY } = require('../services/scanStream');
const { sendShipmentEmail } = require('../utils/mailer');

const CONSUMER_GROUP = process.env.SCAN_STREAM_GROUP || 'swiftwake-scan-workers';
const CONSUMER_NAME = process.env.SCAN_STREAM_CONSUMER || `worker-${process.pid}`;
const BLOCK_MS = Number(process.env.SCAN_STREAM_BLOCK_MS || 5000);
const BATCH_COUNT = Number(process.env.SCAN_STREAM_COUNT || 10);
const IDLE_CLAIM_MS = Number(process.env.SCAN_STREAM_IDLE_MS || 30000);
const CLAIM_INTERVAL_MS = Number(process.env.SCAN_STREAM_CLAIM_INTERVAL_MS || 15000);
const LATEST_SCAN_TTL_SECONDS = Number(process.env.LATEST_SCAN_TTL_SECONDS || 86400);
const NOTIFICATION_TTL_SECONDS = 60 * 60 * 24 * 30;

function parseStreamFields(fieldArray) {
  const entry = {};

  for (let i = 0; i < fieldArray.length; i += 2) {
    entry[fieldArray[i]] = fieldArray[i + 1];
  }

  return entry;
}

async function ensureConsumerGroup() {
  try {
    await workerRedis.xgroup(
      'CREATE',
      SCAN_STREAM_KEY,
      CONSUMER_GROUP,
      '$',
      'MKSTREAM'
    );

    console.log(`[Consumer] Created group "${CONSUMER_GROUP}"`);
  } catch (err) {
    if (err.message && err.message.includes('BUSYGROUP')) {
      console.log(`[Consumer] Group "${CONSUMER_GROUP}" already exists`);
    } else {
      throw err;
    }
  }
}

async function sendShipmentNotification(event, status) {
  if (!event.recipient_email) {
    console.warn('[Consumer] No customer email for notification:', {
      tracking_number: event.tracking_number,
      status,
    });
    return;
  }

  // One notification per shipment and notification type.
  const notificationKey =
    `shipment:notification:sent:${event.shipment_id}:${status}`;

  const alreadySent = await workerRedis.get(notificationKey);

  if (alreadySent) {
    console.log('[Consumer] Duplicate notification skipped:', {
      shipment_id: event.shipment_id,
      status,
    });
    return;
  }

  await sendShipmentEmail({
    to: event.recipient_email,
    recipient_name: event.recipient_name,
    tracking_number: event.tracking_number,
    destination_address: event.destination_address,
    status,
  });

  // Only mark it sent after the email service accepts the request.
  await workerRedis.set(
    notificationKey,
    'sent',
    'EX',
    NOTIFICATION_TTL_SECONDS
  );
}

async function handleScanEvent(messageId, fields) {
  const event = parseStreamFields(fields);
  const eventType = event.event_type || 'scan';

  if (eventType === 'shipment_created') {
    await sendShipmentNotification(event, 'shipment_created');

    console.log('[Consumer] Shipment creation notification processed:', {
      shipment_id: event.shipment_id,
      tracking_number: event.tracking_number,
    });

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
    processed_at: new Date().toISOString(),
  };

  await workerRedis.set(
    trackingKey,
    JSON.stringify(summary),
    'EX',
    LATEST_SCAN_TTL_SECONDS
  );

  if (
    event.scan_status === 'Out for Delivery' ||
    event.scan_status === 'Delivered'
  ) {
    await sendShipmentNotification(event, event.scan_status);
  }

  console.log('[Consumer] Processed scan event:', {
    scan_id: summary.scan_id,
    shipment_id: summary.shipment_id,
    tracking_number: summary.tracking_number,
  });
}

async function claimStalledMessages() {
  try {
    const result = await workerRedis.xautoclaim(
      SCAN_STREAM_KEY,
      CONSUMER_GROUP,
      CONSUMER_NAME,
      IDLE_CLAIM_MS,
      '0-0',
      'COUNT',
      BATCH_COUNT
    );

    const claimed = Array.isArray(result) && Array.isArray(result[1])
      ? result[1]
      : [];

    for (const [messageId, fields] of claimed) {
      if (!fields) continue;

      console.warn(`[Consumer] Reclaimed message ${messageId}`);

      await handleScanEvent(messageId, fields);
      await workerRedis.xack(SCAN_STREAM_KEY, CONSUMER_GROUP, messageId);
    }
  } catch (err) {
    console.error('[Consumer] Reclaim error:', err.message);
  }
}

async function startConsumer() {
  await ensureConsumerGroup();

  let running = true;

  console.log(
    `[Consumer] Listening on "${SCAN_STREAM_KEY}" as "${CONSUMER_NAME}"`
  );

  const claimTimer = setInterval(() => {
    if (running) claimStalledMessages();
  }, CLAIM_INTERVAL_MS);

  const consumeLoop = async () => {
    while (running) {
      try {
        const response = await workerRedis.xreadgroup(
          'GROUP',
          CONSUMER_GROUP,
          CONSUMER_NAME,
          'COUNT',
          BATCH_COUNT,
          'BLOCK',
          BLOCK_MS,
          'STREAMS',
          SCAN_STREAM_KEY,
          '>'
        );

        if (!response) continue;

        for (const [, messages] of response) {
          for (const [messageId, fields] of messages) {
            if (!running) break;

            await handleScanEvent(messageId, fields);

            await workerRedis.xack(
              SCAN_STREAM_KEY,
              CONSUMER_GROUP,
              messageId
            );
          }
        }
      } catch (err) {
        if (!running) break;

        console.error('[Consumer] Processing error:', err.message);
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
  };

  const loopPromise = consumeLoop();

  return async function stopConsumer() {
    running = false;
    clearInterval(claimTimer);

    await loopPromise;
    await workerRedis.quit();

    console.log('[Consumer] Stopped');
  };
}

module.exports = { startConsumer };
