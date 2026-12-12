
const redisClient = require('../config/redis');

const SCAN_STREAM_KEY = 'swiftwake:scan-events';

async function publishScanEvent(payload) {
  return redisClient.xadd(
    SCAN_STREAM_KEY,
    '*',
    'scan_id', String(payload.scan_id ?? ''),
    'shipment_id', String(payload.shipment_id),
    'tracking_number', String(payload.tracking_number ?? ''),
    'scan_status', String(payload.scan_status ?? ''),
    'location_hub', String(payload.location_hub ?? ''),
    'scanned_by', String(payload.scanned_by ?? ''),
    'occurred_at', String(payload.occurred_at || new Date().toISOString())
  );
}

module.exports = {
  SCAN_STREAM_KEY,
  publishScanEvent,
};
