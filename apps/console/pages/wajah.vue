<template>
  <div>
    <h1 class="text-xl font-bold text-[#0f3d2e]">Wajah Terdaftar</h1>
    <p class="text-sm text-[#5f6b62]">HR saja. Foto hanya untuk verifikasi pendaftaran.</p>
    <p v-if="error" class="mt-3 text-sm text-[#b3261e]">{{ error }}</p>
    <p v-if="pending" class="mt-3 text-sm">Memuat...</p>
    <div v-for="w in rows" :key="w.user_id" class="mt-3 flex items-center gap-3 rounded-xl border border-[#e2ddd0] bg-white p-4">
      <div>
        <strong>{{ w.nama }}</strong>
        <p class="text-sm text-[#5f6b62]">Model {{ w.model }} - {{ w.status }} - {{ w.consent_at }}</p>
      </div>
      <button class="ml-auto rounded-lg border border-[#b3261e] px-3 py-2 text-sm font-bold text-[#b3261e]" @click="reset(w.user_id, w.nama)">
        Reset
      </button>
    </div>
    <p v-if="!pending && rows.length === 0 && !error" class="mt-6 text-sm text-[#5f6b62]">Belum ada wajah terdaftar.</p>
  </div>
</template>

<script setup lang="ts">
import { ApiError, pesanError, type FaceRow } from '@laksamana/api';

definePageMeta({ middleware: 'auth' });

const auth = useAuth();
if (import.meta.client && !auth.isHr.value) await navigateTo('/antrean');

const api = useApi();
const rows = ref<FaceRow[]>([]);
const pending = ref(false);
const error = ref<string | null>(null);

async function muat() {
  pending.value = true;
  try {
    rows.value = await api.get<FaceRow[]>('/hris/faces');
  } catch (e) {
    error.value = e instanceof ApiError ? pesanError(e.code) : 'Gagal memuat.';
  } finally {
    pending.value = false;
  }
}

async function reset(userId: string, nama: string) {
  if (!confirm(`Reset wajah ${nama}? Ia harus daftar ulang.`)) return;
  try {
    await api.del(`/hris/faces/${userId}`);
    await muat();
  } catch (e) {
    alert(e instanceof ApiError ? pesanError(e.code) : 'Gagal mereset.');
  }
}

onMounted(muat);
</script>
