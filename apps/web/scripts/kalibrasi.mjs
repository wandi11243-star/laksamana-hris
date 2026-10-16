// node scripts/kalibrasi.mjs sampel.json [--metric=cosine|euclid]
// Reads [{orang, v:[...]}] (5-10 people, 2+ captures each) and prints
// same-person (intra) vs different-person (inter) distances, a starting
// `wajahAmbang` proposal (midpoint of p99-intra and p1-inter), and FAR/FRR
// at the proposal. The final value is stored in the
// backend `hris_pengaturan` (`wajahAmbang` per model); this script only
// proposes it. Collect samples on a real device via the /dev/kalibrasi screen.
import { readFileSync } from 'node:fs';

const file = process.argv[2];
const metricArg = process.argv.find((a) => a.startsWith('--metric='));
const metric = metricArg ? metricArg.split('=')[1] : 'cosine';
if (!file || (metric !== 'cosine' && metric !== 'euclid')) {
  console.error('Pakai: node scripts/kalibrasi.mjs sampel.json [--metric=cosine|euclid]');
  process.exit(1);
}
const samples = JSON.parse(readFileSync(file, 'utf8'));

function dist(a, b) {
  let dot = 0, na = 0, nb = 0, se = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i];
    const d = a[i] - b[i]; se += d * d;
  }
  if (metric === 'euclid') return Math.sqrt(se);
  if (na === 0 || nb === 0) return 1;
  return 1 - dot / (Math.sqrt(na) * Math.sqrt(nb));
}

const orang = new Set(samples.map((s) => s.orang));
const intra = [];
const inter = [];
for (let i = 0; i < samples.length; i++)
  for (let j = i + 1; j < samples.length; j++)
    (samples[i].orang === samples[j].orang ? intra : inter).push(dist(samples[i].v, samples[j].v));

const stat = (xs) => xs.length === 0 ? 'n/a'
  : `min ${Math.min(...xs).toFixed(4)} maks ${Math.max(...xs).toFixed(4)} rerata ${(xs.reduce((a,b)=>a+b,0)/xs.length).toFixed(4)}`;
const pct = (xs, p) => {
  if (xs.length === 0) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor((p / 100) * s.length)))];
};
console.log(`metrik: ${metric}, orang: ${orang.size}, sampel: ${samples.length}`);
console.log(`intra (orang sama): ${stat(intra)}`);
console.log(`inter (orang beda): ${stat(inter)}`);
if (orang.size < 5) console.log('PERINGATAN: butuh 5-10 orang agar ambang bisa dipercaya.');
if (intra.length && inter.length) {
  const p99 = pct(intra, 99);
  const p1 = pct(inter, 1);
  const ambang = (p99 + p1) / 2;
  const far = inter.filter((d) => d <= ambang).length / inter.length;
  const frr = intra.filter((d) => d > ambang).length / intra.length;
  console.log(`intra p99: ${p99.toFixed(4)}, inter p1: ${p1.toFixed(4)}`);
  console.log(`usulan ambang awal: ${ambang.toFixed(4)} (titik tengah p99-intra dan p1-inter)`);
  console.log(`pada ambang itu: FAR ${(far * 100).toFixed(2)}%, FRR ${(frr * 100).toFixed(2)}%`);
  if (p99 >= p1) console.log('PERINGATAN: intra dan inter bertumpuk — model/pencahayaan perlu dievaluasi.');
} else {
  console.log('Butuh sampel orang yang sama DAN berbeda.');
}
