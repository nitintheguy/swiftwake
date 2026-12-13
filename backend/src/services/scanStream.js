
const redisClient = require('../config/redis');

const SCAN_STREAM_KEY = 'swiftwake:scan-events';

async function publishScanEvent(payload) {
  return redisClient.xadd(
    SCAN_STREAM_KEY,
    '*',
    'event_type', String(payload.event_type || 'scan'),
    'scan_id', String(payload.scan_id ?? ''),
    'shipment_id', String(payload.shipment_id),
    'tracking_number', String(payload.tracking_number ?? ''),
    'scan_status', String(payload.scan_status ?? ''),
    'location_hub', String(payload.location_hub ?? ''),
    'scanned_by', String(payload.scanned_by ?? ''),
    'recipient_email', String(payload.recipient_email ?? ''),
    'recipient_name', String(payload.recipient_name ?? ''),
    'destination_address', String(payload.destination_address ?? ''),
    'occurred_at', String(payload.occurred_at || new Date().toISOString())
  );
}

module.exports = {
  SCAN_STREAM_KEY,
  publishScanEvent,
};
