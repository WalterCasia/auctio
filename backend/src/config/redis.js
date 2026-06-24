import Redis from 'ioredis';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

let redisClient = null;

export const connectRedis = async () => {
  redisClient = new Redis(env.redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    lazyConnect: true,
  });

  redisClient.on('connect', () => logger.info('Redis: conectando...'));
  redisClient.on('ready', () => logger.info('Redis: listo.'));
  redisClient.on('error', (err) => logger.error('Redis error:', err.message));
  redisClient.on('close', () => logger.warn('Redis: conexion cerrada.'));

  await redisClient.connect();
  return redisClient;
};

/**
 * Retorna el cliente Redis singleton ya inicializado.
 * Lanza error si se llama antes de connectRedis().
 */
export const getRedis = () => {
  if (!redisClient) {
    throw new Error('Redis no inicializado. Llama a connectRedis() primero.');
  }
  return redisClient;
};
