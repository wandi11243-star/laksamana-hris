<template>
  <div>
    <h1 class="text-xl font-bold text-[#0f3d2e]">Pengaturan Absen</h1>
    <p class="text-sm text-[#5f6b62]">HR saja. Berlaku untuk semua lokasi.</p>
    <div v-if="pending" class="mt-3 text-sm">Memuat...</div>
    <div v-else class="mt-4 max-w-md rounded-xl border border-[#e2ddd0] bg-white p-4">
      <label class="block text-sm font-semibold" for="awal">Buka absen (menit sebelum shift)</label>
      <input id="awal" v-model.number="s.awalMenit" type="number" class="mt-1 w-full rounded-lg border border-[#e2ddd0] p-2 text-sm" />
      <label class="mt-3 block text-sm font-semibold" for="akhir">Tutup absen (menit setelah shift)</label>
      <input id="akhir" v-model.number="s.akhirMenit" type="number" class="mt-1 w-full rounded-lg border border-[#e2ddd0] p-2 text-sm" />
      <label class="mt-3 block text-sm font-semibold" for="telat">Toleransi telat (menit)</label>
      <input id="telat" v-model.number="s.toleransiTelat" type="number" class="mt-1 w-full rounded-lg border border-[#e2ddd0] p-2 text-sm" />
      <label class="mt-3 block text-sm font-semibold" for="ambang">Ambang wajah (cosine, per model)</label>
      <input id="ambang" v-model.number="s.wajahAmbang" type="number" step="any" class="mt-1 w-full rounded-lg border border-[#e2ddd0] p-2 text-sm" />
      <p v-if="error" class="mt-2 text-sm text-[#b3261e]">{{ error }}</p>
      <button class="mt-4 rounded-lg bg-[#0f3d2e] px-4 py-2 text-sm font-bold text-white" @click="simpan">Simpan</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ApiError, pesanError } from '@laksamana/api';

definePageMeta({ middleware: 'auth' });

const api = useApi();
const s = reactive({ awalMenit: 60, akhirMenit: 120, toleransiTelat: 15, wajahAmbang: 0.6 });
const pending = ref(true);
const error = ref<string | null>(null);

onMounted(async () => {
  try {
    const cur = await api.get<Record<string, number>>('/hris/settings');
    Object.assign(s, cur);
  } catch (e) {
    error.value = e instanceof ApiError ? pesanError(e.code) : 'Gagal memuat.';
  } finally {
    pending.value = false;
  }
});

async function simpan() {
  error.value = null;
  try {
    await api.put('/hris/settings', { ...s });
    alert('Pengaturan tersimpan.');
  } catch (e) {
    error.value = e instanceof ApiError ? pesanError(e.code) : 'Gagal menyimpan.';
  }
}
</script>
