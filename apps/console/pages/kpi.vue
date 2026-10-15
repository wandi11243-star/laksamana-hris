<template>
  <div>
    <h1 class="text-xl font-bold text-[#0f3d2e]">KPI Tim</h1>
    <p class="text-sm text-[#5f6b62]">Fase 1: lihat capaian. Input realisasi di belakang flag bila diaktifkan.</p>
    <div class="mt-4 flex gap-2">
      <input v-model="bulan" type="month" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" @change="muat" />
    </div>
    <div v-for="k in rows" :key="k.divisi" class="mt-3 rounded-xl border border-[#e2ddd0] bg-white p-4">
      <strong>{{ k.divisi }}</strong> <span class="text-sm">capaian {{ k.capaian }}%</span>
      <div v-for="it in k.items" :key="it.nama" class="mt-1 flex gap-2 text-sm">
        <span class="flex-1">{{ it.nama }} (target {{ it.target }})</span>
        <span>{{ it.realisasi ?? 'belum diisi' }}{{ it.capaian != null ? ` - ${it.capaian}%` : '' }}</span>
        <input
          v-if="inputAktif"
          v-model.number="draft[`${k.divisi}:${it.nama}`]"
          type="number"
          step="any"
          class="w-24 rounded border border-[#e2ddd0] p-1 text-sm"
          placeholder="Realisasi"
        />
      </div>
      <button v-if="inputAktif" class="mt-2 rounded-lg bg-[#0f3d2e] px-3 py-1 text-sm font-bold text-white" @click="simpan(k.divisi)">
        Simpan realisasi
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ApiError, pesanError, type KpiDivisi } from '@laksamana/api';

definePageMeta({ middleware: 'auth' });

// Flag input: server menonaktifkan bila template belum final (K1).
const inputAktif = ref(false);

const api = useApi();
const bulan = ref(new Date().toISOString().slice(0, 7));
const rows = ref<KpiDivisi[]>([]);
const draft = ref<Record<string, number>>({});

async function muat() {
  try {
    const d = await api.get<{ items: KpiDivisi[]; input_aktif: boolean }>(`/hris/kpi?bulan=${bulan.value}`);
    rows.value = d.items;
    inputAktif.value = d.input_aktif;
  } catch (e) {
    alert(e instanceof ApiError ? pesanError(e.code) : 'Gagal memuat.');
  }
}

async function simpan(divisi: string) {
  const items = rows.value
    .find((k) => k.divisi === divisi)
    ?.items.map((it) => ({ nama: it.nama, nilai: draft.value[`${divisi}:${it.nama}`] }))
    .filter((it) => it.nilai != null);
  await api.post('/hris/kpi/realisasi', { divisi, bulan: bulan.value, items });
  await muat();
}

onMounted(muat);
</script>
