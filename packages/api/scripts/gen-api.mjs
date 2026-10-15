// Regenerates packages/api types from the backend openapi.json when B1 lands.
// Falls back to the checked-in manual stub (src/types.ts) when the backend
// file is missing or openapi-typescript is not installed.
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const candidates = [
  resolve(here, '../../../../laksamana-api/docs/api/openapi.json'),
  resolve(here, '../openapi/hris.json'),
];

const found = candidates.find((p) => existsSync(p));
if (!found) {
  console.log(
    '[gen:api] backend openapi.json belum ada (B1 belum merge). ' +
      'Pakai stub manual src/types.ts. Dijalankan lagi setelah B1.',
  );
  process.exit(0);
}

try {
  const { default: openapiTS } = await import('openapi-typescript');
  const out = await openapiTS(new URL(`file://${found}`), { version: 3 });
  const { writeFileSync } = await import('node:fs');
  writeFileSync(resolve(here, '../src/generated.ts'), out);
  console.log(`[gen:api] generated from ${found}`);
} catch (err) {
  console.log(
    '[gen:api] openapi-typescript tidak tersedia (jalankan pnpm install dulu). ' +
      `Stub src/types.ts tetap dipakai. (${String(err).slice(0, 120)})`,
  );
}
