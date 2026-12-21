/**
 * Joue le pli 3 (la platine) dans un vrai Chrome : plaque enneigée, erreur, indice, reprise après
 * rechargement, solution au doigt et à la souris, bras, porté, niche, fin, reprise du pli terminé.
 */
import { demarrer as demarrer0, ecran, glisser, pause, progression, toucherLampion } from './outils.mjs';

/** Les autres plis sont fabriqués en même temps : on les remplace par un épisode vide pour ne tester que celui-ci. */
const ISOLER = process.env.P3_TOUS !== '1';
async function demarrer(o) {
  const r = await demarrer0(o), page0 = r.page;
  r.page = async (opt) => {
    const p = await page0(opt);
    if (ISOLER) await p.route(/\/src\/episodes\/jour2[245]\/index\.ts/, (route) => route.fulfill({ contentType: 'text/javascript', body: 'export default () => ({ monter() {} });' }));
    return p;
  };
  return r;
}
const { page, pret, capture, verifier, fin } = await demarrer({ port: 5193, dossier: 'captures/pli3' });
const AVANT = { 21: { etape: 2, termine: true }, 22: { etape: 2, termine: true } };
const etape = process.argv[2] ?? 'tout';

/** Balaie la neige de la plaque en zigzag (souris ou doigt). */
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
/** Glisse au doigt (événements tactiles réels). */
async function glisserDoigt(p, de, vers, pas = 14) {
  const c = await p.context().newCDPSession(p);
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: de[0], y: de[1] }] });
  for (let i = 1; i <= pas; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: de[0] + ((vers[0] - de[0]) * i) / pas, y: de[1] + ((vers[1] - de[1]) * i) / pas }] });
  await pause(60);
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const donnees = async (p) => (await progression(p, 23)).donnees ?? {};
const etat = (p) => p.evaluate(() => window.__p3.etat());
/** Fait glisser la ligne k du papier de n colonnes (souris ou doigt). */
async function glisserLigne(p, k, n, doigt = false) {
  const b = await p.locator(`#p3 .ligne.disque[data-k="${k}"] .piste`).boundingBox();
  const cw = b.width / 16, y = b.y + b.height / 2, x = b.x + b.width / 2 - (n * cw) / 2;
  if (doigt) await glisserDoigt(p, [x, y], [x + n * cw, y]);
  else await glisser(p, [x, y], [x + n * cw, y], 14);
  await pause(350);
}
const resultat = (p) => p.evaluate(() => [...document.querySelectorAll('#p3 .resultats > span')].map((s) => (s.querySelector('.r-etoile') ? '*' : s.querySelector('.r-pate') ? 'X' : 'o')).join(''));

async function ouvrir(p) {
  await pret(p);
  await pause(3500);
  await toucherLampion(p, 23);
  await pause(2600);
}

