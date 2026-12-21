/**
 * Joue le pli 4, « La chambre noire », dans un vrai Chrome : mode d'emploi enneigé, développement
 * (appareil, pellicule, netteté, bac, corde), un tirage refusé, un indice, les lanternes avec une
 * reprise après rechargement, le spectacle, la fin et le retour au pli terminé. PC puis téléphone.
 *
 * Les jours 22 et 23 sont donnés pour finis ; la date d'essai est fixée au 24 pour que le 25,
 * développé en parallèle, ne soit pas encore ouvert.
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { pause, progression, toucherLampion } from './outils.mjs';

/**
 * Copie de `demarrer` (outils.mjs) sans rechargement à chaud : d'autres plis sont écrits en même
 * temps dans le dépôt, et chaque fichier enregistré rechargeait la page au milieu du parcours.
 */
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
    p.on('framenavigated', (fr) => { if (fr === p.mainFrame()) p.navigations = (p.navigations ?? 0) + 1; });
    return p;
  }
  const capture = (p, nom) => p.screenshot({ path: `${dossier}/${nom}.png` });
  const fin = async () => {
    await nav.close();
    await serveur.close();
    console.log(echecs ? `${echecs} échec(s).` : 'Tout est vérifié.');
    process.exit(echecs ? 1 : 0);
  };
  return { url, nav, page, capture, verifier, fin };
}

const { page, url, capture, verifier, fin } = await demarrer({ port: 5194, dossier: 'captures/pli4' });
const DATE = '?date=2026-12-24T12:00:00%2B01:00';
const PARTIE = { 21: { etape: 2, termine: true }, 22: { etape: 9, termine: true }, 23: { etape: 9, termine: true } };
const SOLUTION = [4, 3, 5, 1, 0, 1, 3, 4];

const ouvrir = async (p) => { await p.goto(url + DATE); await p.waitForSelector('body.pret', { timeout: 60_000 }); await pause(2200); };
const etat = (p) => p.evaluate(() => window.__p4?.etat());
const ou = (p, f, ...a) => p.evaluate(([f, a]) => window.__p4[f](...a), [f, a]);

function gestes(p, doigt) {
  const cdp = doigt ? p.context().newCDPSession(p) : null;
  const toucher = async (pt) => { if (doigt) await p.touchscreen.tap(pt[0], pt[1]); else await p.mouse.click(pt[0], pt[1]); };
  const glisser = async (de, vers, pas = 14) => {
    if (doigt) {
      const c = await cdp;
      await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: de[0], y: de[1] }] });
      for (let i = 1; i <= pas; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: de[0] + ((vers[0] - de[0]) * i) / pas, y: de[1] + ((vers[1] - de[1]) * i) / pas }] });
      await pause(60);
      await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await p.mouse.move(...de);
      await p.mouse.down();
      for (let i = 1; i <= pas; i++) await p.mouse.move(de[0] + ((vers[0] - de[0]) * i) / pas, de[1] + ((vers[1] - de[1]) * i) / pas);
      await pause(60);
      await p.mouse.up();
    }
  };
  const balayer = async () => {
    const b = await p.locator('#plaque canvas').boundingBox();
    for (let j = 0; j < 8; j++) {
      const y = b.y + 30 + (j / 7) * (b.height - 60);
      await glisser([b.x + 30, y], [b.x + b.width - 30, y], 10);
      if (!(await p.locator('#plaque canvas:not(.tombe)').count())) return true;
    }
    return false;
  };
  return { toucher, glisser, balayer };
}

/** Développe : appareil, pellicule, netteté, bac, corde. */
async function developper(p, g, nom) {
  await g.toucher(await ou(p, 'objet', 'ch24:appareil'));
  await pause(2600);
  await capture(p, `${nom}-03-appareil`);
  verifier(`${nom} : l’appareil s’ouvre`, (await etat(p)).etape === 1);
  await g.glisser(await ou(p, 'bande', 0.06), await ou(p, 'bande', 1.15), 18);
  await pause(3200);
  verifier(`${nom} : pellicule tirée, place à la netteté`, (await etat(p)).etape === 2);
  // d'abord trop haut (flou), puis la bonne hauteur
  await g.glisser(await ou(p, 'tete', 0.12), await ou(p, 'tete', 0.95), 10);
  await pause(500);
  await capture(p, `${nom}-04-flou`);
  verifier(`${nom} : flou, pas d’exposition`, (await etat(p)).etape === 2);
  await g.glisser(await ou(p, 'tete', 0.95), await ou(p, 'tete', 0.63), 10);
  await pause(900);
  await capture(p, `${nom}-05-net`);
  await pause(3200);
  verifier(`${nom} : net, les tirages plongent dans le bac`, (await etat(p)).etape === 3);
  await capture(p, `${nom}-06-bac`);
  const bac = await ou(p, 'objet', 'ch24:bac');
  for (let i = 0; i < 4 && (await etat(p)).etape === 3; i++) {
    await g.glisser(bac, [bac[0] - 110, bac[1]], 8);
    await g.glisser([bac[0] - 110, bac[1]], [bac[0] + 110, bac[1]], 10);
    await g.glisser([bac[0] + 110, bac[1]], bac, 6);
    if (i === 1) await capture(p, `${nom}-07-images-montent`);
  }
  for (let i = 0; i < 6 && (await etat(p)).etape === 3; i++) { await g.toucher(bac); await pause(1100); }
  await pause(2400);
  verifier(`${nom} : bain fini`, (await etat(p)).etape === 4);
  for (let k = 0; k < 5; k++) {
    await g.toucher(await ou(p, 'objet', 'ch24:bac'));
    await pause(1300);
    if (k === 0) await capture(p, `${nom}-08-souvenir`);
    await pause(2200);
  }
  await pause(4500);
  verifier(`${nom} : tirages sur la corde, les étoiles attendent`, (await etat(p)).etape === 5);
  await capture(p, `${nom}-09-corde`);
}

