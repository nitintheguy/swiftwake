
const express = require('express');
const crypto = require('crypto');
const { performance } = require('perf_hooks');

module.exports = function (redisClient) {
  const router = express.Router();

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
    const group = `benchmark-group-${crypto.randomUUID()}`;
    const consumer = `benchmark-consumer-${process.pid}`;

    try {
      await client.ping();

      // 1. PING latency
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
      const pipelineEvents = 1000;
      const batchSize = 100;
      const pipelineStart = performance.now();

      for (let i = 0; i < pipelineEvents; i += batchSize) {
        const pipeline = client.pipeline();

        for (let j = i; j < Math.min(i + batchSize, pipelineEvents); j++) {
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

      // 4. Redis Streams consumer benchmark
      const consumerStream = `${stream}:consumer`;
      const consumerGroup = `${group}:consumer`;
      const totalConsumerEvents = 5000;
      const consumerBatchSize = 100;
      const deliveryLatencies = [];

      await client.xgroup(
        'CREATE',
        consumerStream,
        consumerGroup,
        '0',
        'MKSTREAM'
      );

      let processed = 0;
      let acknowledged = 0;

      const consumerStart = performance.now();

      // Start consumer before publishing
      const consumePromise = (async () => {
        while (processed < totalConsumerEvents) {
          const result = await client.xreadgroup(
            'GROUP',
            consumerGroup,
            consumer,
            'COUNT',
            consumerBatchSize,
            'BLOCK',
            1000,
            'STREAMS',
            consumerStream,
            '>'
          );

          if (!result) continue;

          for (const [, messages] of result) {
            const ackPipeline = client.pipeline();

            for (const [id, fields] of messages) {
              const data = {};

              for (let i = 0; i < fields.length; i += 2) {
                data[fields[i]] = fields[i + 1];
              }

              deliveryLatencies.push(
                Date.now() - Number(data.published_at)
              );

              ackPipeline.xack(
                consumerStream,
                consumerGroup,
                id
              );
            }

            const ackResults = await ackPipeline.exec();

            if (ackResults.some(([err]) => err)) {
              throw new Error('XACK command failed');
            }

            const batchAcknowledged = ackResults.reduce(
              (sum, [, value]) => sum + Number(value || 0),
              0
            );

            acknowledged += batchAcknowledged;
            processed += messages.length;
          }
        }
      })();

      // Publish in batches while consumer is running
      for (
        let i = 0;
        i < totalConsumerEvents;
        i += consumerBatchSize
      ) {
        const pipeline = client.pipeline();

        for (
          let j = i;
          j < Math.min(i + consumerBatchSize, totalConsumerEvents);
          j++
        ) {
          pipeline.xadd(
            consumerStream,
            '*',
            'event_id', String(j),
            'published_at', String(Date.now())
          );
        }

        const results = await pipeline.exec();

        if (results.some(([err]) => err)) {
          throw new Error('Consumer benchmark publishing failed');
        }
      }

      await consumePromise;

      const consumerDuration = performance.now() - consumerStart;
      const pending = await client.xpending(
        consumerStream,
        consumerGroup
      );

      return res.json({
        status: 'success',
        location: 'Render backend environment',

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

        consumer: {
          published_events: totalConsumerEvents,
          processed_events: processed,
          acknowledged_events: acknowledged,
          duration_ms: Number(consumerDuration.toFixed(2)),
          throughput_per_second: Number(
            (processed / (consumerDuration / 1000)).toFixed(2)
          ),
          delivery_latency: stats(deliveryLatencies),
          pending_messages: pending[0],
          successful:
            processed === totalConsumerEvents &&
            acknowledged === totalConsumerEvents &&
            pending[0] === 0,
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
        await client.del(stream, `${stream}:consumer`);
      } catch (err) {
        console.error('[Redis Benchmark] Cleanup failed:', err.message);
      }

      await client.quit().catch(() => {});
    }
  });

  return router;
};
