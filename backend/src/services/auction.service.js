import {
  Auction,
  VehicleAuction,
  ApplianceAuction,
  TechAuction,
} from '../models/Auction.model.js';
import { uploadMultipleFiles, deleteFile } from './storage.service.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';

// Mapa de categoria -> modelo discriminador de Mongoose
const CATEGORY_MODEL_MAP = {
  vehicle: VehicleAuction,
  appliance: ApplianceAuction,
  tech: TechAuction,
};

// Campos del schema base que el seller NO puede sobreescribir en un update
const IMMUTABLE_FIELDS = [
  'sellerId', 'category', 'status', 'totalBids',
  'viewCount', 'currentPrice', 'currentWinnerId',
];

// Opciones de ordenamiento disponibles
const SORT_MAP = {
  newest:      { createdAt: -1 },
  oldest:      { createdAt: 1 },
  price_asc:   { startingPrice: 1 },
  price_desc:  { startingPrice: -1 },
  ending_soon: { scheduledEndTime: 1 },
  most_bids:   { totalBids: -1 },
  most_viewed: { viewCount: -1 },
};

// ─── Paso 2.2: Crear subasta ──────────────────────────────────────────────────

/**
 * Crea una subasta en estado 'draft' usando el modelo discriminador correcto.
 *
 * @param {ObjectId} sellerId
 * @param {Object}   data - Body del request con 'category' incluido
 * @returns {Promise<Auction>}
 */
export const createAuction = async (sellerId, data) => {
  const { category } = data;
  const Model = CATEGORY_MODEL_MAP[category];

  if (!Model) {
    throw new ApiError(
      400,
      `Categoria invalida: "${category}". Valores aceptados: ${Object.keys(CATEGORY_MODEL_MAP).join(', ')}.`
    );
  }

  const auction = await Model.create({ ...data, sellerId, status: 'draft' });
  logger.info(`[Auction] Borrador creado: ${auction._id} | Seller: ${sellerId} | Categoria: ${category}`);
  return auction;
};

// ─── Paso 2.3: Listado con filtrado avanzado ──────────────────────────────────

/**
 * Lista publica de subastas con filtros avanzados, busqueda full-text y paginacion.
 *
 * Filtros generales:   status, category, auctionType, sortBy
 * Filtros de precio:   minPrice, maxPrice (sobre startingPrice)
 * Busqueda full-text:  search (titulo con peso 10, descripcion con peso 5)
 * Filtros de categoria:
 *   - Vehiculos:       make, condition, fuelType, transmission, minYear, maxYear
 *   - Electrodomesticos/Tech: brand, condition
 *
 * @param {Object} filters
 * @returns {Promise<{ auctions, pagination, appliedFilters }>}
 */
export const getAuctions = async ({
  // Generales
  status,
  category,
  auctionType,
  sortBy = 'newest',
  // Precio
  minPrice,
  maxPrice,
  // Busqueda
  search,
  // Vehiculos
  make,
  minYear,
  maxYear,
  fuelType,
  transmission,
  condition,
  // Electrodomesticos
  applianceCategory,
  // Tecnologia
  techCategory,
  brand,
  // Paginacion
  page = 1,
  limit = 20,
}) => {
  const filter = {};

  // Por defecto solo subastas publicas (no borradores)
  filter.status = status ? status : { $in: ['upcoming', 'active', 'ended'] };

  if (category) filter.category = category;
  if (auctionType) filter.auctionType = auctionType;

  // ─── Rango de precio ────────────────────────────────────────────────────────
  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.startingPrice = {};
    if (minPrice !== undefined) filter.startingPrice.$gte = parseFloat(minPrice);
    if (maxPrice !== undefined) filter.startingPrice.$lte = parseFloat(maxPrice);
  }

  // ─── Busqueda full-text ─────────────────────────────────────────────────────
  // Requiere el indice de texto en title y description
  if (search && search.trim()) {
    filter.$text = { $search: search.trim() };
  }

  // ─── Filtros especificos por categoria ─────────────────────────────────────
  // Vehiculos
  if (make) filter.make = new RegExp(make, 'i');
  if (fuelType) filter.fuelType = fuelType;
  if (transmission) filter.transmission = transmission;
  if (condition) filter.condition = condition;

  if (minYear !== undefined || maxYear !== undefined) {
    filter.year = {};
    if (minYear !== undefined) filter.year.$gte = parseInt(minYear, 10);
    if (maxYear !== undefined) filter.year.$lte = parseInt(maxYear, 10);
  }

  // Electrodomesticos
  if (applianceCategory) filter.applianceCategory = applianceCategory;

  // Tecnologia
  if (techCategory) filter.techCategory = techCategory;

  // Electrodomesticos + Tecnologia comparten "brand"
  if (brand) filter.brand = new RegExp(brand, 'i');

  // ─── Ordenamiento ───────────────────────────────────────────────────────────
  const sort = SORT_MAP[sortBy] || SORT_MAP.newest;

  // Si hay busqueda de texto, agregar score de relevancia al sort
  const projection = search ? { score: { $meta: 'textScore' } } : {};
  const effectiveSort = search ? { score: { $meta: 'textScore' }, ...sort } : sort;

  const skip = (page - 1) * limit;

  const [auctions, total] = await Promise.all([
    Auction.find(filter, projection)
      .populate('sellerId', 'name avatar')
      .sort(effectiveSort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Auction.countDocuments(filter),
  ]);

  return {
    auctions,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page < Math.ceil(total / limit),
      hasPrevPage: page > 1,
    },
    appliedFilters: {
      status: filter.status,
      category,
      auctionType,
      sortBy,
      search,
      priceRange: { min: minPrice, max: maxPrice },
    },
  };
};

