<template>
  <div>
    <h1 class="text-xl font-bold text-[#0f3d2e]">Penilaian Atasan</h1>
    <p class="text-sm text-[#5f6b62]">Kepala Divisi menilai tiap anggota, 3-4 aspek skala 1-5, per bulan.</p>
    <div class="mt-4 flex gap-2">
      <input v-model="bulan" type="month" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" @change="muat" />
    </div>
    <div v-for="a in anggota" :key="a.user_id" class="mt-3 rounded-xl border border-[#e2ddd0] bg-white p-4">
      <strong>{{ a.nama }}</strong>
      <div class="mt-2 grid gap-2 sm:grid-cols-2">
        <div v-for="aspek in ASPEK" :key="aspek" class="flex items-center gap-2 text-sm">
          <span class="flex-1">{{ aspek }}</span>
          <select v-model.number="nilai[a.user_id][aspek]" class="rounded border border-[#e2ddd0] p-1">
            <option :value="0">-</option>
            <option v-for="n in [1, 2, 3, 4, 5]" :key="n" :value="n">{{ n }}</option>
          </select>
        </div>
      </div>
      <button class="mt-2 rounded-lg bg-[#0f3d2e] px-3 py-1 text-sm font-bold text-white" @click="simpan(a.user_id)">Simpan</button>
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
const anggota = ref<Array<{ user_id: string; nama: string }>>([]);
const nilai = ref<Record<string, Record<string, number>>>({});
const msg = ref('');

async function muat() {
  msg.value = '';
  try {
    const d = await api.get<{ anggota: typeof anggota.value; nilai: typeof nilai.value }>(
      `/hris/penilaian?bulan=${bulan.value}`,
    );
    anggota.value = d.anggota;
    nilai.value = d.nilai;
    for (const a of anggota.value) {
      nilai.value[a.user_id] ??= Object.fromEntries(ASPEK.map((s) => [s, 0]));
    }
  } catch (e) {
    msg.value = e instanceof ApiError ? pesanError(e.code) : 'Gagal memuat.';
  }
}

async function simpan(userId: string) {
  try {
    await api.put(`/hris/penilaian/${bulan.value}/${userId}`, { aspek: nilai.value[userId] });
    msg.value = 'Penilaian tersimpan.';
  } catch (e) {
    msg.value = e instanceof ApiError ? pesanError(e.code) : 'Gagal menyimpan.';
  }
}

onMounted(muat);
</script>
