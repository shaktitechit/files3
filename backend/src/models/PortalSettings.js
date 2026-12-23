const mongoose = require('mongoose');

const portalSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'portal' },
    portalName: { type: String, default: 'FileSystem', trim: true, maxlength: 80 },
    logoUrl: { type: String, default: '', trim: true, maxlength: 1500000 },
    iconName: {
      type: String,
      default: 'hard-drive',
      enum: ['hard-drive', 'folder', 'cloud', 'shield', 'database', 'box'],
    },
    faviconUrl: { type: String, default: '', trim: true, maxlength: 1500000 },
  },
  { timestamps: true },
);

module.exports = mongoose.model('PortalSettings', portalSettingsSchema);
