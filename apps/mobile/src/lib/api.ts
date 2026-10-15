import Constants from 'expo-constants';
import { createClient, type ApiClient } from '@laksamana/api';
import { getToken } from './auth-store';

function resolveBaseUrl(): string {
  // Only EXPO_PUBLIC_* variables are inlined into the bundle; a plain
  // API_BASE_URL from eas.json is undefined at runtime.
  const fromEas = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (fromEas) return fromEas;
  const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, unknown>;
  if (typeof extra.apiBaseUrl === 'string') return extra.apiBaseUrl;
  return 'https://dev-api.laksamanamuda.id/api/v1';
}

export const BASE_URL = resolveBaseUrl();

let client: ApiClient | null = null;

export function api(): ApiClient {
  if (!client) client = createClient({ baseUrl: BASE_URL, getToken });
  return client;
}