// ─── Obtener subasta por ID ───────────────────────────────────────────────────

/**
 * Retorna una subasta con seller y ganador populados.
 * Incrementa viewCount de forma no bloqueante.
 *
 * @param {string} auctionId
 */
export const getAuctionById = async (auctionId) => {
  const auction = await Auction.findById(auctionId)
    .populate('sellerId', 'name avatar kyc.status')
    .populate('currentWinnerId', 'name avatar');

  if (!auction) {
    throw new ApiError(404, 'Subasta no encontrada.');
  }

  // Incremento de vistas sin await (fire and forget)
  Auction.findByIdAndUpdate(auctionId, { $inc: { viewCount: 1 } }).exec();

  return auction;
};

// ─── Actualizar subasta ───────────────────────────────────────────────────────

/**
 * Actualiza campos de una subasta en estado 'draft' o 'upcoming'.
 *
 * @param {string}   auctionId
 * @param {ObjectId} sellerId
 * @param {Object}   data
 */
export const updateAuction = async (auctionId, sellerId, data) => {
  const auction = await Auction.findById(auctionId);

  if (!auction) throw new ApiError(404, 'Subasta no encontrada.');

  if (auction.sellerId.toString() !== sellerId.toString()) {
    throw new ApiError(403, 'No tienes permiso para modificar esta subasta.');
  }

  if (!['draft', 'upcoming'].includes(auction.status)) {
    throw new ApiError(400, `No se puede editar una subasta con estado "${auction.status}".`);
  }

  // Eliminar campos inmutables del payload antes de aplicar
  const updates = { ...data };
  for (const field of IMMUTABLE_FIELDS) delete updates[field];

  Object.assign(auction, updates);
  await auction.save();

  logger.info(`[Auction] Actualizada: ${auctionId}`);
  return auction;
};

// ─── Paso 2.4: Gestion de imagenes ───────────────────────────────────────────

/**
 * Sube imagenes desde el request de multer y las agrega a la subasta.
 * Valida el limite de 20 imagenes por subasta.
 *
 * @param {string}                auctionId
 * @param {ObjectId}              sellerId
 * @param {Express.Multer.File[]} files - Archivos en buffer (req.files)
 * @param {string}                category - Para organizar en subcarpetas
 * @returns {Promise<Auction>}
 */
export const addImages = async (auctionId, sellerId, files, category = 'general') => {
  if (!files || files.length === 0) {
    throw new ApiError(400, 'No se recibieron archivos de imagen.');
  }

  const auction = await Auction.findById(auctionId);

  if (!auction) throw new ApiError(404, 'Subasta no encontrada.');

  if (auction.sellerId.toString() !== sellerId.toString()) {
    throw new ApiError(403, 'No tienes permiso para modificar esta subasta.');
  }

  if (!['draft', 'upcoming'].includes(auction.status)) {
    throw new ApiError(400, 'Solo se pueden agregar imagenes a subastas en borrador o proximas.');
  }

  const totalAfterUpload = auction.images.length + files.length;
  if (totalAfterUpload > 20) {
    throw new ApiError(
      400,
      `Limite de 20 imagenes por subasta. Tienes ${auction.images.length} y estas agregando ${files.length}.`
    );
  }

  // Subir todas las imagenes en paralelo
  const folder = `auctions/${auction.category}/${auctionId}`;
  const imageUrls = await uploadMultipleFiles(files, folder);

  auction.images.push(...imageUrls);
  await auction.save();

  logger.info(`[Auction] ${files.length} imagenes agregadas a: ${auctionId}`);
  return auction;
};

