
const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const db = require('../db');
const redisClient = require('../config/redis');
const { verifyToken, verifyRole } = require('../middleware/auth');
const rateLimiter = require('../middleware/rateLimiter');
const { publishScanEvent } = require('../services/scanStream');

function generateWaybill() {
  return `SWIFT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

// POST /api/shipments - Customers can book their own shipments; staff can book for any sender_id
router.post('/shipments', verifyToken, async (req, res) => {
  try {
    const isStaff = ['dispatcher', 'admin'].includes(req.user.role);

    const rawTracking =
      typeof req.body.tracking_number === 'string'
        ? req.body.tracking_number.trim().toUpperCase()
        : '';

    const trackingNumber = rawTracking || generateWaybill();

    const senderId = isStaff
      ? Number.parseInt(req.body.sender_id, 10) || req.user.user_id
      : req.user.user_id;

    const recipientName =
      typeof req.body.recipient_name === 'string'
        ? req.body.recipient_name.trim()
        : '';

    const originAddress =
      typeof req.body.origin_address === 'string'
        ? req.body.origin_address.trim()
        : '';

    const destinationAddress =
      typeof req.body.destination_address === 'string'
        ? req.body.destination_address.trim()
        : '';

    const serviceTier =
      typeof req.body.service_tier === 'string' && req.body.service_tier.trim()
        ? req.body.service_tier.trim()
        : 'Standard Parcel';

    const packageType =
      typeof req.body.package_type === 'string' && req.body.package_type.trim()
        ? req.body.package_type.trim()
        : 'Standard Box';

    const weightKg = Math.max(0.1, Number.parseFloat(req.body.weight_kg) || 1);

    const dimensionsCm =
      typeof req.body.dimensions_cm === 'string'
        ? req.body.dimensions_cm.trim()
        : '';

    const declaredValue = Math.max(0, Number.parseFloat(req.body.declared_value) || 0);
    const estimatedCost = Math.max(0, Number.parseFloat(req.body.estimated_cost) || 0);

    const parcelNotes =
      typeof req.body.parcel_notes === 'string'
        ? req.body.parcel_notes.trim()
        : '';

    if (!recipientName || !destinationAddress) {
      return res.status(400).json({
        error: 'Recipient name and destination address are required.',
      });
    }

    const query = `
      INSERT INTO shipments (
        tracking_number,
        sender_id,
        recipient_name,
        origin_address,
        destination_address,
        service_tier,
        package_type,
        weight_kg,
        dimensions_cm,
        declared_value,
        estimated_cost,
        parcel_notes,
        current_status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'Order Created')
      RETURNING *;
    `;

    const values = [
      trackingNumber,
      senderId,
      recipientName,
      originAddress || null,
      destinationAddress,
      serviceTier,
      packageType,
      weightKg,
      dimensionsCm || null,
      declaredValue,
      estimatedCost,
      parcelNotes || null,
    ];

    const newShipment = await db.query(query, values);
    const shipment = newShipment.rows[0];

    // Publish shipment creation notification
    try {
      const senderResult = await db.query(
        'SELECT email, name FROM users WHERE user_id = $1',
        [senderId]
      );

      const sender = senderResult.rows[0];

      if (sender?.email) {
        await publishScanEvent({
          event_type: 'shipment_created',
          shipment_id: shipment.shipment_id,
          tracking_number: shipment.tracking_number,
          scan_status: 'shipment_created',
          recipient_email: sender.email,
          recipient_name: sender.name,
          destination_address: shipment.destination_address,
        });
      }
    } catch (streamError) {
      console.error(
        '[Shipment] Failed to publish creation notification:',
        streamError.message
      );
    }

    return res.status(201).json({
      message: 'Shipment booked successfully',
      shipment: newShipment.rows[0],
    });
  } catch (error) {
    console.error('Error creating shipment:', error.message);

    if (error.code === '23505') {
      return res.status(409).json({
        error: 'A shipment with this tracking number already exists.',
      });
    }

    if (error.code === '23503') {
      return res.status(400).json({
        error: 'Invalid sender_id: User does not exist.',
      });
    }

    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/shipments - Retrieve shipments with role scoping, status filtering, and pagination
router.get('/shipments', verifyToken, async (req, res) => {
  try {
    const { status } = req.query;

    const parsedPage = Number.parseInt(req.query.page ?? '1', 10);
    const parsedLimit = Number.parseInt(req.query.limit ?? '10', 10);

    const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;

    const limit =
      Number.isInteger(parsedLimit) && parsedLimit > 0
        ? Math.min(parsedLimit, 100)
        : 10;

    const offset = (page - 1) * limit;

    let conditions = [];
    let values = [];
    let paramIndex = 1;

    let query = `
      SELECT s.*, u.name AS sender_name, u.email AS sender_email
      FROM shipments s
      JOIN users u ON s.sender_id = u.user_id
    `;

    if (req.user.role === 'customer') {
      conditions.push(`s.sender_id = $${paramIndex++}`);
      values.push(req.user.user_id);
    }

    if (status) {
      conditions.push(`s.current_status = $${paramIndex++}`);
      values.push(status);
    }

    if (conditions.length > 0) {
      query += ` WHERE ` + conditions.join(' AND ');
    }

    query += ` ORDER BY s.created_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++};`;
    values.push(limit, offset);

    const result = await db.query(query, values);

    let countQuery = `SELECT COUNT(*) FROM shipments s`;
    let countValues = [];
    let countParamIndex = 1;
    let countConditions = [];

    if (req.user.role === 'customer') {
      countConditions.push(`s.sender_id = $${countParamIndex++}`);
      countValues.push(req.user.user_id);
    }

    if (status) {
      countConditions.push(`s.current_status = $${countParamIndex++}`);
      countValues.push(status);
    }

    if (countConditions.length > 0) {
      countQuery += ` WHERE ` + countConditions.join(' AND ');
    }

    const countResult = await db.query(countQuery, countValues);
    const totalCount = parseInt(countResult.rows[0].count, 10);

    return res.status(200).json({
      pagination: {
        page,
        limit,
        total_count: totalCount,
        total_pages: Math.ceil(totalCount / limit),
      },
      count: result.rows.length,
      shipments: result.rows,
    });
  } catch (error) {
    console.error('Error fetching shipments with pagination:', error.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/shipments/:tracking_number - Retrieve a shipment by tracking number (With Redis Cache-Aside)
router.get('/shipments/:tracking_number', rateLimiter(20, 60), async (req, res) => {
  try {
    const trackingNumber = String(req.params.tracking_number || '').trim().toUpperCase();

    if (!trackingNumber) {
      return res.status(400).json({ error: 'tracking_number is required' });
    }

    const cacheKey = `shipment:tracking:${trackingNumber}`;

    const cachedData = await redisClient.get(cacheKey);

    if (cachedData) {
      console.log(`[Cache Hit] Serving tracking number ${trackingNumber} from Redis`);

      return res.status(200).json({
        source: 'cache',
        shipment: JSON.parse(cachedData),
      });
    }

    console.log(`[Cache Miss] Fetching tracking number ${trackingNumber} from PostgreSQL`);

    const query = `
      SELECT s.shipment_id, s.tracking_number, s.recipient_name, s.origin_address,
             s.destination_address, s.service_tier, s.package_type, s.weight_kg,
             s.dimensions_cm, s.estimated_cost, s.current_status, s.created_at,
             s.updated_at, u.name AS sender_name
      FROM shipments s
      JOIN users u ON s.sender_id = u.user_id
      WHERE s.tracking_number = $1;
    `;

    const result = await db.query(query, [trackingNumber]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Shipment not found' });
    }

    const shipment = result.rows[0];

    await redisClient.setex(cacheKey, 60, JSON.stringify(shipment));

    return res.status(200).json({
      source: 'database',
      shipment,
    });
  } catch (error) {
    console.error('Error fetching shipment:', error.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/shipments/:shipment_id/scans - Log a new tracking audit checkpoint
router.post(
  '/shipments/:shipment_id/scans',
  verifyToken,
  verifyRole(['driver', 'dispatcher', 'admin']),
  async (req, res) => {
    try {
      const shipmentId = Number.parseInt(req.params.shipment_id, 10);

      if (!Number.isInteger(shipmentId) || shipmentId <= 0) {
        return res.status(400).json({ error: 'Invalid shipment_id parameter' });
      }

      const locationHub =
        typeof req.body.location_hub === 'string'
          ? req.body.location_hub.trim()
          : '';

      const scanStatus =
        typeof req.body.scan_status === 'string'
          ? req.body.scan_status.trim()
          : '';

      const scannedBy = req.user.user_id;

      if (!locationHub || !scanStatus) {
        return res.status(400).json({
          error: 'Missing required fields: location_hub, scan_status',
        });
      }

      const shipmentCheck = await db.query(
        'SELECT * FROM shipments WHERE shipment_id = $1',
        [shipmentId]
      );

      if (shipmentCheck.rows.length === 0) {
        return res.status(404).json({ error: 'Shipment not found' });
      }

      const existingShipment = shipmentCheck.rows[0];

      const scanQuery = `
        INSERT INTO scan_events (shipment_id, location_hub, scan_status, scanned_by)
        VALUES ($1, $2, $3, $4)
        RETURNING *;
      `;

      const scanValues = [shipmentId, locationHub, scanStatus, scannedBy];
      const newScan = await db.query(scanQuery, scanValues);

      const updateShipmentQuery = `
        UPDATE shipments
        SET current_status = $1, updated_at = CURRENT_TIMESTAMP
        WHERE shipment_id = $2
        RETURNING *;
      `;

      const updatedShipment = await db.query(updateShipmentQuery, [
        scanStatus,
        shipmentId,
      ]);

      await redisClient.del(
        `shipment:tracking:${existingShipment.tracking_number}`
      );

      // Publish scan event with sender details for email notifications
      try {
        const createdScan = newScan.rows[0];

        const senderResult = await db.query(
          'SELECT email, name FROM users WHERE user_id = $1',
          [existingShipment.sender_id]
        );

        const sender = senderResult.rows[0];

        await publishScanEvent({
          event_type: 'scan',
          scan_id: createdScan.event_id,
          shipment_id: shipmentId,
          tracking_number: existingShipment.tracking_number,
          location_hub: locationHub,
          scan_status: scanStatus,
          scanned_by: scannedBy,
          recipient_email: sender?.email || '',
          recipient_name: sender?.name || '',
          destination_address: existingShipment.destination_address,
          occurred_at: createdScan.timestamp
            ? new Date(createdScan.timestamp).toISOString()
            : new Date().toISOString(),
        });
      } catch (streamError) {
        console.error(
          'Failed to publish scan event to Redis Stream:',
          streamError.message
        );
      }

      return res.status(201).json({
        message: 'Scan event logged successfully',
        scan_event: newScan.rows[0],
        updated_shipment: updatedShipment.rows[0],
      });
    } catch (error) {
      console.error('Error logging scan event:', error.message);

      if (error.code === '23503') {
        return res.status(400).json({
          error: 'Invalid user reference: User does not exist.',
        });
      }

      return res.status(500).json({ error: 'Internal server error' });
    }
  }
);

// GET /api/shipments/:shipment_id/scans - Retrieve scan audit history for a shipment
router.get('/shipments/:shipment_id/scans', verifyToken, async (req, res) => {
  try {
    const shipmentId = Number.parseInt(req.params.shipment_id, 10);

    if (!Number.isInteger(shipmentId) || shipmentId <= 0) {
      return res.status(400).json({ error: 'Invalid shipment_id parameter' });
    }

    const shipmentResult = await db.query(
      'SELECT shipment_id, tracking_number, sender_id, current_status FROM shipments WHERE shipment_id = $1',
      [shipmentId]
    );

    if (shipmentResult.rows.length === 0) {
      return res.status(404).json({ error: 'Shipment not found' });
    }

    const shipment = shipmentResult.rows[0];

    if (req.user.role === 'customer' && shipment.sender_id !== req.user.user_id) {
      return res.status(403).json({
        error: 'Forbidden: You do not have access to this shipment',
      });
    }

    const scansResult = await db.query(
      `SELECT se.event_id, se.shipment_id, se.location_hub, se.scan_status,
              se.scanned_by, u.name AS scanned_by_name, se.timestamp
       FROM scan_events se
       LEFT JOIN users u ON se.scanned_by = u.user_id
       WHERE se.shipment_id = $1
       ORDER BY se.timestamp ASC, se.event_id ASC`,
      [shipmentId]
    );

    return res.status(200).json({
      shipment_id: shipment.shipment_id,
      tracking_number: shipment.tracking_number,
      current_status: shipment.current_status,
      count: scansResult.rows.length,
      scans: scansResult.rows,
    });
  } catch (error) {
    console.error('Error fetching scan history:', error.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/shipments/:tracking_number/latest-scan - Read latest scan summary from worker cache (with DB fallback)
router.get('/shipments/:tracking_number/latest-scan', verifyToken, async (req, res) => {
  try {
    const trackingNumber = String(req.params.tracking_number || '').trim().toUpperCase();

    if (!trackingNumber) {
      return res.status(400).json({ error: 'tracking_number is required' });
    }

    const shipmentResult = await db.query(
      `SELECT shipment_id, tracking_number, sender_id, current_status, updated_at
       FROM shipments
       WHERE tracking_number = $1`,
      [trackingNumber]
    );

    if (shipmentResult.rows.length === 0) {
      return res.status(404).json({ error: 'Shipment not found' });
    }

    const shipment = shipmentResult.rows[0];

    if (req.user.role === 'customer' && shipment.sender_id !== req.user.user_id) {
      return res.status(403).json({
        error: 'Forbidden: You do not have access to this shipment',
      });
    }

    const summaryKey = `shipment:latest-scan:${trackingNumber}`;
    const cachedSummary = await redisClient.get(summaryKey);

    if (cachedSummary) {
      return res.status(200).json({
        source: 'redis-worker-summary',
        latest_scan: JSON.parse(cachedSummary),
      });
    }

    const latestDbScan = await db.query(
      `SELECT event_id, shipment_id, location_hub, scan_status,
              timestamp AS occurred_at
       FROM scan_events
       WHERE shipment_id = $1
       ORDER BY timestamp DESC, event_id DESC
       LIMIT 1`,
      [shipment.shipment_id]
    );

    return res.status(200).json({
      source: 'postgres-fallback',
      latest_scan: latestDbScan.rows[0] || null,
    });
  } catch (error) {
    console.error('Error fetching latest scan summary:', error.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
