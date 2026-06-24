import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    googleId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    avatar: {
      type: String,
      default: null,
    },
    // El usuario puede tener uno o ambos roles habilitados.
    // Por defecto solo tiene 'buyer'; se habilita 'seller' al completar KYC.
    roles: {
      type: [String],
      enum: ['buyer', 'seller'],
      default: ['buyer'],
    },
    // Rol activo en la sesion actual (controlado por el switch de rol del frontend).
    activeRole: {
      type: String,
      enum: ['buyer', 'seller'],
      default: 'buyer',
    },
    balanceDue: {
      type: Number,
      default: 0,
      min: 0,
    },
    kyc: {
      status: {
        type: String,
        enum: ['pending', 'in_review', 'approved', 'rejected'],
        default: 'pending',
      },
      submittedAt: { type: Date, default: null },
      reviewedAt: { type: Date, default: null },
      notes: { type: String, default: null },
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastLogin: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    // Evita enviar el campo __v al cliente
    versionKey: false,
  }
);

/**
 * Devuelve el objeto de usuario sin campos sensibles.
 * Usar siempre antes de enviarlo al cliente.
 */
userSchema.methods.toSafeObject = function () {
  const obj = this.toObject();
  delete obj.googleId;
  return obj;
};

/**
 * Verifica si el usuario tiene un rol especifico habilitado.
 */
userSchema.methods.hasRole = function (role) {
  return this.roles.includes(role);
};

export const User = mongoose.model('User', userSchema);
