const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// `tflite` must resolve as an asset so the bundled face model can be loaded
// with require('./assets/models/<model>.tflite') by react-native-fast-tflite.
config.resolver.assetExts.push('tflite');

module.exports = config;
