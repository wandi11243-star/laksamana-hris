import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowClockwise, UploadSimple } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { NativeSelect } from '@/komponen/ui/native-select';
import { klien, ApiError, pesanError, sesiMati } from '@/lib/api';
import { useToday } from '@/lib/today';
import { useAuth } from '@/lib/auth';
import { useQueryAman } from '@/lib/query-aman';

type SumberSel = { tanggal: string; shift_sumber: string; mulai: string; selesai: string; kosong: boolean; status: string; boleh_kecualikan: boolean };
type Baris = { talenta_id: string; nama: string; user_id: string | null; cells: Array<{ u: string; d: string; nama: string; divisi: string; target: Record<string, string>; kode: string }>; sumber_sel: SumberSel[] };
type Preview = {
  id: string; status: string; versi: number; token: string; tanggal_dari: string; tanggal_sampai: string; baris: number; sel: number; jumlah_isu: number;
  isu: Array<{ kode: string; talenta_id?: string; tanggal?: string; nama?: string; saat_ini?: { t?: string; kode?: string; m?: string; s?: string } | null }>;
  rows: Baris[];
  opsi: { karyawan: Array<{ id: string; nama: string; talenta_id: string; allowed_dates: Array<{ tanggal: string; divisi: string }> }>; sumber_shift: string[]; shift: Array<{ kode: string; nama: string; mulai: string; selesai: string; nonkerja: boolean }> };
  pemetaan: { karyawan: Record<string, string>; shift: Record<string, string>; pilihan: Record<string, string>; kecualikan: string[] };
  versi_pemetaan: Record<string, number>;
};
type Batch = { id: string; tanggal_dari: string; tanggal_sampai: string; status: string; actor_name: string; created_at: string; needs_review_reason?: string | null; simpan_id?: string | null };
type Riwayat = { data: Batch[]; meta: { page: number; per_page: number; total: number } };
type BatchDetail = { id: string; status: string; tanggal_dari: string; tanggal_sampai: string; issues?: Array<{ kode: string }>; jumlah_sel: number; sel: Array<{ user_id: string; tanggal: string; divisi: string; sebelum: Record<string, string> | null; target: Record<string, string> }>; needs_review_reason?: string | null; simpan_id?: string | null; undo_simpan_id?: string | null; can_recover?: boolean; recovery?: { token: string; operation_id: string } | null };
const BASE = '/hris/kelola/roster-impor';

function galat(e: unknown, fallback: string) { return e instanceof ApiError ? pesanError(e.code, e.message) : fallback; }
function labelStatus(status: string) {
  return ({ PREVIEW: 'Siap ditinjau', APPLYING: 'Impor sedang dipulihkan', NEEDS_REVIEW: 'Perlu ditinjau Admin HRIS', APPLIED: 'Sudah diimpor', NO_CHANGES: 'Tidak ada perubahan', UNDONE: 'Dibatalkan', UNDOING: 'Pembatalan perlu ditinjau' } as Record<string, string>)[status] ?? status;
}
function labelIsu(code: string) {
  return ({ KARYAWAN_BELUM_DIPETAKAN: 'Karyawan perlu dicocokkan', KARYAWAN_TIDAK_COCOK: 'Identitas karyawan perlu diperiksa', IDENTITAS_BERTENTANGAN: 'ID Talenta dan nama menunjuk karyawan berbeda', SHIFT_BELUM_DIPETAKAN: 'Shift perlu dicocokkan', SHIFT_SUMBER_TIDAK_SESUAI: 'Kode shift di file tidak dikenali', SHIFT_BEDA_DIVISI: 'Shift tidak berlaku untuk Divisi ini', JADWAL_BERBEDA: 'Jadwal yang ada berbeda', TANGGAL_LAMPAU: 'Tanggal sudah lewat', PERIODE_TERKUNCI: 'Periode roster terkunci', SUDAH_ABSEN: 'Sudah ada catatan absensi', ADA_ABSENSI: 'Sudah ada catatan absensi', ADA_PENGAJUAN_IZIN: 'Ada pengajuan izin pada tanggal ini', RIWAYAT_DIVISI_TIDAK_LENGKAP: 'Riwayat Divisi belum mencakup tanggal ini', JAM_SHIFT_BERBEDA: 'Jam pada file berbeda dari shift roster', SHIFT_TIDAK_COCOK: 'Jam pada file berbeda dari shift roster', SHIFT_TIDAK_AKTIF: 'Shift roster sedang tidak aktif', TIDAK_BERUBAH: 'Jadwal sudah sama, tidak ada perubahan', DIPERTAHANKAN: 'Jadwal yang ada dipertahankan', DIKECUALIKAN: 'Baris dilewati', DI_LUAR_AKSES: 'Tanggal di luar Divisi yang dapat Anda kelola', ADA_DATA_BELUM_DIPETAKAN: 'Data perlu ditinjau HR', PERLU_PEMETAAN: 'Karyawan atau shift belum dicocokkan', TIDAK_DIPROSES: 'Jadwal ini tidak akan diubah', SIAP: 'Siap diimpor' } as Record<string, string>)[code] ?? 'Status impor perlu ditinjau HR';
}

