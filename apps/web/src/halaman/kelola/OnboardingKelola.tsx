import { useState } from 'react';
import { pesanError, type OnboardingSaya, type OnboardingTemplate, type TemplateLangkah } from '@laksamana/api';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { StatusAsync } from '../../komponen/StatusAsync';

// HR onboarding: division templates (steps typed, Enter adds), progress
// list, start for a user. Learning stays in Akademi (linked, never copied).
export function OnboardingKelola() {
  const templat = useQueryAman(['kelola-ob-template'], () =>
    klien.get<OnboardingTemplate[]>('/hris/onboarding/templates'),
  );
  const [cariUser, setCariUser] = useState('');
  const proges = useQueryAman(['kelola-ob', cariUser], () =>
    klien.get<OnboardingSaya[]>(`/hris/onboarding${cariUser.trim() === '' ? '' : `?user=${encodeURIComponent(cariUser.trim())}`}`),
  );
  const [divisi, setDivisi] = useState('');
  const [langkah, setLangkah] = useState<TemplateLangkah[]>([]);
  const [judulLangkah, setJudulLangkah] = useState('');
  const [userBaru, setUserBaru] = useState('');
  const [mulai, setMulai] = useState('');
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const tambahLangkah = () => {
    const judul = judulLangkah.trim();
    if (judul === '') return;
    const kunci = judul.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64);
    setLangkah((semua) => [...semua, { kunci: kunci === '' ? `langkah-${semua.length + 1}` : kunci, judul }]);
    setJudulLangkah('');
  };

  const simpanTemplate = async () => {
    if (divisi.trim() === '' || langkah.length === 0) {
      setSalah('Isi divisi dan minimal satu langkah.');
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      await klien.post('/hris/onboarding/templates', { divisi: divisi.trim(), langkah });
      setDivisi('');
      setLangkah([]);
      setOk('Template tersimpan.');
      void templat.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan template.');
    } finally {
      setSibuk(false);
    }
  };

  const mulaiOnboarding = async () => {
    if (userBaru.trim() === '' || mulai === '') {
      setSalah('Isi user dan tanggal mulai.');
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      await klien.post('/hris/onboarding/start', { user: userBaru.trim(), mulai });
      setUserBaru('');
      setOk('Onboarding dimulai.');
      void proges.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal memulai onboarding.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">Onboarding</h1>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-ditolak">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-valid">{ok}</p>}

      <section aria-label="Template divisi" className="rounded border border-garis bg-white p-4">
        <h2 className="font-bold">Template divisi</h2>
        <label className="mt-3 flex flex-col gap-1 text-sm font-medium">
          Divisi
          <input value={divisi} onChange={(e) => setDivisi(e.target.value)} className="min-h-11 rounded border border-garis px-3 font-normal" />
        </label>
        <div className="mt-2 flex gap-2">
          <input
            value={judulLangkah}
            onChange={(e) => setJudulLangkah(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') tambahLangkah();
            }}
            placeholder="Judul langkah, Enter untuk tambah"
            aria-label="Judul langkah baru"
            className="min-h-11 min-w-0 flex-1 rounded border border-garis px-3 text-sm"
          />
          <button type="button" onClick={tambahLangkah} className="min-h-11 rounded border border-garis px-4 text-sm font-medium text-emas">
            Tambah
          </button>
        </div>
        {langkah.length > 0 && (
          <ul className="mt-2 flex flex-col gap-1">
            {langkah.map((l, i) => (
              <li key={l.kunci} className="flex items-center justify-between gap-2 text-sm">
                <span>{i + 1}. {l.judul} <span className="text-bisik">({l.kunci})</span></span>
                <button type="button" onClick={() => setLangkah((s) => s.filter((_, j) => j !== i))} aria-label={`Hapus ${l.judul}`} className="min-h-11 px-2 text-ditolak">
                  Hapus
                </button>
              </li>
            ))}
          </ul>
        )}
        <button type="button" onClick={() => void simpanTemplate()} disabled={sibuk} className="mt-3 min-h-11 rounded bg-emas px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {sibuk ? 'Menyimpan…' : 'Simpan template'}
        </button>
        {templat.data && templat.data.length > 0 && (
          <ul className="mt-3 flex flex-col gap-1">
            {templat.data.map((t) => (
              <li key={t.id} className="text-sm text-bisik">{t.divisi}: {t.langkah.length} langkah</li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Mulai onboarding" className="rounded border border-garis bg-white p-4">
        <h2 className="font-bold">Mulai onboarding</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-medium">
            ID user
            <input value={userBaru} onChange={(e) => setUserBaru(e.target.value)} className="min-h-11 rounded border border-garis px-3 font-normal" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Tanggal mulai
            <input type="date" value={mulai} onChange={(e) => setMulai(e.target.value)} className="min-h-11 rounded border border-garis px-2 font-normal" />
          </label>
        </div>
        <button type="button" onClick={() => void mulaiOnboarding()} disabled={sibuk} className="mt-3 min-h-11 rounded bg-emas px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {sibuk ? 'Memulai…' : 'Mulai'}
        </button>
      </section>

      <section aria-label="Progres" className="flex flex-col gap-2">
        <h2 className="font-bold">Progres</h2>
        <input
          value={cariUser}
          onChange={(e) => setCariUser(e.target.value)}
          placeholder="Saring id user (kosong = semua)"
          aria-label="Saring user"
          className="min-h-11 max-w-md rounded border border-garis bg-white px-3 text-sm"
        />
        {proges.isPending || proges.isError ? (
          <StatusAsync
            status={proges.isPending ? 'memuat' : 'gagal'}
            kosong={false}
            salah={proges.error ? pesanError((proges.error as { code?: string }).code ?? '', 'Gagal memuat progres.') : ''}
            cobaLagi={() => proges.refetch()}
            offline={!navigator.onLine}
          >{() => null}</StatusAsync>
        ) : (proges.data ?? []).length === 0 ? (
          <p role="status" className="rounded border border-garis bg-white p-4 text-sm text-bisik">Belum ada onboarding.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {(proges.data ?? []).map((o) => (
              <li key={o.id} className="rounded border border-garis bg-white p-3">
                <p className="text-sm font-semibold">{o.user_id} · {o.status}</p>
                <p className="text-xs text-bisik">Maju {o.maju[0]}/{o.maju[1]}{o.program_judul ? ` · ${o.program_judul}` : ''}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
