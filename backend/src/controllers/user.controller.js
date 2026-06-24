import { User } from '../models/User.model.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';

// ─── GET /api/users/me ───────────────────────────────────────────────────────
/**
 * Retorna el perfil completo del usuario autenticado, incluyendo su saldo deudor.
 */
export const getMyProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('-googleId -roles'); // Excluir data sensible

    if (!user) {
      throw new ApiError(404, 'Usuario no encontrado.');
    }

    return res.status(200).json(new ApiResponse(200, user, 'Perfil obtenido exitosamente.'));
  } catch (error) {
    next(error);
  }
};
