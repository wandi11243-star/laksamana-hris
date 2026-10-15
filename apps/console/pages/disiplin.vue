<template>
  <div>
    <h1 class="text-xl font-bold text-[#0f3d2e]">Pelanggaran & SP</h1>
    <div class="mt-4 rounded-xl border border-[#e2ddd0] bg-white p-4">
      <h2 class="font-bold">Catat pelanggaran</h2>
      <div class="mt-2 flex flex-wrap gap-2">
        <input v-model="form.user_id" class="rounded-lg border border-[#e2ddd0] p-2 text-sm" placeholder="ID karyawan" />
        <input v-model="form.tanggal" type="date" class="rounded-lg border border-[#e2ddd0] p-2 text-sm" />
        <select v-model="form.tingkat" class="rounded-lg border border-[#e2ddd0] p-2 text-sm">
          <option value="RINGAN">Ringan</option>
          <option value="SEDANG">Sedang</option>
          <option value="BERAT">Berat</option>
        </select>
        <input v-model.number="form.sp_ke" type="number" min="1" max="3" class="w-20 rounded-lg border border-[#e2ddd0] p-2 text-sm" placeholder="SP" />
        <input v-model="form.keterangan" class="flex-1 rounded-lg border border-[#e2ddd0] p-2 text-sm" placeholder="Keterangan" />
        <button class="rounded-lg bg-[#0f3d2e] px-4 py-2 text-sm font-bold text-white" @click="simpan">Simpan</button>
      </div>
      <p v-if="formError" class="mt-2 text-sm text-[#b3261e]">{{ formError }}</p>
    </div>
    <div v-for="p in rows" :key="p.id" class="mt-2 flex gap-3 rounded-xl border border-[#e2ddd0] bg-white p-3 text-sm">
      <span><strong>{{ p.nama }}</strong> {{ p.tanggal }} - {{ p.tingkat }}{{ p.sp_ke ? ` (SP${p.sp_ke})` : '' }}. {{ p.keterangan }}</span>
      <button v-if="p.status === 'AKTIF'" class="ml-auto text-sm underline" @click="batalkan(p.id)">Batalkan</button>
      <span v-else class="ml-auto text-xs text-[#5f6b62]">DIBATALKAN</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ApiError, pesanError } from '@laksamana/api';

definePageMeta({ middleware: 'auth' });

const api = useApi();
const rows = ref<Array<{ id: string; nama: string; tanggal: string; tingkat: string; sp_ke: number | null; keterangan: string; status: string }>>([]);
const form = reactive({ user_id: '', tanggal: new Date().toISOString().slice(0, 10), tingkat: 'RINGAN', sp_ke: null as number | null, keterangan: '' });
const formError = ref<string | null>(null);

async function muat() {
  // Server contract: GET /hris/pelanggaran (scoped by Lingkup).
  rows.value = await api.get('/hris/pelanggaran');
}

async function simpan() {
  formError.value = null;
  try {
    // Server contract: POST /hris/pelanggaran {user, tanggal, ...}.
    await api.post('/hris/pelanggaran', {
      user: form.user_id,
      tanggal: form.tanggal,
      tingkat: form.tingkat,
      sp_ke: form.sp_ke,
      keterangan: form.keterangan.trim(),
    });
    Object.assign(form, { user_id: '', sp_ke: null, keterangan: '' });
    await muat();
  } catch (e) {
    formError.value = e instanceof ApiError ? pesanError(e.code) : 'Gagal menyimpan.';
  }
}

async function batalkan(id: string) {
  await api.post(`/hris/pelanggaran/${id}/batal`, {});
  await muat();
}

onMounted(muat);
</script>
