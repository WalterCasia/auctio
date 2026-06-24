import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import * as userController from '../controllers/user.controller.js';

const router = Router();

// ─── Rutas protegidas ─────────────────────────────────────────────────────────

// GET /api/users/me → Perfil y saldo deudor
router.get('/me', authenticate, userController.getMyProfile);

export { router as userRouter };
