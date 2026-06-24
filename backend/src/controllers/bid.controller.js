import * as bidService from '../services/bid.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';

// ─── POST /api/bids ───────────────────────────────────────────────────────────
/**
 * Paso 3.2: Endpoint principal de puja.
 * Ejecuta el script Lua atomico en Redis.
 * Body: { auctionId: string, amount: number }
 *
 * Responde inmediatamente con el resultado (ACCEPTED/REJECTED).
 * Los eventos WebSocket se emiten dentro de bid.service.js.
 */
export const placeBid = async (req, res, next) => {
  try {
    const { auctionId, amount } = req.body;

    if (!auctionId) throw new ApiError(400, 'El campo "auctionId" es requerido.');
    if (amount === undefined || amount === null) throw new ApiError(400, 'El campo "amount" es requerido.');

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      throw new ApiError(400, 'El monto de la puja debe ser un numero positivo.');
    }

    const result = await bidService.placeBid({
      auctionId,
      bidderId: req.user._id,
      amount: parsedAmount,
      ipAddress: req.ip || req.connection?.remoteAddress,
    });

    const statusCode = result.status === 'ACCEPTED' ? 200 : 422;
    const message = result.status === 'ACCEPTED'
      ? `Puja de $${result.amount} aceptada.`
      : `Puja rechazada: ${result.reason}`;

    return res.status(statusCode).json(new ApiResponse(statusCode, result, message));
  } catch (error) {
    next(error);
  }
};

// ─── GET /api/bids/current/:auctionId ────────────────────────────────────────
/**
 * Retorna el precio lider actual directamente desde Redis (~1ms).
 * Util para el frontend antes de conectarse via WebSocket.
 */
export const getCurrentBid = async (req, res, next) => {
  try {
    const { auctionId } = req.params;
    const current = await bidService.getCurrentBidFromRedis(auctionId);
    return res.status(200).json(new ApiResponse(200, current, 'Puja actual obtenida.'));
  } catch (error) {
    next(error);
  }
};

// ─── GET /api/bids/history/:auctionId ────────────────────────────────────────
/**
 * Historial paginado de pujas de una subasta desde MongoDB.
 */
export const getBidHistory = async (req, res, next) => {
  try {
    const { auctionId } = req.params;
    const result = await bidService.getBidHistory(auctionId, {
      page: Math.max(parseInt(req.query.page, 10) || 1, 1),
      limit: Math.min(parseInt(req.query.limit, 10) || 20, 100),
    });
    return res.status(200).json(new ApiResponse(200, result, 'Historial de pujas obtenido.'));
  } catch (error) {
    next(error);
  }
};

// ─── GET /api/bids/my ────────────────────────────────────────────────────────
/**
 * Historial de pujas del comprador autenticado con info de la subasta.
 */
export const getMyBids = async (req, res, next) => {
  try {
    const result = await bidService.getMyBids(req.user._id, {
      page: Math.max(parseInt(req.query.page, 10) || 1, 1),
      limit: Math.min(parseInt(req.query.limit, 10) || 20, 100),
    });
    return res.status(200).json(new ApiResponse(200, result, 'Tus pujas obtenidas.'));
  } catch (error) {
    next(error);
  }
};
