import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGET_KO = 450; // HTML + JS + CSS compressés, avant le premier rendu, épisode compris.
const tous = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? tous(join(d, f)) : [join(d, f)]));
let total = 0;
for (const f of tous('dist').sort()) {
  const b = readFileSync(f);
  const gz = gzipSync(b, { level: 6 }).length; // GitHub Pages sert du gzip.
  const compte = /\.(js|css|html)$/.test(f);
  if (compte) total += gz;
  console.log(`${relative('dist', f).padEnd(38)} ${(b.length / 1000).toFixed(1).padStart(8)} ko ${(gz / 1000).toFixed(1).padStart(8)} ko gz`);
}
console.log(`Code total : ${(total / 1000).toFixed(1)} ko gz (budget ${BUDGET_KO})`);
if (total / 1000 > BUDGET_KO) process.exit(1);
