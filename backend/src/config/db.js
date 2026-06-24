import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

export const connectDB = async () => {
  try {
    const conn = await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    logger.info(`MongoDB conectado: ${conn.connection.host}`);
  } catch (error) {
    logger.error('Error conectando a MongoDB:', error.message);
    throw error;
  }
};

mongoose.connection.on('disconnected', () => {
  logger.warn('MongoDB desconectado. Intentando reconectar...');
});

mongoose.connection.on('reconnected', () => {
  logger.info('MongoDB reconectado.');
});