export function ImporRosterTalenta() {
  const today = useToday();
  const auth = useAuth();
  const query = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [riwayat, setRiwayat] = useState<Riwayat | null>(null);
  const [detail, setDetail] = useState<BatchDetail | null>(null);
  const [halamanRiwayat, setHalamanRiwayat] = useState(1);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [hasil, setHasil] = useState('');
  const busyRef = useRef(false);
  const generation = useRef(0);
  const identity = useRef('');
  const authKey = localStorage.getItem('hris_token') ?? '';
  useEffect(() => { identity.current = authKey; generation.current += 1; }, [authKey]);
  useEffect(() => () => { generation.current += 1; }, []);
  const bolehPakai = today.data?.bolehKelola === true || today.data?.lingkup === 'divisi';
  const riwayatQuery = useQueryAman<Riwayat>(['talenta-impor', authKey, 'riwayat', String(halamanRiwayat)], () => klien.halaman<Batch[], Riwayat['meta']>(`${BASE}?page=${halamanRiwayat}&per_page=20`), { enabled: bolehPakai });
  const batchId = params.get('batch') ?? '';
  const detailQuery = useQueryAman<Preview | BatchDetail>(['talenta-impor', authKey, 'detail', batchId], () => klien.get<Preview | BatchDetail>(`${BASE}/${encodeURIComponent(batchId)}`), { enabled: bolehPakai && !!batchId && !preview });

  useEffect(() => { if (riwayatQuery.data) { setRiwayat(riwayatQuery.data); setHalamanRiwayat(riwayatQuery.data.meta.page); } }, [riwayatQuery.data]);
  useEffect(() => { if (riwayatQuery.error) setError(galat(riwayatQuery.error, 'Riwayat impor gagal dimuat.')); }, [riwayatQuery.error]);
  useEffect(() => {
    if (!detailQuery.data || batchId !== params.get('batch')) return;
    if ('rows' in detailQuery.data) { setPreview(detailQuery.data); setDetail(null); }
    else { setPreview(null); setDetail(detailQuery.data); }
  }, [detailQuery.data, batchId]);
  useEffect(() => { if (detailQuery.error) setError(galat(detailQuery.error, 'Batch tidak dapat dibuka.')); }, [detailQuery.error]);

  function mulaiAksi() { if (busyRef.current) return false; busyRef.current = true; setBusy(true); return true; }
  function selesaiAksi() { busyRef.current = false; setBusy(false); }

  function muatRiwayat(page = halamanRiwayat) { setError(''); setHalamanRiwayat(page); if (page === halamanRiwayat) void riwayatQuery.refetch(); }
  function ambilBatch(id: string) { setError(''); setHasil(''); setPreview(null); setDetail(null); setParams({ batch: id }, { replace: true }); }
  async function unggah() {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.xlsx') || file.size > 12 * 1024 * 1024) { setError('Pilih berkas .xlsx maksimal 12 MiB.'); return; }
    const body = new FormData(); body.append('berkas', file);
    if (!mulaiAksi()) return; const request = ++generation.current; const who = identity.current; setError(''); setHasil('');
    try { const next = await klien.post<Preview>(`${BASE}/preview`, body); if (request === generation.current && who === identity.current) { setPreview(next); setParams({ batch: next.id }, { replace: true }); setMessage('File dibaca. Tinjau kecocokan karyawan, shift, dan tanggal sebelum impor.'); } }
    catch (e) { if (sesiMati(e)) await auth.keluar(); if (request === generation.current && who === identity.current) setError(galat(e, 'File tidak dapat dibaca. Periksa format XLSX Talenta.')); }
    finally { selesaiAksi(); }
  }
  async function simpanPemetaan(payload: Record<string, unknown>) {
    if (!preview) return;
    if (!mulaiAksi()) return; const request = ++generation.current; const who = identity.current; setError('');
    try { const next = await klien.put<Preview>(`${BASE}/${preview.id}/pemetaan`, { ...payload, versi_pemetaan: preview.versi_pemetaan }); if (request === generation.current && who === identity.current) setPreview(next); }
    catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        try { const refreshed = await detailQuery.refetch(); if (refreshed.data && 'rows' in refreshed.data && request === generation.current && who === identity.current) { setPreview(refreshed.data); setError('Pemetaan berubah di tempat lain. Pratinjau diperbarui; periksa kembali sebelum melanjutkan.'); } }
        catch (refreshError) { if (sesiMati(refreshError)) await auth.keluar(); if (request === generation.current && who === identity.current) setError('Pratinjau sudah berubah dan tidak dapat dimuat. Kembali ke riwayat lalu buka lagi batch ini.'); }
      } else { if (sesiMati(e)) await auth.keluar(); if (request === generation.current && who === identity.current) setError(galat(e, 'Pemetaan belum tersimpan.')); }
    } finally { selesaiAksi(); }
  }
  async function pertahankanYangAda() {
    if (!preview) return;
    const pilihan: Record<string, string> = {};
    for (const issue of preview.isu) if (issue.kode === 'JADWAL_BERBEDA' && issue.talenta_id && issue.tanggal) {
      pilihan[`${issue.talenta_id}|${issue.tanggal}`] = 'KEEP';
    }
    if (Object.keys(pilihan).length > 0) await simpanPemetaan({ pilihan });
  }
  async function impor() {
    if (!preview || preview.jumlah_isu > 0 || preview.status !== 'PREVIEW') return;
    const yakin = window.confirm(`Impor ${preview.sel} perubahan untuk ${preview.tanggal_dari} sampai ${preview.tanggal_sampai}? Jadwal langsung berlaku.`);
    if (!yakin) return;
    if (!mulaiAksi()) return; setError(''); setMessage('');
    try {
      const result = await klien.post<{ status: string; jumlah_sel: number }>(`${BASE}/${preview.id}/impor`, { token: preview.token, operation_id: preview.id });
      setHasil(result.status === 'NO_CHANGES' ? 'Tidak ada perubahan jadwal yang perlu disimpan.' : `${result.jumlah_sel} perubahan jadwal berhasil diimpor dan langsung berlaku.`);
      setPreview(null); setDetail(null); setParams({}, { replace: true });
      await segarkanRoster();
      void muatRiwayat();
    } catch (e) {
      if (sesiMati(e)) { await auth.keluar(); setError(galat(e, 'Sesi berakhir. Masuk kembali untuk melanjutkan.')); return; }
      if (e instanceof ApiError && e.status === 409) { setPreview(null); setParams({ batch: preview.id }, { replace: true }); void detailQuery.refetch(); setError('Pratinjau sudah berubah. Muat ulang batch dan tinjau lagi sebelum mengimpor.'); }
      else {
        setPreview(null); setParams({ batch: preview.id }, { replace: true }); void detailQuery.refetch();
        setError('Impor belum terkonfirmasi. Periksa status batch. Jika masih dipulihkan, lanjutkan dengan token yang sama.');
      }
    } finally { selesaiAksi(); }
  }
  async function lanjutkanImpor() {
    if (!detail?.can_recover || !detail.recovery || detail.status !== 'APPLYING') return;
    if (!mulaiAksi()) return; const credential = detail.recovery; const id = detail.id; setError(''); setMessage('');
    try {
      const result = await klien.post<{ status: string; jumlah_sel: number }>(`${BASE}/${id}/impor`, credential);
      setHasil(result.status === 'NO_CHANGES' ? 'Tidak ada perubahan jadwal yang perlu disimpan.' : `${result.jumlah_sel} perubahan jadwal berhasil diimpor dan langsung berlaku.`);
      setDetail((current) => current ? { ...current, status: result.status, jumlah_sel: result.jumlah_sel, can_recover: false, recovery: null } : current);
      await segarkanRoster(); void muatRiwayat();
    } catch (e) {
      if (sesiMati(e)) { await auth.keluar(); setError(galat(e, 'Sesi berakhir. Masuk kembali untuk melanjutkan.')); return; }
      setPreview(null); setParams({ batch: id }, { replace: true }); void detailQuery.refetch();
      setError(galat(e, 'Status impor masih belum pasti. Periksa detail batch sebelum tindakan berikutnya.'));
    } finally { selesaiAksi(); }
  }
  async function batalkan(id: string) {
    if (!window.confirm('Batalkan seluruh hasil impor ini? Pembatalan hanya berhasil jika semua jadwal masih sama seperti setelah impor.')) return;
    if (!mulaiAksi()) return; setError(''); setMessage('');
    try { const result = await klien.post<{ status: string }>(`${BASE}/${id}/batal`, {}); setHasil(result.status === 'UNDONE' ? 'Seluruh impor berhasil dibatalkan.' : labelStatus(result.status)); setDetail((current) => current?.id === id ? { ...current, status: result.status } : current); await segarkanRoster(); void muatRiwayat(); }
    catch (e) { if (sesiMati(e)) { await auth.keluar(); setError(galat(e, 'Sesi berakhir. Masuk kembali untuk melanjutkan.')); return; } setError(e instanceof ApiError && e.status === 409 ? 'Jadwal sudah berubah setelah impor. Pembatalan otomatis dihentikan; minta Admin HRIS meninjau.' : galat(e, 'Impor tidak dapat dibatalkan.')); }
    finally { selesaiAksi(); }
  }

  async function segarkanRoster() {
    const kunci = ['roster', 'roster-ringkasan', 'roster-rekap', 'roster-selisih', 'roster-aktivitas-terbaru', 'roster-aktivitas', 'roster-aktivitas-detail', 'roster-tim', 'jadwal-saya', 'jadwal-ringkas', 'today'];
    await query.invalidateQueries({ predicate: (q) => kunci.includes(String(q.queryKey[0])) });
  }

  if (!bolehPakai) return <main className="mx-auto max-w-3xl p-4"><Card><h1 className="text-xl font-semibold">Impor roster Talenta</h1><p className="mt-2 text-sm text-steel">Akses impor roster hanya tersedia untuk Admin HRIS dan Kepala Divisi.</p><Button asChild variant="outline" className="mt-4"><Link to="/kelola/roster">Kembali ke roster</Link></Button></Card></main>;
  return <main className="mx-auto max-w-5xl p-4 pb-28 md:pb-16">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><Link to="/kelola/roster" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-steel"><ArrowLeft size={18} aria-hidden />Roster</Link><h1 className="judul-halaman text-ink">Impor Talenta</h1><p className="mt-1 text-base text-steel">Jadwal langsung berlaku setelah diimpor. Tinjau seluruh perubahan sebelum melanjutkan.</p></div><Button variant="outline" onClick={() => void muatRiwayat()} disabled={busy || riwayatQuery.isFetching}><ArrowClockwise size={17} aria-hidden />Riwayat impor</Button></div>
    {error && <p role="alert" className="mb-3 rounded-xl border border-destructive px-3 py-2 text-sm text-destructive">{error}</p>}{message && <p role="status" className="mb-3 rounded-xl border border-hairline px-3 py-2 text-sm">{message}</p>}{hasil && <p role="status" className="mb-3 rounded-xl border border-hairline bg-surface px-3 py-3 text-sm font-medium">{hasil}</p>}
    {riwayatQuery.isPending && !riwayat && <p role="status" className="mb-3 text-sm text-steel">Memuat riwayat impor…</p>}
    {!preview && <Card className="mb-5"><h2 className="text-lg font-bold lg:text-xl">1. Pilih file Talenta</h2><p className="mt-1 text-sm text-steel">Gunakan file .xlsx. Maksimal 12 MiB dan 5.000 sel jadwal terisi.</p><div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"><label className="flex-1 text-sm font-semibold">File XLSX<input className="mt-2 block min-h-11 w-full text-sm file:mr-3 file:min-h-11 file:rounded-field file:border-0 file:bg-surface file:px-4 file:font-medium" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label><Button onClick={() => void unggah()} disabled={!file || busy}><UploadSimple size={17} aria-hidden />{busy ? 'Membaca…' : 'Buat pratinjau'}</Button></div></Card>}
    {preview && <><Card className="mb-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold lg:text-xl">2. Periksa jadwal</h2><p className="text-sm text-steel">{preview.tanggal_dari} – {preview.tanggal_sampai} · {preview.baris} baris · {preview.sel} perubahan · {preview.jumlah_isu} hal perlu ditinjau</p></div><span className="text-sm font-medium">{labelStatus(preview.status)}</span></div></Card>
      {preview.rows.map((row) => <Card key={row.talenta_id} className="mb-3"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{row.nama}</h3><p className="text-xs text-steel">ID Talenta {row.talenta_id}</p></div><label className="w-full text-sm sm:max-w-sm">Cocokkan dengan karyawan<NativeSelect aria-label={`Cocokkan ${row.nama}`} disabled={busy} value={preview.pemetaan.karyawan[row.talenta_id] ?? row.user_id ?? ''} onChange={(e) => void simpanPemetaan({ karyawan: { [row.talenta_id]: e.target.value } })}><option value="">Pilih karyawan…</option>{preview.opsi.karyawan.map((person) => <option key={person.id} value={person.id}>{person.nama} · {person.talenta_id}</option>)}</NativeSelect></label></div>
        <label className="mt-3 flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" disabled={busy} checked={preview.pemetaan.kecualikan.includes(row.talenta_id)} onChange={(e) => void simpanPemetaan({ kecualikan: e.target.checked ? [...preview.pemetaan.kecualikan, row.talenta_id] : preview.pemetaan.kecualikan.filter((id) => id !== row.talenta_id) })} />Lewati seluruh jadwal {row.nama}</label>
        {row.sumber_sel.filter((cell) => !cell.kosong && !preview.pemetaan.kecualikan.includes(row.talenta_id)).map((cell) => { const choiceKey = `${row.talenta_id}|${cell.tanggal}`; const source = cell.shift_sumber; const sameSource = preview.rows.flatMap((item) => item.sumber_sel).filter((item) => item.shift_sumber === source && !item.kosong); const possible = preview.opsi.shift.filter((shift) => sameSource.every((item) => shift.mulai === item.mulai && shift.selesai === item.selesai && shift.nonkerja === ['d', 'NH'].includes(source))); const issue = preview.isu.find((item) => item.talenta_id === row.talenta_id && item.tanggal === cell.tanggal); return <div key={cell.tanggal} className="mt-4 grid gap-3 border-t border-hairline pt-3 sm:grid-cols-[1fr_1fr_1fr]"><div className="text-sm"><strong>{cell.tanggal}</strong><span className="block text-steel">File Talenta: {source} · {cell.mulai}–{cell.selesai}</span>{issue?.saat_ini && <span className="block text-steel">Jadwal sekarang: {issue.saat_ini.t ?? issue.saat_ini.kode ?? 'sudah terisi'}{issue.saat_ini.m ? ` · ${issue.saat_ini.m}–${issue.saat_ini.s}` : ''}</span>}{cell.status && cell.status !== 'SIAP' && <span className="block text-destructive">{labelIsu(cell.status)}</span>}{issue && <span className="block text-destructive">{labelIsu(issue.kode)}</span>}</div><label className="text-sm">Shift roster<NativeSelect aria-label={`Shift ${row.nama} ${cell.tanggal}`} disabled={busy} value={preview.pemetaan.shift[source] ?? ''} onChange={(e) => void simpanPemetaan({ shift: { [source]: e.target.value }, versi_pemetaan: preview.versi_pemetaan })}><option value="">Pilih shift…</option>{possible.map((shift) => <option key={shift.kode} value={shift.kode}>{shift.nama} · {shift.mulai}–{shift.selesai}</option>)}</NativeSelect></label><label className="text-sm">Jika jadwal berbeda<NativeSelect aria-label={`Pilihan konflik ${row.nama} ${cell.tanggal}`} disabled={busy} value={preview.pemetaan.pilihan[choiceKey] ?? 'KEEP'} onChange={(e) => void simpanPemetaan({ pilihan: { [choiceKey]: e.target.value } })}><option value="KEEP">Pertahankan jadwal yang ada</option><option value="REPLACE">Ganti dengan file Talenta</option><option value="EXCLUDE">Lewati tanggal ini</option></NativeSelect></label></div>; })}
      </Card>)}
      <Card className="sticky bottom-20 z-10 flex flex-wrap items-center justify-between gap-3 md:bottom-2"><p className="text-sm">{preview.jumlah_isu > 0 ? `${preview.jumlah_isu} hal belum selesai — impor belum dapat dilakukan.` : `${preview.sel} perubahan siap diterapkan.`}</p><div className="flex flex-wrap gap-2">{preview.isu.some((item) => item.kode === 'JADWAL_BERBEDA' && item.talenta_id && item.tanggal && preview.pemetaan.pilihan[`${item.talenta_id}|${item.tanggal}`] === undefined) && <Button variant="outline" onClick={() => void pertahankanYangAda()} disabled={busy}>Pertahankan jadwal yang ada</Button>}<Button onClick={() => void impor()} disabled={busy || preview.jumlah_isu > 0 || preview.status !== 'PREVIEW'}>{busy ? 'Memproses…' : 'Impor sekarang'}</Button></div></Card>
    </>}
    {detail && <Card className="mb-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold lg:text-xl">Detail impor · {labelStatus(detail.status)}</h2><p className="text-sm text-steel">{detail.tanggal_dari} – {detail.tanggal_sampai} · {detail.jumlah_sel} perubahan jadwal</p></div>{detail.status === 'APPLIED' && <Button variant="bahaya" onClick={() => void batalkan(detail.id)} disabled={busy}>Batalkan seluruh impor</Button>}</div>
      {detail.status === 'APPLYING' && <div className="mt-3 flex flex-wrap items-center gap-3"><p className="text-sm text-steel">Impor terhenti saat menerapkan perubahan. Periksa catatan pemulihan sebelum melanjutkan.</p>{detail.can_recover && detail.recovery && <Button onClick={() => void lanjutkanImpor()} disabled={busy}>Lanjutkan pemulihan impor</Button>}</div>}
      {(detail.status === 'NEEDS_REVIEW' || detail.status === 'UNDOING') && <p className="mt-3 rounded-xl border border-destructive px-3 py-2 text-sm text-destructive">Berhenti di sini. Jangan ulangi impor atau pembatalan; minta Admin HRIS meninjau batch ini. {detail.needs_review_reason}</p>}
      {detail.status === 'UNDONE' && <p className="mt-3 text-sm text-steel">Seluruh perubahan dari impor ini sudah dibatalkan. Catatan impor asli tetap tersimpan.</p>}
      {detail.status === 'NO_CHANGES' && <p className="mt-3 text-sm text-steel">Tidak ada perubahan jadwal yang perlu disimpan.</p>}
      {detail.sel.length > 0 && <ul className="mt-3 divide-y divide-hairline">{detail.sel.map((cell) => <li key={`${cell.user_id}|${cell.tanggal}`} className="grid gap-1 py-3 text-sm sm:grid-cols-[1fr_1fr_1fr]"><span>{cell.tanggal} · {cell.divisi}</span><span>Jadwal sebelumnya: {cell.sebelum?.t ?? 'kosong'}{cell.sebelum?.m ? ` · ${cell.sebelum.m}–${cell.sebelum.s}` : ''}</span><span>Hasil impor: {cell.target.t}{cell.target.m ? ` · ${cell.target.m}–${cell.target.s}` : ''}</span></li>)}</ul>}</Card>}
    {riwayat && <Card className="mt-5"><h2 className="mb-3 text-lg font-bold lg:text-xl">Riwayat impor</h2>{riwayat.data.length === 0 ? <p className="text-sm text-steel">Belum ada impor roster.</p> : <ul className="divide-y divide-hairline">{riwayat.data.map((batch) => <li key={batch.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><button className="min-h-11 text-left" disabled={busy} onClick={() => void ambilBatch(batch.id)}><span className="block font-medium">{batch.tanggal_dari} – {batch.tanggal_sampai} · {labelStatus(batch.status)}</span><span className="text-xs text-steel">{batch.actor_name} · {new Date(batch.created_at).toLocaleString('id-ID')}</span></button><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => void ambilBatch(batch.id)} disabled={busy}>Buka</Button>{batch.status === 'APPLIED' && <Button variant="bahaya" size="sm" onClick={() => void batalkan(batch.id)} disabled={busy}>Batalkan seluruh impor</Button>}</div>{batch.status === 'NEEDS_REVIEW' && <p className="w-full text-sm text-destructive">{batch.needs_review_reason || 'Perlu ditinjau Admin HRIS. Jangan ulangi impor otomatis.'}</p>}</li>)}</ul>}{riwayat.meta.total > riwayat.meta.per_page && <nav aria-label="Halaman riwayat impor" className="mt-3 flex items-center justify-between gap-3"><span className="text-sm text-steel">Halaman {riwayat.meta.page} · {riwayat.meta.total} batch</span><div className="flex gap-2"><Button variant="outline" size="sm" disabled={busy || halamanRiwayat <= 1} onClick={() => void muatRiwayat(riwayat.meta.page - 1)}>Sebelumnya</Button><Button variant="outline" size="sm" disabled={busy || riwayat.meta.page * riwayat.meta.per_page >= riwayat.meta.total} onClick={() => void muatRiwayat(riwayat.meta.page + 1)}>Berikutnya</Button></div></nav>}</Card>}
  </main>;
}
