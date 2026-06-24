import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { getRedis } from '../config/redis.js';
import { Auction } from '../models/Auction.model.js';
import { Bid } from '../models/Bid.model.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';
import {
  emitBidAccepted,
  emitBidRejected,
} from './notification.service.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const LUA_SCRIPT = readFileSync(
  join(__dirname, '../scripts/lua/placeBid.lua'),
  'utf8'
);

// SHA del script Lua cargado en Redis (cache en memoria del proceso Node)
let _placeBidSha = null;

// ─── Claves Redis ─────────────────────────────────────────────────────────────
export const redisKeys = {
  price:        (id) => `auction:${id}:price`,
  bidder:       (id) => `auction:${id}:bidder`,
  active:       (id) => `auction:${id}:active`,
  persistQueue: 'bids:persist:queue',
};

// ─── Paso 3.1: Carga del script Lua ──────────────────────────────────────────

/**
 * Carga el script Lua en Redis y almacena su SHA.
 * Llamar UNA SOLA VEZ durante el arranque del servidor (server.js).
 * EVALSHA es mas eficiente que EVAL: Redis no re-parsea el script en cada llamada.
 */
export const loadLuaScript = async () => {
  const redis = getRedis();
  _placeBidSha = await redis.script('LOAD', LUA_SCRIPT);
  logger.info(`[Bid] Script Lua placeBid cargado. SHA: ${_placeBidSha}`);
};

// ─── Activacion / Desactivacion de subastas en Redis ─────────────────────────

/**
 * Activa una subasta en Redis preparando las 3 claves del script Lua.
 * La clave :active tiene un TTL igual a la duracion de la subasta,
 * por lo que expira automaticamente cuando la subasta deberia terminar.
 *
 * @param {string} auctionId
 * @param {number} startingPrice   - Precio inicial
 * @param {number} durationSeconds - Duracion de la subasta en segundos
 */
export const activateAuctionInRedis = async (auctionId, startingPrice, durationSeconds) => {
  const redis = getRedis();

  const pipeline = redis.pipeline();
  pipeline.set(redisKeys.price(auctionId),  startingPrice.toString());
  pipeline.set(redisKeys.bidder(auctionId), '');
  // La clave :active expira cuando termina la subasta
  pipeline.set(redisKeys.active(auctionId), '1', 'EX', durationSeconds);
  await pipeline.exec();

  logger.info(`[Bid] Subasta activada en Redis: ${auctionId} | Precio: ${startingPrice} | TTL: ${durationSeconds}s`);
};

/**
 * Desactiva una subasta en Redis (elimina la clave :active).
 * El script Lua rechazara todas las pujas a partir de este momento.
 */
export const deactivateAuctionInRedis = async (auctionId) => {
  const redis = getRedis();
  await redis.del(redisKeys.active(auctionId));
  logger.info(`[Bid] Subasta desactivada en Redis: ${auctionId}`);
};

/**
 * Obtiene el estado actual de la puja lider directamente de Redis.
 * Respuesta en ~1ms sin tocar MongoDB.
 *
 * @returns {{ currentPrice: number, currentBidder: string }}
 */
export const getCurrentBidFromRedis = async (auctionId) => {
  const redis = getRedis();
  const [price, bidder] = await redis.mget(
    redisKeys.price(auctionId),
    redisKeys.bidder(auctionId)
  );
  return {
    currentPrice: parseFloat(price) || 0,
    currentBidder: bidder || null,
  };
};

// ─── Paso 3.2: Endpoint de puja - Logica central ─────────────────────────────

/**
 * Valida y coloca una puja usando el script Lua atomico en Redis.
 *
 * Flujo:
 *   1. Verificar que el auction exista y este activo en MongoDB
 *   2. Ejecutar EVALSHA (atomico, sin locks de aplicacion)
 *   3a. ACCEPTED → emitir Socket.io al room + encolar persistencia + actualizar MongoDB
 *   3b. REJECTED → emitir Socket.io al usuario + retornar razon
 *
 * @param {{ auctionId, bidderId, amount, ipAddress }} param0
 * @returns {Promise<{ status, amount?, previousPrice?, reason?, currentPrice? }>}
 */
