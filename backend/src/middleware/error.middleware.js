import { logger } from '../utils/logger.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

/**
 * Handler de errores global de Express.
 * Debe registrarse como el ULTIMO middleware en app.js.
 */
export const errorHandler = (err, req, res, next) => {
  logger.error({
    message: err.message,
    stack: err.stack,
    method: req.method,
    url: req.originalUrl,
    statusCode: err.statusCode || 500,
  });

  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      success: false,
      statusCode: err.statusCode,
      message: err.message,
      ...(err.errors.length > 0 && { errors: err.errors }),
    });
  }

  // Error inesperado: en prod no se expone el stack
  return res.status(500).json({
    success: false,
    statusCode: 500,
    message: 'Error interno del servidor.',
    ...(env.isProd ? {} : { stack: err.stack }),
  });
};

/**
 * Catch-all para rutas no existentes (404).
 * Debe registrarse antes de errorHandler.
 */
export const notFound = (req, res) => {
  res.status(404).json({
    success: false,
    statusCode: 404,
    message: `Ruta no encontrada: ${req.method} ${req.originalUrl}`,
  });
};
