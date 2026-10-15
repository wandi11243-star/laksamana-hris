<template>
  <div>
    <h1 class="text-xl font-bold text-[#0f3d2e]">Rekrutmen</h1>

    <h2 class="mt-6 font-bold">Permintaan tenaga</h2>
    <p class="text-sm text-[#5f6b62]">Kepala Divisi mengajukan, HR lalu Owner menyetujui.</p>
    <div class="mt-2 rounded-xl border border-[#e2ddd0] bg-white p-4">
      <div class="grid gap-2 sm:grid-cols-2">
        <input v-model="mint.divisi" class="rounded-lg border border-[#e2ddd0] p-2 text-sm" placeholder="Divisi" />
        <input v-model="mint.posisi" class="rounded-lg border border-[#e2ddd0] p-2 text-sm" placeholder="Posisi" />
        <input v-model.number="mint.jumlah" type="number" min="1" class="rounded-lg border border-[#e2ddd0] p-2 text-sm" placeholder="Jumlah" />
        <select v-model="mint.jenis" class="rounded-lg border border-[#e2ddd0] p-2 text-sm">
          <option value="PENGGANTI">Pengganti</option>
          <option value="TAMBAHAN">Tambahan</option>
        </select>
        <input v-model="mint.dibutuhkan_tgl" type="date" class="rounded-lg border border-[#e2ddd0] p-2 text-sm" />
        <input v-model="mint.alasan" class="rounded-lg border border-[#e2ddd0] p-2 text-sm" placeholder="Alasan" />
      </div>
      <textarea v-model="mint.kualifikasi" class="mt-2 w-full rounded-lg border border-[#e2ddd0] p-2 text-sm" rows="2" placeholder="Kualifikasi" />
      <button class="mt-2 rounded-lg bg-[#0f3d2e] px-4 py-2 text-sm font-bold text-white" @click="ajukan">Ajukan</button>
    </div>
    <div v-for="m in permintaan" :key="m.id" class="mt-2 rounded-xl border border-[#e2ddd0] bg-white p-3 text-sm">
      <strong>{{ m.posisi }}</strong> ({{ m.divisi }}) x{{ m.jumlah }} - {{ m.status }}
      <span v-if="bisaSetuju(m)" class="ml-2">
        <button class="underline" @click="setuju(m.id, true)">Setujui</button> /
        <button class="underline" @click="setuju(m.id, false)">Tolak</button>
      </span>
    </div>

    <h2 class="mt-8 font-bold">Lowongan & pelamar</h2>
    <div v-for="l in lowongan" :key="l.id" class="mt-3 rounded-xl border border-[#e2ddd0] bg-white p-4">
      <div class="flex items-center gap-2">
        <strong>{{ l.posisi }}</strong><span class="text-sm text-[#5f6b62]">({{ l.divisi }})</span>
        <label class="ml-auto cursor-pointer rounded-lg border border-[#0f3d2e] px-3 py-1 text-sm font-bold text-[#0f3d2e]">
          Unggah CV
          <input type="file" accept=".pdf,.docx" multiple class="hidden" @change="(e) => unggah(l.id, e)" />
        </label>
      </div>
      <div class="mt-2 grid gap-2 sm:grid-cols-3">
        <div v-for="t in TAHAP" :key="t" class="rounded-lg bg-[#faf8f2] p-2">
          <p class="text-xs font-bold">{{ t }}</p>
          <div v-for="p in pelamar[l.id]?.filter((x) => x.tahap === t) ?? []" :key="p.id" class="mt-1 rounded border border-[#e2ddd0] bg-white p-2 text-xs">
            <p class="font-bold">{{ p.nama }}</p>
            <p v-if="p.skrining?.skor != null">Skor AI {{ p.skrining.skor }}: {{ p.skrining.ringkasan }}</p>
            <div class="mt-1 flex gap-1">
              <button class="underline" @click="geser(p, 1)">Maju</button>
              <button class="underline" @click="tapis(p.id, l.id)">Tapis AI</button>
              <button class="underline" @click="hapusPelamar(p.id, l.id)">Hapus</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ApiError, pesanError, type Lowongan, type TahapPelamar } from '@laksamana/api';

definePageMeta({ middleware: 'auth' });

