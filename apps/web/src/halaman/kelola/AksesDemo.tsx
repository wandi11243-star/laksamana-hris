import { useState } from 'react';
import { Card } from '@/komponen/ui/card';
import { Button } from '@/komponen/ui/button';
import { Switch } from '@/komponen/ui/switch';
import { useAuth } from '@/lib/auth';
import { klien } from '@/lib/api';
import { useQueryAman } from '@/lib/query-aman';

type App = 'hris' | 'teams';
type Izin = Record<App, { aktif: boolean; halaman: Record<string, boolean> }>;

const menu = {
  hris: { jadwal: 'Jadwal saya', riwayat: 'Riwayat', upah: 'Upah saya', profil: 'Profil' },
  teams: { beranda: 'Beranda', tim: 'Tim', pengumuman: 'Pengumuman' },
};

export function AksesDemo() {
  const { keluar } = useAuth();
  const [app, setApp] = useState<App>('hris');
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState('');
  const akses = useQueryAman(['demo-akses'], () => klien.get<Izin>('/account/demo-access'));
  const izin = akses.data;
  const lain = app === 'hris' ? 'teams' : 'hris';

  async function ubah(target: App, aktif: boolean, halaman?: string) {
    setSibuk(true);
    setPesan('');
    try {
      await klien.put('/account/demo-access', { app: target, aktif, halaman });
      const hasil = await akses.refetch();
      setPesan(hasil.isSuccess ? 'Pengaturan tersimpan.' : 'Pengaturan tersimpan. Muat ulang untuk melihatnya.');
    } catch {
      setPesan('Pengaturan gagal disimpan. Coba lagi.');
    } finally {
      setSibuk(false);
    }
  }

  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold text-ink">Kelola akses</h1>
        <Button variant="outline" onPress={() => void keluar()}>Keluar</Button>
      </div>
      <p className="text-sm text-steel">Simulasi akses HRIS dan Teams untuk Rani Demo.</p>
      <div role="group" aria-label="Aplikasi yang sedang dikelola" className="flex flex-wrap gap-2">
        <Button variant={app === 'hris' ? 'default' : 'outline'} aria-pressed={app === 'hris'} onPress={() => setApp('hris')}>Dari HRIS</Button>
        <Button variant={app === 'teams' ? 'default' : 'outline'} aria-pressed={app === 'teams'} onPress={() => setApp('teams')}>Dari Teams</Button>
      </div>
      {akses.isPending && <p role="status">Memuat akses…</p>}
      {akses.isError && <p role="alert">Akses tidak tersedia untuk akun ini.</p>}
      {izin && (
        <>
          <Card className="flex flex-col gap-2">
            <h2 className="font-semibold">Akses aplikasi</h2>
            <Switch isSelected={izin[lain].aktif} isDisabled={sibuk} onChange={(v) => void ubah(lain, v)}>
              {lain === 'teams' ? 'Izinkan masuk ke Teams' : 'Izinkan masuk ke HRIS'}
            </Switch>
          </Card>
          <Card className="flex flex-col gap-2">
            <h2 className="font-semibold">Halaman {app === 'hris' ? 'HRIS' : 'Teams'}</h2>
            {Object.entries(menu[app]).map(([id, label]) => (
              <Switch key={id} isSelected={izin[app].halaman[id]} isDisabled={sibuk} onChange={(v) => void ubah(app, v, id)}>
                {label}
              </Switch>
            ))}
          </Card>
        </>
      )}
      {pesan && <p role="status" className="text-sm text-steel">{pesan}</p>}
    </section>
  );
}

export function TeamsDemo() {
  const { keluar } = useAuth();
  const akses = useQueryAman(['demo-akses'], () => klien.get<Izin>('/account/demo-access'));
  const [halaman, setHalaman] = useState('beranda');
  const konten: Record<string, string> = {
    beranda: 'Selamat datang, Rani Demo.',
    tim: 'Rani Demo · Tim Operasional',
    pengumuman: 'Briefing tim besok pukul 09.00.',
  };
  const izin = akses.data?.teams;

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-4 p-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Teams Demo</h1>
        <Button variant="outline" onPress={() => void keluar()}>Keluar</Button>
      </div>
      {akses.isPending && <p role="status">Memeriksa akses…</p>}
      {!akses.isPending && !izin?.aktif && <p role="alert">Akses Teams dinonaktifkan atau tidak tersedia.</p>}
      {izin?.aktif && (
        <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
          <nav aria-label="Sidebar Teams" className="flex flex-wrap content-start gap-2 sm:flex-col">
            {Object.entries(menu.teams).filter(([id]) => izin.halaman[id]).map(([id, label]) => (
              <Button key={id} variant={halaman === id ? 'default' : 'outline'} aria-pressed={halaman === id} onPress={() => setHalaman(id)}>
                {label}
              </Button>
            ))}
          </nav>
          <Card>{izin.halaman[halaman] ? konten[halaman] : 'Pilih halaman Teams yang masih tersedia.'}</Card>
        </div>
      )}
    </main>
  );
}
