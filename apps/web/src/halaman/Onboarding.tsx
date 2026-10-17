import { pesanError, type OnboardingSaya } from '@laksamana/api';
import { klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import { StatusAsync } from '../komponen/StatusAsync';

export function Onboarding() {
  const q = useQueryAman(['onboarding-saya'], () => klien.get<OnboardingSaya[]>('/hris/onboarding'));

  const centang = async (id: string, kunci: string, selesai: boolean) => {
    try {
      await klien.post(`/hris/onboarding/${id}/langkah/${kunci}`, { selesai: !selesai });
      void q.refetch();
    } catch {
      // Gagal ringan: muat ulang agar tampilan sesuai server.
      void q.refetch();
    }
  };

  if (q.isPending || q.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Onboarding</h1>
        <StatusAsync
          status={q.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={q.error ? pesanError((q.error as { code?: string }).code ?? '', 'Gagal memuat onboarding.') : ''}
          cobaLagi={() => q.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      </div>
    );
  }

  const aktif = q.data.find((o) => o.status === 'AKTIF') ?? null;
  if (!aktif) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Onboarding</h1>
        <p role="status" className="kartu text-sm text-steel">
          Tidak ada onboarding aktif.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Onboarding</h1>
      <div className="kartu">
        <p className="text-sm text-steel">Selesai {aktif.maju[0]} dari {aktif.maju[1]} langkah.</p>
        <ul className="mt-3 flex flex-col gap-2">
          {aktif.langkah.map((l) => (
            <li key={l.kunci}>
              <label className="flex cursor-pointer items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={l.selesai}
                  onChange={() => void centang(aktif.id, l.kunci, l.selesai)}
                  className="mt-1 h-5 w-5 accent-brand-yellow"
                />
                <span>
                  <span className={l.selesai ? 'text-steel line-through' : 'font-medium'}>{l.judul}</span>
                  {l.tenggat && <span className="block text-xs text-steel">Tenggat {l.tenggat}</span>}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
