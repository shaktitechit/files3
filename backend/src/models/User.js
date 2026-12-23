const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    name: { type: String, trim: true },
    role: { type: String, enum: ['admin', 'member'], default: 'member' },
    status: { type: String, enum: ['active', 'disabled'], default: 'active' },
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true },
    /** Opaque id embedded in `fm_<lookup>_<secret>` for server-to-server auth */
    apiKeyLookupId: { type: String, sparse: true, unique: true },
    apiKeyHash: { type: String },
  },
  { timestamps: true },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ tenantId: 1 });

module.exports = mongoose.model('User', userSchema);
