// Build-time API origin (VITE_API_BASE_URL, default dev-api).
declare const __API_BASE_URL__: string;
// Build-time face-service origin (VITE_FACE_BASE_URL, default same-origin
// /face/v1: in production Traefik splits the path to the service).
declare const __FACE_BASE_URL__: string;

export function apiBaseUrl(): string {
  return __API_BASE_URL__.replace(/\/$/, '');
}

export function faceBaseUrl(): string {
  return __FACE_BASE_URL__.replace(/\/$/, '');
}

export const TOKEN_KEY = 'hris_token';
