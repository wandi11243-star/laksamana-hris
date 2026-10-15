<template>
  <div>
    <h1 class="text-xl font-bold text-[#0f3d2e]">Uang Makan</h1>
    <p class="text-sm text-[#5f6b62]">Tarif per divisi/grade, periode dikunci lalu diekspor. DW tidak ikut.</p>

    <h2 class="mt-6 font-bold">Tarif</h2>
    <div class="mt-2 flex flex-wrap gap-2">
      <input v-model="tarif.divisi" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" placeholder="Divisi/grade" />
      <input v-model.number="tarif.nominal" type="number" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" placeholder="Nominal Rp" />
      <button class="rounded-lg bg-[#0f3d2e] px-4 py-2 text-sm font-bold text-white" @click="simpanTarif">Simpan tarif</button>
    </div>
    <div v-for="t in tarifs" :key="t.id" class="mt-2 flex gap-3 rounded-xl border border-[#e2ddd0] bg-white p-3 text-sm">
      <span><strong>{{ t.divisi }}</strong> Rp{{ t.nominal }} sejak {{ t.berlaku_dari }}</span>
    </div>

    <h2 class="mt-6 font-bold">Periode {{ bulan }}</h2>
    <div class="mt-2 flex flex-wrap gap-2">
      <input v-model="bulan" type="month" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" @change="pratinjau" />
      <button class="rounded-lg border border-[#0f3d2e] px-4 py-2 text-sm font-bold text-[#0f3d2e]" @click="pratinjau">Pratinjau</button>
      <button class="rounded-lg bg-[#0f3d2e] px-4 py-2 text-sm font-bold text-white" :disabled="!bisaKunci" @click="kunci">Kunci periode</button>
      <button class="rounded-lg border border-[#0f3d2e] px-4 py-2 text-sm font-bold text-[#0f3d2e]" :disabled="rekap.length === 0" @click="ekspor">Ekspor Excel</button>
    </div>
    <p v-if="lockError" class="mt-2 text-sm text-[#b3261e]">{{ lockError }}</p>
    <table v-if="rekap.length > 0" class="mt-3 w-full bg-white text-sm">
      <thead><tr class="border-b text-left"><th class="p-2">Nama</th><th class="p-2">Hari</th><th class="p-2">Nominal</th><th class="p-2">Total</th></tr></thead>
      <tbody>
        <tr v-for="r in rekap" :key="r.user_id" class="border-b">
          <td class="p-2">{{ r.nama }}</td><td class="p-2">{{ r.hari_hadir }}</td>
          <td class="p-2">Rp{{ r.nominal }}</td><td class="p-2">Rp{{ r.total }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import * as XLSX from 'xlsx';
import { ApiError, pesanError } from '@laksamana/api';

definePageMeta({ middleware: 'auth' });

const api = useApi();
const bulan = ref(new Date().toISOString().slice(0, 7));
const tarifs = ref<Array<{ id: string; divisi: string; nominal: number; berlaku_dari: string }>>([]);
const tarif = reactive({ divisi: '', nominal: null as number | null });
const rekap = ref<Array<{ user_id: string; nama: string; hari_hadir: number; nominal: number; total: number }>>([]);
const bisaKunci = ref(false);
const lockError = ref<string | null>(null);

async function muatTarif() {
  tarifs.value = await api.get('/hris/meal-rates');
}

async function simpanTarif() {
  if (!tarif.divisi.trim() || !tarif.nominal) return;
  await api.post('/hris/meal-rates', { divisi: tarif.divisi.trim(), nominal: tarif.nominal });
  tarif.divisi = '';
  tarif.nominal = null;
  await muatTarif();
}

async function pratinjau() {
  lockError.value = null;
  try {
    const d = await api.get<{ items: typeof rekap.value; bisa_kunci: boolean; menunggu: number }>(
      `/hris/meal-recap?bulan=${bulan.value}`,
    );
    rekap.value = d.items;
    bisaKunci.value = d.bisa_kunci;
    if (!d.bisa_kunci) lockError.value = `Belum bisa dikunci: ${d.menunggu} ketukan masih MENUNGGU.`;
  } catch (e) {
    lockError.value = e instanceof ApiError ? pesanError(e.code) : 'Gagal memuat pratinjau.';
  }
}

async function kunci() {
  lockError.value = null;
  try {
    await api.post(`/hris/meal-recap/${bulan.value}/lock`, {});
    alert('Periode dikunci.');
    await pratinjau();
  } catch (e) {
    // Server menolak bila antrean periode belum kosong (422 antrean_penuh).
    lockError.value = e instanceof ApiError ? pesanError(e.code) : 'Gagal mengunci.';
  }
}

function ekspor() {
  const ws = XLSX.utils.json_to_sheet(rekap.value);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `uang-makan-${bulan.value}`);
  XLSX.writeFile(wb, `uang-makan-${bulan.value}.xlsx`);
}

onMounted(async () => {
  await muatTarif();
  await pratinjau();
});
</script>
