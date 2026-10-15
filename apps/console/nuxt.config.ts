// Nuxt 3 SPA statis untuk HR & Kepala Divisi di hris.laksamanamuda.id.
export default defineNuxtConfig({
  ssr: false,
  modules: ['@nuxt/ui'],
  runtimeConfig: {
    public: {
      apiBase: process.env.NUXT_PUBLIC_API_BASE ?? 'https://dev-api.laksamanamuda.id/api/v1',
    },
  },
  nitro: {
    preset: 'static',
  },
  app: {
    head: {
      title: 'HRIS Laksamana Muda',
      htmlAttrs: { lang: 'id' },
    },
  },
});
