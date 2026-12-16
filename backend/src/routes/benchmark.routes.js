
const express = require('express');
const crypto = require('crypto');
const { performance } = require('perf_hooks');
const { startConsumer } = require('../workers/scanStreamConsumer');

module.exports = function (redisClient) {
  const router = express.Router();

  // =========================================================
  // SHARED AUTHENTICATION
  // =========================================================

  function isAuthorized(req) {
    const expected = process.env.BENCHMARK_SECRET;
    const supplied = req.headers['x-benchmark-secret'];

    if (
      typeof expected !== 'string' ||
      typeof supplied !== 'string' ||
      Buffer.byteLength(expected) !== Buffer.byteLength(supplied)
    ) {
      return false;
    }

    return crypto.timingSafeEqual(
      Buffer.from(expected),
      Buffer.from(supplied)
    );
  }

  // =========================================================
  // SHARED STATISTICS
  // =========================================================

  function stats(values) {
    if (!values.length) return null;

    const sorted = [...values].sort((a, b) => a - b);

    const percentile = p =>
      sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)];

    return {
      samples: sorted.length,
      avg_ms: Number(
        (sorted.reduce((a, b) => a + b, 0) / sorted.length).toFixed(2)
      ),
      p50_ms: Number(percentile(50).toFixed(2)),
      p95_ms: Number(percentile(95).toFixed(2)),
      p99_ms: Number(percentile(99).toFixed(2)),
      max_ms: Number(sorted[sorted.length - 1].toFixed(2)),
    };
  }

  // =========================================================
  // BENCHMARK 1: REDIS CONNECTIVITY, XADD AND PIPELINE
  // POST /api/benchmark/redis
  // =========================================================

  router.post('/redis', async (req, res) => {
    if (!isAuthorized(req)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const client = redisClient.duplicate();
    const stream = `swiftwake:benchmark:${crypto.randomUUID()}`;

    try {
      await client.ping();

      // PING latency
      const pingTimes = [];

      for (let i = 0; i < 100; i++) {
        const start = performance.now();
        await client.ping();
        pingTimes.push(performance.now() - start);
      }

      // Individual XADD latency
      const xaddTimes = [];

      for (let i = 0; i < 100; i++) {
        const start = performance.now();

        await client.xadd(
          stream,
          '*',
          'event_id', String(i),
          'published_at', String(Date.now())
        );

        xaddTimes.push(performance.now() - start);
      }

      // Pipeline throughput
      const pipelineEvents = 1000;
      const batchSize = 100;
      const pipelineStart = performance.now();

      for (let i = 0; i < pipelineEvents; i += batchSize) {
        const pipeline = client.pipeline();

        for (
          let j = i;
          j < Math.min(i + batchSize, pipelineEvents);
          j++
        ) {
          pipeline.xadd(
            stream,
            '*',
            'event_id', String(j + 100),
            'published_at', String(Date.now())
          );
        }

        const results = await pipeline.exec();

        if (results.some(([err]) => err)) {
          throw new Error('Pipeline command failed');
        }
      }

      const pipelineDuration = performance.now() - pipelineStart;
      const totalStored = await client.xlen(stream);

      return res.json({
        status: 'success',
        location: 'Backend environment',

        redis_ping: stats(pingTimes),
        individual_xadd: stats(xaddTimes),

        pipeline: {
          events: pipelineEvents,
          batch_size: batchSize,
          duration_ms: Number(pipelineDuration.toFixed(2)),
          throughput_per_second: Number(
            (pipelineEvents / (pipelineDuration / 1000)).toFixed(2)
          ),
        },

        verification: {
          expected_events: 1100,
          stored_events: totalStored,
          successful: totalStored === 1100,
        },
      });

    } catch (err) {
      console.error('[Redis Benchmark]', err.message);

      return res.status(500).json({
        status: 'error',
        message: err.message,
      });

    } finally {
      await client.del(stream).catch(() => {});
      await client.quit().catch(() => {});
    }
  });

  // =========================================================
  // BENCHMARK 2: ACTUAL SWIFTWAKE BACKGROUND WORKER
  // POST /api/benchmark/worker
  // =========================================================

  router.post('/worker', async (req, res) => {
    if (!isAuthorized(req)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const client = redisClient.duplicate();

    const runId = crypto.randomUUID();
    const stream = `swiftwake:benchmark:worker:${runId}`;
    const group = `benchmark-worker-${runId}`;
    const consumer = `benchmark-${process.pid}`;

    const totalEvents = 5000;
    const batchSize = 100;
    const timeoutMs = 300000;

    const trackingNumbers = Array.from(
      { length: totalEvents },
      (_, i) => `SWBENCH-${runId}-${i}`
    );

    const cacheKeys = trackingNumbers.map(
      number => `shipment:latest-scan:${number}`
    );

    // Events are recorded only after successful XACK.
    const processedEvents = [];

    let stopWorker;

    try {
      await client.ping();

      // Start the actual Swiftwake consumer against an isolated stream.
      stopWorker = await startConsumer({
        streamKey: stream,
        consumerGroup: group,
        consumerName: consumer,
        startId: '0-0',
        batchCount: batchSize,
        blockMs: 1000,
        idleClaimMs: 30000,
        claimIntervalMs: 60000,
        disableNotifications: true,
        quiet: true,
        latestScanTtlSeconds: 600,

        onProcessed: event => {
          processedEvents.push(event);
        },
      });

      const startTime = performance.now();
      const deadline = Date.now() + timeoutMs;

      // Publish 5,000 synthetic events in batches of 100.
      for (let i = 0; i < totalEvents; i += batchSize) {
        const pipeline = client.pipeline();

        for (
          let j = i;
          j < Math.min(i + batchSize, totalEvents);
          j++
        ) {
          pipeline.xadd(
            stream,
            '*',
            'event_type', 'scan',
            'scan_id', `BENCH-SCAN-${j}`,
            'shipment_id', String(9000000 + j),
            'tracking_number', trackingNumbers[j],
            'scan_status', 'In Transit',
            'location_hub', 'Benchmark Hub',
            'scanned_by', 'benchmark',
            'recipient_email', '',
            'recipient_name', 'Benchmark Recipient',
            'destination_address', 'Benchmark Destination',
            'occurred_at', new Date().toISOString(),
            'published_at_ms', String(Date.now())
          );
        }

        const results = await pipeline.exec();

        if (results.some(([err]) => err)) {
          throw new Error('Benchmark publishing failed');
        }
      }

      // Wait for actual worker acknowledgements.
      while (
        processedEvents.length < totalEvents &&
        Date.now() < deadline
      ) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }

      // Stop the measurement clock after all acknowledgements or timeout.
      const durationMs = performance.now() - startTime;

      // Check pending messages.
      const pending = await client.xpending(stream, group);
      const pendingCount = Number(pending[0]);

      // Independently verify cache writes.
      let cachedCount = 0;

      for (let i = 0; i < cacheKeys.length; i += batchSize) {
        const values = await client.mget(
          ...cacheKeys.slice(i, i + batchSize)
        );

        cachedCount += values.filter(Boolean).length;
      }

      const streamLength = await client.xlen(stream);

      // Delivery latency: publish timestamp to successful acknowledgement.
      const deliveryLatencies = processedEvents
        .map(event => event.processedAt - event.publishedAt)
        .filter(value => Number.isFinite(value) && value >= 0);

      const processingTimes = processedEvents
        .map(event => event.processingDurationMs)
        .filter(value => Number.isFinite(value) && value >= 0);

      const acknowledged = processedEvents.length;

      const successful =
        acknowledged === totalEvents &&
        cachedCount === totalEvents &&
        pendingCount === 0 &&
        streamLength === totalEvents;

      return res.status(successful ? 200 : 500).json({
        status: successful ? 'success' : 'incomplete',
        worker: 'Swiftwake scanStreamConsumer.js',

        consumer: {
          published_events: totalEvents,
          successfully_processed_and_acknowledged: acknowledged,
          cached_events: cachedCount,
          pending_messages: pendingCount,
          stream_length: streamLength,

          duration_ms: Number(durationMs.toFixed(2)),

          throughput_per_second: Number(
            (acknowledged / (durationMs / 1000)).toFixed(2)
          ),

          delivery_latency: stats(deliveryLatencies),
          worker_processing_time: stats(processingTimes),

          successful,
        },
      });

    } catch (err) {
      console.error('[Worker Benchmark]', err.message);

      return res.status(500).json({
        status: 'error',
        message: err.message,
        acknowledged_events: processedEvents.length,
      });

    } finally {
      // Stop benchmark worker before deleting its isolated stream.
      if (stopWorker) {
        await stopWorker().catch(err =>
          console.error(
            '[Worker Benchmark] Stop error:',
            err.message
          )
        );
      }

      try {
        await client.del(stream, ...cacheKeys);
      } catch (err) {
        console.error(
          '[Worker Benchmark] Cleanup error:',
          err.message
        );
      }

      await client.quit().catch(() => {});
    }
  });

  // IMPORTANT: Return the Express router to server.js.
  return router;
};
