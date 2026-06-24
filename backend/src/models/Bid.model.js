import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * Cada documento Bid representa una puja individual.
 * La validacion atomica ocurre en Redis (Lua script).
 * MongoDB es la fuente de verdad para persistencia y auditoria.
 */
const bidSchema = new Schema(
  {
    auctionId: {
      type: Schema.Types.ObjectId,
      ref: 'Auction',
      required: true,
      index: true,
    },
    bidderId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    // Estado de la puja tras procesarse
    status: {
      type: String,
      enum: ['accepted', 'outbid', 'winner', 'refunded'],
      default: 'accepted',
    },
    // IP del postor para auditoria anti-fraude
    ipAddress: {
      type: String,
      default: null,
    },
    // Referencia a la clave Redis usada en la validacion atomica (auditoria)
    redisKey: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Indice compuesto: buscar el historial de pujas de una subasta ordenado por monto
bidSchema.index({ auctionId: 1, amount: -1 });
// Buscar todas las pujas de un usuario
bidSchema.index({ bidderId: 1, createdAt: -1 });

export const Bid = mongoose.model('Bid', bidSchema);
