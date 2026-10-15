<template>
  <div>
    <h1 class="text-xl font-bold text-[#0f3d2e]">KPI Tim</h1>
    <p class="text-sm text-[#5f6b62]">Fase 1: lihat capaian. Input realisasi di belakang flag bila diaktifkan.</p>
    <div class="mt-4 flex gap-2">
      <input v-model="divisi" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" placeholder="Divisi (mis. bar)" />
      <input v-model="bulan" type="month" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" @change="muat" />
      <button class="rounded-lg bg-[#0f3d2e] px-4 py-2 text-sm font-bold text-white" @click="muat">Tampilkan</button>
    </div>
    <div v-if="hasil" class="mt-3 rounded-xl border border-[#e2ddd0] bg-white p-4">
      <strong>{{ hasil.divisi }}</strong>
      <span class="text-sm">capaian {{ hasil.skor ?? '-' }}% (kelengkapan {{ hasil.kelengkapan }}%)</span>
      <div v-for="it in hasil.item" :key="it.id" class="mt-1 flex gap-2 text-sm">
        <span class="flex-1">{{ it.nama }} (target {{ it.target }})</span>
        <span>{{ it.nilai ?? 'belum diisi' }}{{ it.capaian != null ? ` - ${it.capaian}%` : '' }}</span>
        <input
          v-if="inputAktif"
          v-model.number="draft[it.id]"
          type="number"
          step="any"
          class="w-24 rounded border border-[#e2ddd0] p-1 text-sm"
          placeholder="Realisasi"
        />
        <button v-if="inputAktif" class="rounded bg-[#0f3d2e] px-2 py-1 text-xs font-bold text-white" @click="simpan(it.id)">
          Simpan
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ApiError, pesanError, type KpiDivisi } from '@laksamana/api';

definePageMeta({ middleware: 'auth' });

// Flag input: server menonaktifkan bila template belum final (K1).
const inputAktif = ref(false);

const api = useApi();
const divisi = ref('');
const bulan = ref(new Date().toISOString().slice(0, 7));
const hasil = ref<KpiDivisi | null>(null);
const draft = ref<Record<string, number>>({});

async function muat() {
  try {
    // Server contract: GET /hris/kpi?divisi&bulan (satu divisi).
    const q = new URLSearchParams({ bulan: bulan.value });
    if (divisi.value.trim()) q.set('divisi', divisi.value.trim());
    hasil.value = await api.get<KpiDivisi>(`/hris/kpi?${q}`);
    const setelan = await api.get<Record<string, unknown>>('/hris/settings');
    inputAktif.value = setelan.kpiInputAktif === true;
  } catch (e) {
    alert(e instanceof ApiError ? pesanError(e.code) : 'Gagal memuat.');
  }
}

async function simpan(itemId: string) {
  const nilai = draft.value[itemId];
  if (nilai == null) return;
  try {
    // Server contract: POST /hris/kpi/realisasi {item_id, bulan, nilai}.
    await api.post('/hris/kpi/realisasi', { item_id: itemId, bulan: bulan.value, nilai });
    await muat();
  } catch (e) {
    alert(e instanceof ApiError ? pesanError(e.code) : 'Gagal menyimpan.');
  }
}

onMounted(muat);
</script>
