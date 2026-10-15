<template>
  <div>
    <h1 class="text-xl font-bold text-[#0f3d2e]">Antrean Absen</h1>
    <p class="text-sm text-[#5f6b62]">Ketukan MENUNGGU yang butuh keputusan manusia.</p>

    <div class="mt-4 flex flex-wrap gap-2">
      <input v-model="filter.tanggal" type="date" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" />
      <select v-model="filter.alasan" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm">
        <option value="">Semua alasan</option>
        <option v-for="a in ALASAN" :key="a" :value="a">{{ LABEL[a] }}</option>
      </select>
      <input v-model="filter.divisi" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" placeholder="Divisi" />
      <button class="rounded-lg bg-[#0f3d2e] px-4 py-2 text-sm font-bold text-white" @click="muat">Tampilkan</button>
    </div>

    <p v-if="error" class="mt-3 text-sm text-[#b3261e]">{{ error }}</p>
    <p v-if="pending" class="mt-3 text-sm">Memuat antrean...</p>
    <p v-else-if="items.length === 0 && !error" class="mt-6 rounded-xl border border-[#e2ddd0] bg-white p-6 text-center text-sm">
      Antrean kosong. Semua absen sudah diputus.
    </p>

    <div v-for="it in items" :key="it.id" class="mt-3 rounded-xl border border-[#e2ddd0] bg-white p-4">
      <div class="flex flex-wrap items-baseline gap-2">
        <strong>{{ it.nama }}</strong>
        <span class="text-sm text-[#5f6b62]">{{ it.tanggal_kerja }} - {{ it.arah }} - {{ it.jam }} ({{ it.divisi || 'nonshift' }})</span>
        <span class="ml-auto text-sm font-bold text-[#8a5a00]">MENUNGGU</span>
      </div>
      <p class="mt-1 text-sm">Alasan: {{ humanAlasan(it.alasan_antrean) }}</p>
      <p v-if="it.alasan_kru" class="mt-1 text-sm">Catatan kru: {{ it.alasan_kru }}</p>
      <button class="mt-2 text-sm underline" @click="pilih(it)">Lihat detail & putuskan</button>
    </div>

    <div v-if="aktif" class="fixed inset-0 flex items-center justify-center bg-black/40 p-4" @click.self="aktif = null">
      <div class="w-full max-w-lg rounded-xl bg-white p-6" role="dialog" aria-modal="true">
        <h2 class="font-bold">Putusan untuk {{ aktif.nama }}</h2>
        <p class="mt-1 text-sm text-[#5f6b62]">
          {{ aktif.tanggal_kerja }} - {{ aktif.arah }} ({{ aktif.jam }}). Jarak {{ aktif.jarak_m ?? '?' }} m
          dari lokasi. Skor wajah {{ aktif.skor_wajah ?? 'tidak ada' }}.
        </p>
        <p v-if="aktif.ada_foto && aktif.foto_url" class="mt-2 text-sm">
          <button class="underline" @click="bukaFoto(aktif)">Buka foto absen (stream HR)</button>
          <span class="text-[#5f6b62]"> - peta titik vs radius dipasang di sini.</span>
        </p>
        <label class="mt-4 block text-sm font-semibold" for="nota">Nota (wajib bila menolak)</label>
        <textarea id="nota" v-model="nota" class="mt-1 w-full rounded-lg border border-[#e2ddd0] p-2 text-sm" rows="2" />
        <p v-if="putusError" class="mt-2 text-sm text-[#b3261e]">{{ putusError }}</p>
        <div class="mt-4 flex gap-2">
          <button class="flex-1 rounded-lg bg-[#0f3d2e] py-3 font-bold text-white" :disabled="busy" @click="putus('VALID')">
            Setujui (VALID)
          </button>
          <button class="flex-1 rounded-lg border border-[#b3261e] py-3 font-bold text-[#b3261e]" :disabled="busy" @click="putus('DITOLAK')">
            Tolak
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ApiError, humanAlasan, pesanError, type AlasanAntrean, type QueueItem } from '@laksamana/api';
import { LABEL_ALASAN as LABEL } from '../utils/status';

definePageMeta({ middleware: 'auth' });

const ALASAN = Object.keys(LABEL);

const api = useApi();
const filter = reactive({ tanggal: new Date().toISOString().slice(0, 10), alasan: '' as AlasanAntrean | '', divisi: '' });
const items = ref<QueueItem[]>([]);
const pending = ref(false);
const error = ref<string | null>(null);
const aktif = ref<QueueItem | null>(null);
const nota = ref('');
const busy = ref(false);
const putusError = ref<string | null>(null);

async function muat() {
  pending.value = true;
  error.value = null;
  try {
    // Server /hris/queue takes no filters; filter the (<=500) rows locally.
    const semua = await api.get<QueueItem[]>('/hris/queue');
    items.value = semua.filter(
      (it) =>
        (!filter.tanggal || it.tanggal_kerja === filter.tanggal) &&
        (!filter.alasan || it.alasan_antrean.includes(filter.alasan)) &&
        (!filter.divisi || it.divisi === filter.divisi),
    );
  } catch (e) {
    error.value = e instanceof ApiError ? pesanError(e.code) : 'Gagal memuat antrean.';
  } finally {
    pending.value = false;
  }
}

function pilih(it: QueueItem) {
  aktif.value = it;
  nota.value = '';
  putusError.value = null;
}

// Photo stream with the Bearer token (Sanctum reads headers, not ?token=).
async function bukaFoto(it: QueueItem) {
  try {
    const config = useRuntimeConfig();
    const token = import.meta.client ? localStorage.getItem('hris_token') : '';
    const res = await fetch(`${config.public.apiBase}${it.foto_url}`, {
      headers: { Authorization: `Bearer ${token ?? ''}` },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const url = URL.createObjectURL(await res.blob());
    window.open(url, '_blank');
  } catch {
    putusError.value = 'Foto tidak bisa dibuka.';
  }
}

async function putus(status: 'VALID' | 'DITOLAK') {
  if (!aktif.value) return;
  if (status === 'DITOLAK' && !nota.value.trim()) {
    putusError.value = 'Nota wajib diisi bila menolak.';
    return;
  }
  busy.value = true;
  putusError.value = null;
  try {
    await api.post(`/hris/punches/${aktif.value.id}/decision`, {
      status,
      nota: nota.value.trim() || undefined,
      berubah: aktif.value.berubah,
    });
    aktif.value = null;
    await muat();
  } catch (e) {
    // 409 = konflik optimistic lock: orang lain sudah memutus.
    putusError.value =
      e instanceof ApiError && e.code === 'version_conflict'
        ? 'Sudah diputus orang lain. Daftar dimuat ulang.'
        : e instanceof ApiError
          ? pesanError(e.code)
          : 'Gagal menyimpan putusan.';
    if (e instanceof ApiError && e.code === 'version_conflict') await muat();
  } finally {
    busy.value = false;
  }
}

onMounted(muat);
</script>