/** Les tirages étoilés : une erreur (rond dans le carré), puis les bons cadres. */
async function poserTirages(p, g, nom) {
  await g.toucher(await ou(p, 'objet', 'ch24:tirage:3'));
  await pause(700);
  await g.toucher(await ou(p, 'vitre', 'carree'));
  await pause(900);
  await capture(p, `${nom}-10-refus`);
  const refus = await p.textContent('#bubble p');
  await pause(1600);
  verifier(`${nom} : le tirage rond n’entre pas dans le carré`, JSON.stringify((await etat(p)).tirages) === '[false,false]' && refus.includes('Audacieux'), refus);
  await g.toucher(await ou(p, 'objet', 'ch24:tirage:3'));
  await pause(700);
  await g.toucher(await ou(p, 'vitre', 'ronde'));
  await pause(3000);
  await g.glisser(await ou(p, 'objet', 'ch24:tirage:4'), await ou(p, 'vitre', 'carree'), 14);
  await pause(3200);
  verifier(`${nom} : les deux tirages gravés`, JSON.stringify((await etat(p)).tirages) === '[true,true]');
  await capture(p, `${nom}-11-reperes`);
}

async function lanterne(p, g, i, c) {
  const de = await ou(p, 'lanterne', i), vers = await ou(p, 'lanterne', i, c);
  await g.glisser(de, vers, 12);
  await pause(450);
}

