import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.model.js';
import { logger } from '../utils/logger.js';

/**
 * Busca al usuario por googleId. Si no existe, lo crea (flujo registro implicito).
 * Siempre actualiza lastLogin y avatar en cada login.
 *
 * @param {{ googleId: string, email: string, name: string, avatar: string }} profile
 * @returns {Promise<User>}
 */
export const findOrCreateUser = async ({ googleId, email, name, avatar }) => {
  let user = await User.findOne({ googleId });

  if (!user) {
    user = await User.create({
      googleId,
      email,
      name,
      avatar,
      lastLogin: new Date(),
    });
    logger.info(`[Auth] Nuevo usuario registrado: ${email}`);
  } else {
    user.lastLogin = new Date();
    if (avatar) user.avatar = avatar;
    await user.save();
    logger.info(`[Auth] Login exitoso: ${email}`);
  }

  return user;
};

/**
 * Genera un JWT firmado con el userId y el rol activo.
 *
 * @param {string} userId
 * @param {string} activeRole - 'buyer' | 'seller'
 * @returns {string} token JWT
 */
export const generateToken = (userId, activeRole) => {
  return jwt.sign(
    {
      sub: userId.toString(),
      role: activeRole,
    },
    env.jwt.secret,
    { expiresIn: env.jwt.expiresIn }
  );
};

/**
 * Verifica y decodifica un JWT.
 * Lanza JsonWebTokenError o TokenExpiredError si es invalido.
 *
 * @param {string} token
 * @returns {{ sub: string, role: string, iat: number, exp: number }}
 */
export const verifyToken = (token) => {
  return jwt.verify(token, env.jwt.secret);
};
