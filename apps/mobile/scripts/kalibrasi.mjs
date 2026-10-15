// node scripts/kalibrasi.mjs sampel.json
// Reads [{orang, v:[...]}] and prints intra vs inter cosine distances.
import { readFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('Pakai: node scripts/kalibrasi.mjs sampel.json');
  process.exit(1);
}
const samples = JSON.parse(readFileSync(file, 'utf8'));

function cos(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return 1 - dot / (Math.sqrt(na) * Math.sqrt(nb));
}

const intra = [];
const inter = [];
for (let i = 0; i < samples.length; i++)
  for (let j = i + 1; j < samples.length; j++)
    (samples[i].orang === samples[j].orang ? intra : inter).push(cos(samples[i].v, samples[j].v));

const stat = (xs) => xs.length === 0 ? 'n/a'
  : `min ${Math.min(...xs).toFixed(4)} maks ${Math.max(...xs).toFixed(4)} rerata ${(xs.reduce((a,b)=>a+b,0)/xs.length).toFixed(4)}`;
console.log(`intra: ${stat(intra)}`);
console.log(`inter: ${stat(inter)}`);
if (intra.length && inter.length)
  console.log(`usulan ambang awal: ${((Math.max(...intra) + Math.min(...inter)) / 2).toFixed(4)}`);
