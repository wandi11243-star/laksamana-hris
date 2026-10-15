<template>
  <div>
    <h1 class="text-xl font-bold text-[#0f3d2e]">Tiket Antar-Divisi</h1>
    <p class="text-sm text-[#5f6b62]">Data di BD Permintaan Koordinasi. Siapa pun boleh membuat dari divisinya.</p>
    <div class="mt-4 rounded-xl border border-[#e2ddd0] bg-white p-4">
      <h2 class="font-bold">Buat tiket</h2>
      <div class="mt-2 grid gap-2 sm:grid-cols-2">
        <input v-model="form.judul" class="rounded-lg border border-[#e2ddd0] p-2 text-sm" placeholder="Judul" />
        <input v-model="form.keDivisi" class="rounded-lg border border-[#e2ddd0] p-2 text-sm" placeholder="Divisi tujuan" />
      </div>
      <textarea v-model="form.detail" class="mt-2 w-full rounded-lg border border-[#e2ddd0] p-2 text-sm" rows="2" placeholder="Isi permintaan" />
      <button class="mt-2 rounded-lg bg-[#0f3d2e] px-4 py-2 text-sm font-bold text-white" @click="buat">Buat</button>
    </div>
    <div class="mt-4 grid gap-2 sm:grid-cols-4">
      <div v-for="s in STATUS" :key="s" class="rounded-xl bg-white p-2">
        <p class="text-xs font-bold">{{ s }}</p>
        <div v-for="t in perStatus(s)" :key="t.id" class="mt-1 rounded border border-[#e2ddd0] p-2 text-xs">
          <p class="font-bold">{{ t.judul }}</p>
          <p>{{ t.keDivisi }}</p>
          <button class="mt-1 underline" @click="maju(t)">Maju →</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ApiError, pesanError, type Tiket } from '@laksamana/api';

definePageMeta({ middleware: 'auth' });

const STATUS: Tiket['status'][] = ['Diminta', 'Diproses', 'Review', 'Selesai'];

const api = useApi();
const rows = ref<Tiket[]>([]);
const form = reactive({ judul: '', keDivisi: '', detail: '' });

async function muat() {
  try {
    rows.value = await api.get<Tiket[]>('/hris/coordination');
  } catch (e) {
    alert(e instanceof ApiError ? pesanError(e.code) : 'Gagal memuat.');
  }
}

function perStatus(s: Tiket['status']): Tiket[] {
  return rows.value.filter((t) => t.status === s);
}

async function buat() {
  if (!form.judul.trim() || !form.keDivisi.trim()) return;
  // Server contract: {judul, keDivisi, detail?, ...}.
  await api.post('/hris/coordination', {
    judul: form.judul.trim(),
    keDivisi: form.keDivisi.trim(),
    detail: form.detail.trim() || undefined,
  });
  Object.assign(form, { judul: '', keDivisi: '', detail: '' });
  await muat();
}

async function maju(t: Tiket) {
  const i = STATUS.indexOf(t.status);
  if (i >= STATUS.length - 1) return;
  // Server contract: PATCH {status?, berubah} (forward-only, 409 on stale).
  try {
    await api.patch(`/hris/coordination/${t.id}`, { status: STATUS[i + 1], berubah: t.berubah ?? 1 });
  } catch (e) {
    alert(
      e instanceof ApiError && e.code === 'version_conflict'
        ? 'Tiket berubah di tempat lain. Daftar dimuat ulang.'
        : e instanceof ApiError
          ? pesanError(e.code)
          : 'Gagal.',
    );
  }
  await muat();
}

onMounted(muat);
</script>
