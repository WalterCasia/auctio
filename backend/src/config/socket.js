import { Server } from 'socket.io';
import { env } from './env.js';
import { logger } from '../utils/logger.js';
import { verifyToken } from '../services/auth.service.js';
import { User } from '../models/User.model.js';
import { userRoom, auctionRoom } from '../services/notification.service.js';

let io = null;

/**
 * Inicializa Socket.io en el httpServer.
 * Configura:
 *   1. CORS desde CLIENT_URL
 *   2. Middleware de autenticacion JWT (handshake)
 *   3. Rooms privadas por usuario y por subasta
 *   4. Eventos de conexion/desconexion
 */
export const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: env.clientUrl,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingTimeout: 60_000,
    pingInterval: 25_000,
    // Permitir hasta 100 conexiones por segundo (ajuste en produccion)
    connectionStateRecovery: {
      maxDisconnectionDuration: 2 * 60 * 1000,
      skipMiddlewares: true,
    },
  });

  // ─── Paso 3.3: Middleware de autenticacion JWT ────────────────────────────
  // El cliente envia: socket = io(url, { auth: { token: 'Bearer <jwt>' } })
  io.use(async (socket, next) => {
    try {
      const rawToken = socket.handshake.auth?.token || socket.handshake.headers?.authorization;

      if (!rawToken) {
        // Permitir conexion sin auth como usuario anonimo (solo puede observar)
        socket.data.user = null;
        return next();
      }

      const token = rawToken.startsWith('Bearer ') ? rawToken.slice(7) : rawToken;
      const decoded = verifyToken(token);

      const user = await User.findById(decoded.sub).select('_id name activeRole isActive').lean();

      if (!user || !user.isActive) {
        return next(new Error('AUTH_INVALID'));
      }

      socket.data.user = user;
      next();
    } catch (err) {
      if (err.name === 'TokenExpiredError') return next(new Error('AUTH_EXPIRED'));
      if (err.name === 'JsonWebTokenError') return next(new Error('AUTH_INVALID'));
      next(new Error('AUTH_ERROR'));
    }
  });

  // ─── Eventos de conexion ──────────────────────────────────────────────────
  io.on('connection', (socket) => {
    const user = socket.data.user;
    const userId = user?._id?.toString();

    if (userId) {
      // Cada usuario autenticado entra automaticamente a su sala privada
      // Esto permite emitir eventos personales (ej: bid:rejected) via userRoom(userId)
      socket.join(userRoom(userId));
      logger.debug(`[Socket] Usuario conectado: ${userId} | Socket: ${socket.id}`);
    } else {
      logger.debug(`[Socket] Observador anonimo conectado: ${socket.id}`);
    }

    // ─── Join auction room ─────────────────────────────────────────────────
    // El cliente emite: socket.emit('join:auction', { auctionId })
    socket.on('join:auction', ({ auctionId }) => {
      if (!auctionId) return;
      socket.join(auctionRoom(auctionId));
      logger.debug(`[Socket] ${userId || 'anon'} unido a sala auction:${auctionId}`);

      // Confirmar al cliente que esta en la sala
      socket.emit('joined:auction', { auctionId });
    });

    // ─── Leave auction room ────────────────────────────────────────────────
    socket.on('leave:auction', ({ auctionId }) => {
      if (!auctionId) return;
      socket.leave(auctionRoom(auctionId));
      logger.debug(`[Socket] ${userId || 'anon'} salio de sala auction:${auctionId}`);
    });

    // ─── Desconexion ───────────────────────────────────────────────────────
    socket.on('disconnect', (reason) => {
      logger.debug(`[Socket] Desconectado: ${socket.id} | Razon: ${reason}`);
    });

    socket.on('error', (err) => {
      logger.error(`[Socket] Error en socket ${socket.id}: ${err.message}`);
    });
  });

  logger.info('[Socket] Socket.io inicializado con autenticacion JWT.');
  return io;
};

/**
 * Retorna la instancia Socket.io singleton.
 * Lanza error si se llama antes de initSocket().
 */
export const getIO = () => {
  if (!io) throw new Error('[Socket] No inicializado. Llama a initSocket() primero.');
  return io;
};
