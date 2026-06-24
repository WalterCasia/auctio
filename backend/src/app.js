import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import './config/passport.js'; // Registra la estrategia Google en Passport
import { router } from './routes/index.js';
import { errorHandler, notFound } from './middleware/error.middleware.js';
import { env } from './config/env.js';

const app = express();

// ─── Seguridad ────────────────────────────────────────────────────────────────
app.use(helmet());
app.use(
  cors({
    origin: env.clientUrl,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  })
);

// ─── Parsers ──────────────────────────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ─── Rutas ────────────────────────────────────────────────────────────────────
app.use('/api', router);

// ─── Manejo de errores (siempre al final) ────────────────────────────────────
app.use(notFound);
app.use(errorHandler);

export { app };
