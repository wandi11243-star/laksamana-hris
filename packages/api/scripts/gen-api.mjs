// Regenerates packages/api types from the backend openapi.json.
// Falls back to the checked-in manual stub (src/types.ts) when the backend
// file is missing or openapi-typescript is not installed.
//
// --check (contract gate for CI): exits 0 when the checked-in
// src/generated.ts matches a fresh generation, 1 on drift or missing
// tooling, 2 when no backend openapi.json is available (set OPENAPI_SRC to
// enforce; useful when the sibling laksamana-api checkout is absent).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const cek = process.argv.includes('--check');
const target = resolve(here, '../src/generated.ts');
const candidates = [
  process.env.OPENAPI_SRC,
  resolve(here, '../../../../laksamana-api/docs/api/openapi.json'),
  resolve(here, '../openapi/hris.json'),
].filter(Boolean);

const found = candidates.find((p) => existsSync(p));
if (!found) {
  const msg =
    '[gen:api] backend openapi.json belum ada. ' +
    (cek
      ? 'Set OPENAPI_SRC ke checkout laksamana-api untuk memverifikasi.'
      : 'Pakai stub manual src/types.ts.');
  if (cek) {
    console.error(`${msg} (exit 2: input tidak ada, bukan drift)`);
    process.exit(2);
  }
  console.log(msg);
  process.exit(0);
}

try {
  const mod = await import('openapi-typescript');
  const openapiTS = mod.default ?? mod;
  const ast = await openapiTS(new URL(`file://${found}`));
  const baru = mod.astToString(ast);
  if (cek) {
    const lama = existsSync(target) ? readFileSync(target, 'utf8') : '';
    if (lama !== baru) {
      console.error(
        `[gen:api:check] DRIFT: ${found} tidak cocok dengan src/generated.ts. ` +
          'Jalankan pnpm gen:api lalu commit hasilnya.',
      );
      process.exit(1);
    }
    console.log(`[gen:api:check] cocok dengan ${found}.`);
    process.exit(0);
  }
  writeFileSync(target, baru);
  console.log(`[gen:api] generated from ${found}`);
} catch (err) {
  const sebab = String(err).slice(0, 200);
  if (cek) {
    console.error(`[gen:api:check] tidak bisa verifikasi: ${sebab}`);
    process.exit(1);
  }
  console.log(
    '[gen:api] openapi-typescript tidak tersedia (jalankan pnpm install dulu). ' +
      `Stub src/types.ts tetap dipakai. (${sebab})`,
  );
}
