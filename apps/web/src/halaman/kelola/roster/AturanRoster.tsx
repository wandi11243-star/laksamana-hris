import { useState } from 'react';
import {
  pesanError,
  type RosterAturan,
} from '@laksamana/api';
import { CalendarCheck } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { cn } from '@/lib/utils';
import { ApiError, klien } from '../../../lib/api';
import { useQueryAman } from '../../../lib/query-aman';
import { useToday } from '../../../lib/today';
import { KonfirmasiBuang, useTanyaBuang } from '../../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { StatusAsync } from '../../../komponen/StatusAsync';

// Roster planning rules for HR (PUT is HR only): max consecutive working
// days and minimum rest hours. Saved separately from the attendance
// settings because it lives on the roster endpoint. Summary card with an
// Ubah center modal; the card retry stands alone from the settings page.
export function AturanRoster() {
  const today = useToday();
  const bolehTulis = today.data?.lingkup === 'semua';
  const aturan = useQueryAman(['roster-aturan'], () => klien.get<RosterAturan>('/hris/roster/aturan'));
  const [buka, setBuka] = useState(false);
  const [maks, setMaks] = useState('');
  const [jeda, setJeda] = useState('');
  const [maksAwal, setMaksAwal] = useState('');
  const [jedaAwal, setJedaAwal] = useState('');
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const nilai = aturan.data;
  const bukaEditor = () => {
    const m = String(nilai?.maksBeruntun ?? 6);
    const j = String(nilai?.jedaMin ?? 10);
    setMaks(m);
    setJeda(j);
    setMaksAwal(m);
    setJedaAwal(j);
    setSalah('');
    setBuka(true);
  };
  const tutup = () => {
    setBuka(false);
    setSalah('');
  };
  const kotor = maks !== maksAwal || jeda !== jedaAwal;
  const cegah = useTanyaBuang(buka, kotor, sibuk, tutup);

  const simpan = async () => {
    const maksN = Number(maks);
    const jedaN = Number(jeda);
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
      setBuka(false);
      void aturan.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan aturan.');
    } finally {
      setSibuk(false);
    }
  };

  if (aturan.isPending || aturan.isError) {
    return (
      <section aria-label="Roster" className={cn(cardVariants(), 'flex flex-col gap-3')}>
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
    <section aria-label="Roster" className={cn(cardVariants(), 'flex flex-col gap-3')}>
      <div className="flex items-center gap-2">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-teal-light text-ink">
          <CalendarCheck size={20} weight="duotone" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold tracking-tight text-ink">Kapan roster diberi peringatan?</h2>
          <p className="text-sm text-steel">Peringatan jadwal tidak menghalangi penyimpanan.</p>
        </div>
        <Button variant="outline" size="sm" onClick={bukaEditor} disabled={!bolehTulis}>Ubah</Button>
      </div>
      <dl className="grid grid-cols-1 gap-2 text-sm md:grid-cols-2">
        <div className="rounded-lg bg-surface px-3 py-2">
          <dt className="text-steel">Maksimal hari beruntun</dt>
          <dd className="font-medium text-ink">{nilai?.maksBeruntun ?? 6} hari</dd>
        </div>
        <div className="rounded-lg bg-surface px-3 py-2">
          <dt className="text-steel">Jeda istirahat minimal</dt>
          <dd className="font-medium text-ink">{nilai?.jedaMin ?? 10} jam</dd>
        </div>
      </dl>
      <p className="text-sm text-ink">
        Peringatan muncul bila kru dijadwalkan lebih dari {nilai?.maksBeruntun ?? 6} hari berturut-turut, atau jeda
        antar shift kurang dari {nilai?.jedaMin ?? 10} jam.
      </p>
      <p className="text-xs text-steel">Berlaku mulai disimpan; tidak mengubah roster yang sudah ada.</p>
      {!bolehTulis && <p className="text-xs text-steel">Khusus Admin HRIS.</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}
      <LembarBawah pusat ukuran="ringkas" sibuk={sibuk} terbuka={buka} tutup={cegah.mintaTutup} judul="Ubah aturan roster">
        <div className="flex flex-col gap-3">
          <Label>
            Maksimal hari masuk beruntun
            <Input
              type="number" min={1} max={31}
              value={maks}
              onChange={(e) => setMaks(e.target.value)}
            />
          </Label>
          <Label>
            Jeda istirahat minimal antar shift (jam)
            <Input
              type="number" min={0} max={24}
              value={jeda}
              onChange={(e) => setJeda(e.target.value)}
            />
          </Label>
          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
          <div className="flex gap-2">
            <Button onClick={() => void simpan()} disabled={sibuk} className="flex-1">
              {sibuk ? 'Menyimpan…' : 'Simpan aturan'}
            </Button>
            <Button variant="outline" onClick={cegah.mintaTutup} disabled={sibuk}>
              Batal
            </Button>
          </div>
        </div>
      </LembarBawah>
    </section>
  );
}
