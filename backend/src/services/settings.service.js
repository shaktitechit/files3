const PortalSettings = require('../models/PortalSettings');

const DEFAULTS = {
  portalName: 'FileSystem',
  logoUrl: '',
  iconName: 'hard-drive',
  faviconUrl: '',
};

async function getPortalSettings() {
  const doc = await PortalSettings.findOne({ key: 'portal' }).lean();
  if (!doc) return { ...DEFAULTS };
  return {
    portalName: doc.portalName || DEFAULTS.portalName,
    logoUrl: doc.logoUrl || '',
    iconName: doc.iconName || DEFAULTS.iconName,
    faviconUrl: doc.faviconUrl || '',
  };
}

async function updatePortalSettings({ portalName, logoUrl, iconName, faviconUrl }) {
  const updates = {};
  if (portalName !== undefined) updates.portalName = portalName.trim() || DEFAULTS.portalName;
  if (logoUrl !== undefined) updates.logoUrl = logoUrl.trim();
  if (iconName !== undefined) updates.iconName = iconName;
  if (faviconUrl !== undefined) updates.faviconUrl = faviconUrl.trim();

  const doc = await PortalSettings.findOneAndUpdate(
    { key: 'portal' },
    { $set: updates, $setOnInsert: { key: 'portal' } },
    { new: true, upsert: true },
  ).lean();

  return {
    portalName: doc.portalName || DEFAULTS.portalName,
    logoUrl: doc.logoUrl || '',
    iconName: doc.iconName || DEFAULTS.iconName,
    faviconUrl: doc.faviconUrl || '',
  };
}

module.exports = { getPortalSettings, updatePortalSettings };
