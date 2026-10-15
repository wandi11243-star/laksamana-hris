module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // Required by react-native-vision-camera-face-detector (frame processor
    // worklets). Must stay last in the plugin list.
    plugins: ['react-native-worklets-core/plugin'],
  };
};
