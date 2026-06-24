import { ApiError } from '../utils/ApiError.js';

/**
 * Guard de rol.
 * Verifica que el usuario tenga el rol activo requerido.
 * Usar siempre despues del middleware authenticate.
 *
 * @param {...string} roles - Roles permitidos: 'buyer', 'seller'
 *
 * @example
 * router.post('/auctions', authenticate, requireRole('seller'), createAuction);
 */
export const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'No autenticado.'));
    }

    if (!roles.includes(req.user.activeRole)) {
      return next(
        new ApiError(
          403,
          `Acceso denegado. Se requiere uno de los siguientes roles: ${roles.join(', ')}. Tu rol activo es: ${req.user.activeRole}.`
        )
      );
    }

    next();
  };
};

/**
 * Guard de KYC.
 * Verifica que el usuario haya completado y aprobado el KYC.
 * Util para rutas de Subastador que requieren identidad verificada.
 */
export const requireKYC = (req, res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'No autenticado.'));
  }

  if (req.user.kyc.status !== 'approved') {
    return next(
      new ApiError(403, `Se requiere KYC aprobado. Estado actual: ${req.user.kyc.status}.`)
    );
  }

  next();
};
