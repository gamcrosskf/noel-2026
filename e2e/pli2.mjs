/**
 * Joue le pli 2 (le siphon) dans un vrai Chrome.
 * PC : plaque enneigée, une erreur, le volant 3, le panneau retourné, un indice, la chaîne, la solution
 * avec une reprise après rechargement à mi-parcours, le final, la reprise du pli terminé.
 * Téléphone : au doigt, un raté à 4,5, la chaîne, puis « Laisser Bella faire » jusqu'au bout.
 */
import { demarrer, ecran, pause, progression, toucherLampion } from './outils.mjs';

const { url, page, capture, verifier, fin } = await demarrer({ port: 5192, dossier: 'captures/pli2' });
/** Le 22 à midi : seuls les plis 21 et 22 sont ouverts, les autres jours (en chantier ailleurs) ne sont pas chargés. */
const pret = async (p) => { const t = Date.now(); await p.goto(`${url}?date=2026-12-22T12:00:00%2B01:00`); await p.waitForSelector('body.pret', { timeout: 60_000 }); return Date.now() - t; };
const FINI21 = { 21: { etape: 2, termine: true } };
const donnees = async (p) => (await progression(p, 22)).donnees ?? {};
const T = async (p) => (await donnees(p)).niveaux16?.[4];
const centreVolant = (p, k) => ecran(p, `j22:volant:${k}`, [0, 0.163, 0.11]);
const POIGNEE = [0.032, -0.58, 0];

