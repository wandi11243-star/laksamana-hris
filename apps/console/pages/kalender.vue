<template>
  <div>
    <h1 class="text-xl font-bold text-[#0f3d2e]">Kalender Libur</h1>
    <p class="text-sm text-[#5f6b62]">HR saja. Libur nasional bisa diimpor dari berkas.</p>
    <div class="mt-4 flex flex-wrap gap-2">
      <input v-model="tahun" type="number" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" />
      <button class="rounded-lg bg-[#0f3d2e] px-4 py-2 text-sm font-bold text-white" @click="muat">Tampilkan</button>
      <label class="cursor-pointer rounded-lg border border-[#0f3d2e] px-4 py-2 text-sm font-bold text-[#0f3d2e]">
        Impor JSON/CSV
        <input type="file" accept=".json,.csv" class="hidden" @change="impor" />
      </label>
    </div>
    <div class="mt-4 rounded-xl border border-[#e2ddd0] bg-white p-4">
      <h2 class="font-bold">Tambah hari libur</h2>
      <div class="mt-2 flex flex-wrap gap-2">
        <input v-model="form.tanggal" type="date" class="rounded-lg border border-[#e2ddd0] p-2 text-sm" />
        <input v-model="form.nama" class="rounded-lg border border-[#e2ddd0] p-2 text-sm" placeholder="Nama" />
        <select v-model="form.jenis" class="rounded-lg border border-[#e2ddd0] p-2 text-sm">
          <option value="NASIONAL">Nasional</option>
          <option value="PERUSAHAAN">Perusahaan</option>
        </select>
        <button class="rounded-lg bg-[#0f3d2e] px-4 py-2 text-sm font-bold text-white" @click="tambah">Tambah</button>
      </div>
      <p v-if="formError" class="mt-2 text-sm text-[#b3261e]">{{ formError }}</p>
    </div>
    <div v-for="h in rows" :key="h.id" class="mt-2 flex items-center gap-3 rounded-xl border border-[#e2ddd0] bg-white p-3">
      <div><strong>{{ h.tanggal }}</strong> <span class="text-sm">{{ h.nama }} ({{ h.jenis }})</span></div>
      <button class="ml-auto text-sm underline" @click="hapus(h.id, h.tanggal)">Hapus</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ApiError, pesanError, type KalenderHari } from '@laksamana/api';

definePageMeta({ middleware: 'auth' });

const api = useApi();
const tahun = ref(new Date().getFullYear());
const rows = ref<KalenderHari[]>([]);
const form = reactive({ tanggal: '', nama: '', jenis: 'PERUSAHAAN' });
const formError = ref<string | null>(null);

async function muat() {
  try {
    // Server contract: GET /hris/calendar?dari&sampai.
    rows.value = await api.get<KalenderHari[]>(
      `/hris/calendar?dari=${tahun.value}-01-01&sampai=${tahun.value}-12-31`,
    );
  } catch (e) {
    formError.value = e instanceof ApiError ? pesanError(e.code) : 'Gagal memuat.';
  }
}

async function tambah() {
  formError.value = null;
  if (!form.tanggal || !form.nama.trim()) {
    formError.value = 'Tanggal dan nama wajib diisi.';
    return;
  }
  try {
    await api.post('/hris/calendar', { ...form, nama: form.nama.trim() });
    form.tanggal = '';
    form.nama = '';
    await muat();
  } catch (e) {
    formError.value = e instanceof ApiError ? pesanError(e.code) : 'Gagal menambah.';
  }
}

async function hapus(id: string, tanggal: string) {
  if (!confirm(`Hapus libur ${tanggal}?`)) return;
  try {
    await api.del(`/hris/calendar/${id}`);
    await muat();
  } catch (e) {
    alert(e instanceof ApiError ? pesanError(e.code) : 'Gagal.');
  }
}

async function impor(ev: Event) {
  const file = (ev.target as HTMLInputElement).files?.[0];
  if (!file) return;
  const form2 = new FormData();
  form2.append('file', file);
  try {
    await api.post('/hris/calendar/import', form2);
    await muat();
  } catch (e) {
    alert(e instanceof ApiError ? pesanError(e.code) : 'Gagal mengimpor.');
  }
}

onMounted(muat);
</script>
