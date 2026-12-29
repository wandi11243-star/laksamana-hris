import { readFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import process from 'node:process';
import { URL } from 'node:url';
import { defineConfig, mergeConfig } from 'vite';
import config from './vite.config.ts';
import { contohKelola, halamankan, hari, hitungContoh, idShiftUpahDemo, upahSetujuDemo } from './vite.demo.data.mjs';
import { contohRekrutmen, pindahContoh } from './vite.demo.rekrutmen.mjs';

const prefix = '/demo-api';
const user = { id: 'dw-demo', name: 'Rani Demo', no_hp: '080000000001' };
const token = 'local-dw-demo';
const admin = { id: 'admin-demo', name: 'Admin Demo', no_hp: '080000000002' };
const adminToken = 'local-admin-demo';
// Kelola Akses data for the demo, kept in memory until the server restarts.
const modul = [['hris', 'HRIS'], ['jadwal', 'Jadwal'], ['reservasi', 'Reservasi'], ['finance', 'Finance'], ['stock', 'Stock'], ['event', 'Event']]
  .map(([key, label]) => ({ key, label, active: true }));
const akun = [
  { id: admin.id, name: admin.name, username: 'admin', keterangan: 'HRD', active: true, modules: modul.map((m) => m.key), adminModules: ['*'] },
  { id: 'u-budi', name: 'Budi Demo', username: 'budi', keterangan: 'Barista', active: true, modules: ['hris', 'jadwal'], adminModules: [] },
  { id: 'u-sari', name: 'Sari Demo', username: 'sari', keterangan: 'Kasir', active: true, modules: ['hris', 'reservasi'], adminModules: [] },
  { id: 'u-doni', name: 'Doni Demo', username: 'doni', keterangan: 'Kitchen', active: false, modules: ['hris'], adminModules: [] },
];
const dwDemo = {
  setting: { tarif: { floor: 20000 }, jamDasar: 8 },
  permintaan: [],
  ajuan: [{ id: 'AJ0', dwId: 'DW1', tgl: hari(), m: '09:00', s: '17:00', divisi: 'floor', posisi: 'Waiter', catatan: '', status: 'DISETUJUI', dibuatAt: 1, dibuatOleh: 'Admin Demo', hadir: '', hadirNota: '', hadirOleh: '', hadirAt: 0, putusAt: 1, putusOleh: 'Admin Demo', putusNota: '', permintaanId: '' }, { id: 'AJ1', dwId: 'DW1', tgl: hari(1), m: '09:00', s: '17:00', divisi: 'floor', posisi: 'Waiter', catatan: 'Akhir pekan', status: 'DISETUJUI', dibuatAt: 1, dibuatOleh: 'Admin Demo', hadir: '', hadirNota: '', hadirOleh: '', hadirAt: 0, putusAt: 1, putusOleh: 'Admin Demo', putusNota: '', permintaanId: '' }],
  pekerja: [{ id: 'DW1', nama: user.name, gender: 'P', area: 'Pekanbaru', status: 'AKTIF', divisi: 'floor', posisi: 'Waiter', skill: '', dibuatAt: 1, terakhirKerja: hari(-2), kerjaBulanIni: 3, hp: user.no_hp, akun: { ada: true, status: 'AKTIF' } }],
  peran: { hrd: 1, head: 0, lihat: 1, admin: 1, nama: admin.name, divisi: [] },
};
const ditutup = {};
let izinAbsen = [];
const idDw = 'dw:DW1';
// Face + punches of the DW demo, in memory: the face starts unregistered so
// Daftar Wajah and Absen can be tried end to end (restart = back to zero).
const wajahDemo = { descriptors: [] };
const absenDemo = { masuk: null, pulang: null };
// Corrections of the DW demo with their photo, in memory.
const koreksiDemo = [];
const barisKoreksi = ({ foto, ...k }) => ({ ...k, ada_foto: Boolean(foto) });
// Photos are read by the real face service (no face = refused there).
const LAYANAN_WAJAH = process.env.DEMO_FACE_URL ?? 'https://hris.laksamanamuda.id/face';

// Same rule as the API: a punch needs a readable face (32+ numbers).
const adaWajah = (d) => Array.isArray(d) && d.length >= 32 && d.every((v) => typeof v === 'number' && Number.isFinite(v));
const jarakCosine = (a, b) => {
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; }
  return 1 - ab / (Math.sqrt(aa) * Math.sqrt(bb) || 1);
};
// auraface-v1 threshold of the API's FaceMatcher.
const cocokWajah = (d) => wajahDemo.descriptors.some((x) => x.length === d.length && jarakCosine(x, d) <= 0.6);

