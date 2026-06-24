import mongoose from 'mongoose';

const { Schema } = mongoose;

// ─── Schema Base ──────────────────────────────────────────────────────────────
// El campo "category" actua como discriminatorKey.
// Cada categoria (vehicle, appliance, tech) extiende este schema base.

const auctionBaseSchema = new Schema(
  {
    sellerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000,
    },
    // 'scheduled' = basada en tiempo | 'live' = en vivo con lanes
    auctionType: {
      type: String,
      enum: ['scheduled', 'live'],
      required: true,
    },

    // ─── Precios ────────────────────────────────────────────────────────────
    startingPrice: { type: Number, required: true, min: 0 },
    // null = sin precio de reserva
    reservePrice: { type: Number, default: null, min: 0 },
    currentPrice: { type: Number, default: null },
    currentWinnerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    // Incremento minimo permitido entre pujas
    bidIncrement: { type: Number, default: 1, min: 0 },

    // ─── Tiempos ────────────────────────────────────────────────────────────
    scheduledStartTime: { type: Date, default: null },
    scheduledEndTime: { type: Date, default: null },
    actualStartTime: { type: Date, default: null },
    actualEndTime: { type: Date, default: null },

    // ─── Subastas en Tiempo Real ─────────────────────────────────────────────
    // Identificador del carril (lane) para subastas live multi-carril
    laneId: { type: String, default: null, index: true },

    // ─── Estado del ciclo de vida ────────────────────────────────────────────
    status: {
      type: String,
      enum: ['draft', 'upcoming', 'active', 'ended', 'sold', 'cancelled'],
      default: 'draft',
      index: true,
    },

    // ─── Multimedia ─────────────────────────────────────────────────────────
    // Solo URLs; los archivos viven en Object Storage (S3 / DO Spaces)
    images: {
      type: [String],
      validate: {
        validator: (arr) => arr.length <= 20,
        message: 'Maximo 20 imagenes por subasta.',
      },
    },

    // ─── Metricas ───────────────────────────────────────────────────────────
    totalBids: { type: Number, default: 0, min: 0 },
    viewCount: { type: Number, default: 0, min: 0 },
  },
  {
    // "category" es el discriminatorKey; Mongoose lo agrega como campo en el documento
    discriminatorKey: 'category',
    timestamps: true,
    versionKey: false,
  }
);

// Indices compuestos para las queries mas frecuentes del listado publico
auctionBaseSchema.index({ status: 1, auctionType: 1, scheduledStartTime: 1 });
auctionBaseSchema.index({ sellerId: 1, status: 1 });
// Indice de texto para busqueda full-text (Paso 2.3)
auctionBaseSchema.index({ title: 'text', description: 'text' }, { weights: { title: 10, description: 5 } });


export const Auction = mongoose.model('Auction', auctionBaseSchema);

// ─── Discriminador: Vehiculos ─────────────────────────────────────────────────
const vehicleSchema = new Schema({
  make: { type: String, required: true, trim: true },       // Toyota, Ford, BMW
  model: { type: String, required: true, trim: true },      // Corolla, F-150
  year: {
    type: Number,
    required: true,
    min: 1900,
    max: new Date().getFullYear() + 2,
  },
  mileage: { type: Number, required: true, min: 0 },        // km
  transmission: {
    type: String,
    enum: ['manual', 'automatic', 'cvt', 'semi_automatic'],
    required: true,
  },
  fuelType: {
    type: String,
    enum: ['gasoline', 'diesel', 'electric', 'hybrid', 'plugin_hybrid'],
    required: true,
  },
  color: { type: String, trim: true, default: null },
  vin: { type: String, trim: true, default: null },         // Numero de bastidor
  condition: {
    type: String,
    enum: ['new', 'used', 'salvage'],
    required: true,
  },
  doors: { type: Number, min: 2, max: 6, default: null },
  engine: { type: String, trim: true, default: null },      // "2.0L Turbo"
  bodyType: {
    type: String,
    enum: ['sedan', 'suv', 'truck', 'coupe', 'hatchback', 'van', 'convertible', 'wagon', 'other'],
    default: 'other',
  },
});

export const VehicleAuction = Auction.discriminator('vehicle', vehicleSchema);

// ─── Discriminador: Electrodomesticos ────────────────────────────────────────
const applianceSchema = new Schema({
  brand: { type: String, required: true, trim: true },
  model: { type: String, trim: true, default: null },
  applianceCategory: {
    type: String,
    enum: [
      'refrigerator', 'washer', 'dryer', 'dishwasher',
      'stove', 'microwave', 'air_conditioner', 'water_heater',
      'vacuum', 'other',
    ],
    required: true,
  },
  condition: {
    type: String,
    enum: ['new', 'like_new', 'good', 'fair', 'poor'],
    required: true,
  },
  powerConsumption: { type: String, trim: true, default: null }, // "1500W"
  warranty: { type: String, trim: true, default: null },         // "6 meses"
  serialNumber: { type: String, trim: true, default: null },
  color: { type: String, trim: true, default: null },
  dimensions: {
    width: { type: Number, default: null },   // cm
    height: { type: Number, default: null },
    depth: { type: Number, default: null },
  },
});

export const ApplianceAuction = Auction.discriminator('appliance', applianceSchema);

// ─── Discriminador: Tecnologia ────────────────────────────────────────────────
const techSchema = new Schema({
  brand: { type: String, required: true, trim: true },
  model: { type: String, trim: true, default: null },
  techCategory: {
    type: String,
    enum: [
      'smartphone', 'laptop', 'tablet', 'desktop',
      'tv', 'camera', 'audio', 'gaming', 'wearable',
      'networking', 'other',
    ],
    required: true,
  },
  condition: {
    type: String,
    enum: ['new', 'like_new', 'good', 'fair', 'poor'],
    required: true,
  },
  storage: { type: String, trim: true, default: null },    // "256GB SSD"
  ram: { type: String, trim: true, default: null },        // "16GB DDR5"
  processor: { type: String, trim: true, default: null },  // "Apple M3 Pro"
  screenSize: { type: String, trim: true, default: null }, // "14 pulgadas"
  operatingSystem: { type: String, trim: true, default: null },
  imei: { type: String, trim: true, default: null },       // Solo smartphones
  color: { type: String, trim: true, default: null },
  includes: [{ type: String }],                            // ["Cargador", "Caja original"]
});

export const TechAuction = Auction.discriminator('tech', techSchema);
