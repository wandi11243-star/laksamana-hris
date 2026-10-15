import { createClient } from '@laksamana/api';

// Plugin so useAuth can reach the client without circular imports.
export default defineNuxtPlugin(() => {
  const config = useRuntimeConfig();
  const api = createClient({
    baseUrl: config.public.apiBase as string,
    getToken: () => (import.meta.client ? localStorage.getItem('hris_token') : null),
  });
  return { provide: { api } };
});
