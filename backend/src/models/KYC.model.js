import mongoose from 'mongoose';

/**
 * Documento KYC independiente del User para mantener el User.model liviano.
 * Relacion 1:1 con User via userId.
 */
const kycSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    documentType: {
      type: String,
      enum: ['dni', 'passport', 'driver_license'],
      required: true,
    },
    documentNumber: {
      type: String,
      required: true,
      trim: true,
    },
    // Las URLs apuntan a archivos en Object Storage (S3/DO Spaces).
    // La DB nunca almacena el archivo en si.
    documentFrontUrl: { type: String, default: null },
    documentBackUrl: { type: String, default: null },
    selfieUrl: { type: String, default: null },

    status: {
      type: String,
      enum: ['pending', 'in_review', 'approved', 'rejected'],
      default: 'pending',
      index: true,
    },
    rejectionReason: { type: String, default: null },
    submittedAt: { type: Date, default: Date.now },
    reviewedAt: { type: Date, default: null },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export const KYC = mongoose.model('KYC', kycSchema);
