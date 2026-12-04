import { URL } from 'node:url';
import { defineConfig, mergeConfig } from 'vite';
import config from './vite.config.ts';

const prefix = '/demo-api';
const user = { id: 'dw-demo', name: 'Rani Demo', no_hp: '080000000001' };
const token = 'local-dw-demo';
const admin = { id: 'admin-demo', name: 'Admin Demo', no_hp: '080000000002' };
const adminToken = 'local-admin-demo';
const permissions = {
  hris: { aktif: true, halaman: { jadwal: true, riwayat: true, upah: true, profil: true } },
  teams: { aktif: true, halaman: { beranda: true, tim: true, pengumuman: true } },
};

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
  const schedule = { ...shift, status: 'DISETUJUI', catatan: 'Jadwal contoh demo lokal' };
  const attendance = { ...shift, ajuan_id: shift.id, hadir: 'HADIR', hadir_sumber: 'ABSEN', absen: { masuk: '09:00', pulang: '17:00', lupa_pulang: false }, dadakan: false, status_dadakan: null, koreksi: null, boleh_koreksi: false };
  const absenDw = { aktif: false, alasan: 'belum_aktif', mulai: '' };

  switch (path) {
    case '/hris/me/today':
      return { siapa: { id: user.id, nama: user.name }, jenis: 'DW', dw_id: user.id, tgl: today, jam: '09:00', waktuServer: Date.now(), shift: null, masuk: null, pulang: null, wajahTerdaftar: true, lokasi: [], perhatian: [], lingkup: '', absen_dw: absenDw };
    case '/hris/me/dw-jadwal':
      return { dw_id: user.id, hari_ini: today, dari: today, sampai: date(1), absen_dw: absenDw, rows: [schedule, { ...schedule, id: 'shift-demo-2', tgl: date(1) }] };
    case '/hris/me/dw-riwayat': {
      const bulan = query.get('bulan') ?? today.slice(0, 7);
      const count = Number(today.startsWith(bulan));
      return { bulan, rows: count ? [attendance] : [], ringkasan: { shift: count, hadir: count, telat: 0, alfa: 0, belum: 0, lupa_pulang: 0, dadakan: 0 } };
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
        if (pathname === '/account/demo-access') {
          if (req.method === 'GET') return send(200, { data: permissions });
          if (!isAdmin) return fail(403, 'forbidden', 'Hanya admin demo yang bisa mengubah akses.');
          if (req.method !== 'PUT') return fail(405, 'validation', 'Metode tidak didukung.');
          const input = await readJson(req);
          if (!(input?.app === 'hris' || input?.app === 'teams') || typeof input.aktif !== 'boolean') {
            return fail(422, 'validation', 'Pilihan akses tidak valid.');
          }
          const app = permissions[input.app];
          if (input.halaman === undefined) app.aktif = input.aktif;
          else if (Object.hasOwn(app.halaman, input.halaman)) app.halaman[input.halaman] = input.aktif;
          else return fail(422, 'validation', 'Halaman demo tidak ditemukan.');
          return send(200, { data: permissions });
        }
        if (!isAdmin && pathname.startsWith('/hris/')) {
          const pages = {
            '/hris/me/dw-jadwal': 'jadwal',
            '/hris/me/dw-riwayat': 'riwayat',
            '/hris/me/dw-koreksi': 'riwayat',
            '/hris/me/dw-upah': 'upah',
          };
          if (!permissions.hris.aktif || (Object.hasOwn(pages, pathname) && !permissions.hris.halaman[pages[pathname]])) {
            return fail(403, 'forbidden', 'Akses HRIS dinonaktifkan.');
          }
        }
        let data = req.method === 'GET' ? sampleData(pathname, searchParams) : undefined;
        if (isAdmin && pathname === '/hris/me/today' && data) {
          data = { ...data, siapa: { id: admin.id, nama: admin.name }, jenis: 'KARYAWAN', lingkup: 'semua', bolehKelola: true };
        }
        return data === undefined
          ? fail(404, 'not_found', 'Fitur ini belum tersedia di demo lokal.')
          : send(200, { data });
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
