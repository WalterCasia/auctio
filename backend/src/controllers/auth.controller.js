import passport from '../config/passport.js';
import { generateToken } from '../services/auth.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

// ─── Google OAuth ─────────────────────────────────────────────────────────────

/**
 * Inicia el flujo OAuth con Google.
 * Passport redirige al usuario a accounts.google.com.
 */
export const googleAuth = passport.authenticate('google', {
  session: false,
  scope: ['profile', 'email'],
});

/**
 * Callback que Google llama tras la autenticacion.
 * Genera el JWT y redirige al frontend con el token en el query param.
 */
export const googleCallback = [
  passport.authenticate('google', { session: false, failureRedirect: `${env.clientUrl}/login?error=oauth_failed` }),
  (req, res) => {
    const token = generateToken(req.user._id, req.user.activeRole);
    // El frontend lee el token del query param y lo almacena en localStorage / cookie.
    res.redirect(`${env.clientUrl}/auth/callback?token=${token}`);
  },
];

// ─── Endpoints protegidos por JWT ─────────────────────────────────────────────

/**
 * GET /api/auth/me
 * Retorna el perfil del usuario autenticado sin campos sensibles.
 */
export const getMe = (req, res) => {
  return res.status(200).json(new ApiResponse(200, req.user.toSafeObject(), 'Perfil obtenido.'));
};

/**
 * POST /api/auth/switch-role
 * Body: { role: 'buyer' | 'seller' }
 * Cambia el rol activo y emite un nuevo JWT con el rol actualizado.
 */
export const switchRole = async (req, res, next) => {
  try {
    const { role } = req.body;

    if (!role) {
      throw new ApiError(400, 'El campo "role" es requerido.');
    }

    if (!req.user.hasRole(role)) {
      throw new ApiError(403, `Tu cuenta no tiene el rol "${role}" habilitado. Completa el proceso KYC para activarlo.`);
    }

    req.user.activeRole = role;
    await req.user.save();

    const newToken = generateToken(req.user._id, role);

    return res.status(200).json(
      new ApiResponse(200, { token: newToken, activeRole: role }, 'Rol cambiado exitosamente.')
    );
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/logout
 * Con JWT stateless no hay sesion que destruir en el servidor.
 * El cliente debe eliminar el token localmente.
 */
export const logout = (req, res) => {
  return res.status(200).json(new ApiResponse(200, null, 'Sesion cerrada. Elimina el token del cliente.'));
};
