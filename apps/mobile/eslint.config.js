// eslint.config.js — flat config (eslint-config-expo).
const expoConfig = require('eslint-config-expo/flat');
const { defineConfig } = require('eslint/config');

module.exports = defineConfig([expoConfig]);