async function readJson(req) {
  let body = '';
  for await (const chunk of req) body += chunk;
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}
const date = (offset = 0, from = Date.now()) => new Date(from + (offset * 86400000) + 25200000).toISOString().slice(0, 10);

function sampleData(path, query) {
  const today = date();
  const shift = { id: 'shift-demo', tgl: today, mulai: '09:00', selesai: '17:00', divisi: 'Operasional', posisi: 'Kru Acara' };
  const absenDw = { aktif: true, alasan: '', mulai: '' };
  // A fortnight of sample days: past ones carry an outcome, today and later are still open.
  const hasil = [
    ['HADIR', '09:00', '17:02'], ['TELAT', '09:25', '17:00'], ['HADIR', '08:58', '17:10'], ['ALFA', null, null],
    ['HADIR', '09:01', '16:58'], ['TELAT', '09:12', null], ['HADIR', '09:00', '17:00'],
  ];
  // Every day from a week ago to a month ahead, one day off a week.
  const hariKerja = Array.from({ length: 38 }, (_, i) => i - 7).filter((o) => ((o % 7) + 7) % 7 !== 3);
  const contoh = hariKerja.map((o, i) => {
    const lewat = o < 0;
    const [hadir, masuk, pulang] = lewat ? hasil[i % hasil.length] : ['', null, null];
    const mulai = i % 3 === 2 ? '13:00' : '09:00';
    const selesai = i % 3 === 2 ? '21:00' : '17:00';
    return {
      id: `shift-demo-${o}`, ajuan_id: `shift-demo-${o}`, tgl: date(o), mulai, selesai, divisi: i % 4 === 3 ? 'kitchen' : 'floor', posisi: i % 4 === 3 ? 'Helper' : 'Waiter',
      status: 'DISETUJUI', catatan: '', hadir, hadir_sumber: lewat ? 'ABSEN' : undefined,
      absen: masuk ? { masuk, pulang, lupa_pulang: pulang === null } : null,
      dadakan: false, status_dadakan: null, koreksi: null, boleh_koreksi: lewat && (hadir === 'ALFA' || (masuk && !pulang)),
    };
  });
  const barisHariIni = contoh.filter((c) => c.tgl === today);

  switch (path) {
    case '/hris/me/today':
      return { siapa: { id: user.id, nama: user.name }, jenis: 'DW', dw_id: user.id, tgl: today, jam: '09:00', waktuServer: Date.now(), shift: null, masuk: null, pulang: null, wajahTerdaftar: true, lokasi: [], perhatian: [], lingkup: '', absen_dw: absenDw, ajuan_hari_ini: barisHariIni };
    case '/hris/me/dw-jadwal':
      return { dw_id: user.id, hari_ini: today, dari: date(-7), sampai: date(30), absen_dw: absenDw, rows: contoh };
    case '/hris/me/dw-riwayat': {
      const bulan = query.get('bulan') ?? today.slice(0, 7);
      const rows = contoh.filter((c) => c.tgl.startsWith(bulan) && c.tgl <= today);
      const hitung = (h) => rows.filter((r) => r.hadir === h).length;
      for (const r of rows) {
        const k = koreksiDemo.find((x) => x.ajuan_id === r.ajuan_id && x.status === 'MENUNGGU');
        if (k) Object.assign(r, { koreksi: { id: k.id, jenis: k.jenis, status: k.status }, boleh_koreksi: false });
      }
      return { bulan, rows, ringkasan: { shift: rows.length, hadir: hitung('HADIR'), telat: hitung('TELAT'), alfa: hitung('ALFA'), belum: hitung(''), lupa_pulang: rows.filter((r) => r.absen && !r.absen.pulang).length, dadakan: 0 } };
    }
    case '/hris/me/dw-upah': {
      const selected = Date.parse(query.get('minggu') ?? today);
      const timestamp = Number.isFinite(selected) ? selected : Date.parse(today);
      const offset = (new Date(timestamp).getUTCDay() + 6) % 7;
      const dari = date(-offset, timestamp);
      const sampai = date(6 - offset, timestamp);
      // Same shift as the admin's Upah Parttime: the amount shows once approved there.
      const id = idShiftUpahDemo(dari);
      const disetujui = upahSetujuDemo.has(id);
      const rincian = [{ ...shift, tgl: dari, ajuan_id: id, jam: 8, tarif: disetujui ? 20000 : null, tambahan: disetujui ? 0 : null,
        jumlah: disetujui ? 160000 : null, hadir: 'HADIR', dibayar: true, disetujui }];
      return { minggu: { dari, sampai }, total: disetujui ? 160000 : 0, shift_dibayar: 1, menunggu_setuju: disetujui ? 0 : 1, rincian,
        status_bayar: 'BELUM', catatan_bayar: null };
    }
    case '/hris/me/dw-koreksi':
      return koreksiDemo.map(barisKoreksi);
    default:
      return undefined;
  }
}

