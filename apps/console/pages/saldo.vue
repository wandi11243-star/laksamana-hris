<template>
  <div>
    <h1 class="text-xl font-bold text-[#0f3d2e]">Saldo Cuti & PH</h1>
    <p class="text-sm text-[#5f6b62]">HR saja. Penyesuaian manual wajib beralasan.</p>
    <div class="mt-4 flex gap-2">
      <input v-model="cari" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" placeholder="Cari nama" />
      <button class="rounded-lg bg-[#0f3d2e] px-4 py-2 text-sm font-bold text-white" @click="muat">Tampilkan</button>
    </div>
    <p v-if="error" class="mt-3 text-sm text-[#b3261e]">{{ error }}</p>
    <div v-for="r in rows" :key="r.user_id" class="mt-3 rounded-xl border border-[#e2ddd0] bg-white p-4">
      <strong>{{ r.nama }}</strong>
      <p class="text-sm">CUTI: {{ r.cuti }} hari - PH: {{ r.ph }} hari (hangus terdekat {{ r.hangus_terdekat ?? '-' }})</p>
      <div class="mt-2 flex flex-wrap items-center gap-2">
        <select v-model="adj[r.user_id]?.jenis" class="rounded-lg border border-[#e2ddd0] p-2 text-sm">
          <option value="CUTI">CUTI</option>
          <option value="PH">PH</option>
        </select>
        <input v-model.number="adj[r.user_id]?.delta" type="number" class="w-24 rounded-lg border border-[#e2ddd0] p-2 text-sm" placeholder="+/-" />
        <input v-model="adj[r.user_id]?.catatan" class="flex-1 rounded-lg border border-[#e2ddd0] p-2 text-sm" placeholder="Alasan penyesuaian" />
        <button class="rounded-lg bg-[#0f3d2e] px-3 py-2 text-sm font-bold text-white" @click="sesuaikan(r.user_id)">Simpan</button>
        <button class="text-sm underline" @click="mutasi(r.user_id)">Riwayat</button>
      </div>
      <div v-if="riwayat[r.user_id]" class="mt-2 text-sm">
        <div v-for="m in riwayat[r.user_id]" :key="m.id" class="border-t border-[#e2ddd0] py-1">
          {{ m.tanggal }}: {{ m.delta > 0 ? '+' : '' }}{{ m.delta }} {{ m.jenis }} ({{ m.catatan }})
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ApiError, pesanError } from '@laksamana/api';

definePageMeta({ middleware: 'auth' });

interface SaldoRow {
  user_id: string;
  nama: string;
  cuti: number;
  ph: number;
  hangus_terdekat: string | null;
}

const api = useApi();
const cari = ref('');
const rows = ref<SaldoRow[]>([]);
const adj = ref<Record<string, { jenis: string; delta: number | null; catatan: string }>>({});
const riwayat = ref<Record<string, Array<{ id: string; tanggal: string; jenis: string; delta: number; catatan: string }>>>({});
const error = ref<string | null>(null);

async function muat() {
  error.value = null;
  try {
    const q = cari.value ? `?cari=${encodeURIComponent(cari.value)}` : '';
    rows.value = await api.get<SaldoRow[]>(`/hris/balances${q}`);
    for (const r of rows.value) adj.value[r.user_id] ??= { jenis: 'CUTI', delta: null, catatan: '' };
  } catch (e) {
    error.value = e instanceof ApiError ? pesanError(e.code) : 'Gagal memuat.';
  }
}

async function sesuaikan(userId: string) {
  const a = adj.value[userId];
  if (!a?.delta || !a.catatan.trim()) {
    alert('Isi jumlah dan alasan penyesuaian.');
    return;
  }
  try {
    await api.post('/hris/balances/adjust', { user_id: userId, jenis: a.jenis, delta: a.delta, catatan: a.catatan.trim() });
    adj.value[userId] = { jenis: 'CUTI', delta: null, catatan: '' };
    await muat();
  } catch (e) {
    alert(e instanceof ApiError ? pesanError(e.code) : 'Gagal.');
  }
}

async function mutasi(userId: string) {
  try {
    riwayat.value[userId] = await api.get(`/hris/balances/${userId}/mutations`);
  } catch (e) {
    alert(e instanceof ApiError ? pesanError(e.code) : 'Gagal.');
  }
}

onMounted(muat);
</script>
