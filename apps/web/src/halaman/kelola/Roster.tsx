import { useEffect, useMemo, useState } from 'react';
import {
  pesanError,
  type Divisi,
  type RekapRoster,
  type RosterAturan,
  type RosterBulan,
  type Shift,
  type TodayResponse,
} from '@laksamana/api';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { LembarBawah } from '../../komponen/LembarBawah';
import { StatusAsync } from '../../komponen/StatusAsync';
import {
  bagiMinggu,
  kunciSel,
  petaBaseline,
  susunBatch,
  type SelRoster,
  type StagedRoster,
} from './roster-batch';

// Monthly roster grid (ADR-0012 J6-J8): crew rows, date columns, shift
// cells. Edits stage locally and save once as a batch; warnings never
// block. Desktop shows the whole month in an inner scroll box; phones page
// per week so the page itself never scrolls sideways. Heads plan their own
// Divisi (the server enforces it); crew is refused by the API.

type Tab = 'grid' | 'rekap';

const HARI_NAMA = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function namaHari(tgl: string): string {
  const d = new Date(`${tgl}T12:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  return HARI_NAMA[d.getDay()] ?? '';
}

function bulanIni(): string {
  const k = new Date();
  return `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
}

function labelMinggu(minggu: string[]): string {
  if (minggu.length === 0) return '';
  const potong = (t: string): string => t.slice(8).replace(/^0/, '');
  return `${potong(minggu[0] ?? '')}–${potong(minggu[minggu.length - 1] ?? '')}`;
}

export function Roster() {
  const today = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));
  const bolehTulis = today.data != null && today.data.lingkup !== 'sendiri';
  const [tab, setTab] = useState<Tab>('grid');
  const [bulan, setBulan] = useState(bulanIni());
  const [divisi, setDivisi] = useState('');
  const [minggu, setMinggu] = useState(0);
  const [tahap, setTahap] = useState<StagedRoster>(new Map());
  const [pilihBanyak, setPilihBanyak] = useState(false);
  const [terpilih, setTerpilih] = useState<Set<string>>(new Set());
  const [editor, setEditor] = useState<{ u: string; d: string } | 'massal' | null>(null);
  const [shiftKode, setShiftKode] = useState('');
  const [jamMulai, setJamMulai] = useState('');
  const [jamSelesai, setJamSelesai] = useState('');
  const [catatan, setCatatan] = useState('');
  const [peringatan, setPeringatan] = useState<string[]>([]);
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const divisiSemua = useQueryAman(['kelola-divisi'], () => klien.get<Divisi[]>('/hris/kelola/divisi'));
  const grid = useQueryAman(['roster', bulan, divisi], () =>
    klien.get<RosterBulan>(`/hris/roster?bulan=${bulan}&divisi=${encodeURIComponent(divisi)}`),
  { enabled: divisi !== '' });
  const rekap = useQueryAman(['roster-rekap', bulan, divisi], () =>
    klien.get<RekapRoster>(`/hris/roster/rekap?bulan=${bulan}&divisi=${encodeURIComponent(divisi)}`),
  { enabled: tab === 'rekap' && divisi !== '' });

  const data = grid.data;
  // HR plans every shift Divisi; a head only the ones the response allows.
  const opsiDivisi = useMemo(() => {
    const boleh = data?.bolehDivisi;
    const semua = (divisiSemua.data ?? []).filter((d) => d.jenis === 'shift');
    if (boleh == null) return semua;
    return semua.filter((d) => boleh.includes(d.kode));
  }, [data, divisiSemua.data]);
  useEffect(() => {
    if (divisi === '' && opsiDivisi.length > 0) setDivisi(opsiDivisi[0]?.kode ?? '');
  }, [divisi, opsiDivisi]);

  const baseline = useMemo(() => petaBaseline(data?.sel ?? []), [data]);
  const petaShift = useMemo(() => new Map((data?.shift ?? []).map((s) => [s.kode, s])), [data]);
  const namaKru = useMemo(() => new Map((data?.kru ?? []).map((k) => [k.user_id, k.nama])), [data]);

  const selEfektif = (u: string, d: string): SelRoster | undefined =>
    (tahap.has(kunciSel(u, d)) ? tahap.get(kunciSel(u, d)) : baseline.get(kunciSel(u, d))) ?? undefined;

  const kotor = useMemo(() => {
    let n = 0;
    for (const [kunci, nilai] of tahap) {
      const awal = baseline.get(kunci);
      if (nilai === null) {
        if (awal !== undefined) n += 1;
      } else if (awal === undefined || awal.t !== nilai.t || awal.m !== nilai.m || awal.s !== nilai.s || awal.n !== nilai.n) {
        n += 1;
      }
    }
    return n;
  }, [tahap, baseline]);

  // Leaving with unsaved cells warns first (web beforeunload).
  useEffect(() => {
    if (kotor === 0) return;
    const jaga = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', jaga);
    return () => window.removeEventListener('beforeunload', jaga);
  }, [kotor]);

  const gantiBulanDivisi = (b: string, dv: string) => {
    setBulan(b);
    setDivisi(dv);
    setMinggu(0);
    setTahap(new Map());
    setTerpilih(new Set());
    setPeringatan([]);
    setSalah('');
    setOk('');
  };

  const bukaEditor = (u: string, d: string) => {
    const ada = selEfektif(u, d);
    const def = ada ? petaShift.get(ada.t) : undefined;
    setShiftKode(ada?.t ?? '');
    setJamMulai(def && (def.blok?.length ?? 0) >= 2 ? '' : (ada?.m ?? ''));
    setJamSelesai(def && (def.blok?.length ?? 0) >= 2 ? '' : (ada?.s ?? ''));
    setCatatan(ada?.n ?? '');
    setSalah('');
    setEditor({ u, d });
  };

  const bukaMassal = () => {
    setShiftKode('');
    setJamMulai('');
    setJamSelesai('');
    setCatatan('');
    setSalah('');
    setEditor('massal');
  };

  const shiftTerpilih: Shift | undefined = petaShift.get(shiftKode);
  const berblok = (shiftTerpilih?.blok?.length ?? 0) >= 2;

  const terapkanEditor = () => {
    if (shiftKode === '') {
      setSalah('Pilih shift.');
      return;
    }
    const nilai: SelRoster = { t: shiftKode, m: berblok ? '' : jamMulai, s: berblok ? '' : jamSelesai, n: catatan.trim() };
    if (editor === 'massal') {
      setTahap((t) => {
        const g = new Map(t);
        for (const kunci of terpilih) g.set(kunci, { ...nilai });
        return g;
      });
      setTerpilih(new Set());
      setPilihBanyak(false);
    } else if (editor) {
      setTahap((t) => new Map(t).set(kunciSel(editor.u, editor.d), nilai));
    }
    setEditor(null);
  };

  const kosongkanEditor = () => {
    if (editor === 'massal') {
      setTahap((t) => {
        const g = new Map(t);
        for (const kunci of terpilih) g.set(kunci, null);
        return g;
      });
      setTerpilih(new Set());
      setPilihBanyak(false);
    } else if (editor) {
      setTahap((t) => new Map(t).set(kunciSel(editor.u, editor.d), null));
    }
    setEditor(null);
  };

  const ketukSel = (u: string, d: string) => {
    if (pilihBanyak) {
      const kunci = kunciSel(u, d);
      setTerpilih((s) => {
        const g = new Set(s);
        if (g.has(kunci)) g.delete(kunci);
        else g.add(kunci);
        return g;
      });
      return;
    }
    bukaEditor(u, d);
  };

  const simpan = async () => {
    const batch = susunBatch(baseline, tahap);
    if (batch.isi.length === 0 && batch.hapus.length === 0) {
      setSalah('Tidak ada perubahan.');
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      const hasil = await klien.put<{ isi: number; hapus: number; peringatan: string[] }>('/hris/roster', batch);
      setTahap(new Map());
      setTerpilih(new Set());
      setPeringatan(hasil.peringatan ?? []);
      setOk(`Tersimpan: ${hasil.isi} isi, ${hasil.hapus} hapus.`);
      void grid.refetch();
      if (tab === 'rekap') void rekap.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan roster.');
    } finally {
      setSibuk(false);
    }
  };

  const hari = data?.hari ?? [];
  const mingguSemua = useMemo(() => bagiMinggu(hari), [hari]);
  const mingguAktif = mingguSemua[Math.min(minggu, Math.max(mingguSemua.length - 1, 0))] ?? [];
  const kru = data?.kru ?? [];

  const selWarna = (kode: string): string => petaShift.get(kode)?.warna ?? '#7A756B';

  // Cell identity never rides on color alone: the tint + underline carry
  // the shift hue while the kode text names it (R-25). Staged cells get a
  // deep-yellow ring (unsaved), multi-selected ones a black ring.

  const labelSel = (u: string, d: string): string => {
    const s = selEfektif(u, d);
    const nama = namaKru.get(u) ?? u;
    if (!s) return `${nama} ${d}: kosong`;
    const def = petaShift.get(s.t);
    const jam = def && (def.blok?.length ?? 0) >= 2
      ? def.blok.map((b) => `${b.mulai}-${b.selesai}`).join(', ')
      : [s.m, s.s].filter((v) => v !== '').join('-');
    return `${nama} ${d}: ${def?.nama ?? s.t}${jam !== '' ? ` ${jam}` : ''}${s.n !== '' ? ` (${s.n})` : ''}`;
  };

  const memuat = grid.isPending || divisiSemua.isPending || today.isPending;
  const gagal = grid.isError || divisiSemua.isError || today.isError;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Roster</h1>
        <div role="tablist" aria-label="Tampilan roster" className="flex gap-1">
          {(['grid', 'rekap'] as Tab[]).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`btn min-h-11 px-4 ${tab === t ? 'btn-primer' : 'btn-sekunder'}`}
            >
              {t === 'grid' ? 'Jadwal' : 'Rekap'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-[12rem_12rem_1fr] md:items-end">
        <label className="flex flex-col gap-1 text-sm font-medium text-ink">
          Bulan
          <input type="month" value={bulan} onChange={(e) => gantiBulanDivisi(e.target.value, divisi)} className="input-teks" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-ink">
          Divisi
          <select value={divisi} onChange={(e) => gantiBulanDivisi(bulan, e.target.value)} className="input-teks">
            {opsiDivisi.map((d) => (
              <option key={d.id} value={d.kode}>{d.nama}</option>
            ))}
          </select>
        </label>
        {kotor > 0 && (
          <p role="status" className="text-sm font-medium text-ink max-md:col-span-2 md:text-right">
            {kotor} sel belum disimpan.
          </p>
        )}
      </div>
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {peringatan.length > 0 && (
        <div role="status" className="kartu">
          <p className="text-sm font-medium text-ink">Perhatian setelah simpan (tidak menghalangi):</p>
          <ul className="mt-1 flex flex-col gap-1">
            {peringatan.map((p) => (
              <li key={p} className="text-sm text-ink">{p}</li>
            ))}
          </ul>
        </div>
      )}

      {tab === 'grid' ? (
        memuat || gagal || !data ? (
          <StatusAsync
            status={memuat ? 'memuat' : 'gagal'}
            kosong={false}
            salah={grid.error ? pesanError((grid.error as { code?: string }).code ?? '', 'Gagal memuat roster.') : ''}
            cobaLagi={() => grid.refetch()}
            offline={!navigator.onLine}
          >{() => null}</StatusAsync>
        ) : kru.length === 0 ? (
          <p role="status" className="kartu text-sm text-steel">Belum ada kru di divisi ini.</p>
        ) : (
          <>
            {bolehTulis && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => { setPilihBanyak((v) => !v); setTerpilih(new Set()); }}
                  aria-pressed={pilihBanyak}
                  className={`btn ${pilihBanyak ? 'btn-primer' : 'btn-sekunder'}`}
                >
                  {pilihBanyak ? 'Batal pilih banyak' : 'Pilih banyak'}
                </button>
                {pilihBanyak && terpilih.size > 0 && (
                  <button type="button" onClick={bukaMassal} className="btn btn-primer">
                    Isi {terpilih.size} sel
                  </button>
                )}
                {kotor > 0 && (
                  <button type="button" onClick={() => void simpan()} disabled={sibuk} className="btn btn-primer disabled:opacity-60">
                    {sibuk ? 'Menyimpan…' : `Simpan ${kotor} perubahan`}
                  </button>
                )}
              </div>
            )}
            {/* Week pager: phones only; desktop shows the whole month. */}
            {mingguSemua.length > 1 && (
              <div className="flex items-center justify-between gap-2 md:hidden">
                <button
                  type="button"
                  onClick={() => setMinggu((m) => Math.max(m - 1, 0))}
                  disabled={minggu === 0}
                  className="btn btn-sekunder disabled:opacity-60"
                >
                  Minggu lalu
                </button>
                <p role="status" className="text-sm font-medium text-ink">Tgl {labelMinggu(mingguAktif)}</p>
                <button
                  type="button"
                  onClick={() => setMinggu((m) => Math.min(m + 1, mingguSemua.length - 1))}
                  disabled={minggu >= mingguSemua.length - 1}
                  className="btn btn-sekunder disabled:opacity-60"
                >
                  Minggu depan
                </button>
              </div>
            )}
            <div className="kartu overflow-x-auto p-0">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-hairline-soft text-left">
                    <th scope="col" className="sticky left-0 min-w-28 bg-canvas px-3 py-2 text-xs font-medium text-steel">Kru</th>
                    {hari.map((h) => (
                      <th
                        key={h}
                        scope="col"
                        className={`min-w-14 px-1 py-2 text-center text-xs font-medium text-steel ${mingguAktif.includes(h) ? '' : 'hidden md:table-cell'}`}
                      >
                        {h.slice(8).replace(/^0/, '')}
                        <span className="block font-normal">{namaHari(h)}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {kru.map((k) => (
                    <tr key={k.user_id} className="border-b border-hairline-soft last:border-0">
                      <th scope="row" className="sticky left-0 min-w-28 bg-canvas px-3 py-2 text-left text-xs font-medium text-ink">
                        {k.nama}
                        {k.jabatan != null && k.jabatan !== '' && <span className="block font-normal text-steel">{k.jabatan}</span>}
                      </th>
                      {hari.map((h) => {
                        const kunci = kunciSel(k.user_id, h);
                        const s = selEfektif(k.user_id, h);
                        const ditahap = tahap.has(kunci);
                        const dipilih = terpilih.has(kunci);
                        const warna = s ? selWarna(s.t) : null;
                        return (
                          <td key={h} className={`p-0.5 text-center ${mingguAktif.includes(h) ? '' : 'hidden md:table-cell'}`}>
                            <button
                              type="button"
                              onClick={() => bolehTulis && ketukSel(k.user_id, h)}
                              disabled={!bolehTulis}
                              aria-label={labelSel(k.user_id, h)}
                              aria-pressed={pilihBanyak ? dipilih : undefined}
                              style={warna ? { backgroundColor: `${warna}26`, boxShadow: `inset 0 -3px 0 ${warna}` } : undefined}
                              className={`grid h-12 w-full min-w-14 place-items-center rounded-lg px-1 text-[11px] leading-tight ${
                                s ? 'font-medium text-ink' : 'text-steel'
                              } ${ditahap ? 'outline outline-2 outline-offset-[-2px] outline-yellow-deep' : ''} ${
                                dipilih ? 'outline outline-2 outline-offset-[-2px] outline-primary' : ''
                              } ${bolehTulis ? '' : 'cursor-default'}`}
                            >
                              {s ? (
                                <span className="flex max-w-full flex-col items-center">
                                  <span className="max-w-full truncate">{s.t}</span>
                                  {s.n !== '' && <span className="max-w-full truncate font-normal text-steel">{s.n}</span>}
                                </span>
                              ) : (
                                <span aria-hidden>·</span>
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {bolehTulis && kotor > 0 && (
              <button type="button" onClick={() => void simpan()} disabled={sibuk} className="btn btn-primer w-full disabled:opacity-60 md:w-auto">
                {sibuk ? 'Menyimpan…' : `Simpan ${kotor} perubahan`}
              </button>
            )}
          </>
        )
      ) : rekap.isPending || rekap.isError || !rekap.data ? (
        <StatusAsync
          status={rekap.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={rekap.error ? pesanError((rekap.error as { code?: string }).code ?? '', 'Gagal memuat rekap.') : ''}
          cobaLagi={() => rekap.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : rekap.data.kru.length === 0 ? (
        <p role="status" className="kartu text-sm text-steel">Belum ada rekap bulan ini.</p>
      ) : (
        <div className="kartu overflow-x-auto p-0">
          <table className="w-full min-w-[40rem] border-collapse text-sm">
            <thead>
              <tr className="border-b border-hairline-soft text-left text-xs text-steel">
                <th scope="col" className="px-3 py-2 font-medium">Kru</th>
                {(rekap.data.shift ?? []).map((s) => (
                  <th key={s.kode} scope="col" className="px-3 py-2 text-right font-medium">{s.kode}</th>
                ))}
                <th scope="col" className="px-3 py-2 text-right font-medium">Kerja</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Libur</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Kosong</th>
              </tr>
            </thead>
            <tbody>
              {rekap.data.kru.map((k) => (
                <tr key={k.user_id} className="border-b border-hairline-soft last:border-0">
                  <td className="px-3 py-2 font-medium text-ink">{k.nama}</td>
                  {(rekap.data?.shift ?? []).map((s) => (
                    <td key={s.kode} className="px-3 py-2 text-right text-ink">{k.per_shift[s.kode] ?? 0}</td>
                  ))}
                  <td className="px-3 py-2 text-right text-ink">{k.hari_kerja}</td>
                  <td className="px-3 py-2 text-right text-ink">{k.hari_libur}</td>
                  <td className="px-3 py-2 text-right text-ink">{k.kosong}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <LembarBawah terbuka={editor !== null} tutup={() => setEditor(null)} judul={editor === 'massal' ? `Isi ${terpilih.size} sel` : 'Isi sel'}>
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Shift
            <select value={shiftKode} onChange={(e) => setShiftKode(e.target.value)} className="input-teks">
              <option value="">Pilih shift</option>
              {(data?.shift ?? []).map((s) => (
                <option key={s.kode} value={s.kode}>
                  {`${s.kode} (${s.libur ? 'libur' : `${s.mulai}-${s.selesai}`})`}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-sm font-medium text-ink">
              Jam mulai (opsional)
              <input type="time" value={jamMulai} onChange={(e) => setJamMulai(e.target.value)} disabled={berblok} className="input-teks disabled:opacity-60" />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium text-ink">
              Jam selesai (opsional)
              <input type="time" value={jamSelesai} onChange={(e) => setJamSelesai(e.target.value)} disabled={berblok} className="input-teks disabled:opacity-60" />
            </label>
          </div>
          {berblok && <p className="text-xs text-steel">Shift berblok memakai jam master; isian jam diabaikan.</p>}
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Catatan (opsional)
            <input value={catatan} onChange={(e) => setCatatan(e.target.value)} maxLength={120} placeholder="Misal lembur 2 jam" className="input-teks" />
          </label>
          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={terapkanEditor} className="btn btn-primer flex-1">
              {editor === 'massal' ? `Isi ${terpilih.size} sel` : 'Tampung sel'}
            </button>
            <button type="button" onClick={kosongkanEditor} className="btn btn-sekunder">
              Kosongkan
            </button>
          </div>
        </div>
      </LembarBawah>
    </div>
  );
}

// Roster planning rules for HR (PUT is HR only): max consecutive working
// days and minimum rest hours. Saved separately from the attendance
// settings because it lives on the roster endpoint.
export function AturanRoster() {
  const today = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));
  const bolehTulis = today.data?.lingkup === 'semua';
  const aturan = useQueryAman(['roster-aturan'], () => klien.get<RosterAturan>('/hris/roster/aturan'));
  const [maks, setMaks] = useState('');
  const [jeda, setJeda] = useState('');
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const nilai = aturan.data;
  const simpan = async () => {
    const maksN = maks !== '' ? Number(maks) : (nilai?.maksBeruntun ?? 6);
    const jedaN = jeda !== '' ? Number(jeda) : (nilai?.jedaMin ?? 10);
    if (!Number.isInteger(maksN) || maksN < 1 || maksN > 31) {
      setSalah('Maksimal beruntun harus 1-31 hari.');
      return;
    }
    if (!Number.isInteger(jedaN) || jedaN < 0 || jedaN > 24) {
      setSalah('Jeda minimal harus 0-24 jam.');
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      await klien.put('/hris/roster/aturan', { maksBeruntun: maksN, jedaMin: jedaN });
      setOk('Aturan roster tersimpan.');
      void aturan.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan aturan.');
    } finally {
      setSibuk(false);
    }
  };

  if (aturan.isPending || aturan.isError) {
    return (
      <section aria-label="Roster" className="kartu flex flex-col gap-3">
        <StatusAsync
          status={aturan.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={aturan.error ? pesanError((aturan.error as { code?: string }).code ?? '', 'Gagal memuat aturan roster.') : ''}
          cobaLagi={() => aturan.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      </section>
    );
  }

  return (
    <section aria-label="Roster" className="kartu flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-medium tracking-tight text-ink">Roster</h2>
          <p className="text-sm text-steel">Batas peringatan saat menyimpan jadwal (tidak menghalangi).</p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-medium text-ink">
          Maksimal hari masuk beruntun
          <input
            type="number" min={1} max={31}
            value={maks !== '' ? maks : String(nilai?.maksBeruntun ?? 6)}
            onChange={(e) => setMaks(e.target.value)}
            disabled={!bolehTulis}
            className="input-teks disabled:opacity-60"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-ink">
          Jeda minimal antar shift (jam)
          <input
            type="number" min={0} max={24}
            value={jeda !== '' ? jeda : String(nilai?.jedaMin ?? 10)}
            onChange={(e) => setJeda(e.target.value)}
            disabled={!bolehTulis}
            className="input-teks disabled:opacity-60"
          />
        </label>
      </div>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}
      {bolehTulis && (
        <button type="button" onClick={() => void simpan()} disabled={sibuk} className="btn btn-sekunder self-start disabled:opacity-60">
          {sibuk ? 'Menyimpan…' : 'Simpan aturan roster'}
        </button>
      )}
    </section>
  );
}