function demoApi() {
  return {
    name: 'local-dw-demo',
    configureServer(server) {
      // The face service, proxied server-side (no CORS, real detection).
      server.middlewares.use(prefix + '/face', async (req, res) => {
        let body = '';
        for await (const chunk of req) body += chunk;
        try {
          const r = await globalThis.fetch(LAYANAN_WAJAH + req.url, { method: req.method, headers: { 'Content-Type': 'application/json' },
            body: req.method === 'GET' ? undefined : body });
          res.writeHead(r.status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(await r.text());
        } catch {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: { code: 'sibuk', message: 'Pengenal wajah tidak bisa dihubungi.' } }));
        }
      });
      server.middlewares.use(prefix, async (req, res) => {
        const { pathname, searchParams } = new URL(req.url, 'http://localhost');
        const send = (status, payload) => {
          res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify(payload));
        };
        const fail = (status, code, message) => send(status, { error: { code, message } });

        if (req.method === 'POST' && pathname === '/auth/login') {
          const input = await readJson(req);
          if (input?.login === admin.no_hp && input?.pin === '135790') {
            return send(200, { data: { token: adminToken, user: admin } });
          }
          const namaDw = String(input?.login ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
          return (input?.login === user.no_hp || namaDw === 'ranidemo') && input?.pin === '246810'
            ? send(200, { data: { token, user } })
            : fail(401, 'invalid_credentials', 'Nomor HP atau PIN demo salah.');
        }

        const isAdmin = req.headers.authorization === 'Bearer ' + adminToken;
        if (!isAdmin && req.headers.authorization !== 'Bearer ' + token) {
          return fail(401, 'unauthenticated', 'Masuk dulu dengan akun demo.');
        }
        // The demo accepts any new PIN but keeps the printed one for the next login.
        if (req.method === 'PUT' && pathname === '/me/pin') return send(200, { data: { changed: true } });
        if (req.method === 'POST' && pathname === '/auth/logout') return send(200, { data: null });
        if (req.method === 'GET' && pathname === '/me') {
          return send(200, { data: isAdmin ? { ...admin, adminModules: ['*'] } : { ...user, adminModules: [] } });
        }
        const butuhAdmin = pathname.startsWith('/account/') || pathname === '/hris/akses-halaman' || pathname === '/hris/akses-absen' || pathname === '/dw/overview';
        if (butuhAdmin) {
          if (!isAdmin) return fail(403, 'forbidden', 'Hanya superadmin demo.');
          if (req.method === 'GET') {
            const isi = { '/account/users': akun, '/account/modules': modul, '/hris/akses-halaman': ditutup, '/hris/akses-absen': { userIds: izinAbsen }, '/dw/overview': dwDemo }[pathname];
            return isi ? send(200, { data: isi }) : fail(404, 'not_found', 'Tidak ada di demo.');
          }
          if (req.method !== 'PUT') return fail(405, 'validation_failed', 'Metode tidak didukung.');
          const input = await readJson(req);
          if (pathname === '/hris/akses-absen') {
            const { userId, boleh } = input;
            izinAbsen = [...izinAbsen.filter((id) => id !== userId), ...(boleh ? [userId] : [])];
            return send(200, { data: { userIds: izinAbsen } });
          }
          if (pathname === '/hris/akses-halaman') {
            if (!input?.userId || !input.halaman) return fail(422, 'validation_failed', 'Isian tidak lengkap.');
            const sisa = (ditutup[input.userId] ?? []).filter((h) => h !== input.halaman);
            if (!input.boleh) sisa.push(input.halaman);
            if (sisa.length) ditutup[input.userId] = sisa;
            else delete ditutup[input.userId];
            return send(200, { data: { userId: input.userId, halamanDitutup: sisa } });
          }
          const cocok = /^\/account\/users\/([^/]+)\/(active|access|admin)$/.exec(pathname);
          const orang = cocok && akun.find((u) => u.id === decodeURIComponent(cocok[1]));
          if (!orang) return fail(404, 'not_found', 'Akun tidak ada.');
          if (cocok[2] === 'active') {
            if (orang.id === admin.id && !input.active) return fail(422, 'cannot_deactivate_self', 'cannot_deactivate_self');
            orang.active = input.active === true;
          } else {
            const daftar = cocok[2] === 'admin' ? 'adminModules' : 'modules';
            const nyala = cocok[2] === 'admin' ? input.admin : input.access;
            orang[daftar] = orang[daftar].filter((k) => k !== input.module).concat(nyala ? [input.module] : []);
          }
          return send(200, { data: {} });
        }
        const fotoKoreksi = /^\/hris\/koreksi-absen\/([^/]+)\/foto$/.exec(pathname);
        if (req.method === 'GET' && fotoKoreksi) {
          const k = koreksiDemo.find((x) => x.id === fotoKoreksi[1]);
          if (!k?.foto) return fail(404, 'not_found', 'Foto tidak ada.');
          res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' });
          return res.end(Buffer.from(k.foto, 'base64'));
        }
        if (req.method === 'POST' && !isAdmin && pathname === '/hris/me/dw-koreksi') {
          const input = await readJson(req);
          if (!input?.foto) return fail(422, 'foto_wajib', 'Lampirkan foto sebagai bukti absen.');
          const k = { id: `K${koreksiDemo.length + 1}`, ajuan_id: input.ajuan_id, tgl: date(Number(String(input.ajuan_id).replace('shift-demo-', '')) || 0),
            jenis: input.jenis, jam_masuk: input.jam_masuk ?? null, jam_pulang: input.jam_pulang ?? null, alasan: input.alasan,
            status: 'MENUNGGU', catatan_hrd: null, dibuat: Date.now(), foto: input.foto };
          koreksiDemo.unshift(k);
          return send(201, { data: barisKoreksi(k) });
        }
        const putus = /^\/hris\/(?:me\/dw-koreksi|dw\/koreksi)\/([^/]+)\/(batal|putus)$/.exec(pathname);
        if (req.method === 'POST' && putus) {
          const k = koreksiDemo.find((x) => x.id === putus[1]);
          if (!k) return fail(404, 'not_found', 'Koreksi tidak ada.');
          const input = await readJson(req);
          k.status = putus[2] === 'batal' ? 'DIBATALKAN' : input?.keputusan === 'TOLAK' ? 'DITOLAK' : 'DISETUJUI';
          k.catatan_hrd = input?.catatan ?? null;
          return send(200, { data: barisKoreksi(k) });
        }
        if (req.method === 'GET' && isAdmin && pathname === '/hris/dw/koreksi') {
          return send(200, { data: koreksiDemo.filter((k) => searchParams.get('status') !== 'MENUNGGU' || k.status === 'MENUNGGU')
            .map((k) => ({ ...barisKoreksi(k), nama: user.name, dw_id: 'DW1', hp: user.no_hp, mulai: '09:00', selesai: '17:00',
              divisi: 'floor', posisi: 'Waiter', hadir: k.jenis === 'HADIR' ? 'ALFA' : 'HADIR', absen: null, diputus_oleh: null })) });
        }
        let data = req.method === 'GET' ? sampleData(pathname, searchParams) : undefined;
        if (isAdmin && pathname === '/hris/me/today' && data) {
          data = { ...data, siapa: { id: admin.id, nama: admin.name }, jenis: 'KARYAWAN', lingkup: 'semua', bolehKelola: true, bolehFinance: true, bolehPengumuman: true, bolehSetujuRekrutmen: true, bolehAturKomponen: true, halamanDitutup: ditutup[admin.id] ?? [] };
        } else if (pathname === '/hris/me/today' && data) {
          const terdaftar = wajahDemo.descriptors.length > 0;
          const baris = data.ajuan_hari_ini.map((r) => ({ ...r, absen: absenDemo.masuk
            ? { masuk: absenDemo.masuk.jam, pulang: absenDemo.pulang?.jam ?? null, lupa_pulang: false } : null }));
          data = { ...data, halamanDitutup: ditutup[idDw] ?? [], wajahTerdaftar: terdaftar,
            masuk: absenDemo.masuk, pulang: absenDemo.pulang, ajuan_hari_ini: baris };
        }
        if (!isAdmin && pathname === '/hris/dw/DW1/akun' && data) data = { ...data, wajah_terdaftar: wajahDemo.descriptors.length > 0 };
        if (data !== undefined) return send(200, { data });
        if (req.method === 'POST' && !isAdmin) {
          const hasil = await absenDemoPost(pathname, await readJson(req));
          if (hasil) return hasil[0] >= 400 ? fail(hasil[0], hasil[1].code, hasil[1].message) : send(hasil[0], { data: hasil[1] });
        }
        const tandai = /^\/hris\/upah-harian\/[^/]+\/tandai$/.exec(pathname);
        if (req.method === 'POST' && isAdmin && tandai) {
          const { kunci, nyala } = await readJson(req);
          return send(200, { data: { kunci, nyala: nyala === true, lunas: nyala === true ? { at: Date.now(), oleh: admin.name } : null } });
        }
        if (req.method === 'POST' && isAdmin && /^\/hris\/upah-harian\/[^/]+\/setujui$/.test(pathname)) {
          const { ajuan_ids: ids = [], nyala } = await readJson(req);
          const setuju = {};
          for (const id of ids) {
            if (nyala === true) upahSetujuDemo.set(id, { at: Date.now(), oleh: admin.name });
            else upahSetujuDemo.delete(id);
            setuju[id] = upahSetujuDemo.get(id) ?? null;
          }
          return send(200, { data: { nyala: nyala === true, setuju } });
        }
        if (req.method === 'POST' && isAdmin && pathname.endsWith('/tahap')) {
          const pindah = pindahContoh(pathname, await readJson(req));
          if (pindah) return pindah.galat ? fail(...pindah.galat) : send(200, { data: pindah.data });
        }
        if (req.method === 'POST' && isAdmin) {
          const hitung = hitungContoh(pathname, await readJson(req));
          if (hitung) return send(200, { data: hitung });
        }
        if (req.method !== 'GET') return fail(422, 'demo_baca_saja', 'Demo lokal hanya untuk melihat; perubahan ini tidak disimpan.');
        // DW lists of the Kelola screens, one page at a time like the API.
        const daftarDw = { '/dw/workers': dwDemo.pekerja, '/dw/requests': dwDemo.permintaan, '/dw/assignments': dwDemo.ajuan }[pathname];
        if (isAdmin && daftarDw) return send(200, halamankan({ data: daftarDw }, searchParams));
        const contoh = isAdmin ? (contohRekrutmen(pathname, searchParams) ?? contohKelola(pathname, searchParams)) : undefined;
        return contoh ? send(200, contoh) : fail(404, 'not_found', 'Fitur ini belum tersedia di demo lokal.');
      });
    },
  };
}

