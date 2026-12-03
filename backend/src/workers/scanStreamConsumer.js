const redisClient = require('../config/redis');
const { SCAN_STREAM_KEY } = require('../services/scanStream');

const CONSUMER_GROUP = process.env.SCAN_STREAM_GROUP || 'swiftwake-scan-workers';
const CONSUMER_NAME = process.env.SCAN_STREAM_CONSUMER || `worker-${process.pid}`;
const BLOCK_MS = Number(process.env.SCAN_STREAM_BLOCK_MS || 5000);
const BATCH_COUNT = Number(process.env.SCAN_STREAM_COUNT || 10);

function parseStreamFields(fieldArray) {
  const entry = {};
  for (let i = 0; i < fieldArray.length; i += 2) {
    entry[fieldArray[i]] = fieldArray[i + 1];
  }
  return entry;
}

async function ensureConsumerGroup() {
  try {
    // Use '$' to start from new events; use '0' if you want to consume existing backlog on group creation
    await redisClient.xgroup('CREATE', SCAN_STREAM_KEY, CONSUMER_GROUP, '$', 'MKSTREAM');
    console.log(`[Consumer] Created group "${CONSUMER_GROUP}" on stream "${SCAN_STREAM_KEY}"`);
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

  // Replace or extend this handler with downstream work (notifications, audit log, analytics, etc.)
  console.log('[Consumer] Processed scan event:', {
    messageId,
    shipment_id: event.shipment_id,
    tracking_number: event.tracking_number,
    scan_status: event.scan_status,
    location_hub: event.location_hub,
    occurred_at: event.occurred_at,
  });
}

async function startConsumer() {
  await ensureConsumerGroup();
  console.log(`[Consumer] Listening on "${SCAN_STREAM_KEY}" as "${CONSUMER_NAME}" (group: "${CONSUMER_GROUP}")`);

  let running = true;
  const shutdown = async () => {
    running = false;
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
          await redisClient.xack(SCAN_STREAM_KEY, CONSUMER_GROUP, messageId);
        }
      }
    } catch (err) {
      if (!running) break;
      console.error('[Consumer] Error reading/processing stream:', err.message);
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
}

startConsumer().catch((err) => {
  console.error('[Consumer] Fatal startup error:', err);
  process.exit(1);
});