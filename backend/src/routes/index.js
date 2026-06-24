import { Router } from 'express';
import { authRouter } from './auth.routes.js';
import { auctionRouter } from './auction.routes.js';
import { bidRouter } from './bid.routes.js';
import { userRouter } from './user.routes.js';

const router = Router();

// Health check sin autenticacion
router.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Montar sub-routers
router.use('/auth',     authRouter);
router.use('/auctions', auctionRouter);
router.use('/bids',     bidRouter);
router.use('/users',    userRouter);

// Proximas fases:
// router.use('/escrow', escrowRouter);

export { router };