/**
 * Elimina una imagen de la subasta y del bucket S3/DO Spaces.
 *
 * @param {string}   auctionId
 * @param {ObjectId} sellerId
 * @param {string}   imageUrl - URL exacta de la imagen a eliminar
 */
export const removeImage = async (auctionId, sellerId, imageUrl) => {
  const auction = await Auction.findById(auctionId);

  if (!auction) throw new ApiError(404, 'Subasta no encontrada.');

  if (auction.sellerId.toString() !== sellerId.toString()) {
    throw new ApiError(403, 'No tienes permiso para modificar esta subasta.');
  }

  if (!['draft', 'upcoming'].includes(auction.status)) {
    throw new ApiError(400, 'Solo se pueden eliminar imagenes de subastas en borrador o proximas.');
  }

  const imageIndex = auction.images.indexOf(imageUrl);
  if (imageIndex === -1) {
    throw new ApiError(404, 'La imagen no existe en esta subasta.');
  }

  auction.images.splice(imageIndex, 1);
  await auction.save();

  // Eliminar del bucket (fire and forget: no bloquear respuesta)
  deleteFile(imageUrl).catch((err) =>
    logger.error(`[Storage] Error eliminando imagen de subasta ${auctionId}: ${err.message}`)
  );

  logger.info(`[Auction] Imagen eliminada de: ${auctionId}`);
  return auction;
};

// ─── Publicar subasta ────────────────────────────────────────────────────────

/**
 * Transiciona la subasta de 'draft' a 'upcoming' tras validaciones de negocio.
 */
export const publishAuction = async (auctionId, sellerId) => {
  const auction = await Auction.findById(auctionId);

  if (!auction) throw new ApiError(404, 'Subasta no encontrada.');

  if (auction.sellerId.toString() !== sellerId.toString()) {
    throw new ApiError(403, 'No tienes permiso para publicar esta subasta.');
  }

  if (auction.status !== 'draft') {
    throw new ApiError(400, `Solo se pueden publicar borradores. Estado actual: "${auction.status}".`);
  }

  // Validaciones de negocio
  if (!auction.images || auction.images.length === 0) {
    throw new ApiError(400, 'Se requiere al menos una imagen para publicar la subasta.');
  }

  if (auction.auctionType === 'scheduled') {
    if (!auction.scheduledStartTime || !auction.scheduledEndTime) {
      throw new ApiError(400, 'Las subastas programadas requieren fecha de inicio y fin.');
    }
    if (new Date(auction.scheduledStartTime) <= new Date()) {
      throw new ApiError(400, 'La fecha de inicio debe ser en el futuro.');
    }
    if (new Date(auction.scheduledEndTime) <= new Date(auction.scheduledStartTime)) {
      throw new ApiError(400, 'La fecha de fin debe ser posterior a la fecha de inicio.');
    }
  }

  if (auction.reservePrice && auction.reservePrice < auction.startingPrice) {
    throw new ApiError(400, 'El precio de reserva no puede ser menor al precio inicial.');
  }

  auction.status = 'upcoming';
  await auction.save();

  logger.info(`[Auction] Publicada: ${auctionId}`);
  return auction;
};

// ─── Cancelar subasta ────────────────────────────────────────────────────────

export const cancelAuction = async (auctionId, sellerId) => {
  const auction = await Auction.findById(auctionId);

  if (!auction) throw new ApiError(404, 'Subasta no encontrada.');

  if (auction.sellerId.toString() !== sellerId.toString()) {
    throw new ApiError(403, 'No tienes permiso para cancelar esta subasta.');
  }

  if (['ended', 'cancelled'].includes(auction.status)) {
    throw new ApiError(400, `La subasta ya esta en estado "${auction.status}".`);
  }

  auction.status = 'cancelled';
  await auction.save();

  logger.info(`[Auction] Cancelada: ${auctionId}`);
  return auction;
};

// ─── Subastas del Seller ──────────────────────────────────────────────────────

export const getMyAuctions = async (sellerId, { status, page = 1, limit = 20 }) => {
  const filter = { sellerId };
  if (status) filter.status = status;

  const skip = (page - 1) * limit;

  const [auctions, total] = await Promise.all([
    Auction.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Auction.countDocuments(filter),
  ]);

  return {
    auctions,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};
