<template>
  <div>
    <h1 class="text-xl font-bold text-[#0f3d2e]">Rekap Kehadiran</h1>
    <p class="text-sm text-[#5f6b62]">Per orang per bulan. Hanya ketukan VALID yang dihitung.</p>
    <div class="mt-4 flex flex-wrap gap-2">
      <input v-model="bulan" type="month" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" />
      <button class="rounded-lg bg-[#0f3d2e] px-4 py-2 text-sm font-bold text-white" @click="muat">Tampilkan</button>
      <button class="rounded-lg border border-[#0f3d2e] px-4 py-2 text-sm font-bold text-[#0f3d2e]" :disabled="rows.length === 0" @click="ekspor">
        Ekspor Excel
      </button>
    </div>
    <p v-if="error" class="mt-3 text-sm text-[#b3261e]">{{ error }}</p>
    <table v-if="rows.length > 0" class="mt-4 w-full bg-white text-sm">
      <thead>
        <tr class="border-b border-[#e2ddd0] text-left">
          <th class="p-2">Nama</th>
          <th class="p-2">Hadir</th>
          <th class="p-2">Telat</th>
          <th class="p-2">Menunggu</th>
          <th class="p-2">Ditolak</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="r in rows" :key="r.user_id" class="border-b border-[#e2ddd0]">
          <td class="p-2">{{ r.nama }}</td>
          <td class="p-2">{{ r.hadir }}</td>
          <td class="p-2">{{ r.telat }}</td>
          <td class="p-2">{{ r.menunggu }}</td>
          <td class="p-2">{{ r.ditolak }}</td>
        </tr>
      </tbody>
    </table>
    <p v-else-if="!pending" class="mt-6 text-sm text-[#5f6b62]">Pilih bulan lalu tampilkan.</p>
  </div>
</template>

<script setup lang="ts">
import * as XLSX from 'xlsx';
import { ApiError, pesanError } from '@laksamana/api';

definePageMeta({ middleware: 'auth' });

interface RekapRow {
  user_id: string;
  nama: string;
  hadir: number;
  telat: number;
  menunggu: number;
  ditolak: number;
}

const api = useApi();
const bulan = ref(new Date().toISOString().slice(0, 7));
const rows = ref<RekapRow[]>([]);
const pending = ref(false);
const error = ref<string | null>(null);

async function muat() {
  pending.value = true;
  error.value = null;
  try {
    rows.value = await api.get<RekapRow[]>(`/hris/rekap?bulan=${bulan.value}`);
  } catch (e) {
    error.value = e instanceof ApiError ? pesanError(e.code) : 'Gagal memuat rekap.';
  } finally {
    pending.value = false;
  }
}

function ekspor() {
  const ws = XLSX.utils.json_to_sheet(rows.value);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `rekap-${bulan.value}`);
  XLSX.writeFile(wb, `rekap-kehadiran-${bulan.value}.xlsx`);
}
</script>
