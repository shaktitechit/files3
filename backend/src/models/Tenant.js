const mongoose = require('mongoose');

const tenantSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    status: { type: String, default: 'active', enum: ['active', 'suspended'] },
  },
  { timestamps: true },
);

tenantSchema.index({ name: 1 });

module.exports = mongoose.model('Tenant', tenantSchema);
