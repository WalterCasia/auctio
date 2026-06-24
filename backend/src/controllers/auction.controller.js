import * as auctionService from '../services/auction.service.js';
import { generatePresignedUploadUrl } from '../services/storage.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';

// ─── POST /api/auctions ───────────────────────────────────────────────────────
export const createAuction = async (req, res, next) => {
  try {
    const auction = await auctionService.createAuction(req.user._id, req.body);
    return res.status(201).json(new ApiResponse(201, auction, 'Subasta creada como borrador.'));
  } catch (error) {
    next(error);
  }
};

// ─── GET /api/auctions ────────────────────────────────────────────────────────
/**
 * Lista publica con filtros avanzados.
 *
 * Query params disponibles:
 *   Generales:  status, category, auctionType, sortBy, page, limit
 *   Precio:     minPrice, maxPrice
 *   Busqueda:   search
 *   Vehiculos:  make, minYear, maxYear, fuelType, transmission, condition
 *   Electro:    brand, condition, applianceCategory
 *   Tech:       brand, condition, techCategory
 */
export const getAuctions = async (req, res, next) => {
  try {
    const {
      status, category, auctionType, sortBy,
      minPrice, maxPrice, search,
      make, minYear, maxYear, fuelType, transmission, condition,
      applianceCategory, techCategory, brand,
      page, limit,
    } = req.query;

    const result = await auctionService.getAuctions({
      status, category, auctionType, sortBy,
      minPrice, maxPrice, search,
      make, minYear, maxYear, fuelType, transmission, condition,
      applianceCategory, techCategory, brand,
      page: Math.max(parseInt(page, 10) || 1, 1),
      limit: Math.min(parseInt(limit, 10) || 20, 100),
    });

    return res.status(200).json(new ApiResponse(200, result, 'Subastas obtenidas.'));
  } catch (error) {
    next(error);
  }
};

// ─── GET /api/auctions/my/listings ───────────────────────────────────────────
export const getMyAuctions = async (req, res, next) => {
  try {
    const { status, page, limit } = req.query;

    const result = await auctionService.getMyAuctions(req.user._id, {
      status,
      page: Math.max(parseInt(page, 10) || 1, 1),
      limit: Math.min(parseInt(limit, 10) || 20, 100),
    });

    return res.status(200).json(new ApiResponse(200, result, 'Tus subastas obtenidas.'));
  } catch (error) {
    next(error);
  }
};

// ─── GET /api/auctions/:id ────────────────────────────────────────────────────
export const getAuction = async (req, res, next) => {
  try {
    const auction = await auctionService.getAuctionById(req.params.id);
    return res.status(200).json(new ApiResponse(200, auction, 'Subasta obtenida.'));
  } catch (error) {
    next(error);
  }
};

// ─── PATCH /api/auctions/:id ──────────────────────────────────────────────────
export const updateAuction = async (req, res, next) => {
  try {
    const auction = await auctionService.updateAuction(req.params.id, req.user._id, req.body);
    return res.status(200).json(new ApiResponse(200, auction, 'Subasta actualizada.'));
  } catch (error) {
    next(error);
  }
};

// ─── POST /api/auctions/:id/publish ──────────────────────────────────────────
export const publishAuction = async (req, res, next) => {
  try {
    const auction = await auctionService.publishAuction(req.params.id, req.user._id);
    return res.status(200).json(new ApiResponse(200, auction, 'Subasta publicada exitosamente.'));
  } catch (error) {
    next(error);
  }
};

// ─── DELETE /api/auctions/:id ─────────────────────────────────────────────────
export const cancelAuction = async (req, res, next) => {
  try {
    const auction = await auctionService.cancelAuction(req.params.id, req.user._id);
    return res.status(200).json(new ApiResponse(200, auction, 'Subasta cancelada.'));
  } catch (error) {
    next(error);
  }
};

// ─── POST /api/auctions/:id/images (Paso 2.4) ────────────────────────────────
/**
 * Sube imagenes via multipart/form-data (campo: "images").
 * Requiere handleImageUpload middleware antes de este handler.
 * Sube directamente al bucket S3/DO Spaces y guarda las URLs en MongoDB.
 *
 * @example
 * fetch('/api/auctions/:id/images', {
 *   method: 'POST',
 *   headers: { Authorization: 'Bearer <token>' },
 *   body: formData  // FormData con campo "images"
 * })
 */
export const uploadAuctionImages = async (req, res, next) => {
  try {
    if (!req.files || req.files.length === 0) {
      const { ApiError } = await import('../utils/ApiError.js');
      throw new ApiError(400, 'No se recibieron imagenes. Envia al menos un archivo en el campo "images".');
    }

    const auction = await auctionService.addImages(
      req.params.id,
      req.user._id,
      req.files,
      req.body.category // opcional: para organizar en subcarpeta
    );

    return res.status(200).json(
      new ApiResponse(200, { images: auction.images, total: auction.images.length }, `${req.files.length} imagen(es) subida(s) exitosamente.`)
    );
  } catch (error) {
    next(error);
  }
};

// ─── DELETE /api/auctions/:id/images ─────────────────────────────────────────
/**
 * Elimina una imagen especifica de la subasta y del bucket S3.
 * Body: { imageUrl: "https://..." }
 */
export const deleteAuctionImage = async (req, res, next) => {
  try {
    const { imageUrl } = req.body;

    if (!imageUrl) {
      const { ApiError } = await import('../utils/ApiError.js');
      throw new ApiError(400, 'El campo "imageUrl" es requerido.');
    }

    const auction = await auctionService.removeImage(req.params.id, req.user._id, imageUrl);

    return res.status(200).json(
      new ApiResponse(200, { images: auction.images, total: auction.images.length }, 'Imagen eliminada exitosamente.')
    );
  } catch (error) {
    next(error);
  }
};

// ─── POST /api/auctions/presigned-url ────────────────────────────────────────
/**
 * Genera una URL pre-firmada para upload directo desde el frontend al bucket.
 * Util para imagenes grandes o para reducir latencia.
 * Body: { mimeType: "image/jpeg", folder?: "auctions/vehicle" }
 */
export const getPresignedUrl = async (req, res, next) => {
  try {
    const { mimeType, folder } = req.body;

    if (!mimeType) {
      const { ApiError } = await import('../utils/ApiError.js');
      throw new ApiError(400, 'El campo "mimeType" es requerido.');
    }

    const result = await generatePresignedUploadUrl(folder || 'auctions', mimeType);

    return res.status(200).json(
      new ApiResponse(200, result, 'URL pre-firmada generada. Valida por 5 minutos.')
    );
  } catch (error) {
    next(error);
  }
};
