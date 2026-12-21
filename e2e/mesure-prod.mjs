/** Temps de chargement de la version compilée, servie comme GitHub Pages. Usage : node e2e/mesure-prod.mjs <dossier dist> */
import { chromium } from 'playwright-core';
import { servir } from '../scripts/servir-pages.mjs';
const dossier = process.argv[2] ?? 'dist';
const s = await servir(dossier, { port: 5188 });
const url = 'http://127.0.0.1:5188/noel-2026/';
const nav = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist', '--use-angle=d3d11'] });
for (const [nom, opts, partie] of [
  ['PC, colline', { viewport: { width: 1440, height: 900 } }, null],
  ['PC, boîte', { viewport: { width: 1440, height: 900 } }, { 21: { etape: 2, termine: true, donnees: {} } }],
  ['téléphone ×4 CPU, colline', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }, null],
]) {
  const ctx = await nav.newContext(opts);
  if (partie) await ctx.addInitScript((s) => localStorage.setItem('noel-2026:partie', s), JSON.stringify({ v: 1, dernier: null, episodes: partie, reglages: { son: false } }));
  const p = await ctx.newPage();
  const erreurs = [];
  p.on('pageerror', (e) => erreurs.push(String(e)));
  if (nom.includes('×4')) { const c = await ctx.newCDPSession(p); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 }); }
  const t = Date.now();
  await p.goto(url);
  await p.waitForSelector('body.pret', { timeout: 90000 });
  const marques = await p.evaluate(() => performance.getEntriesByType('mark').map((m) => `${m.name.replace('noel-', '')} ${Math.round(m.startTime)}`).join(', '));
  console.log(`${nom.padEnd(28)} prêt en ${Date.now() - t} ms${erreurs.length ? ' ERREURS ' + erreurs.join(' | ') : ''}\n    ${marques}`);
  await ctx.close();
}
await nav.close();
s.close?.();
process.exit(0);
