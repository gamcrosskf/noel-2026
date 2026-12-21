/** Joue le pli 1 de bout en bout dans un vrai Chrome : plaque, erreur, bonne tournée, ouverture, reprise. */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const DOSSIER = 'captures/pli1';
mkdirSync(DOSSIER, { recursive: true });
const s = await createServer({ mode: 'essai', server: { port: 5197, host: '127.0.0.1' }, logLevel: 'error' });
await s.listen();
const URL_JEU = s.resolvedUrls.local[0];
const nav = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist', '--use-angle=d3d11', '--autoplay-policy=no-user-gesture-required'] });
let echecs = 0;
const verifier = (nom, ok, detail = '') => {
  if (!ok) echecs++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom}${detail ? ` : ${detail}` : ''}`);
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const partie = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('noel-2026:essai') ?? '{}').episodes?.[21] ?? {});
const pret = async (p) => { const t = Date.now(); await p.waitForSelector('body.pret', { timeout: 60_000 }); return Date.now() - t; };
const capture = (p, nom) => p.screenshot({ path: `${DOSSIER}/${nom}.png` });

async function page(options) {
  const ctx = await nav.newContext(options);
  const p = await ctx.newPage();
  p.erreurs = [];
  p.on('pageerror', (e) => p.erreurs.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') p.erreurs.push(m.text()); });
  return p;
}
/** Balaie la neige de la plaque en zigzag. */
async function balayer(p, doigt) {
  const b = await p.locator('#plaque canvas').boundingBox();
  for (let j = 0; j < 7; j++) {
    const y = b.y + 30 + (j / 6) * (b.height - 60);
    const pts = Array.from({ length: 12 }, (_, i) => [b.x + 30 + ((j % 2 ? 11 - i : i) / 11) * (b.width - 60), y]);
    if (doigt) {
      const c = await p.context().newCDPSession(p);
      await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0][0], y: pts[0][1] }] });
      for (const [x, yy] of pts) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: yy }] });
      await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await p.mouse.move(...pts[0]);
      await p.mouse.down();
      for (const pt of pts) await p.mouse.move(...pt, { steps: 2 });
      await p.mouse.up();
    }
    if (!(await p.locator('#plaque canvas:not(.tombe)').count())) return j + 1;
  }
  return -1;
}
/** Visite un lieu comme un joueur : on fait tourner le monde à la souris, puis on clique la maison. */
async function visiterALaSouris(p, k) {
  for (let essai = 0; essai < 8; essai++) {
    const ecart = await p.evaluate((k) => { const a = k * Math.PI / 3 + Math.PI, yaw = window.__da.box.yaw.rotation.y; return Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw)); }, k);
    if (Math.abs(ecart) < 0.12) break;
    const w = p.viewportSize().width, dx = (ecart * Math.min(w, 900)) / 4.4;
    const pas = Math.max(-260, Math.min(260, dx));
    await p.mouse.move(w / 2, 650);
    await p.mouse.down();
    for (let i = 1; i <= 10; i++) await p.mouse.move(w / 2 + (pas * i) / 10, 650);
    await pause(160);
    await p.mouse.up();
    await pause(900);
  }
  const pt = await p.evaluate((k) => {
    const { col, cam, THREE } = window.__da, v = col.lieux[k].corps.localToWorld(new THREE.Vector3(0, 18, 0)).project(cam);
    return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight];
  }, k);
  await p.mouse.click(...pt);
  await pause(450);
}

// ── PC
const pc = await page({ viewport: { width: 1440, height: 900 } });
await pc.goto(URL_JEU);
const tPc = await pret(pc);
await pc.waitForSelector('#plaque.la', { timeout: 8000 });
await pause(900);
await capture(pc, '01-plaque');
verifier('plaque dégagée à la souris', (await balayer(pc, false)) > 0);
await pause(1000);
await capture(pc, '02-plaque-lue');
await pc.click('#plaque .planchette');
await pause(1200);
verifier('étape 1 enregistrée', (await partie(pc)).etape === 1);
await capture(pc, '03-colline');
verifier('« ? » visible sur la colline', (await pc.locator('#emploi.colline:not([hidden])').count()) === 1);
await pc.click('#emploi');
await pause(900);
verifier('mode d’emploi du 21 relu', await pc.evaluate(() => { const t = document.getElementById('plaque')?.innerText ?? ''; return t.includes('Refais sa tournée') && t.includes('Compris'); }));
await capture(pc, '03b-colline-emploi');
await pc.click('#plaque .planchette');
await pause(1000);

await visiterALaSouris(pc, 3);
let d = (await partie(pc)).donnees ?? {};
verifier('une maison visitée en tournant le monde puis en cliquant', JSON.stringify(d.suite) === '[3]', JSON.stringify(d.suite));
await pc.click('#tournee .dernier');
await pause(300);
verifier('la dernière visite se retire', JSON.stringify((await partie(pc)).donnees.suite) === '[]');

// Un clic direct sur une maison qui n'est pas devant Bella : le monde tourne tout seul, puis la visite compte.
const direct = await pc.evaluate(() => {
  const { col, cam, THREE } = window.__da;
  let best = null;
  col.lieux.forEach((L, k) => {
    if (k === 3) return;
    const w = L.corps.localToWorld(new THREE.Vector3(0, 18, 0));
    const v = w.clone().project(cam);
    if (!best || w.z > best.z) best = { k, z: w.z, pt: [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight] };
  });
  return best;
});
await pc.mouse.click(...direct.pt);
await pause(2200);
verifier('clic direct sur une maison de côté : elle vient devant et compte', JSON.stringify((await partie(pc)).donnees.suite) === `[${direct.k}]`, `maison ${direct.k} → ${JSON.stringify((await partie(pc)).donnees.suite)}`);
await pc.click('#tournee .dernier');
await pause(300);

// une mauvaise tournée, au clavier
for (const k of [3, 2, 1, 5, 4]) { await pc.focus(`#lieux-clavier [data-k="${k}"]`); await pc.keyboard.press('Enter'); await pause(1300); }
await capture(pc, '04-tournee-fausse');
await pause(2600);
d = (await partie(pc)).donnees;
verifier('mauvaise tournée refusée et vidée', d.echecs === 1 && d.suite.length === 0, JSON.stringify(d));
await pc.click('#indice');
await pc.click('#carnet li[data-n="0"] .lire');
await pause(500);
verifier('indice affiché par Bella', (await pc.textContent('#bubble p')).length > 20, await pc.textContent('#bubble p'));
await capture(pc, '05-indice');

