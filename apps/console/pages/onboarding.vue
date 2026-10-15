<template>
  <div>
    <h1 class="text-xl font-bold text-[#0f3d2e]">Onboarding</h1>
    <p class="text-sm text-[#5f6b62]">Template checklist per divisi + pantau progres. Materi belajar di Akademi.</p>
    <h2 class="mt-6 font-bold">Template</h2>
    <div class="mt-2 flex flex-wrap gap-2">
      <input v-model="tpl.divisi" class="rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" placeholder="Divisi" />
      <input v-model="langkahBaru" class="flex-1 rounded-lg border border-[#e2ddd0] bg-white p-2 text-sm" placeholder="Langkah baru, Enter untuk tambah" @keyup.enter="tambahLangkah" />
      <button class="rounded-lg bg-[#0f3d2e] px-4 py-2 text-sm font-bold text-white" @click="simpanTpl">Simpan template</button>
    </div>
    <ul class="mt-2 text-sm">
      <li v-for="(l, i) in tpl.langkah" :key="i" class="flex gap-2">
        <span>{{ i + 1 }}. {{ l }}</span>
        <button class="underline" @click="tpl.langkah.splice(i, 1)">hapus</button>
      </li>
    </ul>
    <h2 class="mt-6 font-bold">Progres karyawan</h2>
    <div v-for="o in progres" :key="o.id" class="mt-2 rounded-xl border border-[#e2ddd0] bg-white p-3 text-sm">
      <strong>{{ o.nama }}</strong> (mulai {{ o.mulai }}) - {{ o.maju[0] }}/{{ o.maju[1] }} langkah
    </div>
  </div>
</template>

<script setup lang="ts">
import { ApiError, pesanError } from '@laksamana/api';

definePageMeta({ middleware: 'auth' });

const api = useApi();
const tpl = reactive({ divisi: '', langkah: [] as string[] });
const langkahBaru = ref('');
const progres = ref<Array<{ id: string; nama: string; mulai: string; maju: [number, number] }>>([]);

function tambahLangkah() {
  if (langkahBaru.value.trim()) tpl.langkah.push(langkahBaru.value.trim());
  langkahBaru.value = '';
}

function kunci(s: string): string {
  const k = s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return k === '' ? `langkah-${Date.now()}` : k.slice(0, 64);
}

async function simpanTpl() {
  try {
    // Server contract: {divisi, langkah: [{kunci, judul}], program_akademi_id?}.
    await api.post('/hris/onboarding/templates', {
      divisi: tpl.divisi,
      langkah: tpl.langkah.map((judul) => ({ kunci: kunci(judul), judul })),
    });
    tpl.divisi = '';
    tpl.langkah = [];
  } catch (e) {
    alert(e instanceof ApiError ? pesanError(e.code) : 'Gagal menyimpan.');
  }
}

onMounted(async () => {
  try {
    progres.value = await api.get('/hris/onboarding');
  } catch (e) {
    alert(e instanceof ApiError ? pesanError(e.code) : 'Gagal memuat.');
  }
});
</script>
