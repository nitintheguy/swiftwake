
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const redisClient = require('./config/redis');
const db = require('./db');
const { startConsumer } = require('./workers/scanStreamConsumer');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

const shipmentRoutes = require('./routes/shipments');
app.use('/api', shipmentRoutes);

const authRoutes = require('./routes/auth');
app.use('/api/auth', authRoutes);
const benchmarkRoutes = require('./routes/benchmark.routes')(redisClient);
app.use('/api/benchmark', benchmarkRoutes);
app.get('/api/health', async (req, res) => {
  try {
    const result = await db.query('SELECT NOW()');

    res.status(200).json({
      status: 'success',
      message: 'Swiftwake backend is running!',
      database_time: result.rows[0].now,
    });
  } catch (err) {
    console.error('Database connection error:', err.message);

    res.status(500).json({
      status: 'error',
      message: 'Database connection failed',
    });
  }
});

const server = app.listen(PORT, () => {
  console.log(`Server is listening on port ${PORT}`);
});

let stopConsumer;

startConsumer()
  .then((stop) => {
    stopConsumer = stop;
    console.log('[Server] Redis Stream consumer started');
  })
  .catch((err) => {
    console.error('[Server] Could not start Redis Stream consumer:', err);
  });

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`[Server] ${signal} received. Shutting down...`);

  server.close(async () => {
    try {
      if (stopConsumer) {
        await stopConsumer();
      }

      await redisClient.quit();
      console.log('[Server] Shutdown complete');
      process.exit(0);
    } catch (err) {
      console.error('[Server] Shutdown error:', err.message);
      process.exit(1);
    }
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
