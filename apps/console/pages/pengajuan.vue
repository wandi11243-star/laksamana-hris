<template>
  <div>
    <h1 class="text-xl font-bold text-[#0f3d2e]">Persetujuan Pengajuan</h1>
    <p class="text-sm text-[#5f6b62]">Tahap 1 Kepala Divisi, tahap 2 HRD.</p>
    <div class="mt-4 flex gap-2">
      <select v-model="tahap" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" @change="muat">
        <option value="">Semua</option>
        <option value="MENUNGGU">Menunggu Kepala Divisi</option>
        <option value="MENUNGGU_HRD">Menunggu HRD</option>
      </select>
      <button class="rounded-lg bg-[#0f3d2e] px-4 py-2 text-sm font-bold text-white" @click="muat">Tampilkan</button>
    </div>
    <p v-if="error" class="mt-3 text-sm text-[#b3261e]">{{ error }}</p>
    <p v-if="pending" class="mt-3 text-sm">Memuat...</p>
    <p v-else-if="items.length === 0 && !error" class="mt-6 rounded-xl border bg-white p-6 text-center text-sm">
      Tidak ada pengajuan menunggu.
    </p>
    <div v-for="it in items" :key="it.id" class="mt-3 rounded-xl border border-[#e2ddd0] bg-white p-4">
      <strong>{{ it.nama }} - {{ it.jenis }}</strong>
      <p class="text-sm text-[#5f6b62]">{{ it.tgl_mulai }} s/d {{ it.tgl_selesai }} ({{ it.hari }} hari). {{ it.alasan }}</p>
      <p class="text-sm">Tahap: {{ it.status === 'MENUNGGU' ? 'Kepala Divisi' : 'HRD' }}</p>
      <div class="mt-2 flex gap-2">
        <input v-model="nota[it.id]" class="flex-1 rounded-lg border border-[#e2ddd0] p-2 text-sm" placeholder="Nota (wajib bila menolak)" />
        <button class="rounded-lg bg-[#0f3d2e] px-3 py-2 text-sm font-bold text-white" @click="putus(it, true)">Setujui</button>
        <button class="rounded-lg border border-[#b3261e] px-3 py-2 text-sm font-bold text-[#b3261e]" @click="putus(it, false)">Tolak</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ApiError, pesanError, type Pengajuan } from '@laksamana/api';

definePageMeta({ middleware: 'auth' });

interface InboxItem extends Pengajuan {
  nama: string;
}

const api = useApi();
const tahap = ref('');
const items = ref<InboxItem[]>([]);
const nota = ref<Record<string, string>>({});
const pending = ref(false);
const error = ref<string | null>(null);

async function muat() {
  pending.value = true;
  error.value = null;
  try {
    const q = tahap.value ? `?status=${tahap.value}` : '';
    items.value = await api.get<InboxItem[]>(`/hris/requests/inbox${q}`);
  } catch (e) {
    error.value = e instanceof ApiError ? pesanError(e.code) : 'Gagal memuat.';
  } finally {
    pending.value = false;
  }
}

async function putus(it: InboxItem, setuju: boolean) {
  if (!setuju && !(nota.value[it.id] ?? '').trim()) {
    alert('Nota wajib diisi bila menolak.');
    return;
  }
  try {
    await api.post(`/hris/requests/${it.id}/decision`, {
      setuju,
      nota: (nota.value[it.id] ?? '').trim() || undefined,
      berubah: it.berubah,
    });
    await muat();
  } catch (e) {
    alert(
      e instanceof ApiError && e.code === 'version_conflict'
        ? 'Sudah diputus orang lain. Daftar dimuat ulang.'
        : e instanceof ApiError
          ? pesanError(e.code)
          : 'Gagal.',
    );
    await muat();
  }
}

onMounted(muat);
</script>
