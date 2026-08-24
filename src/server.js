import app from './app.js';
import pool from './config/database.js';
import dotenv from 'dotenv';

dotenv.config();

import { createServer } from 'http';
import { initSocket } from './utils/socket.js';
import { startEplanSync, stopEplanSync } from './services/eplanSync.js';

const DEFAULT_PORT = Number(process.env.PORT || 5000);
const httpServer = createServer(app);
const io = initSocket(httpServer);

async function verifyDatabase(retries = 3, delay = 2000) {
  for (let i = 0; i < retries; i++) {
    try {
      const result = await pool.query('SELECT NOW()');
      console.log('✅ Database connection verified.');
      return;
    } catch (err) {
      console.warn(`⚠️ Database connection attempt ${i + 1}/${retries} failed:`, err.message);
      if (i < retries - 1) {
        await new Promise((res) => setTimeout(res, delay));
      } else {
        console.error('❌ Could not establish database connection on startup:', err.message);
        throw err;
      }
    }
  }
}

function startServer(port, retriesLeft = 5) {
  const serverInstance = httpServer.listen(port, () => {
    console.log(`🚀 Server running on port ${port}`);
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  });

  serverInstance.on('error', (error) => {
    if (error.code === 'EADDRINUSE' && retriesLeft > 0) {
      const nextPort = port + 1;
      console.warn(`Port ${port} is in use, retrying on port ${nextPort}`);
      startServer(nextPort, retriesLeft - 1);
      return;
    }

    console.error('Server failed to start:', error);
    process.exit(1);
  });

  server = serverInstance;
  return serverInstance;
}

await verifyDatabase();
let server;
startServer(DEFAULT_PORT);

// Start the E-Plan background status poller
startEplanSync();

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  stopEplanSync();
  server.close(() => {
    console.log('HTTP server closed');
    pool.end(() => {
      console.log('Database pool closed');
      process.exit(0);
    });
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT signal received: closing HTTP server');
  stopEplanSync();
  server.close(() => {
    console.log('HTTP server closed');
    pool.end(() => {
      console.log('Database pool closed');
      process.exit(0);
    });
  });
});
