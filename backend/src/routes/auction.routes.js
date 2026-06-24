import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRole, requireKYC } from '../middleware/role.middleware.js';
import { handleImageUpload } from '../middleware/upload.middleware.js';
import * as auctionController from '../controllers/auction.controller.js';

const router = Router();

// Guard reutilizable para rutas de Subastador
const sellerGuard = [authenticate, requireRole('seller'), requireKYC];

// ─── Rutas publicas ───────────────────────────────────────────────────────────

// GET /api/auctions?search=toyota&category=vehicle&minPrice=5000&maxPrice=20000&sortBy=price_asc
router.get('/', auctionController.getAuctions);

// IMPORTANTE: rutas especificas ANTES de /:id para evitar conflictos de matching
// GET /api/auctions/my/listings?status=draft&page=1
router.get('/my/listings', ...sellerGuard, auctionController.getMyAuctions);

// GET /api/auctions/:id
router.get('/:id', auctionController.getAuction);

// ─── Rutas protegidas - CRUD de subastas (Paso 2.2) ──────────────────────────

// POST /api/auctions
router.post('/', ...sellerGuard, auctionController.createAuction);

// PATCH /api/auctions/:id
router.patch('/:id', ...sellerGuard, auctionController.updateAuction);

// POST /api/auctions/:id/publish
router.post('/:id/publish', ...sellerGuard, auctionController.publishAuction);

// DELETE /api/auctions/:id  (soft-delete: status -> 'cancelled')
router.delete('/:id', ...sellerGuard, auctionController.cancelAuction);

// ─── Gestion de imagenes (Paso 2.4) ──────────────────────────────────────────

// POST /api/auctions/:id/images
// Content-Type: multipart/form-data | campo: "images" (hasta 10 archivos)
router.post(
  '/:id/images',
  ...sellerGuard,
  handleImageUpload,          // multer: valida y carga en buffer
  auctionController.uploadAuctionImages // sube a S3 y guarda URLs en MongoDB
);

// DELETE /api/auctions/:id/images
// Body: { imageUrl: "https://..." }
router.delete('/:id/images', ...sellerGuard, auctionController.deleteAuctionImage);

// POST /api/auctions/presigned-url
// Genera URL pre-firmada para upload directo desde el frontend
// Body: { mimeType: "image/jpeg", folder?: "auctions/vehicle" }
router.post('/presigned-url', ...sellerGuard, auctionController.getPresignedUrl);

export { router as auctionRouter };