/** Face enrolment and punches of the DW demo; null = not handled here. */
async function absenDemoPost(pathname, input) {
  const sekarang = new Date(Date.now() + 25200000);
  const jam = sekarang.toISOString().slice(11, 16);
  if (pathname === '/hris/faces/me') {
    const semua = Array.isArray(input?.descriptors) ? input.descriptors : [input?.descriptor];
    if (!semua.every(adaWajah)) return [422, { code: 'validation_failed', message: 'Wajah tidak terbaca. Ulangi daftar wajah.' }];
    wajahDemo.descriptors = semua;
    return [201, { user_id: idDw, jumlah_descriptor: semua.length }];
  }
  if (pathname === '/hris/faces/me/cek') {
    if (!adaWajah(input?.descriptor)) return [422, { code: 'wajah_tidak_terbaca', message: 'Wajah tidak terbaca di foto.' }];
    return [200, { terdaftar: wajahDemo.descriptors.length > 0, cocok: cocokWajah(input.descriptor) }];
  }
  if (pathname === '/hris/punches') {
    if (!adaWajah(input?.descriptor)) {
      return [422, { code: 'wajah_tidak_terbaca', message: 'Wajah tidak terbaca di foto. Hadap kamera di tempat terang lalu foto ulang.' }];
    }
    const arah = input.arah === 'PULANG' ? 'PULANG' : 'MASUK';
    if (arah === 'MASUK' && absenDemo.masuk) return [200, { duplikat: true, punch: absenDemo.masuk, wajahTerdaftar: true }];
    const terdaftar = wajahDemo.descriptors.length > 0;
    const ok = terdaftar && cocokWajah(input.descriptor);
    const alasan = ok ? [] : [terdaftar ? 'WAJAH' : 'WAJAH_KOSONG'];
    if (alasan.length && !String(input.alasan ?? '').trim()) {
      return [422, { code: 'validation_failed', message: 'Absen ini di luar ketentuan, jadi harus disertai alasan untuk diajukan.' }];
    }
    const punch = {
      id: `demo-${arah}`, user_id: idDw, nama: user.name, divisi: 'Floor', tanggal_kerja: date(), arah, waktu: Date.now(), jam,
      lokasi_id: null, jarak_m: -1, dalam_area: true, shift_kode: '', shift_mulai: '09:00', shift_selesai: '17:00', lintas_hari: false,
      shift_sumber: 'ROSTER', dalam_shift: true, skor_wajah: null, wajah_ok: ok, status: ok ? 'VALID' : 'MENUNGGU', alasan_antrean: alasan,
      alasan_kru: String(input.alasan ?? ''), diputus_oleh: '', diputus_at: 0, nota: '', berubah: Date.now(), ada_foto: true, foto_url: null,
      telat_menit: null, pulang_awal: false, kurang_menit: 0, target_menit: null, durasi_menit: null, curiga: [],
    };
    absenDemo[arah === 'MASUK' ? 'masuk' : 'pulang'] = punch;
    return [201, { duplikat: false, punch, wajahTerdaftar: terdaftar }];
  }
  return null;
}

export default defineConfig(({ command }) => {
  if (command !== 'serve') throw new Error('This configuration only supports local development.');
  return mergeConfig(config, {
    define: { 'import.meta.env.VITE_AKSES_DEMO': JSON.stringify('1'), __API_BASE_URL__: JSON.stringify(prefix), __FACE_BASE_URL__: JSON.stringify(prefix + '/face') },
    plugins: [demoApi()],
    // A phone's camera needs HTTPS: DEMO_HTTPS_CERT/KEY point at a local
    // self-signed pair (never committed).
    server: { host: '127.0.0.1', port: 5175, strictPort: true,
      ...(process.env.DEMO_HTTPS_CERT && process.env.DEMO_HTTPS_KEY
        ? { https: { cert: readFileSync(process.env.DEMO_HTTPS_CERT), key: readFileSync(process.env.DEMO_HTTPS_KEY) } } : {}) },
  });
});
