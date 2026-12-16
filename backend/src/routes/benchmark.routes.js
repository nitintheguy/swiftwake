const express = require('express');
const crypto = require('crypto');
const { performance } = require('perf_hooks');

module.exports = function (redisClient) {
  const router = express.Router();

  router.post('/redis', async (req, res) => {
    const expected = process.env.BENCHMARK_SECRET;
    const supplied = req.headers['x-benchmark-secret'];

    if (
      !expected ||
      !supplied ||
      Buffer.byteLength(supplied) !== Buffer.byteLength(expected) ||
      !crypto.timingSafeEqual(
        Buffer.from(supplied),
        Buffer.from(expected)
      )
    ) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const client = redisClient.duplicate();
    const stream = `swiftwake:benchmark:${crypto.randomUUID()}`;

    try {
      await client.ping();

      // 1. Redis PING latency
      const pingTimes = [];

      for (let i = 0; i < 100; i++) {
        const start = performance.now();
        await client.ping();
        pingTimes.push(performance.now() - start);
      }

      // 2. Individual XADD latency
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

      // 3. Pipeline throughput
      const totalEvents = 1000;
      const batchSize = 100;
      const pipelineStart = performance.now();

      for (let i = 0; i < totalEvents; i += batchSize) {
        const pipeline = client.pipeline();

        for (let j = i; j < Math.min(i + batchSize, totalEvents); j++) {
          pipeline.xadd(
            stream,
            '*',
            'event_id', String(j + 100),
            'published_at', String(Date.now())
          );
        }

        const results = await pipeline.exec();

        if (results.some(([err]) => err)) {
          throw new Error('One or more pipeline commands failed');
        }
      }

      const pipelineDuration = performance.now() - pipelineStart;

      // 4. Verify stream contents
      const totalStored = await client.xlen(stream);

      function stats(values) {
        const sorted = [...values].sort((a, b) => a - b);

        const percentile = (p) =>
          sorted[Math.ceil((p / 100) * sorted.length) - 1];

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

      return res.json({
        status: 'success',
        location: 'Render backend environment',
        redis_ping: stats(pingTimes),
        individual_xadd: stats(xaddTimes),
        pipeline: {
          events: totalEvents,
          batch_size: batchSize,
          duration_ms: Number(pipelineDuration.toFixed(2)),
          throughput_per_second: Number(
            (totalEvents / (pipelineDuration / 1000)).toFixed(2)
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
      try {
        await client.del(stream);
      } catch (err) {
        console.error('[Redis Benchmark] Cleanup failed:', err.message);
      }

      await client.quit().catch(() => {});
    }
  });

  return router;
};