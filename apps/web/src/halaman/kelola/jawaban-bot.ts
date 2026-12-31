import type { BahanAnalisa, StatusKriteriaCv } from '@laksamana/api';

const STATUS: StatusKriteriaCv[] = ['TERPENUHI', 'SEBAGIAN', 'TIDAK_TERLIHAT', 'BERTENTANGAN'];

type Isi = Record<string, unknown>;
const objek = (v: unknown): Isi => (v !== null && typeof v === 'object' ? (v as Isi) : {});
const daftar = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const kalimat = (v: unknown, maks: number) => (typeof v === 'string' ? v.trim().slice(0, maks) : '');
const butir = (v: unknown) => daftar(v).map((x) => kalimat(x, 300)).filter(Boolean).slice(0, 5);

/** A filled-in example for these vacancies, so the bot sees exactly how many answers are asked. */
export function contohJawaban(bahan: BahanAnalisa): string {
  return JSON.stringify(
    {
      model: 'nama model AI',
      lowongan: bahan.lowongan.map((l, i) => ({
        no: i + 1,
        kriteria: l.kriteria.map((k) => ({ no: k.no, status: 'TIDAK_TERLIHAT', kutipan: '', alasan: '' })),
      })),
      ringkasan: '',
      kekuatan: [],
      perlu_digali: [],
      pertanyaan: [],
    },
    null,
    1,
  );
}

/** Turns the text the bot typed into the request body. Throws an Error that says what to fix. */
export function bacaJawaban(teks: string, bahan: BahanAnalisa) {
  let isi: Isi;
  try {
    // Models like to wrap JSON in a code fence or a sentence.
    isi = objek(JSON.parse(teks.slice(teks.indexOf('{'), teks.lastIndexOf('}') + 1)));
  } catch {
    throw new Error('Jawaban bukan JSON yang benar. Periksa tanda kutip dan koma, lalu kirim lagi.');
  }
  const lowongan = bahan.lowongan.map((l, i) => {
    const jawab = daftar(isi.lowongan).map(objek).filter((x) => Number(x.no) === i + 1);
    if (jawab.length !== 1) throw new Error(`Lowongan ${i + 1} (${l.posisi}) harus dijawab tepat satu kali.`);
    const kriteria = daftar(jawab[0]?.kriteria).map(objek);
    if (kriteria.length !== l.kriteria.length) throw new Error(`Lowongan ${i + 1} (${l.posisi}) punya ${l.kriteria.length} kriteria, yang dijawab ${kriteria.length}.`);
    return {
      lowongan_id: l.lowongan_id,
      sidik: l.sidik,
      kriteria: l.kriteria.map(({ no }) => {
        const k = kriteria.find((x) => Number(x.no) === no);
        const status = STATUS.find((s) => s === k?.status);
        const di = `Lowongan ${i + 1} kriteria ${no}`;
        if (!k) throw new Error(`${di} belum dijawab.`);
        if (!status) throw new Error(`${di}: status harus salah satu dari ${STATUS.join(', ')}.`);
        const kutipan = kalimat(k.kutipan, 300);
        if (status !== 'TIDAK_TERLIHAT' && !kutipan) throw new Error(`${di}: status ${status} harus disertai kutipan dari CV.`);
        return { no, status, kutipan: kutipan || null, alasan: kalimat(k.alasan, 300) || null };
      }),
    };
  });
  return {
    sidik: bahan.sidik,
    model: kalimat(isi.model, 60) || null,
    lowongan,
    ringkasan: kalimat(isi.ringkasan, 800),
    kekuatan: butir(isi.kekuatan),
    perlu_digali: butir(isi.perlu_digali),
    pertanyaan: butir(isi.pertanyaan),
  };
}
