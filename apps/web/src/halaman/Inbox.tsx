import { Link } from 'react-router';
import { CaretRight } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/komponen/ui/tabs';
import { tandaiDibaca, useNotifikasi, usePerluPersetujuan } from '../lib/inbox';

function waktuLalu(ms: number): string {
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(ms));
}

function Jumlah({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span className="ml-1.5 inline-grid min-w-5 place-items-center rounded-full bg-red-600 px-1.5 text-xs font-bold text-white">
      {n > 99 ? '99+' : n}
    </span>
  );
}

export function Inbox() {
  const notif = useNotifikasi();
  const setuju = usePerluPersetujuan();

  return (
    <div className="flex flex-col gap-4">
      <h1 className="judul-halaman text-ink">Inbox</h1>
      <Tabs defaultSelectedKey={setuju.total > 0 && notif.belumDibaca === 0 ? 'setuju' : 'notifikasi'}>
        <TabsList>
          <TabsTrigger id="notifikasi">
            Notifikasi
            <Jumlah n={notif.belumDibaca} />
          </TabsTrigger>
          {setuju.bolehMenyetujui && (
            <TabsTrigger id="setuju">
              Perlu Persetujuan
              <Jumlah n={setuju.total} />
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent id="notifikasi" className="flex flex-col gap-2">
          {notif.belumDibaca > 0 && (
            <Button variant="ghost" className="self-end" onClick={() => tandaiDibaca(notif.saya)}>
              Tandai semua dibaca
            </Button>
          )}
          {notif.memuat ? (
            <p className="text-steel">Memuat…</p>
          ) : notif.gagal ? (
            <div className="flex flex-col items-start gap-2">
              <p className="text-steel">Notifikasi gagal dimuat.</p>
              <Button onClick={notif.muatUlang}>Coba lagi</Button>
            </div>
          ) : notif.daftar.length === 0 ? (
            <p role="status" className="rounded-panel border border-hairline-soft bg-canvas shadow-panel p-4 text-sm text-steel">Belum ada notifikasi. Kabar persetujuan pengajuanmu akan muncul di sini.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {notif.daftar.map((n) => (
                <li key={n.id}>
                  <Link to={n.ke} className="rounded-panel border border-hairline-soft bg-canvas shadow-panel flex gap-3 p-4">
                    <span
                      aria-hidden
                      className={`mt-2 size-2 shrink-0 rounded-full ${n.waktu > notif.dibaca ? 'bg-red-600' : 'bg-transparent'}`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-ink">{n.judul}</span>
                      <span className="block text-sm text-steel">{n.isi}</span>
                      <span className="block text-xs text-steel">
                        {n.oleh ? `${n.oleh} · ` : ''}
                        {waktuLalu(n.waktu)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        {setuju.bolehMenyetujui && (
          <TabsContent id="setuju">
            <ul className="flex flex-col gap-2">
              {setuju.kategori.map((k) => (
                <li key={k.kunci}>
                  <Link to={k.ke} className="rounded-panel border border-hairline-soft bg-canvas shadow-panel flex min-h-12 items-center gap-3 p-4">
                    <span className="flex-1 font-medium text-ink">{k.label}</span>
                    <span className={k.jumlah > 0 ? 'font-bold text-ink' : 'text-steel'}>{k.jumlah}</span>
                    <CaretRight size={18} className="text-steel" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
