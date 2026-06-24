import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';
import * as bidController from '../controllers/bid.controller.js';

const router = Router();

// ─── Rutas publicas (sin auth) ────────────────────────────────────────────────

// GET /api/bids/current/:auctionId   → Precio lider actual desde Redis
router.get('/current/:auctionId', bidController.getCurrentBid);

// GET /api/bids/history/:auctionId   → Historial paginado desde MongoDB
router.get('/history/:auctionId', bidController.getBidHistory);

// ─── Rutas protegidas ─────────────────────────────────────────────────────────

// POST /api/bids                     → Colocar puja (requiere auth + rol buyer)
// Body: { auctionId: string, amount: number }
router.post(
  '/',
  authenticate,
  requireRole('buyer'),
  bidController.placeBid
);

// GET /api/bids/my                   → Mis pujas (requiere auth)
router.get(
  '/my',
  authenticate,
  bidController.getMyBids
);

export { router as bidRouter };
