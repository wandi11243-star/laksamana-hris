<template>
  <div class="mx-auto max-w-sm py-16">
    <h1 class="text-2xl font-bold text-[#0f3d2e]">Masuk konsol HR</h1>
    <p class="mt-1 text-sm text-[#5f6b62]">Nama dan PIN yang sama dengan aplikasi kru.</p>
    <label class="mt-6 block text-sm font-semibold" for="nama">Nama</label>
    <input id="nama" v-model="nama" class="mt-1 w-full rounded-lg border border-[#e2ddd0] bg-white p-3" placeholder="Nama lengkap" />
    <label class="mt-4 block text-sm font-semibold" for="pin">PIN</label>
    <input
      id="pin"
      v-model="pin"
      type="password"
      inputmode="numeric"
      maxlength="8"
      class="mt-1 w-full rounded-lg border border-[#e2ddd0] bg-white p-3"
      placeholder="PIN"
      @keyup.enter="masuk"
    />
    <p v-if="error" class="mt-3 text-sm text-[#b3261e]">{{ error }}</p>
    <button
      class="mt-6 min-h-[48px] w-full rounded-lg bg-[#0f3d2e] font-bold text-white disabled:opacity-50"
      :disabled="busy"
      @click="masuk"
    >
      {{ busy ? 'Memeriksa...' : 'Masuk' }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { ApiError, pesanError } from '@laksamana/api';

definePageMeta({ layout: false });

const auth = useAuth();
const nama = ref('');
const pin = ref('');
const error = ref<string | null>(null);
const busy = ref(false);

async function masuk() {
  error.value = null;
  if (!nama.value.trim() || pin.value.length < 4) {
    error.value = 'Isi nama dan PIN (minimal 4 digit).';
    return;
  }
  busy.value = true;
  try {
    await auth.login(nama.value, pin.value);
    await navigateTo('/antrean');
  } catch (e) {
    error.value = e instanceof ApiError ? pesanError(e.code) : 'Tidak bisa masuk. Coba lagi.';
  } finally {
    busy.value = false;
  }
}
</script>
