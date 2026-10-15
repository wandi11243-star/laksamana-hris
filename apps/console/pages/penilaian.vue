<template>
  <div>
    <h1 class="text-xl font-bold text-[#0f3d2e]">Penilaian Atasan</h1>
    <p class="text-sm text-[#5f6b62]">Kepala Divisi menilai tiap anggota, 3-4 aspek skala 1-5, per bulan.</p>
    <div class="mt-4 flex flex-wrap gap-2">
      <input v-model="userId" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" placeholder="ID anggota (mis. u-dwipa)" />
      <input v-model="bulan" type="month" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" />
    </div>
    <div class="mt-3 rounded-xl border border-[#e2ddd0] bg-white p-4">
      <div class="grid gap-2 sm:grid-cols-2">
        <div v-for="aspek in ASPEK" :key="aspek" class="flex items-center gap-2 text-sm">
          <span class="flex-1">{{ aspek }}</span>
          <select v-model.number="nilai[aspek]" class="rounded border border-[#e2ddd0] p-1">
            <option :value="0">-</option>
            <option v-for="n in [1, 2, 3, 4, 5]" :key="n" :value="n">{{ n }}</option>
          </select>
        </div>
      </div>
      <button class="mt-2 rounded-lg bg-[#0f3d2e] px-3 py-1 text-sm font-bold text-white" @click="simpan">Simpan</button>
    </div>
    <p v-if="msg" class="mt-3 text-sm">{{ msg }}</p>
  </div>
</template>

<script setup lang="ts">
import { ApiError, pesanError } from '@laksamana/api';

definePageMeta({ middleware: 'auth' });

const ASPEK = ['Kerja sama', 'Kualitas kerja', 'Inisiatif', 'Kedisiplinan'];

const api = useApi();
const bulan = ref(new Date().toISOString().slice(0, 7));
const userId = ref('');
const nilai = ref<Record<string, number>>(Object.fromEntries(ASPEK.map((s) => [s, 0])));
const msg = ref('');

async function simpan() {
  msg.value = '';
  if (!userId.value.trim()) {
    msg.value = 'Isi ID anggota yang dinilai.';
    return;
  }
  const aspek: Record<string, number> = {};
  for (const [k, v] of Object.entries(nilai.value)) {
    if (v >= 1 && v <= 5) aspek[k] = v;
  }
  if (Object.keys(aspek).length === 0) {
    msg.value = 'Isi minimal satu aspek (1-5).';
    return;
  }
  try {
    // Server contract: POST /hris/penilaian {user, bulan, aspek}.
    await api.post('/hris/penilaian', { user: userId.value.trim(), bulan: bulan.value, aspek });
    msg.value = 'Penilaian tersimpan.';
  } catch (e) {
    msg.value = e instanceof ApiError ? pesanError(e.code) : 'Gagal menyimpan.';
  }
}
</script>
