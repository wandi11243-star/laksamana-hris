import { URL } from 'node:url';
import { defineConfig, mergeConfig } from 'vite';
import config from './vite.config.ts';
import { contohKelola, hari, hitungContoh } from './vite.demo.data.mjs';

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
const idDw = 'dw:DW1';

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
  const hariKerja = [-7, -6, -5, -3, -2, -1, 0, 1, 2, 4, 5, 8, 9, 11];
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
      return { bulan, rows, ringkasan: { shift: rows.length, hadir: hitung('HADIR'), telat: hitung('TELAT'), alfa: hitung('ALFA'), belum: hitung(''), lupa_pulang: rows.filter((r) => r.absen && !r.absen.pulang).length, dadakan: 0 } };
    }
    case '/hris/me/dw-upah': {
      const selected = Date.parse(query.get('minggu') ?? today);
      const timestamp = Number.isFinite(selected) ? selected : Date.parse(today);
      const offset = (new Date(timestamp).getUTCDay() + 6) % 7;
      const dari = date(-offset, timestamp);
      const sampai = date(6 - offset, timestamp);
      const hasShift = dari <= today && today <= sampai;
      const rincian = hasShift ? [{ ...shift, ajuan_id: shift.id, jam: 8, tarif: 20000, tambahan: 0, jumlah: 160000, hadir: 'HADIR', dibayar: false }] : [];
      return { minggu: { dari, sampai }, total: hasShift ? 160000 : 0, shift_dibayar: 0, rincian, status_bayar: 'BELUM', catatan_bayar: hasShift ? 'Upah contoh demo lokal' : null };
    }
    case '/hris/me/dw-koreksi':
      return [];
    default:
      return undefined;
  }
}

function demoApi() {
  return {
    name: 'local-dw-demo',
    configureServer(server) {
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
          return input?.login === user.no_hp && input?.pin === '246810'
            ? send(200, { data: { token, user } })
            : fail(401, 'invalid_credentials', 'Nomor HP atau PIN demo salah.');
        }

        const isAdmin = req.headers.authorization === 'Bearer ' + adminToken;
        if (!isAdmin && req.headers.authorization !== 'Bearer ' + token) {
          return fail(401, 'unauthenticated', 'Masuk dulu dengan akun demo.');
        }
        if (req.method === 'POST' && pathname === '/auth/logout') return send(200, { data: null });
        if (req.method === 'GET' && pathname === '/me') {
          return send(200, { data: isAdmin ? { ...admin, adminModules: ['*'] } : { ...user, adminModules: [] } });
        }
        const butuhAdmin = pathname.startsWith('/account/') || pathname === '/hris/akses-halaman' || pathname === '/dw/overview';
        if (butuhAdmin) {
          if (!isAdmin) return fail(403, 'forbidden', 'Hanya superadmin demo.');
          if (req.method === 'GET') {
            const isi = { '/account/users': akun, '/account/modules': modul, '/hris/akses-halaman': ditutup, '/dw/overview': dwDemo }[pathname];
            return isi ? send(200, { data: isi }) : fail(404, 'not_found', 'Tidak ada di demo.');
          }
          if (req.method !== 'PUT') return fail(405, 'validation_failed', 'Metode tidak didukung.');
          const input = await readJson(req);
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
        let data = req.method === 'GET' ? sampleData(pathname, searchParams) : undefined;
        if (isAdmin && pathname === '/hris/me/today' && data) {
          data = { ...data, siapa: { id: admin.id, nama: admin.name }, jenis: 'KARYAWAN', lingkup: 'semua', bolehKelola: true, bolehFinance: true, bolehPengumuman: true, bolehSetujuRekrutmen: true, bolehAturKomponen: true, halamanDitutup: ditutup[admin.id] ?? [] };
        } else if (pathname === '/hris/me/today' && data) {
          data = { ...data, halamanDitutup: ditutup[idDw] ?? [] };
        }
        if (data !== undefined) return send(200, { data });
        const tandai = /^\/hris\/upah-harian\/[^/]+\/tandai$/.exec(pathname);
        if (req.method === 'POST' && isAdmin && tandai) {
          const { kunci, nyala } = await readJson(req);
          return send(200, { data: { kunci, nyala: nyala === true, lunas: nyala === true ? { at: Date.now(), oleh: admin.name } : null } });
        }
        if (req.method === 'POST' && isAdmin) {
          const hitung = hitungContoh(pathname, await readJson(req));
          if (hitung) return send(200, { data: hitung });
        }
        if (req.method !== 'GET') return fail(422, 'demo_baca_saja', 'Demo lokal hanya untuk melihat; perubahan ini tidak disimpan.');
        const contoh = isAdmin ? contohKelola(pathname, searchParams) : undefined;
        return contoh ? send(200, contoh) : fail(404, 'not_found', 'Fitur ini belum tersedia di demo lokal.');
      });
    },
  };
}

export default defineConfig(({ command }) => {
  if (command !== 'serve') throw new Error('This configuration only supports local development.');
  return mergeConfig(config, {
    define: { 'import.meta.env.VITE_AKSES_DEMO': JSON.stringify('1'), __API_BASE_URL__: JSON.stringify(prefix), __FACE_BASE_URL__: JSON.stringify(prefix + '/face') },
    plugins: [demoApi()],
    server: { host: '127.0.0.1', port: 5175, strictPort: true },
  });
});
