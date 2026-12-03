const redisClient = require('../config/redis');

const SCAN_STREAM_KEY = 'swiftwake:scan-events';

async function publishScanEvent(payload) {
  // ioredis XADD expects flat field-value pairs; stringify nested/non-string values
  return redisClient.xadd(
    SCAN_STREAM_KEY,
    '*', // let Redis auto-generate the stream entry ID
    'shipment_id', String(payload.shipment_id),
    'tracking_number', String(payload.tracking_number ?? ''),
    'scan_status', String(payload.scan_status ?? ''),
    'location_hub', String(payload.location_hub ?? ''),
    'occurred_at', String(payload.occurred_at || new Date().toISOString())
  );
}

module.exports = {
  SCAN_STREAM_KEY,
  publishScanEvent,
};