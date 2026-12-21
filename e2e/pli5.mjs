/**
 * Joue le pli 5, « Il en reste toujours un », et le final, dans un vrai Chrome : la boîte s'ouvre sur un
 * théâtre, une chaînette tirée trop tôt, un indice, les restes posés (au doigt et au clavier), la lampe,
 * les socles tournés avec un rechargement au milieu, l'ombre qui s'éveille, trois caresses, le final
 * jusqu'au globe, le message dans la buée, puis le retour au pli terminé (et un « Revoir » interrompu).
 * PC 1440×900 à la souris, téléphone 390×844 au doigt ; enfin une partie où seul le 21 est fini.
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { pause, progression, toucherLampion } from './outils.mjs';

/** Copie de `demarrer` sans rechargement à chaud : d'autres plis s'écrivent en même temps dans le dépôt. */
async function demarrer({ port, dossier }) {
  mkdirSync(dossier, { recursive: true });
  const serveur = await createServer({ mode: 'essai', server: { port, host: '127.0.0.1', strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
  await serveur.listen();
  const url = serveur.resolvedUrls.local[0];
  const nav = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist', '--use-angle=d3d11', '--autoplay-policy=no-user-gesture-required'] });
  let echecs = 0;
  const verifier = (nom, ok, detail = '') => {
    if (!ok) echecs++;
    console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom}${detail ? ` : ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
  };
  async function page({ partie, ...options } = {}) {
    const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, ...options });
    if (partie) {
      const episodes = Object.fromEntries(Object.entries(partie).map(([j, p]) => [j, { etape: 0, termine: false, donnees: {}, ...p }]));
      await ctx.addInitScript((s) => { if (!sessionStorage.getItem('e2e')) { sessionStorage.setItem('e2e', '1'); localStorage.setItem('noel-2026:essai', s); } }, JSON.stringify({ v: 1, dernier: null, episodes, reglages: { son: false } }));
    }
    const p = await ctx.newPage();
    p.erreurs = [];
    p.on('pageerror', (e) => p.erreurs.push(String(e)));
    p.on('console', (m) => { if (m.type() === 'error') p.erreurs.push(m.text()); });
    return p;
  }
  const capture = (p, nom) => p.screenshot({ path: `${dossier}/${nom}.png` });
  const fin = async () => {
    await nav.close();
    await serveur.close();
    console.log(echecs ? `${echecs} échec(s).` : 'Tout est vérifié.');
    process.exit(echecs ? 1 : 0);
  };
  return { url, page, capture, verifier, fin };
}

const { page, url, capture, verifier, fin } = await demarrer({ port: 5195, dossier: 'captures/pli5' });
const DATE = '?date=2026-12-25T12:00:00%2B01:00';
const FINIS = { etape: 9, termine: true };
const TOUS = { 21: { etape: 2, termine: true }, 22: FINIS, 23: FINIS, 24: FINIS };
const SOLUTION = ['disque', 'chalet', 'volant', 'lanterne'];

const ouvrir = async (p) => { await p.goto(url + DATE); await p.waitForSelector('body.pret', { timeout: 60_000 }); await pause(2200); };
const etat = (p) => p.evaluate(() => window.__pli5?.etat() ?? null);
const final = (p) => p.evaluate(() => window.__pli5?.final() ?? null);
const ecranDe = (p, k) => p.evaluate((k) => window.__pli5.ecranDe(k), k);
const toileEcran = (p, u, v) => p.evaluate(([u, v]) => window.__pli5.toileEcran(u, v), [u, v]);
const bulle = (p) => p.evaluate(() => document.querySelector('#bubble p')?.textContent ?? '');
const attendre = async (p, f, ms = 20_000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await pause(200); } return false; };
const attendreT = (p, t, ms = 120_000) => attendre(p, async () => ((await final(p))?.t ?? 0) >= t, ms);

function gestes(p, doigt) {
  const cdp = doigt ? p.context().newCDPSession(p) : null;
  const toucher = async (pt) => { if (doigt) await p.touchscreen.tap(pt[0], pt[1]); else await p.mouse.click(pt[0], pt[1]); };
  const glisser = async (de, vers, pas = 14, attente = 60) => {
    if (doigt) {
      const c = await cdp;
      await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: de[0], y: de[1] }] });
      for (let i = 1; i <= pas; i++) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: de[0] + ((vers[0] - de[0]) * i) / pas, y: de[1] + ((vers[1] - de[1]) * i) / pas }] }); await pause(16); }
      await pause(attente);
      await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await p.mouse.move(...de);
      await p.mouse.down();
      for (let i = 1; i <= pas; i++) { await p.mouse.move(de[0] + ((vers[0] - de[0]) * i) / pas, de[1] + ((vers[1] - de[1]) * i) / pas); await pause(16); }
      await pause(attente);
      await p.mouse.up();
    }
  };
  const balayer = async () => {
    const b = await p.locator('#plaque canvas').boundingBox();
    for (let j = 0; j < 8; j++) {
      const y = b.y + 30 + (j / 7) * (b.height - 60);
      await glisser([b.x + 30, y], [b.x + b.width - 30, y], 10, 10);
      if (!(await p.locator('#plaque canvas:not(.tombe)').count())) return true;
    }
    return false;
  };
  /** Une caresse : un trait sur le dos de l'ombre (souris survolée, ou doigt posé). */
  const caresser = async (sens, dir) => {
    const v = 110, a = 88, b = 174, [u0, u1] = dir > 0 ? [a, b] : [b, a];
    const de = await toileEcran(p, sens === 'miroir' ? 260 - u0 : u0, v), vers = await toileEcran(p, sens === 'miroir' ? 260 - u1 : u1, v);
    if (doigt) await glisser(de, vers, 16, 30);
    else { await p.mouse.move(...de); for (let i = 1; i <= 16; i++) { await p.mouse.move(de[0] + ((vers[0] - de[0]) * i) / 16, de[1] + ((vers[1] - de[1]) * i) / 16); await pause(20); } }
    await pause(750);
  };
  return { toucher, glisser, balayer, caresser };
}
/** Bouton du clavier (caché, visible au focus) : le chemin au clavier. */
const clavier = async (p, sel) => { await p.focus(`#pli5-clavier ${sel}`); await p.keyboard.press('Enter'); };

async function partieComplete(p, doigt, nom, vitesseFinal) {
  const g = gestes(p, doigt);
  await ouvrir(p);
  const ms = await p.evaluate(() => window.__pli5ms ?? -1);
  verifier(`${nom} : monter() en ${ms.toFixed(1)} ms (< 150)`, ms >= 0 && ms < 150);
  await toucherLampion(p, 25);
  await pause(2600);
  await capture(p, `${nom}-01-theatre-sort`);
  await p.waitForSelector('#plaque.la', { timeout: 20_000 });
  await pause(600);
  await capture(p, `${nom}-02-plaque`);
  verifier(`${nom} : neige de la plaque dégagée`, await g.balayer());
  await pause(800);
  await p.click('#plaque .planchette');
  await pause(2600);
  verifier(`${nom} : étape 1, pièces dans les niches`, (await progression(p, 25)).etape === 1);
  await capture(p, `${nom}-03-niches`);

  // une erreur : la chaînette tirée sur une scène vide
  await g.toucher(await ecranDe(p, 'chaine'));
  await pause(500);
  verifier(`${nom} : la lampe grésille, il manque du monde`, (await bulle(p)).includes('Pas encore'), await bulle(p));
  await capture(p, `${nom}-04-erreur`);
  await pause(3200);
  // un indice
  await p.click('#indice:not([hidden])');
  await pause(500);
  await p.click('#carnet:not([hidden]) li[data-n="0"] .lire');
  await pause(600);
  verifier(`${nom} : indice du carnet, niveau 1`, (await bulle(p)).includes('se posent sur les socles'), await bulle(p));
  await capture(p, `${nom}-04b-carnet`);
  await p.click('#carnet:not([hidden]) .fermer');
  await pause(3500);

  // le chalet : touché dans sa niche ; les autres au clavier
  const niche = await ecranDe(p, 'niche:chalet');
  await g.toucher(niche);
  await pause(1900);
  verifier(`${nom} : le chalet a volé sur un socle`, (await etat(p)).e.includes('chalet'), (await etat(p)).e);
  await capture(p, `${nom}-05-chalet-pose`);
  for (const n of ['volant', 'lanterne', 'disque']) { await clavier(p, `[data-a="poser"][data-n="${n}"]`); await pause(1900); }
  verifier(`${nom} : les quatre restes sur scène`, (await etat(p)).e.every(Boolean), (await etat(p)).e);
  await capture(p, `${nom}-06-quatre-restes`);
  // la pièce se lance aussi en touchant la toile blanche, sans viser la chaînette
  await g.toucher(await ecranDe(p, 'toile'));
  await pause(6500);
  verifier(`${nom} : lampe allumée, étape 2`, (await etat(p)).etape === 2);
  await capture(p, `${nom}-07-lampe`);

  // un socle tourné au geste (glisser), puis le reste au clavier, avec un rechargement au milieu
  const s0 = await ecranDe(p, 'socle:0'), c0 = (await etat(p)).crans[0];
  await g.glisser(s0, [s0[0] + (doigt ? 64 : 66), s0[1]], 10, 80);
  await pause(800);
  verifier(`${nom} : un cran au glisser`, (await etat(p)).crans[0] === (c0 + 1) % 8, (await etat(p)).crans);
  const jouer = async (limite) => {
    for (let k = 0; k < limite; k++) {
      const s = await etat(p);
      if (s.etape !== 2) return;
      const i = s.e.findIndex((n, j) => n !== SOLUTION[j]);
      if (i >= 0) { const j = s.e.indexOf(SOLUTION[i]); await clavier(p, `[data-a="echanger"][data-i="${j - 1}"]`); await pause(1100); continue; }
      const t = s.crans.findIndex((c) => c !== 2);
      if (t < 0) return;
      await clavier(p, `[data-a="tourner"][data-i="${t}"]`);
      await pause(700);
    }
  };
  await jouer(2);
  const avant = await etat(p);
  await capture(p, `${nom}-08-ombres-en-desordre`);
  await p.reload();
  await p.waitForSelector('body.pret', { timeout: 60_000 });
  await pause(2200);
  await toucherLampion(p, 25);
  await pause(3200);
  const apres = await etat(p);
  verifier(`${nom} : reprise après rechargement`, JSON.stringify([avant.e, avant.crans]) === JSON.stringify([apres.e, apres.crans]) && apres.etape === 2, `${JSON.stringify([avant.e, avant.crans])} / ${JSON.stringify([apres.e, apres.crans])}`);
  await capture(p, `${nom}-09-reprise`);
  await jouer(30);
  await pause(1500);
  await capture(p, `${nom}-10-presque`);
  verifier(`${nom} : l’ombre est trouvée, étape 3`, await attendre(p, async () => (await etat(p))?.etape === 3, 20_000));
  await attendre(p, async () => !(await etat(p)).occupe, 30_000);
  await pause(600);
  await capture(p, `${nom}-11-il-en-reste-toujours-un`);
  const s3 = await etat(p);
  verifier(`${nom} : ombre parfaite après les coups de museau`, s3.ecart && Math.min(s3.ecart.exacte, s3.ecart.miroir) === 0, s3.ecart);

  // trois caresses sur le dos de l'ombre
  const sens = s3.ecart.exacte === 0 ? 'exacte' : 'miroir';
  await g.caresser(sens, 1);
  await capture(p, `${nom}-12-main-dans-la-lumiere`);
  verifier(`${nom} : une caresse`, (await etat(p)).caresses === 1, (await etat(p)).caresses);
  await g.caresser(sens, -1);
  await g.caresser(sens, 1);
  verifier(`${nom} : trois caresses, le final commence`, await attendre(p, async () => (await etat(p)).finale, 6000));
  await p.evaluate((k) => window.__pli5.accelerer(k), vitesseFinal);

  // le final
  const moments = [[5, 'a-rangement'], [9.5, 'b-depliage'], [15, 'c-nuit-depliee'], [27, 'd-chatons'], [35.6, 'e-baillement'], [42.5, 'f-globe-se-forme'], [50.5, 'g-bella-dans-le-globe'], [58, 'h-buee']];
  for (const [t, n] of moments) { await attendreT(p, t); await capture(p, `${nom}-13${n}`); }
  verifier(`${nom} : le final va au bout`, await attendre(p, async () => (await final(p))?.fini, 90_000));
  await pause(800);
  await capture(p, `${nom}-14-message`);
  const pg = await progression(p, 25);
  verifier(`${nom} : pli terminé et sauvegardé`, pg.termine === true && pg.donnees.caresses === 3, pg);
  verifier(`${nom} : bouton « Revoir la nuit »`, await p.isVisible('#pli5-revoir'));
  // secouer le globe en glissant sur le verre, puis lire le message en grand
  const b = await p.locator('#pli5-buee').boundingBox();
  await g.glisser([b.x + b.width * 0.3, b.y + b.height * 0.5], [b.x + b.width * 0.7, b.y + b.height * 0.45], 8, 20);
  await pause(500);
  await capture(p, `${nom}-15-globe-secoue`);
  await g.toucher([b.x + b.width / 2, b.y + b.height * 0.55]);
  await pause(700);
  verifier(`${nom} : le message en grand`, await p.isVisible('#pli5-grand.la'));
  await capture(p, `${nom}-16-message-en-grand`);
  await p.click('#pli5-grand');
  await pause(600);

  // retour au pli terminé
  await p.reload();
  await p.waitForSelector('body.pret', { timeout: 60_000 });
  await pause(2200);
  await toucherLampion(p, 25);
  await pause(3500);
  verifier(`${nom} : pli terminé à la reprise`, (await etat(p)).etape === 4 && (await p.isVisible('#pli5-revoir')), await etat(p));
  await capture(p, `${nom}-17-reprise-terminee`);
  // revoir, puis tenter d'interrompre : une fois la boîte ouverte, rien n'annule le spectacle
  await p.click('#pli5-revoir');
  await pause(300);
  await p.evaluate(() => window.__pli5.accelerer(3));
  await attendreT(p, 12);
  await p.keyboard.press('Escape');
  await pause(1800);
  const tient = await p.evaluate(() => ({ t: window.__pli5.final()?.t ?? 0, fini: !!window.__pli5.final()?.fini }));
  verifier(`${nom} : « Revoir » ne s'annule pas avec Échap`, tient.t > 12, tient);
  verifier(`${nom} : « Revoir » va au bout`, await attendre(p, async () => (await final(p))?.fini, 90_000));
  await capture(p, `${nom}-18-revu`);
  verifier(`${nom} : aucune erreur dans la console`, p.erreurs.length === 0, p.erreurs.slice(0, 5));
}

// PLI5_SEUL=b ne rejoue que la partie « seul le 21 est fini »
const SEUL = process.env.PLI5_SEUL ?? '';
// ── PC : jours 21 à 24 finis
if (!SEUL) {
  const p = await page({ partie: TOUS });
  await partieComplete(p, false, 'pc', 1);
  await p.context().close();
}
// ── téléphone, au doigt
if (!SEUL) {
  const p = await page({ partie: TOUS, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await partieComplete(p, true, 'tel', 3);
  await p.context().close();
}
// ── seul le 21 est fini : les autres restes, Bella les avait gardés
{
  const p = await page({ partie: { 21: { etape: 2, termine: true } } });
  const g = gestes(p, false);
  await ouvrir(p);
  await toucherLampion(p, 25);
  const plaque = await p.waitForSelector('#plaque.la', { timeout: 20_000 }).then(() => true, () => false);
  verifier('21 seul : le pli 5 s’ouvre', plaque);
  if (plaque) {
    await g.balayer();
    await pause(800);
    await p.click('#plaque .planchette');
    await pause(2600);
    const cartes = await p.evaluate(() => ['volant', 'disque', 'lanterne'].filter((n) => window.__da.scene.getObjectByName(`pli5:garde:${n}`)).length);
    verifier('21 seul : trois restes gardés par Bella, avec leur carte', cartes === 3, cartes);
    await capture(p, 'b-01-gardees');
    await p.evaluate(() => { window.__da.set({ yaw: -Math.PI / 2 - 0.5 }); });
    await pause(900);
    await capture(p, 'b-02-carte');
    for (const n of ['chalet', 'volant', 'lanterne', 'disque']) if (!(await etat(p)).e.includes(n)) { await clavier(p, `[data-a="poser"][data-n="${n}"]`); await pause(1900); }
    verifier('21 seul : les quatre restes sur scène', (await etat(p)).e.every(Boolean), (await etat(p)).e);
    await clavier(p, '[data-a="chaine"]');
    await pause(6000);
    verifier('21 seul : la lampe s’allume', (await etat(p)).etape === 2);
    await capture(p, 'b-03-lampe');
    // la solution : les trois indices du carnet, puis « Laisser Bella faire », confirmé
    await p.click('#indice:not([hidden])');
    for (let n = 0; n < 3; n++) {
      await p.click(`#carnet:not([hidden]) li[data-n="${n}"] .lire:not([disabled])`, { timeout: 45_000 });
      await pause(400);
    }
    verifier('21 seul : trois indices lus', (await p.evaluate(() => document.querySelectorAll('#carnet:not([hidden]) li.lu').length)) === 3);
    await capture(p, 'b-04-carnet-plein');
    await p.click('#carnet:not([hidden]) #aide:not([disabled])', { timeout: 75_000 });
    await pause(8000);
    await capture(p, 'b-05-confirmer');
    const avant = await etat(p);
    await p.click('#carnet:not([hidden]) #aide:not([disabled])');
    await pause(4000);
    const un = await etat(p);
    verifier('21 seul : Bella joue un coup de la solution', JSON.stringify([un.e, un.crans]) !== JSON.stringify([avant.e, avant.crans]) || un.etape === 3, [avant.crans, un.crans]);
    await capture(p, 'b-06-solution');
    // et on la laisse finir, coup par coup
    for (let k = 0; k < 14 && (await etat(p)).etape === 2; k++) {
      await pause(4500);
      if ((await etat(p)).etape !== 2) break;
      if (!(await p.$('#carnet:not([hidden])'))) await p.click('#indice:not([hidden])');
      await p.click('#carnet:not([hidden]) #aide:not([disabled])', { timeout: 20_000 });
      await pause(300);
      await p.click('#carnet:not([hidden]) #aide:not([disabled])');
    }
    // Bella termine ses coups de museau avant qu’on juge l’ombre
    for (let k = 0; k < 40 && (await etat(p)).occupe; k++) await pause(500);
    const fin3 = await etat(p);
    verifier('21 seul : par la solution, l’ombre est trouvée', fin3.etape === 3 && Math.min(fin3.ecart.exacte, fin3.ecart.miroir) < 0.08, { etape: fin3.etape, ecart: fin3.ecart });
    await capture(p, 'b-07-ombre');
  }
  verifier('21 seul : aucune erreur dans la console', p.erreurs.length === 0, p.erreurs.slice(0, 5));
  await p.context().close();
}
await fin();