/** Balaie la neige de la plaque en zigzag (souris ou doigt). */
async function balayer(p, doigt) {
  const b = await p.locator('#plaque canvas').boundingBox();
  for (let j = 0; j < 7; j++) {
    const y = b.y + 30 + (j / 6) * (b.height - 60);
    const pts = Array.from({ length: 12 }, (_, i) => [b.x + 30 + ((j % 2 ? 11 - i : i) / 11) * (b.width - 60), y]);
    await trace(p, pts, doigt);
    if (!(await p.locator('#plaque canvas:not(.tombe)').count())) return j + 1;
  }
  return -1;
}
/** Un tracé continu : souris, ou doigt par CDP. */
async function trace(p, pts, doigt) {
  if (doigt) {
    const c = await p.context().newCDPSession(p);
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0][0], y: pts[0][1] }] });
    for (const [x, y] of pts) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }); await pause(16); }
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await c.detach();
  } else {
    await p.mouse.move(...pts[0]);
    await p.mouse.down();
    for (const pt of pts) { await p.mouse.move(...pt, { steps: 2 }); await pause(12); }
    await pause(60);
    await p.mouse.up();
  }
}
/** Tourne un volant d'un bon quart de tour en traçant un arc autour de son centre. */
async function tournerVolant(p, k, doigt = false) {
  const [cx, cy] = await centreVolant(p, k), r = doigt ? 17 : 34;
  const pts = Array.from({ length: 16 }, (_, i) => { const a = (i / 15) * 2.3; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
  await trace(p, pts, doigt);
}
async function toucher(p, pt, doigt) {
  if (doigt) await p.touchscreen.tap(...pt);
  else await p.mouse.click(...pt);
}
const bulle = (p) => p.textContent('#bubble p');
const entrer = async (p, doigt = false) => {
  if (doigt) {
    const pt = await p.evaluate(() => { const { garland, cam, THREE } = window.__da, v = garland.lamps[1].g.localToWorld(new THREE.Vector3(0, -0.62, 0)).project(cam); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; });
    await p.touchscreen.tap(...pt);
  } else await toucherLampion(p, 22);
};

// ════════ PC
const pc = await page({ partie: FINI21 });
const tPc = await pret(pc);
await pause(6500); // la glace du 22 fond
await capture(pc, '00-boite-degelee');
await entrer(pc);
await pc.waitForSelector('#plaque.la', { timeout: 10_000 });
await pause(900);
await capture(pc, '01-plaque-enneigee');
verifier('plaque dégagée à la souris', (await balayer(pc, false)) > 0);
await pause(900);
await capture(pc, '02-plaque-lue');
await pc.click('#plaque .planchette');
await pause(1500);
verifier('étape 1 enregistrée', (await progression(pc, 22)).etape === 1);
await capture(pc, '03-siphon');

// une erreur : le plus plein vers la tasse, trop tôt (volant 2 : poire et tasse)
await tournerVolant(pc, 2);
await pause(700);
await capture(pc, '04-ecoulement');
await pause(1800);
let d = await donnees(pc);
verifier('volant 2 tourné à la main : poire et tasse à 3, une braise', d.niveaux16?.join() === '48,32,64,128,48' && d.braises === 3, JSON.stringify(d));
// le volant 3, relié à rien
const v3 = await centreVolant(pc, 3);
await pc.mouse.click(...v3);
await pause(1300);
await capture(pc, '05-volant3-rond-de-vapeur');
await pause(1500);
verifier('volant 3 : rien ne coûte', (await donnees(pc)).braises === 3);
// niveaux égaux : pfff
await pc.mouse.click(...(await centreVolant(pc, 2)));
await pause(2200);
verifier('niveaux égaux : pfff, aucune braise', (await donnees(pc)).braises === 3, await bulle(pc));
// retourner le panneau en glissant son bord
const [px, py] = await ecran(pc, 'j22:panneau', [0.3, 0.1, 0.03]);
await trace(pc, Array.from({ length: 14 }, (_, i) => [px, py + i * 9]), false);
await pause(1400);
verifier('panneau retourné en glissant', (await donnees(pc)).panneauRetourne === true);
await capture(pc, '06-dos-du-panneau');
await pc.screenshot({ path: 'captures/pli2/06b-dos-detail.png', clip: { x: 380, y: 480, width: 680, height: 200 } });
await pc.focus('#siphon-clavier [data-a="panneau"]');
await pc.keyboard.press('Enter');
await pause(1200);
verifier('panneau remis au clavier', (await donnees(pc)).panneauRetourne === false);
// un indice
await pc.click('#indice');
await pc.click('#carnet li[data-n="0"] .lire');
await pause(600);
const ind = await bulle(pc);
verifier('indice 1 affiché par Bella', ind.includes('Retourne le panneau'), ind);
await capture(pc, '07-indice');
// la chaîne : tirer vers le bas
const [chx, chy] = await ecran(pc, 'j22:chaine', POIGNEE);
await trace(pc, Array.from({ length: 10 }, (_, i) => [chx, chy + i * 6]), false);
await pause(2300);
d = await donnees(pc);
verifier('chaîne tirée : tout revient au départ', d.niveaux16?.join() === '96,32,64,128,0' && d.braises === 4, JSON.stringify(d));

// la solution, avec une reprise à mi-parcours
await pc.mouse.click(...(await centreVolant(pc, 5)));
await pause(2600);
await pc.focus('#siphon-clavier [data-v="1"]');
await pc.keyboard.press('Enter');
await pause(2900);
d = await donnees(pc);
verifier('cloche puis poire : tasse à 4, première clochette', d.niveaux16?.[4] === 64 && d.clochette4 === true && d.braises === 2, JSON.stringify(d));
await capture(pc, '08-premiere-clochette');
await pc.screenshot({ path: 'captures/pli2/08b-tasse-detail.png', clip: { x: 600, y: 200, width: 240, height: 340 } });
await pc.reload();
await pc.waitForSelector('body.pret', { timeout: 60_000 });
await pause(6000);
d = await donnees(pc);
verifier('reprise : état relu, pli rouvert seul', d.niveaux16?.join() === '64,32,32,128,64' && d.braises === 2 && (await pc.locator('#indice:not([hidden])').count()) === 1, JSON.stringify(d));
await capture(pc, '09-reprise');
verifier('bouton « ? » visible après rechargement', (await pc.locator('#emploi:not([hidden])').count()) === 1);
await pc.click('#emploi');
await pause(1200);
const relu = await pc.evaluate(() => document.body.innerText);
verifier('mode d’emploi relu', relu.includes('Iris') && relu.includes('Compris'));
await capture(pc, '09b-mode-emploi');
await pc.getByText('Compris').click();
await pause(1500);
await tournerVolant(pc, 6);
await pause(2800);
verifier('poire rechargée auprès de la flamme', (await donnees(pc)).niveaux16?.join() === '96,32,32,96,64');
await pc.mouse.click(...(await centreVolant(pc, 2)));
await pause(4200);
verifier('tasse à 5 : gagné', (await T(pc)) === 80 && (await progression(pc, 22)).etape === 2);
await capture(pc, '10-fleur');
await pause(2300);
await capture(pc, '11-vapeur-qui-chante');
await pause(2400);
await capture(pc, '12-mousse-chat');
await pause(1800);
await capture(pc, '13-patte');
await pause(2400);
await capture(pc, '14-devisse');
await pc.waitForSelector('#plaque.la', { timeout: 30_000 }).catch(() => {});
await pause(900);
await capture(pc, '15-plaque-fin');
verifier('plaque de fin', (await pc.textContent('#plaque h2').catch(() => '')) === 'Deuxième pli');
verifier('pli terminé', (await progression(pc, 22)).termine === true);
await pc.click('#plaque .planchette').catch(() => {});
await pause(1500);
await capture(pc, '16-niche');
await pc.reload();
await pc.waitForSelector('body.pret', { timeout: 60_000 });
await pause(3000);
await entrer(pc);
await pause(3000);
await capture(pc, '17-retour-pli-termine');
const niche = await pc.evaluate(() => { const o = window.__da.scene.getObjectByName('piece:volant'); return o ? { parent: o.parent?.name, x: +o.position.x.toFixed(2), y: +o.position.y.toFixed(2), s: o.scale.x } : null; });
verifier('retour : le volant 3 est dans sa niche', niche?.parent === 'face:22' && niche.x === -0.79, JSON.stringify(niche));
verifier('retour : pas d’indice proposé', (await pc.locator('#indice:not([hidden])').count()) === 0);
verifier('PC sans erreur', pc.erreurs.length === 0, pc.erreurs.join(' / '));
console.log(`      prêt en ${tPc} ms sur PC`);

// ════════ téléphone : au doigt, un raté à 4,5, la chaîne, puis Bella fait le reste
const tel = await page({ partie: { ...FINI21, 22: { etape: 1, donnees: { degele: true, indicesVus: 3 } } }, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await pret(tel);
await pause(4000);
await entrer(tel, true);
await pause(3000);
await capture(tel, '20-tel-siphon');
for (const k of [2, 5]) { await toucher(tel, await centreVolant(tel, k), true); await pause(2600); }
await tournerVolant(tel, 6, true);
await pause(2600);
await toucher(tel, await centreVolant(tel, 2), true);
await pause(3600);
d = await donnees(tel);
verifier('téléphone : raté à 4,5 sans braise', d.niveaux16?.[4] === 72 && d.braises === 0, JSON.stringify(d));
verifier('téléphone : Bella relève la demi-graduation', (await bulle(tel)).includes('demi'), await bulle(tel));
await capture(tel, '21-tel-quatre-et-demi');
await tel.screenshot({ path: 'captures/pli2/21b-tel-demi-detail.png', clip: { x: 120, y: 260, width: 150, height: 260 } });
await toucher(tel, await centreVolant(tel, 1), true);
await pause(1500);
verifier('téléphone : sans braise, la vanne refuse', (await donnees(tel)).braises === 0 && (await T(tel)) === 72);
const deborde = await tel.evaluate(() => [...document.querySelectorAll('#indice, #aide, #reculer, #son')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < 0 || r.right > innerWidth); }).map((e) => e.id));
verifier('téléphone : rien ne déborde', deborde.length === 0, deborde.join(','));
const tailles = await tel.evaluate(() => {
  const { scene, cam, THREE } = window.__da, px = (o, a, b) => { const p = (v) => o.localToWorld(new THREE.Vector3(...v)).project(cam); const u = p(a), w = p(b); return Math.hypot((u.x - w.x) / 2 * innerWidth, (u.y - w.y) / 2 * innerHeight); };
  return { volant: px(scene.getObjectByName('j22:volant:1'), [-0.13, 0.15, 0.12], [0.13, 0.15, 0.12]), chaine: px(scene.getObjectByName('j22:chaine'), [-0.07, -0.3, 0.04], [0.17, -0.3, 0.04]) };
});
verifier('téléphone : cibles d’au moins 44 px', tailles.volant >= 44 && tailles.chaine >= 44, JSON.stringify(tailles));
await pause(1000);
await tel.tap('#indice');
await pause(300);
verifier('téléphone : « Laisser Bella faire » proposé dans le carnet', await tel.locator('#carnet #aide:not([disabled])').isVisible());
await tel.tap('#indice');
for (let i = 0; i < 10 && (await T(tel)) !== 80; i++) {
  await tel.tap('#indice');
  await pause(250);
  await tel.tap('#aide');
  await pause(250);
  await tel.tap('#aide');
  await pause(i === 0 ? 3200 : 4300);
  if (i === 1) await capture(tel, '22-tel-bella-aide');
}
verifier('téléphone : Bella mène jusqu’à 5', (await T(tel)) === 80);
await pause(6000);
await capture(tel, '23-tel-final');
await tel.waitForSelector('#plaque.la', { timeout: 30_000 }).catch(() => {});
await pause(900);
await capture(tel, '24-tel-plaque-fin');
verifier('téléphone : pli terminé', (await progression(tel, 22)).termine === true);
await tel.tap('#plaque .planchette').catch(() => {});
await pause(1200);
verifier('téléphone sans erreur', tel.erreurs.length === 0, tel.erreurs.join(' / '));

await fin();
