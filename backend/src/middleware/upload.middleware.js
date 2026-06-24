import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const MAX_FILES_PER_REQUEST = 10;

/**
 * Multer configurado con memoria storage.
 * Los archivos quedan en buffer para ser procesados por storage.service antes de subir a S3.
 */
const multerInstance = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: MAX_FILES_PER_REQUEST,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      return cb(null, true);
    }
    cb(
      new ApiError(
        400,
        `Tipo de archivo no permitido: "${file.mimetype}". Acepta: JPEG, PNG, WebP, GIF.`
      ),
      false
    );
  },
});

/**
 * Middleware para subida de multiples imagenes.
 * Campo del form-data: "images" (hasta MAX_FILES_PER_REQUEST archivos).
 *
 * Convierte el callback de multer a una Promise y normaliza sus errores
 * al formato ApiError para que el error.middleware los capture correctamente.
 *
 * @example
 * router.post('/:id/images', ...sellerGuard, handleImageUpload, uploadAuctionImages);
 */
export const handleImageUpload = (req, res, next) => {
  const upload = multerInstance.array('images', MAX_FILES_PER_REQUEST);

  upload(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      switch (err.code) {
        case 'LIMIT_FILE_SIZE':
          return next(new ApiError(400, `Archivo demasiado grande. Limite: ${MAX_FILE_SIZE / 1024 / 1024}MB por imagen.`));
        case 'LIMIT_FILE_COUNT':
          return next(new ApiError(400, `Maximo ${MAX_FILES_PER_REQUEST} imagenes por solicitud.`));
        case 'LIMIT_UNEXPECTED_FILE':
          return next(new ApiError(400, 'Campo de archivo inesperado. Usa el campo "images".'));
        default:
          return next(new ApiError(400, `Error de subida: ${err.message}`));
      }
    }

    next(err); // ApiError u otro error ya tipado
  });
};

/**
 * Middleware para subida de un solo archivo (ej: documentos KYC).
 * Campo del form-data: "file"
 */
export const handleSingleUpload = (fieldName = 'file') => (req, res, next) => {
  const upload = multerInstance.single(fieldName);

  upload(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      return next(new ApiError(400, `Error de subida: ${err.message}`));
    }

    next(err);
  });
};
