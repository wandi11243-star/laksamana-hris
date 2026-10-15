<template>
  <div>
    <h1 class="text-xl font-bold text-[#0f3d2e]">People Score</h1>
    <p class="text-sm text-[#5f6b62]">Snapshot bulanan terkunci. Kelengkapan &lt;60% tidak di-ranking.</p>
    <div class="mt-4 flex gap-2">
      <input v-model="bulan" type="month" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" @change="muat" />
      <button v-if="auth.isHr.value" class="rounded-lg border border-[#b3261e] px-4 py-2 text-sm font-bold text-[#b3261e]" @click="kunci">Kunci bulan</button>
    </div>
    <table v-if="rows.length > 0" class="mt-3 w-full bg-white text-sm">
      <thead><tr class="border-b text-left"><th class="p-2">Nama</th><th class="p-2">Skor</th><th class="p-2">Kelengkapan</th><th class="p-2" /></tr></thead>
      <tbody>
        <tr v-for="r in rows" :key="r.user_id" class="border-b">
          <td class="p-2">{{ r.nama }}</td><td class="p-2 font-bold">{{ r.skor }}</td>
          <td class="p-2">{{ r.kelengkapan }}%</td>
          <td class="p-2"><button class="underline" @click="detail(r)">Detail</button></td>
        </tr>
      </tbody>
    </table>

    <div v-if="aktif" class="fixed inset-0 flex items-center justify-center bg-black/40 p-4" @click.self="aktif = null">
      <div class="w-full max-w-lg rounded-xl bg-white p-6" role="dialog" aria-modal="true">
        <h2 class="font-bold">{{ aktif.nama }} - {{ bulan }} (formula v{{ aktif.formula_versi }})</h2>
        <div v-for="(v, k) in aktif.komponen" :key="k" class="mt-1 flex text-sm">
          <span class="flex-1">{{ k }} (bobot {{ (v as SkorKomponen).bobot }})</span>
          <span class="font-bold">{{ (v as SkorKomponen).skor }}</span>
        </div>
      </div>
    </div>

    <h2 class="mt-8 font-bold">Formula aktif & riwayat</h2>
    <div class="mt-2 rounded-xl border border-[#e2ddd0] bg-white p-4 text-sm">
      <p>Versi {{ formula.versi }} berlaku sejak {{ formula.berlaku_dari ?? '-' }}</p>
      <div v-for="(b, k) in bobot" :key="k" class="mt-1 flex items-center gap-2">
        <span class="flex-1">{{ k }}</span>
        <input v-model.number="bobot[k]" type="number" :disabled="!auth.isHr.value" class="w-20 rounded border border-[#e2ddd0] p-1" />
      </div>
      <div class="mt-2 flex gap-2">
        <input v-model="berlakuDari" type="date" class="rounded border border-[#e2ddd0] p-1 text-sm" />
        <button v-if="auth.isHr.value" class="mt-0 rounded-lg bg-[#0f3d2e] px-4 py-2 text-sm font-bold text-white" @click="simpanBobot">
          Simpan sebagai versi baru
        </button>
      </div>
      <div class="mt-3 border-t pt-2">
        <p v-for="v in riwayat" :key="v.versi" class="text-[#5f6b62]">v{{ v.versi }} sejak {{ v.berlaku_dari }}</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ApiError, pesanError, type PeopleScore, type SkorKomponen } from '@laksamana/api';

definePageMeta({ middleware: 'auth' });

interface SkorRow extends PeopleScore {
  nama: string;
}

interface Formula {
  versi: number;
  berlaku_dari: string | null;
  komponen: Record<string, number>;
}

const api = useApi();
const auth = useAuth();
const bulan = ref(new Date().toISOString().slice(0, 7));
const rows = ref<SkorRow[]>([]);
const aktif = ref<SkorRow | null>(null);
const formula = ref<Formula>({ versi: 0, berlaku_dari: null, komponen: {} });
const bobot = ref<Record<string, number>>({});
const berlakuDari = ref(new Date().toISOString().slice(0, 10));
const riwayat = ref<Array<{ versi: number; berlaku_dari: string }>>([]);

async function muat() {
  try {
    // Server contract: GET /hris/skor?bulan {bulan, formula, skor[]}.
    const d = await api.get<{ formula: Formula; skor: SkorRow[] }>(`/hris/skor?bulan=${bulan.value}`);
    rows.value = d.skor;
    formula.value = d.formula;
    bobot.value = { ...d.formula.komponen };
    // Server contract: GET /hris/skor/formula {aktif, riwayat}.
    const f = await api.get<{ aktif: Formula; riwayat: Array<{ versi: number; berlaku_dari: string }> }>(
      '/hris/skor/formula',
    );
    riwayat.value = f.riwayat;
  } catch (e) {
    alert(e instanceof ApiError ? pesanError(e.code) : 'Gagal memuat.');
  }
}

function detail(r: SkorRow) {
  aktif.value = r;
}

async function simpanBobot() {
  try {
    // Server contract: POST /hris/skor/formula {komponen, berlaku_dari}.
    await api.post('/hris/skor/formula', { komponen: bobot.value, berlaku_dari: berlakuDari.value });
    await muat();
  } catch (e) {
    alert(e instanceof ApiError ? pesanError(e.code) : 'Gagal menyimpan.');
  }
}

async function kunci() {
  if (!confirm(`Kunci skor bulan ${bulan.value}? Tidak bisa dibuka lagi.`)) return;
  try {
    await api.post('/hris/skor/kunci', { bulan: bulan.value });
    await muat();
  } catch (e) {
    alert(e instanceof ApiError ? pesanError(e.code) : 'Gagal mengunci.');
  }
}

onMounted(muat);
</script>
