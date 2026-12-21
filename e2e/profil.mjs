/** Profil du chargement : temps total par fonction (temps propre + appels), pour trouver quoi cuire à l'avance. */
import { demarrer } from './outils.mjs';
const { page, url, fin } = await demarrer({ port: 5190, dossier: 'captures/profil' });
const boite = process.argv.includes('--boite');
const p = await page(boite ? { partie: { 21: { etape: 2, termine: true } } } : {});
const c = await p.context().newCDPSession(p);
await c.send('Profiler.enable');
await c.send('Profiler.setSamplingInterval', { interval: 200 });
await c.send('Profiler.start');
const t = Date.now();
await p.goto(url);
await p.waitForSelector('body.pret', { timeout: 60000 });
console.log('prêt', Date.now() - t, 'ms');
const { profile } = await c.send('Profiler.stop');
const parId = new Map(profile.nodes.map((n) => [n.id, n]));
const parent = new Map();
for (const n of profile.nodes) for (const e of n.children ?? []) parent.set(e, n.id);
const self = new Map();
const dts = profile.timeDeltas;
profile.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + (dts[i] ?? 0)));
const total = new Map();
for (const [id, us] of self) {
  const vus = new Set();
  for (let x = id; x !== undefined; x = parent.get(x)) {
    const n = parId.get(x), f = n.callFrame, k = `${f.functionName || '(anonyme)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`;
    if (vus.has(k)) continue;
    vus.add(k);
    total.set(k, (total.get(k) ?? 0) + us);
  }
}
console.log([...total].sort((a, b) => b[1] - a[1]).filter(([k]) => /src|monde|geo|textures|colline|bella|box|decor|brush/.test(k)).slice(0, 40).map(([k, v]) => `${(v / 1000).toFixed(0).padStart(6)} ms  ${k}`).join('\n'));
await fin();
