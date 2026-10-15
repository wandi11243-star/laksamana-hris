<template>
  <div>
    <h1 class="text-xl font-bold text-[#0f3d2e]">Lokasi Absen</h1>
    <p class="text-sm text-[#5f6b62]">Radius dijepit 30-2000 m oleh server.</p>
    <div class="mt-4 rounded-xl border border-[#e2ddd0] bg-white p-4">
      <h2 class="font-bold">{{ form.id ? 'Ubah' : 'Tambah' }} lokasi</h2>
      <div class="mt-2 grid gap-2 sm:grid-cols-2">
        <input v-model="form.nama" class="rounded-lg border border-[#e2ddd0] p-2 text-sm" placeholder="Nama lokasi" />
        <div class="flex gap-2">
          <input v-model.number="form.lat" type="number" step="any" class="w-full rounded-lg border border-[#e2ddd0] p-2 text-sm" placeholder="Lat" />
          <input v-model.number="form.lng" type="number" step="any" class="w-full rounded-lg border border-[#e2ddd0] p-2 text-sm" placeholder="Lng" />
          <input v-model.number="form.radius_m" type="number" class="w-full rounded-lg border border-[#e2ddd0] p-2 text-sm" placeholder="Radius m" />
        </div>
      </div>
      <p class="mt-2 text-sm text-[#5f6b62]">Peta interaktif (titik + lingkaran radius) dipasang di sini.</p>
      <div class="mt-2 flex gap-2">
        <button class="rounded-lg bg-[#0f3d2e] px-4 py-2 text-sm font-bold text-white" @click="simpan">Simpan</button>
        <button v-if="form.id" class="rounded-lg border px-4 py-2 text-sm" @click="batal">Batal</button>
      </div>
      <p v-if="formError" class="mt-2 text-sm text-[#b3261e]">{{ formError }}</p>
    </div>
    <div v-for="l in rows" :key="l.id" class="mt-3 flex items-center gap-3 rounded-xl border border-[#e2ddd0] bg-white p-4">
      <div>
        <strong>{{ l.nama }}</strong>
        <span v-if="!l.aktif" class="ml-2 text-xs text-[#8a5a00]">(nonaktif)</span>
        <p class="text-sm text-[#5f6b62]">{{ l.lat }}, {{ l.lng }} - radius {{ l.radius_m }} m</p>
      </div>
      <div class="ml-auto flex gap-2">
        <button class="text-sm underline" @click="ubah(l)">Ubah</button>
        <button class="text-sm underline" @click="toggle(l)">{{ l.aktif ? 'Nonaktifkan' : 'Aktifkan' }}</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ApiError, pesanError, type LokasiAbsen } from '@laksamana/api';

definePageMeta({ middleware: 'auth' });

const api = useApi();
const rows = ref<LokasiAbsen[]>([]);
const form = reactive({ id: '', nama: '', lat: 0, lng: 0, radius_m: 100 });
const formError = ref<string | null>(null);

async function muat() {
  try {
    rows.value = await api.get<LokasiAbsen[]>('/hris/locations');
  } catch (e) {
    formError.value = e instanceof ApiError ? pesanError(e.code) : 'Gagal memuat.';
  }
}

function ubah(l: LokasiAbsen) {
  Object.assign(form, { id: l.id, nama: l.nama, lat: l.lat, lng: l.lng, radius_m: l.radius_m });
}

function batal() {
  Object.assign(form, { id: '', nama: '', lat: 0, lng: 0, radius_m: 100 });
  formError.value = null;
}

async function simpan() {
  formError.value = null;
  if (!form.nama.trim()) {
    formError.value = 'Nama lokasi wajib diisi.';
    return;
  }
  try {
    if (form.id) await api.patch(`/hris/locations/${form.id}`, form);
    else await api.post('/hris/locations', form);
    batal();
    await muat();
  } catch (e) {
    formError.value = e instanceof ApiError ? pesanError(e.code) : 'Gagal menyimpan.';
  }
}

async function toggle(l: LokasiAbsen) {
  try {
    await api.patch(`/hris/locations/${l.id}`, { aktif: !l.aktif });
    await muat();
  } catch (e) {
    alert(e instanceof ApiError ? pesanError(e.code) : 'Gagal.');
  }
}

onMounted(muat);
</script>