// ── PC
{
  const p = await page({ partie: PARTIE });
  await ouvrir(p);
  await toucherLampion(p, 24);
  await p.waitForSelector('#plaque.la', { timeout: 9000 });
  await pause(700);
  await capture(p, 'pc-01-plaque');
  const g = gestes(p, false);
  verifier('PC : neige dégagée', await g.balayer());
  await pause(900);
  await p.click('#plaque .planchette');
  await pause(3800);
  await capture(p, 'pc-02-tiroir');
  verifier('PC : étape développer', (await progression(p, 24)).etape === 1);
  await developper(p, g, 'pc');
  await poserTirages(p, g, 'pc');
  // un indice
  await p.click('#indice:not([hidden])');
  await pause(400);
  await capture(p, 'pc-12a-carnet');
  await p.click('#carnet:not([hidden]) li[data-n="0"] .lire');
  await pause(500);
  verifier('PC : indice de Bella', (await p.textContent('#bubble p')).includes('Deux vitres'), await p.textContent('#bubble p'));
  await capture(p, 'pc-12-indice');
  await p.click('#carnet:not([hidden]) .fermer');
  await pause(300);
  // une erreur honnête : tout par la ronde seule, la carrée proteste
  for (const [i, c] of [[0, 4], [1, 3], [2, 1], [3, 3]]) await lanterne(p, g, i, c);
  await capture(p, 'pc-13-lanternes');
  await p.click('#ch-vues [data-v="carree"]');
  await pause(1400);
  await capture(p, 'pc-14-carree-en-desordre');
  await p.click('#ch-vues [data-v="large"]');
  await pause(1300);
  // rechargement au milieu
  const avant = (await progression(p, 24)).donnees.hauteurs;
  await p.reload();
  await p.waitForSelector('body.pret', { timeout: 60_000 });
  await pause(4500);
  const apres = (await etat(p)).hauteurs;
  verifier('PC : reprise après rechargement', JSON.stringify(avant) === JSON.stringify(apres.map((h) => h)), `${JSON.stringify(avant)} / ${JSON.stringify(apres)}`);
  await capture(p, 'pc-15-reprise');
  // le compteur discret et le chemin clavier « ranger sous le capuchon »
  const compte = await p.textContent('#ch-vues [data-v="ronde"] .compte');
  verifier('PC : compteur de repères', /^\d\/7/.test(compte ?? ''), compte);
  await p.locator('#ch-clavier button', { hasText: 'Ranger la lanterne 3 sous son capuchon' }).focus();
  await p.keyboard.press('Enter');
  await pause(1400);
  verifier('PC : rangée sous son capuchon au clavier', (await etat(p)).hauteurs[2] === null);
  await capture(p, 'pc-15b-capuchon');
  // la solution
  for (let i = 0; i < 8; i++) if ((await etat(p)).hauteurs[i] !== (SOLUTION[i] === 5 ? null : SOLUTION[i])) await lanterne(p, g, i, SOLUTION[i]);
  await pause(2500);
  await capture(p, 'pc-16-tete-de-chat');
  await p.waitForSelector('#ch-suite:not([hidden])', { timeout: 20_000 });
  await capture(p, 'pc-17-patte');
  verifier('PC : résolu', (await etat(p)).etape === 6);
  await p.click('#ch-suite');
  await pause(3000);
  await capture(p, 'pc-18-vitres-effacees');
  await pause(1300);
  await capture(p, 'pc-19-nuages');
  await p.waitForFunction(() => document.querySelector('#bubble p')?.textContent?.includes('boude'), null, { timeout: 20_000 });
  await pause(1500);
  await capture(p, 'pc-20-boudeuse');
  await p.waitForSelector('#plaque.la h2', { timeout: 30_000 });
  await pause(800);
  await capture(p, 'pc-21-plaque-fin');
  verifier('PC : plaque de fin', (await p.textContent('#plaque h2')) === 'Quatrième pli');
  verifier('PC : pli terminé', (await progression(p, 24)).termine === true);
  await p.click('#plaque .planchette');
  await pause(1500);
  await capture(p, 'pc-22-niche');
  await p.reload();
  await p.waitForSelector('body.pret', { timeout: 60_000 });
  await pause(3000);
  verifier('PC : la lanterne est rangée', await p.evaluate(() => { const o = window.__da.scene.getObjectByName('piece:lanterne'); return !!o && o.parent?.name === 'face:24'; }));
  await toucherLampion(p, 24);
  await pause(3000);
  await capture(p, 'pc-23-retour');
  verifier('PC sans erreur', p.erreurs.length === 0, p.erreurs.join(' / '));
}

// ── téléphone : tout au doigt
{
  const p = await page({ partie: PARTIE, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await ouvrir(p);
  await toucherLampion(p, 24);
  await p.waitForSelector('#plaque.la', { timeout: 9000 });
  await pause(700);
  await capture(p, 'tel-01-plaque');
  const g = gestes(p, true);
  verifier('téléphone : neige dégagée au doigt', await g.balayer());
  await pause(900);
  await p.tap('#plaque .planchette');
  await pause(3800);
  await capture(p, 'tel-02-tiroir');
  await developper(p, g, 'tel');
  await poserTirages(p, g, 'tel');
  await p.tap('#indice:not([hidden])');
  await pause(400);
  await p.tap('#carnet:not([hidden]) li[data-n="0"] .lire');
  await pause(500);
  await capture(p, 'tel-12-indice');
  await p.tap('#carnet:not([hidden]) .fermer');
  await pause(300);
  await lanterne(p, g, 4, 0);
  await capture(p, 'tel-13-lanterne');
  // glisser le vide change de vitre
  await g.glisser([60, 420], [330, 430], 10);
  await pause(1400);
  verifier('téléphone : glisser montre la ronde', (await etat(p)).vue === 'ronde');
  await capture(p, 'tel-14-ronde');
  await p.tap('#ch-vues [data-v="large"]');
  await pause(1300);
  for (let i = 0; i < 8; i++) if ((await etat(p)).hauteurs[i] !== (SOLUTION[i] === 5 ? null : SOLUTION[i])) await lanterne(p, g, i, SOLUTION[i]);
  await p.waitForSelector('#ch-suite:not([hidden])', { timeout: 25_000 });
  await capture(p, 'tel-15-patte');
  await p.tap('#ch-suite');
  await pause(4200);
  await capture(p, 'tel-16-nuages');
  await p.waitForSelector('#plaque.la h2', { timeout: 30_000 });
  await pause(800);
  await capture(p, 'tel-17-fin');
  verifier('téléphone : pli terminé', (await progression(p, 24)).termine === true);
  const deborde = await p.evaluate(() => [...document.querySelectorAll('#ch-vues, #indice, #son, #reculer')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < 0 || r.right > innerWidth); }).map((e) => e.id));
  verifier('téléphone : rien ne déborde', deborde.length === 0, deborde.join(','));
  verifier('téléphone sans erreur', p.erreurs.length === 0, p.erreurs.join(' / '));
}

await fin();
