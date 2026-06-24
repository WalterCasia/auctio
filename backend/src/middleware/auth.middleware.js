import { verifyToken } from '../services/auth.service.js';
import { User } from '../models/User.model.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Middleware de autenticacion JWT.
 * Lee el token del header Authorization: Bearer <token>
 * Adjunta el documento User completo a req.user.
 */
export const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      throw new ApiError(401, 'Token de autenticacion no proporcionado.');
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);

    const user = await User.findById(decoded.sub);

    if (!user) {
      throw new ApiError(401, 'Usuario no encontrado.');
    }

    if (!user.isActive) {
      throw new ApiError(403, 'Cuenta desactivada. Contacta al soporte.');
    }

    req.user = user;
    req.tokenPayload = decoded;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return next(new ApiError(401, 'Token invalido.'));
    }
    if (error.name === 'TokenExpiredError') {
      return next(new ApiError(401, 'Token expirado. Inicia sesion nuevamente.'));
    }
    next(error);
  }
};
