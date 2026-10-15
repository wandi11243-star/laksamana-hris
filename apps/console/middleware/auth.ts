import type { RouteLocationNormalized } from 'vue-router';

export default defineNuxtRouteMiddleware((to: RouteLocationNormalized) => {
  if (to.path === '/login') return;
  if (import.meta.client && !localStorage.getItem('hris_token')) {
    return navigateTo('/login');
  }
});
