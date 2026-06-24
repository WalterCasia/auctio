// Importar env primero para validar variables antes de cualquier otra cosa
import './src/config/env.js';

import { createServer } from 'http';
import { app } from './src/app.js';
import { connectDB } from './src/config/db.js';
import { connectRedis } from './src/config/redis.js';
import { initSocket } from './src/config/socket.js';
import { loadLuaScript, startPersistenceWorker } from './src/services/bid.service.js';
import { startAuctionScheduler } from './src/services/scheduler.service.js';
import { logger } from './src/utils/logger.js';
import { env } from './src/config/env.js';

const httpServer = createServer(app);

// Socket.io se adjunta al httpServer (compartir el mismo puerto que Express)
initSocket(httpServer);

const start = async () => {
  try {
    // Secuencia de arranque: DB -> Cache -> Servicios -> HTTP
    await connectDB();
    await connectRedis();

    // Paso 3.1: Cargar script Lua atomico en Redis
    await loadLuaScript();

    // Paso 3.5: Iniciar worker de persistencia asincrona
    startPersistenceWorker();

    // Scheduler: activa/cierra subastas programadas automaticamente
    startAuctionScheduler();

    httpServer.listen(env.port, () => {
      logger.info(`Servidor Auctio iniciado en puerto ${env.port} [${env.nodeEnv}]`);
      logger.info(`Health: http://localhost:${env.port}/api/health`);
    });
  } catch (error) {
    logger.error('Error fatal al iniciar el servidor:', error);
    process.exit(1);
  }
};

// Manejo de errores no capturados para evitar crashes silenciosos
process.on('unhandledRejection', (reason) => {
  logger.error('UnhandledRejection:', reason);
  process.exit(1);
});

process.on('uncaughtException', (error) => {
  logger.error('UncaughtException:', error);
  process.exit(1);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('SIGTERM recibido. Cerrando servidor...');
  httpServer.close(() => {
    logger.info('Servidor cerrado.');
    process.exit(0);
  });
});

start();
