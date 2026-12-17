const { getDefaultConfig } = require('expo/metro-config');
const path = require('node:path');

const config = getDefaultConfig(__dirname);

// news-links.ts is shared source outside a workspace package. Expo already
// watches workspace packages and node_modules; include this source folder too.
config.watchFolders = [...config.watchFolders, path.resolve(__dirname, '../../packages')];

module.exports = config;