const TAHAP: TahapPelamar[] = ['BARU', 'DISARING', 'INTERVIEW', 'DITAWARI', 'DITERIMA', 'DITOLAK'];

interface Minta {
  id: string;
  divisi: string;
  posisi: string;
  jumlah: number;
  jenis: string;
  status: string;
}

interface PelamarRow {
  id: string;
  nama: string;
  tahap: TahapPelamar;
  skrining: { skor: number | null; ringkasan: string | null } | null;
}

const api = useApi();
const auth = useAuth();
const permintaan = ref<Minta[]>([]);
const lowongan = ref<Lowongan[]>([]);
const pelamar = ref<Record<string, PelamarRow[]>>({});
const mint = reactive({ divisi: '', posisi: '', jumlah: 1, jenis: 'PENGGANTI', dibutuhkan_tgl: '', alasan: '', kualifikasi: '' });

async function muat() {
  try {
    // Server contract: /hris/permintaan, /hris/lowongan, /hris/pelamar?lowongan=.
    permintaan.value = await api.get('/hris/permintaan');
    lowongan.value = await api.get('/hris/lowongan');
    for (const l of lowongan.value) {
      pelamar.value[l.id] = await api.get(`/hris/pelamar?lowongan=${l.id}`);
    }
  } catch (e) {
    alert(e instanceof ApiError ? pesanError(e.code) : 'Gagal memuat.');
  }
}

async function ajukan() {
  await api.post('/hris/permintaan', { ...mint });
  Object.assign(mint, { divisi: '', posisi: '', jumlah: 1, alasan: '', kualifikasi: '' });
  await muat();
}

function bisaSetuju(m: Minta): boolean {
  if (m.status === 'MENUNGGU_HR') return auth.isHr.value;
  if (m.status === 'MENUNGGU_OWNER') return auth.peran.value === 'owner';
  return false;
}

async function setuju(id: string, ok: boolean) {
  // Server contract: {status: DISETUJUI|DITOLAK, nota?}.
  await api.post(`/hris/permintaan/${id}/decision`, { status: ok ? 'DISETUJUI' : 'DITOLAK' });
  await muat();
}

function bacaBerkas(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('baca'));
    r.readAsDataURL(file);
  });
}

async function unggah(lowonganId: string, ev: Event) {
  const files = (ev.target as HTMLInputElement).files;
  if (!files?.length) return;
  try {
    // Server contract: POST /hris/pelamar {lowongan_id, nama, cv (base64), cv_nama?}.
    for (const f of files) {
      const nama = f.name.replace(/\.[^.]+$/, '') || 'Pelamar';
      await api.post('/hris/pelamar', {
        lowongan_id: lowonganId,
        nama,
        cv: await bacaBerkas(f),
        cv_nama: f.name,
      });
    }
    pelamar.value[lowonganId] = await api.get(`/hris/pelamar?lowongan=${lowonganId}`);
  } catch (e) {
    alert(e instanceof ApiError ? pesanError(e.code) : 'Gagal mengunggah.');
  }
}

async function tapis(id: string, lowonganId: string) {
  try {
    // Server contract: POST /hris/pelamar/{id}/screen (503 bila AI belum dikonfigurasi).
    await api.post(`/hris/pelamar/${id}/screen`, {});
    pelamar.value[lowonganId] = await api.get(`/hris/pelamar?lowongan=${lowonganId}`);
  } catch (e) {
    alert(e instanceof ApiError ? pesanError(e.code) : 'Gagal menapis.');
  }
}

async function geser(p: { id: string; tahap: TahapPelamar }, arah: 1 | -1) {
  const i = TAHAP.indexOf(p.tahap) + arah;
  if (i < 0 || i >= TAHAP.length) return;
  // Server contract: POST /hris/pelamar/{id}/tahap {tahap} (maju saja).
  await api.post(`/hris/pelamar/${p.id}/tahap`, { tahap: TAHAP[i] });
  await muat();
}

async function hapusPelamar(id: string, lowonganId: string) {
  if (!confirm('Hapus data pelamar ini permanen?')) return;
  await api.del(`/hris/pelamar/${id}`);
  pelamar.value[lowonganId] = pelamar.value[lowonganId].filter((x) => x.id !== id);
}

onMounted(muat);
</script>
