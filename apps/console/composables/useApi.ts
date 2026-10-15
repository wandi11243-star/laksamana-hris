import { createClient } from '@laksamana/api';

// Thin wrapper so pages call useApi().get/post/... with the Bearer token.
export function useApiClient() {
  const config = useRuntimeConfig();
  return createClient({
    baseUrl: config.public.apiBase as string,
    getToken: () => (import.meta.client ? localStorage.getItem('hris_token') : null),
  });
}

export function useApi() {
  return useApiClient();
}