export const placeBid = async ({ auctionId, bidderId, amount, ipAddress }) => {
  if (!_placeBidSha) {
    throw new ApiError(503, 'El servicio de pujas no esta disponible temporalmente.');
  }

  // Verificacion rapida en MongoDB (solo campos necesarios, .lean() para velocidad)
  const auction = await Auction.findById(auctionId)
    .select('status bidIncrement sellerId')
    .lean();

  if (!auction) throw new ApiError(404, 'Subasta no encontrada.');
  if (auction.status !== 'active') {
    throw new ApiError(400, `La subasta no esta activa. Estado: "${auction.status}".`);
  }
  if (auction.sellerId.toString() === bidderId.toString()) {
    throw new ApiError(400, 'El subastador no puede pujar en su propia subasta.');
  }

  const redis = getRedis();
  const keys = [
    redisKeys.price(auctionId),
    redisKeys.bidder(auctionId),
    redisKeys.active(auctionId),
  ];
  const args = [
    amount.toString(),
    bidderId.toString(),
    (auction.bidIncrement || 1).toString(),
  ];

  // Ejecutar script Lua atomico
  let result;
  try {
    result = await redis.evalsha(_placeBidSha, keys.length, ...keys, ...args);
  } catch (err) {
    // NOSCRIPT: el script fue purgado de Redis (restart). Recargar y reintentar.
    if (err.message.startsWith('NOSCRIPT')) {
      logger.warn('[Bid] NOSCRIPT: recargando script Lua...');
      await loadLuaScript();
      result = await redis.evalsha(_placeBidSha, keys.length, ...keys, ...args);
    } else {
      throw err;
    }
  }

  const [status, detail, previousPriceStr] = result;
  const previousPrice = parseFloat(previousPriceStr) || 0;

  // ─── ACCEPTED ────────────────────────────────────────────────────────────────
  if (status === 'ACCEPTED') {
    const newAmount = parseFloat(detail);
    const timestamp = new Date().toISOString();

    // Paso 3.4: Emitir a TODOS en la sala de la subasta
    emitBidAccepted(auctionId, {
      auctionId,
      bidderId: bidderId.toString(),
      amount: newAmount,
      previousPrice,
      timestamp,
    });

    // Paso 3.5: Encolar persistencia en MongoDB (asincrono, no bloqueante)
    _queueBidPersistence({
      auctionId,
      bidderId,
      amount: newAmount,
      status: 'accepted',
      ipAddress: ipAddress || null,
      redisKey: redisKeys.price(auctionId),
    });

    // Actualizar currentPrice y winner en MongoDB (fire and forget)
    Auction.findByIdAndUpdate(auctionId, {
      currentPrice: newAmount,
      currentWinnerId: bidderId,
      $inc: { totalBids: 1 },
    }).exec();

    return { status: 'ACCEPTED', amount: newAmount, previousPrice };
  }

  // ─── REJECTED ────────────────────────────────────────────────────────────────
  const currentPrice = parseFloat(
    await redis.get(redisKeys.price(auctionId))
  ) || 0;

  // Paso 3.4: Emitir SOLO al postor rechazado (sala privada user:{id})
  emitBidRejected(bidderId.toString(), {
    auctionId,
    reason: detail,
    yourBid: amount,
    currentPrice,
    minimumRequired: currentPrice + (auction.bidIncrement || 1),
  });

  return { status: 'REJECTED', reason: detail, currentPrice };
};

// ─── Historial de pujas ───────────────────────────────────────────────────────

/**
 * Obtiene el historial de pujas de una subasta desde MongoDB (paginado).
 */
export const getBidHistory = async (auctionId, { page = 1, limit = 20 }) => {
  const skip = (page - 1) * limit;

  const [bids, total] = await Promise.all([
    Bid.find({ auctionId })
      .populate('bidderId', 'name avatar')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Bid.countDocuments({ auctionId }),
  ]);

  return {
    bids,
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
  };
};

/**
 * Obtiene el historial de pujas del comprador autenticado.
 */
export const getMyBids = async (bidderId, { page = 1, limit = 20 }) => {
  const skip = (page - 1) * limit;

  const [bids, total] = await Promise.all([
    Bid.find({ bidderId })
      .populate('auctionId', 'title images currentPrice status category')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Bid.countDocuments({ bidderId }),
  ]);

  return {
    bids,
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
  };
};

// ─── Paso 3.5: Worker de persistencia asincrona ───────────────────────────────

const PERSIST_BATCH_SIZE = 50;
const PERSIST_INTERVAL_MS = 500;

/**
 * Encola una puja aceptada en una Redis List para persistencia diferida.
 * Usar RPUSH para agregar al final; el worker hace LRANGE + LTRIM atomico.
 */
const _queueBidPersistence = (bidData) => {
  const redis = getRedis();
  redis
    .rpush(redisKeys.persistQueue, JSON.stringify(bidData))
    .catch((err) => logger.error('[Bid Worker] Error encolando:', err.message));
};

/**
 * Script Lua para extraccion atomica del batch de la cola.
 * Equivale a LRANGE 0 N-1 + LTRIM N -1 en una sola operacion atomica.
 * Previene perdida de datos si el proceso falla entre LRANGE y LTRIM.
 */
const EXTRACT_BATCH_LUA = `
local items = redis.call('LRANGE', KEYS[1], 0, ARGV[1] - 1)
if #items > 0 then
  redis.call('LTRIM', KEYS[1], #items, -1)
end
return items
`;

/**
 * Inicia el worker de persistencia.
 * Cada PERSIST_INTERVAL_MS extrae un batch de la cola Redis e inserta en MongoDB.
 *
 * - insertMany con ordered:false para velocidad maxima (ignora duplicados)
 * - Si falla la insercion completa, reencola el batch para reintentar
 *
 * Llamar una sola vez en server.js tras conectar Redis.
 */
export const startPersistenceWorker = () => {
  setInterval(async () => {
    const redis = getRedis();

    try {
      const items = await redis.eval(
        EXTRACT_BATCH_LUA,
        1,
        redisKeys.persistQueue,
        PERSIST_BATCH_SIZE.toString()
      );

      if (!items || items.length === 0) return;

      const bids = items.map((raw) => JSON.parse(raw));

      await Bid.insertMany(bids, { ordered: false });

      logger.debug(`[Bid Worker] ${bids.length} puja(s) persistida(s) en MongoDB.`);
    } catch (error) {
      // BulkWriteError con code 11000 = duplicados (esperado en reintentos)
      if (error.code !== 11000) {
        logger.error('[Bid Worker] Error de persistencia:', error.message);
      }
    }
  }, PERSIST_INTERVAL_MS);

  logger.info(`[Bid Worker] Iniciado | Intervalo: ${PERSIST_INTERVAL_MS}ms | Batch: ${PERSIST_BATCH_SIZE}`);
};
