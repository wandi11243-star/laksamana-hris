import Constants from 'expo-constants';
import { createClient, type ApiClient } from '@laksamana/api';
import { getToken } from './auth-store';

function resolveBaseUrl(): string {
  const fromEas = process.env.API_BASE_URL;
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
