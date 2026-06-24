import { Auction } from '../models/Auction.model.js';
import { User } from '../models/User.model.js';
import {
  activateAuctionInRedis,
  deactivateAuctionInRedis,
} from './bid.service.js';
import {
  emitAuctionStarted,
  emitAuctionEnded,
} from './notification.service.js';
import { logger } from '../utils/logger.js';

const SCHEDULER_INTERVAL_MS = 30_000; // Cada 30 segundos

/**
 * Activa subastas programadas cuya scheduledStartTime ya paso.
 * Transiciona: upcoming -> active
 * Configura las claves Redis para el motor de pujas.
 */
const activateDueAuctions = async () => {
  const now = new Date();

  const dueAuctions = await Auction.find({
    status: 'upcoming',
    auctionType: 'scheduled',
    scheduledStartTime: { $lte: now },
  }).select('_id startingPrice scheduledEndTime');

  if (dueAuctions.length === 0) return;

  for (const auction of dueAuctions) {
    try {
      const durationSeconds = Math.max(
        Math.floor((new Date(auction.scheduledEndTime) - now) / 1000),
        60 // minimo 60 segundos para evitar TTL negativo
      );

      // Activar en Redis primero (fast path disponible antes de MongoDB)
      await activateAuctionInRedis(
        auction._id.toString(),
        auction.startingPrice,
        durationSeconds
      );

      // Actualizar estado en MongoDB
      await Auction.findByIdAndUpdate(auction._id, {
        status: 'active',
        actualStartTime: now,
      });

      // Notificar a los clientes conectados
      emitAuctionStarted(auction._id.toString(), {
        auctionId: auction._id.toString(),
        startingPrice: auction.startingPrice,
        endTime: auction.scheduledEndTime,
      });

      logger.info(`[Scheduler] Subasta activada: ${auction._id}`);
    } catch (err) {
      logger.error(`[Scheduler] Error activando subasta ${auction._id}: ${err.message}`);
    }
  }
};

/**
 * Cierra subastas activas cuya scheduledEndTime ya paso.
 * Transiciona: active -> ended
 * Elimina la clave :active de Redis para rechazar nuevas pujas.
 */
const endExpiredAuctions = async () => {
  const now = new Date();

  const expiredAuctions = await Auction.find({
    status: 'active',
    scheduledEndTime: { $lte: now },
  }).select('_id currentPrice currentWinnerId reservePrice');

  if (expiredAuctions.length === 0) return;

  for (const auction of expiredAuctions) {
    try {
      // Desactivar en Redis primero (deja de aceptar pujas inmediatamente)
      await deactivateAuctionInRedis(auction._id.toString());

      // Determinar si el precio de reserva fue alcanzado
      const reserveMet =
        !auction.reservePrice ||
        (auction.currentPrice && auction.currentPrice >= auction.reservePrice);

      const finalStatus = reserveMet ? 'sold' : 'ended';

      await Auction.findByIdAndUpdate(auction._id, {
        status: finalStatus,
        actualEndTime: now,
        // Si no se alcanzo el precio de reserva, no hay ganador
        ...(!reserveMet && { currentWinnerId: null }),
      });

      // Paso 5.3 y 5.4: Actualizar saldo deudor si hay un ganador
      if (reserveMet && auction.currentWinnerId) {
        await User.findByIdAndUpdate(auction.currentWinnerId, {
          $inc: { balanceDue: auction.currentPrice }
        });
      }

      emitAuctionEnded(auction._id.toString(), {
        auctionId: auction._id.toString(),
        finalPrice: auction.currentPrice,
        winnerId: reserveMet ? auction.currentWinnerId?.toString() : null,
        reserveMet,
        status: finalStatus
      });

      logger.info(`[Scheduler] Subasta finalizada: ${auction._id} | Estado: ${finalStatus} | Precio: ${auction.currentPrice}`);
    } catch (err) {
      logger.error(`[Scheduler] Error cerrando subasta ${auction._id}: ${err.message}`);
    }
  }
};

/**
 * Inicia el scheduler de subastas.
 * Ejecuta dos tareas cada SCHEDULER_INTERVAL_MS:
 *   1. Activar subastas programadas que deban iniciar
 *   2. Cerrar subastas activas que hayan expirado
 *
 * Llamar en server.js tras conectar MongoDB y Redis.
 */
export const startAuctionScheduler = () => {
  const run = async () => {
    await Promise.allSettled([
      activateDueAuctions(),
      endExpiredAuctions(),
    ]);
  };

  // Ejecutar inmediatamente al iniciar para recuperar estado tras restart
  run();

  setInterval(run, SCHEDULER_INTERVAL_MS);
  logger.info(`[Scheduler] Iniciado. Intervalo: ${SCHEDULER_INTERVAL_MS / 1000}s`);
};
