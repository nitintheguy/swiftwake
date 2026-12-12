
const redisClient = require('../config/redis');
const { SCAN_STREAM_KEY } = require('../services/scanStream');

const CONSUMER_GROUP = process.env.SCAN_STREAM_GROUP || 'swiftwake-scan-workers';
const CONSUMER_NAME = process.env.SCAN_STREAM_CONSUMER || `worker-${process.pid}`;
const BLOCK_MS = Number(process.env.SCAN_STREAM_BLOCK_MS || 5000);
const BATCH_COUNT = Number(process.env.SCAN_STREAM_COUNT || 10);
const IDLE_CLAIM_MS = Number(process.env.SCAN_STREAM_IDLE_MS || 30000);
const CLAIM_INTERVAL_MS = Number(process.env.SCAN_STREAM_CLAIM_INTERVAL_MS || 15000);
const LATEST_SCAN_TTL_SECONDS = Number(process.env.LATEST_SCAN_TTL_SECONDS || 86400);

function parseStreamFields(fieldArray) {
  const entry = {};

  for (let i = 0; i < fieldArray.length; i += 2) {
    entry[fieldArray[i]] = fieldArray[i + 1];
  }

  return entry;
}

async function ensureConsumerGroup() {
  try {
    await redisClient.xgroup(
      'CREATE',
      SCAN_STREAM_KEY,
      CONSUMER_GROUP,
      '$',
      'MKSTREAM'
    );

    console.log(
      `[Consumer] Created group "${CONSUMER_GROUP}" on stream "${SCAN_STREAM_KEY}"`
    );
  } catch (err) {
    if (err.message && err.message.includes('BUSYGROUP')) {
      console.log(`[Consumer] Group "${CONSUMER_GROUP}" already exists`);
    } else {
      throw err;
    }
  }
}

async function handleScanEvent(messageId, fields) {
  const event = parseStreamFields(fields);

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

  await redisClient.set(
    trackingKey,
    JSON.stringify(summary),
    'EX',
    LATEST_SCAN_TTL_SECONDS
  );

  console.log('[Consumer] Processed & cached scan event:', {
    key: trackingKey,
    scan_id: summary.scan_id,
    shipment_id: summary.shipment_id,
    tracking_number: summary.tracking_number,
    scan_status: summary.scan_status,
    location_hub: summary.location_hub,
  });
}

async function claimStalledMessages() {
  try {
    const result = await redisClient.xautoclaim(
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

    for (const entry of claimed) {
      if (!Array.isArray(entry) || entry.length < 2) continue;

      const [messageId, fields] = entry;
      if (!fields) continue;

      console.warn(`[Consumer] Reclaimed stalled message ${messageId}`);

      await handleScanEvent(messageId, fields);
      await redisClient.xack(SCAN_STREAM_KEY, CONSUMER_GROUP, messageId);
    }
  } catch (err) {
    console.error(
      '[Consumer] Error reclaiming stalled messages:',
      err.message
    );
  }
}

async function startConsumer() {
  await ensureConsumerGroup();

  console.log(
    `[Consumer] Listening on "${SCAN_STREAM_KEY}" as "${CONSUMER_NAME}" (group: "${CONSUMER_GROUP}")`
  );

  let running = true;

  const claimTimer = setInterval(() => {
    if (running) {
      claimStalledMessages();
    }
  }, CLAIM_INTERVAL_MS);

  const shutdown = async () => {
    running = false;
    clearInterval(claimTimer);

    console.log('[Consumer] Shutting down...');

    try {
      await redisClient.quit();
    } catch (_) {
      redisClient.disconnect();
    }

    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  while (running) {
    try {
      const response = await redisClient.xreadgroup(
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

      if (!response) {
        continue;
      }

      for (const [, messages] of response) {
        for (const [messageId, fields] of messages) {
          await handleScanEvent(messageId, fields);

          await redisClient.xack(
            SCAN_STREAM_KEY,
            CONSUMER_GROUP,
            messageId
          );
        }
      }
    } catch (err) {
      if (!running) break;

      console.error(
        '[Consumer] Error reading/processing stream:',
        err.message
      );

      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
}

startConsumer().catch((err) => {
  console.error('[Consumer] Fatal startup error:', err);
  process.exit(1);
});
