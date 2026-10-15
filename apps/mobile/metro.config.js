const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// `onnx` must resolve as an asset so the bundled YuNet + SFace models load
// with require('./assets/models/<model>.onnx') via expo-asset.
config.resolver.assetExts.push('onnx');

module.exports = config;
