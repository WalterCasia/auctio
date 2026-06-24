import { getIO } from '../config/socket.js';
import { logger } from '../utils/logger.js';

// ─── Nombres de eventos (contrato con el frontend) ────────────────────────────
export const EVENTS = Object.freeze({
  BID_ACCEPTED:    'bid:accepted',
  BID_REJECTED:    'bid:rejected',
  AUCTION_STARTED: 'auction:started',
  AUCTION_ENDED:   'auction:ended',
  AUCTION_UPDATED: 'auction:updated',
});

// ─── Salas (rooms) ────────────────────────────────────────────────────────────

/** Sala de todos los observadores de una subasta especifica */
export const auctionRoom = (auctionId) => `auction:${auctionId}`;

/** Sala privada de un usuario (para eventos personales) */
export const userRoom = (userId) => `user:${userId}`;

/** Sala de un carril especifico en subastas live multi-carril */
export const laneRoom = (laneId) => `lane:${laneId}`;

// ─── Emitters ─────────────────────────────────────────────────────────────────

/**
 * Emite una puja aceptada a TODOS los clientes en la sala de la subasta.
 * Incluye el nuevo precio, el precio anterior y el timestamp.
 */
export const emitBidAccepted = (auctionId, payload) => {
  try {
    getIO()
      .to(auctionRoom(auctionId))
      .emit(EVENTS.BID_ACCEPTED, payload);
    logger.debug(`[Socket] bid:accepted emitido a sala auction:${auctionId}`);
  } catch (err) {
    logger.error('[Socket] Error emitiendo bid:accepted:', err.message);
  }
};

/**
 * Emite rechazo de puja SOLO al postor que la envio (sala privada).
 * No expone el rechazo a otros clientes.
 */
export const emitBidRejected = (bidderId, payload) => {
  try {
    getIO()
      .to(userRoom(bidderId))
      .emit(EVENTS.BID_REJECTED, payload);
    logger.debug(`[Socket] bid:rejected emitido a usuario: ${bidderId}`);
  } catch (err) {
    logger.error('[Socket] Error emitiendo bid:rejected:', err.message);
  }
};

/**
 * Emite que una subasta ha sido activada a todos los observadores.
 */
export const emitAuctionStarted = (auctionId, payload) => {
  try {
    getIO()
      .to(auctionRoom(auctionId))
      .emit(EVENTS.AUCTION_STARTED, payload);
  } catch (err) {
    logger.error('[Socket] Error emitiendo auction:started:', err.message);
  }
};

/**
 * Emite el cierre de una subasta con el ganador y precio final.
 */
export const emitAuctionEnded = (auctionId, payload) => {
  try {
    getIO()
      .to(auctionRoom(auctionId))
      .emit(EVENTS.AUCTION_ENDED, payload);
    logger.debug(`[Socket] auction:ended emitido a sala auction:${auctionId}`);
  } catch (err) {
    logger.error('[Socket] Error emitiendo auction:ended:', err.message);
  }
};

/**
 * Emite un update generico de estado de subasta.
 */
export const emitAuctionUpdated = (auctionId, payload) => {
  try {
    getIO()
      .to(auctionRoom(auctionId))
      .emit(EVENTS.AUCTION_UPDATED, payload);
  } catch (err) {
    logger.error('[Socket] Error emitiendo auction:updated:', err.message);
  }
};
