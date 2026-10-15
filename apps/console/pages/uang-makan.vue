<template>
  <div>
    <h1 class="text-xl font-bold text-[#0f3d2e]">Uang Makan</h1>
    <p class="text-sm text-[#5f6b62]">Tarif per divisi/grade, periode dikunci lalu diekspor. DW tidak ikut.</p>

    <h2 class="mt-6 font-bold">Tarif</h2>
    <div class="mt-2 flex flex-wrap gap-2">
      <input v-model="tarif.divisi" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" placeholder="Divisi (kosong = semua)" />
      <input v-model="tarif.grade" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" placeholder="Grade (kosong = semua)" />
      <input v-model.number="tarif.nominal" type="number" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" placeholder="Nominal Rp" />
      <input v-model="tarif.berlaku_dari" type="date" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" />
      <button class="rounded-lg bg-[#0f3d2e] px-4 py-2 text-sm font-bold text-white" @click="simpanTarif">Simpan tarif</button>
    </div>
    <div v-for="t in tarifs" :key="t.id" class="mt-2 flex gap-3 rounded-xl border border-[#e2ddd0] bg-white p-3 text-sm">
      <span><strong>{{ t.divisi || '*' }}/{{ t.grade || '*' }}</strong> Rp{{ t.nominal }} sejak {{ t.berlaku_dari }}</span>
      <button class="ml-auto text-sm underline" @click="hapusTarif(t.id)">Hapus</button>
    </div>

    <h2 class="mt-6 font-bold">Periode {{ bulan }}</h2>
    <div class="mt-2 flex flex-wrap gap-2">
      <input v-model="bulan" type="month" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" @change="pratinjau" />
      <button class="rounded-lg border border-[#0f3d2e] px-4 py-2 text-sm font-bold text-[#0f3d2e]" @click="pratinjau">Pratinjau</button>
      <button class="rounded-lg bg-[#0f3d2e] px-4 py-2 text-sm font-bold text-white" :disabled="!bisaKunci" @click="kunci">Kunci periode</button>
      <button class="rounded-lg border border-[#0f3d2e] px-4 py-2 text-sm font-bold text-[#0f3d2e]" :disabled="rekap.length === 0" @click="ekspor">Ekspor CSV</button>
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
import { ApiError, pesanError } from '@laksamana/api';

definePageMeta({ middleware: 'auth' });

interface Tarif {
  id: string;
  divisi: string;
  grade: string;
  nominal: number;
  berlaku_dari: string;
}

interface Baris {
  user_id: string;
  nama: string;
  hari_hadir: number;
  nominal: number;
  total: number;
}

const api = useApi();
const bulan = ref(new Date().toISOString().slice(0, 7));
const tarifs = ref<Tarif[]>([]);
const tarif = reactive({ divisi: '', grade: '', nominal: null as number | null, berlaku_dari: new Date().toISOString().slice(0, 10) });
const rekap = ref<Baris[]>([]);
const bisaKunci = ref(false);
const lockError = ref<string | null>(null);

async function muatTarif() {
  tarifs.value = await api.get<Tarif[]>('/hris/meal/tarifs');
}

async function simpanTarif() {
  if (tarif.nominal === null || !tarif.berlaku_dari) return;
  await api.post('/hris/meal/tarifs', {
    divisi: tarif.divisi.trim(),
    grade: tarif.grade.trim(),
    nominal: tarif.nominal,
    berlaku_dari: tarif.berlaku_dari,
  });
  tarif.divisi = '';
  tarif.grade = '';
  tarif.nominal = null;
  await muatTarif();
}

async function hapusTarif(id: string) {
  if (!confirm('Hapus tarif ini?')) return;
  await api.del(`/hris/meal/tarifs/${id}`);
  await muatTarif();
}

async function pratinjau() {
  lockError.value = null;
  try {
    // Server contract: GET /hris/meal/preview?bulan {baris, terkunci, antrean}.
    const d = await api.get<{ baris: Baris[]; terkunci: boolean; antrean: number }>(
      `/hris/meal/preview?bulan=${bulan.value}`,
    );
    rekap.value = d.baris;
    bisaKunci.value = !d.terkunci && d.antrean === 0;
    if (d.terkunci) lockError.value = 'Periode ini sudah dikunci.';
    else if (d.antrean > 0) lockError.value = `Belum bisa dikunci: ${d.antrean} ketukan masih MENUNGGU.`;
  } catch (e) {
    lockError.value = e instanceof ApiError ? pesanError(e.code) : 'Gagal memuat pratinjau.';
  }
}

async function kunci() {
  lockError.value = null;
  try {
    // Server contract: POST /hris/meal/lock {bulan}.
    await api.post('/hris/meal/lock', { bulan: bulan.value });
    alert('Periode dikunci.');
    await pratinjau();
  } catch (e) {
    lockError.value = e instanceof ApiError ? pesanError(e.code) : 'Gagal mengunci.';
  }
}

async function ekspor() {
  try {
    // Server contract: GET /hris/meal/export?bulan (CSV download, scoped).
    const config = useRuntimeConfig();
    const token = import.meta.client ? localStorage.getItem('hris_token') : '';
    const res = await fetch(`${config.public.apiBase}/hris/meal/export?bulan=${bulan.value}`, {
      headers: { Authorization: `Bearer ${token ?? ''}` },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = `uang-makan-${bulan.value}.csv`;
    a.click();
  } catch {
    lockError.value = 'Ekspor gagal.';
  }
}

onMounted(async () => {
  await muatTarif();
  await pratinjau();
});
</script>