// la bonne
for (const k of [2, 3, 1, 5]) { await visiterALaSouris(pc, k); }
await capture(pc, '06-quatre-visites');
await visiterALaSouris(pc, 4);
await pause(2700);
await capture(pc, '07-patte-de-fumee');
await pause(4600);
await capture(pc, '08-revelation');
verifier('tournée juste : boîte révélée', (await partie(pc)).etape === 2);
await pause(2500);
await pc.evaluate(() => window.__da.solve());
await pause(4600);
await capture(pc, '09-chalet');
await pause(5200);
await capture(pc, '10-niche');
verifier('plaque de fin', (await pc.textContent('#plaque h2').catch(() => '')) === 'Premier pli');
verifier('pli terminé', (await partie(pc)).termine === true);
await pc.click('#plaque .planchette').catch(() => {});
await pause(900);
await pc.reload();
await pret(pc);
await pause(2500);
await capture(pc, '11-retour');
verifier('retour : boîte ouverte, pas de tournée', (await pc.locator('#tournee').count()) === 0 && (await pc.evaluate(() => window.__da.box.faces[0].group.children.length)) > 0);
verifier('PC sans erreur', pc.erreurs.length === 0, pc.erreurs.join(' / '));
console.log(`      prêt en ${tPc} ms sur PC`);

// ── téléphone : plaque au doigt, reprise au milieu de la tournée
const tel = await page({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await tel.goto(URL_JEU);
await tel.evaluate(() => localStorage.setItem('noel-2026:essai', JSON.stringify({ v: 1, dernier: 21, episodes: {}, reglages: { son: true } })));
await tel.reload();
const tTel = await pret(tel);
await tel.waitForSelector('#plaque.la', { timeout: 8000 });
await pause(900);
await capture(tel, '20-tel-plaque');
verifier('plaque dégagée au doigt', (await balayer(tel, true)) > 0);
await pause(1000);
await tel.tap('#plaque .planchette');
await pause(1200);
for (const k of [2, 3]) { await tel.focus(`#lieux-clavier [data-k="${k}"]`); await tel.keyboard.press('Enter'); await pause(1400); }
await capture(tel, '21-tel-tournee');
await tel.reload();
await pret(tel);
await pause(1500);
verifier('téléphone : reprise avec deux visites', (await tel.locator('#tournee .plein').count()) === 2);
const deborde = await tel.evaluate(() => [...document.querySelectorAll('#tournee, #indice, #son, #titre')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth; }).map((e) => e.id));
verifier('téléphone : rien ne déborde', deborde.length === 0, deborde.join(','));
await capture(tel, '22-tel-reprise');
verifier('téléphone sans erreur', tel.erreurs.length === 0, tel.erreurs.join(' / '));
console.log(`      prêt en ${tTel} ms au format téléphone`);

await nav.close();
await s.close();
console.log(echecs ? `${echecs} échec(s)` : 'Tout est vérifié.');
process.exit(echecs ? 1 : 0);
