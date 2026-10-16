// Build-time API origin (VITE_API_BASE_URL, default dev-api).
declare const __API_BASE_URL__: string;

export function apiBaseUrl(): string {
  return __API_BASE_URL__.replace(/\/$/, '');
}

export const TOKEN_KEY = 'hris_token';
