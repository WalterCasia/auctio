import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'crypto';
import path from 'path';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';

// ─── Cliente S3 (compatible con DigitalOcean Spaces y AWS S3) ─────────────────
const s3 = new S3Client({
  region: env.storage.region,
  endpoint: env.storage.endpoint,   // Solo necesario para DO Spaces
  credentials: {
    accessKeyId: env.storage.accessKey,
    secretAccessKey: env.storage.secretKey,
  },
  // DO Spaces requiere path-style para endpoints custom
  forcePathStyle: false,
});

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

// Mapa de mime type a extension
const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

// ─── Upload ───────────────────────────────────────────────────────────────────

/**
 * Sube un archivo al bucket S3/DO Spaces.
 * Genera un nombre unico (UUID) para evitar colisiones.
 *
 * @param {Express.Multer.File} file   - Archivo en memoria de multer
 * @param {string}              folder - Subcarpeta destino (ej: 'auctions/vehicles')
 * @returns {Promise<string>} URL publica del archivo subido
 */
export const uploadFile = async (file, folder = 'auctions') => {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    throw new ApiError(
      400,
      `Tipo de archivo no permitido: ${file.mimetype}. Formatos aceptados: JPEG, PNG, WebP, GIF.`
    );
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new ApiError(400, `Archivo "${file.originalname}" excede el limite de 10MB.`);
  }

  const ext = MIME_TO_EXT[file.mimetype] || path.extname(file.originalname).toLowerCase();
  const key = `${folder}/${randomUUID()}${ext}`;

  const command = new PutObjectCommand({
    Bucket: env.storage.bucket,
    Key: key,
    Body: file.buffer,
    ContentType: file.mimetype,
    ACL: 'public-read',          // Acceso publico de lectura
    CacheControl: 'max-age=31536000', // Cache 1 año (archivos inmutables por UUID)
  });

  await s3.send(command);

  // Construir la URL publica
  const publicUrl = env.storage.endpoint
    ? `${env.storage.endpoint}/${env.storage.bucket}/${key}` // DO Spaces
    : `https://${env.storage.bucket}.s3.${env.storage.region}.amazonaws.com/${key}`; // AWS S3

  logger.info(`[Storage] Archivo subido: ${key}`);
  return publicUrl;
};

// ─── Upload multiple ─────────────────────────────────────────────────────────

/**
 * Sube multiples archivos en paralelo.
 * Falla atomicamente si alguno falla.
 *
 * @param {Express.Multer.File[]} files
 * @param {string}                folder
 * @returns {Promise<string[]>} Array de URLs publicas
 */
export const uploadMultipleFiles = async (files, folder = 'auctions') => {
  const uploadPromises = files.map((file) => uploadFile(file, folder));
  return Promise.all(uploadPromises);
};

// ─── Delete ───────────────────────────────────────────────────────────────────

/**
 * Elimina un archivo del bucket dado su URL publica.
 * Extrae el key automaticamente de la URL.
 *
 * @param {string} publicUrl - URL completa del archivo
 */
export const deleteFile = async (publicUrl) => {
  try {
    // Extraer el key de la URL (todo despues del bucket/)
    const bucketPrefix = env.storage.endpoint
      ? `${env.storage.endpoint}/${env.storage.bucket}/`
      : `https://${env.storage.bucket}.s3.${env.storage.region}.amazonaws.com/`;

    const key = publicUrl.replace(bucketPrefix, '');

    if (!key || key === publicUrl) {
      logger.warn(`[Storage] No se pudo extraer el key de la URL: ${publicUrl}`);
      return;
    }

    const command = new DeleteObjectCommand({
      Bucket: env.storage.bucket,
      Key: key,
    });

    await s3.send(command);
    logger.info(`[Storage] Archivo eliminado: ${key}`);
  } catch (error) {
    // Log pero no lanzar: una imagen huerfana no debe bloquear la operacion del negocio
    logger.error(`[Storage] Error eliminando archivo: ${error.message}`);
  }
};

// ─── Presigned URL (para uploads directos desde el frontend) ──────────────────

/**
 * Genera una URL pre-firmada para que el frontend suba directamente al bucket
 * sin pasar el archivo por el backend.
 * Util para archivos grandes o para reducir la carga del servidor.
 *
 * @param {string} folder   - Subcarpeta destino
 * @param {string} mimeType - MIME type del archivo a subir
 * @param {number} expiresIn - Segundos de validez (default: 300 = 5 min)
 * @returns {Promise<{ uploadUrl: string, publicUrl: string, key: string }>}
 */
export const generatePresignedUploadUrl = async (folder = 'auctions', mimeType, expiresIn = 300) => {
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new ApiError(400, `MIME type no permitido: ${mimeType}.`);
  }

  const ext = MIME_TO_EXT[mimeType];
  const key = `${folder}/${randomUUID()}${ext}`;

  const command = new PutObjectCommand({
    Bucket: env.storage.bucket,
    Key: key,
    ContentType: mimeType,
    ACL: 'public-read',
  });

  const uploadUrl = await getSignedUrl(s3, command, { expiresIn });

  const publicUrl = env.storage.endpoint
    ? `${env.storage.endpoint}/${env.storage.bucket}/${key}`
    : `https://${env.storage.bucket}.s3.${env.storage.region}.amazonaws.com/${key}`;

  return { uploadUrl, publicUrl, key };
};
