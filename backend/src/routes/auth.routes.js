import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import {
  googleAuth,
  googleCallback,
  getMe,
  switchRole,
  logout,
} from '../controllers/auth.controller.js';

const router = Router();

// ─── OAuth Flow ──────────────────────────────────────────────────────────────
// GET /api/auth/google → redirige a Google
router.get('/google', googleAuth);

// GET /api/auth/google/callback → Google llama aqui tras autenticar
router.get('/google/callback', ...googleCallback);

// ─── Endpoints protegidos ─────────────────────────────────────────────────────
// GET /api/auth/me
router.get('/me', authenticate, getMe);

// POST /api/auth/switch-role  body: { role: 'buyer' | 'seller' }
router.post('/switch-role', authenticate, switchRole);

// POST /api/auth/logout
router.post('/logout', authenticate, logout);

export { router as authRouter };