if (etape === 'tout' || etape === 'pc') {
  // ── PC : plaque, panneau, erreur, indice, une partie de la solution, rechargement, fin
  const pc = await page({ partie: AVANT });
  await ouvrir(pc);
  await pc.waitForSelector('#plaque.la', { timeout: 10000 });
  await pause(700);
  await capture(pc, '01-plaque');
  verifier('plaque dégagée à la souris', (await balayer(pc, false)) > 0);
  await pause(900);
  await pc.click('#plaque .planchette');
  await pause(1600);
  await capture(pc, '02-panneau-rabattu');
  await pause(2200);
  verifier('étape 1 enregistrée', (await progression(pc, 23)).etape === 1);
  verifier('papier affiché', await pc.locator('#p3.la').count() === 1);
  await capture(pc, '03-platine');
  verifier('départ : pas gagné', (await resultat(pc)).includes('X'), await resultat(pc));

  // erreur : le socle est riveté
  await pc.locator('#p3 .socle .piste').click();
  await pause(600);
  verifier('le socle refuse', (await pc.textContent('#bubble p')).includes('riveté'));
  // une collision de plus : on fait glisser la plume
  const avant = await resultat(pc);
  await glisserLigne(pc, 2, 2);
  verifier('glisser la ligne tourne la plume de deux crans', (await etat(pc)).rotations[2] === 14, JSON.stringify(await etat(pc)));
  await capture(pc, '04-erreur');
  verifier('le résultat change', (await resultat(pc)) !== avant, await resultat(pc));
  // indice
  await pc.click('#indice:not([hidden])');
  await pc.click('#carnet li[data-n="0"] .lire');
  await pause(500);
  verifier('indice affiché par Bella', (await pc.textContent('#bubble p')).includes('ligne du bas'), await pc.textContent('#bubble p'));
  await capture(pc, '05-indice');

  // soulever le soleil au clic dans la 3D, sur sa poignée
  const pt = await pc.evaluate(() => { const { pf } = window.__p3, { cam, THREE } = window.__da; const v = pf.leviers[3].localToWorld(new THREE.Vector3(0, 0, 0.15)).project(cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; });
  await pc.mouse.click(...pt);
  await pause(600);
  verifier('poignée 3D : soleil soulevé', (await etat(pc)).souleves[3] === true, JSON.stringify(await etat(pc)));
  // la vague, en tournant le disque 3D à la souris par son bord (0 → 4)
  const bord = await pc.evaluate(() => {
    const { pf } = window.__p3, { cam, THREE } = window.__da, g = pf.disques[0].g, P = (a) => { const v = pf.platine.localToWorld(new THREE.Vector3(-0.17 + Math.sin(a) * 0.4, g.position.y + 0.04, -0.06 + Math.cos(a) * 0.4)).project(cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
    return [P(0.5), P(0.5 - 4 * Math.PI / 8)];
  });
  await glisser(pc, bord[0], bord[1], 20);
  await pause(500);
  const e1 = await etat(pc);
  verifier('disque 3D tourné à la souris', e1.rotations[0] !== 0, JSON.stringify(e1));
  await capture(pc, '06-disque-tourne');
  // on règle la vague au clavier jusqu'à 4
  await pc.locator('#p3 .ligne.disque[data-k="0"] .piste').focus();
  for (let i = 0; i < 16 && (await etat(pc)).rotations[0] !== 4; i++) { await pc.keyboard.press((await etat(pc)).rotations[0] > 4 && (await etat(pc)).rotations[0] < 12 ? 'ArrowLeft' : 'ArrowRight'); await pause(120); }
  verifier('vague à 4 au clavier', (await etat(pc)).rotations[0] === 4);
  await pause(400);
  await pc.reload();
  await pret(pc);
  await pause(4500);
  verifier('reprise : rotations et soleil relus', JSON.stringify(await etat(pc).catch(() => null)) === JSON.stringify({ rotations: [4, 3, 14, 6], souleves: [false, false, false, true] }), JSON.stringify(await etat(pc).catch(() => null)));
  await capture(pc, '07-reprise');
  // lune à 8 et plume à 5 sur le papier
  await glisserLigne(pc, 1, 5);
  await glisserLigne(pc, 2, -9);
  await pause(2500);
  verifier('résolu : étape 2', (await progression(pc, 23)).etape === 2);
  await capture(pc, '08-resolu');
  await pause(2000);
  // le bras : glissé jusqu'à la pile
  const b = await pc.evaluate(() => { const { pf } = window.__p3, { cam, THREE } = window.__da; const P = (o, l) => { const v = o.localToWorld(new THREE.Vector3(...l)).project(cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }; return [P(pf.levee, [0, 0, 0.5]), P(pf.platine, [-0.1, 0.47, -0.02])]; });
  await glisser(pc, b[0], b[1], 16);
  await pause(1800);
  await capture(pc, '09-musique');
  await pause(3400);
  await capture(pc, '10-chats');
  await pc.waitForFunction(() => window.__p3.attente() === 'porte', null, { timeout: 15000 });
  await pause(900);
  await capture(pc, '11-projecteur');
  const pr = await pc.evaluate(() => { const s = getComputedStyle(document.getElementById('p3-projo')); return [parseFloat(s.getPropertyValue('--x')), parseFloat(s.getPropertyValue('--y'))]; });
  await glisser(pc, [pr[0], pr[1] + 60], [pr[0], pr[1] - 80], 10);
  await pause(1500);
  await capture(pc, '12-porte');
  await pause(9200);
  await capture(pc, '13-sieste');
  await pc.waitForFunction(() => window.__p3.attente() === 'volet', null, { timeout: 20000 });
  await pause(1200);
  await capture(pc, '14-gondole');
  // volet : on le fait coulisser
  const v = await pc.evaluate(() => { const { pf } = window.__p3, { cam, THREE } = window.__da; const P = (l) => { const v = pf.volet.localToWorld(new THREE.Vector3(...l)).project(cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }; return [P([0.05, 0, 0.03]), P([-0.4, 0, 0.03])]; });
  await glisser(pc, v[0], v[1], 16);
  await pause(800);
  verifier('volet ouvert au glissé', await pc.evaluate(() => window.__p3.attente() !== 'volet'));
  await pause(2600);
  await capture(pc, '15-piece');
  await pc.waitForSelector('#plaque.la', { timeout: 20000 });
  await pause(900);
  await capture(pc, '16-niche');
  verifier('plaque de fin', (await pc.textContent('#plaque h2').catch(() => '')) === 'Troisième pli');
  verifier('pli terminé', (await progression(pc, 23)).termine === true);
  await pc.click('#plaque .planchette').catch(() => {});
  await pause(900);
  await pc.reload();
  await pret(pc);
  await pause(3000);
  await capture(pc, '17-retour');
  verifier('retour : pièce dans sa niche', await pc.evaluate(() => !!window.__da.scene.getObjectByName('piece:disque')));
  verifier('PC sans erreur', pc.erreurs.length === 0, pc.erreurs.join(' / '));
}

if (etape === 'tout' || etape === 'tel') {
  // ── téléphone : tout au doigt, sur le papier
  const tel = await page({ partie: AVANT, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await ouvrir(tel);
  await tel.waitForSelector('#plaque.la', { timeout: 10000 });
  await pause(700);
  await capture(tel, '20-tel-plaque');
  verifier('plaque dégagée au doigt', (await balayer(tel, true)) > 0);
  await pause(900);
  await tel.tap('#plaque .planchette');
  await pause(4200);
  await capture(tel, '21-tel-platine');
  const deborde = await tel.evaluate(() => [...document.querySelectorAll('#p3, #p3 .poignee, #indice:not([hidden]), #son, #reculer:not([hidden])')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.bottom > innerHeight; }).map((e) => e.id || e.className));
  verifier('téléphone : rien ne déborde', deborde.length === 0, deborde.join(','));
  const cibles = await tel.evaluate(() => [...document.querySelectorAll('#p3 .poignee, #p3 .disque .piste')].map((e) => e.getBoundingClientRect().height));
  verifier('téléphone : cibles de 40 px ou plus', cibles.every((h) => h >= 40), cibles.join(','));
  const chevauche = await tel.evaluate(() => { const a = document.getElementById('p3').getBoundingClientRect(); return [...document.querySelectorAll('#indice:not([hidden]), #son')].some((e) => { const b = e.getBoundingClientRect(); return !(b.right < a.left || b.left > a.right || b.bottom < a.top || b.top > a.bottom); }); });
  verifier('téléphone : papier et boutons ne se chevauchent pas', !chevauche);
  await tel.tap('#p3 .ligne.disque[data-k="3"] .poignee');
  await pause(400);
  await glisserLigne(tel, 0, 4, true);
  await glisserLigne(tel, 1, 5, true);
  await capture(tel, '22-tel-en-cours');
  await glisserLigne(tel, 2, -7, true);
  await pause(2600);
  verifier('téléphone : résolu au doigt', (await progression(tel, 23)).etape === 2, JSON.stringify(await etat(tel)));
  await capture(tel, '23-tel-resolu');
  await pause(1800);
  const bt = await tel.evaluate(() => { const { pf } = window.__p3, { cam, THREE } = window.__da; const v = pf.levee.localToWorld(new THREE.Vector3(0, 0, 0.45)).project(cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; });
  await tel.touchscreen.tap(...bt);
  await pause(7000);
  await capture(tel, '24-tel-chats');
  await tel.waitForFunction(() => window.__p3.attente() === 'porte', null, { timeout: 15000 });
  await pause(900);
  const pr = await tel.evaluate(() => { const s = getComputedStyle(document.getElementById('p3-projo')); return [parseFloat(s.getPropertyValue('--x')), parseFloat(s.getPropertyValue('--y'))]; });
  await capture(tel, '25-tel-projecteur');
  await glisserDoigt(tel, [pr[0], pr[1] + 80], [pr[0], pr[1] - 60], 8);
  await pause(1500);
  await capture(tel, '26-tel-porte');
  await pause(9200);
  await capture(tel, '27-tel-sieste');
  await tel.waitForFunction(() => window.__p3.attente() === 'volet', null, { timeout: 20000 });
  await pause(1000);
  await capture(tel, '28-tel-volet');
  await tel.focus('#p3-clavier [data-b="volet"]');
  await tel.keyboard.press('Enter');
  await pause(3500);
  await capture(tel, '29-tel-piece');
  await tel.waitForSelector('#plaque.la', { timeout: 20000 });
  await pause(900);
  await capture(tel, '30-tel-fin');
  verifier('téléphone : pli terminé', (await progression(tel, 23)).termine === true);
  verifier('téléphone sans erreur', tel.erreurs.length === 0, tel.erreurs.join(' / '));
}

await fin();
