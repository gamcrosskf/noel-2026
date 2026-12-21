/**
 * Outils communs aux parcours automatisés : serveur Vite en mode essai, Chrome, vérifications,
 * partie préparée, projection d'objets 3D à l'écran. Chaque parcours prend son propre port.
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

export const pause = (ms) => new Promise((r) => setTimeout(r, ms));

export async function demarrer({ port, dossier }) {
  mkdirSync(dossier, { recursive: true });
  const serveur = await createServer({ mode: 'essai', server: { port, host: '127.0.0.1', strictPort: true }, logLevel: 'error' });
  await serveur.listen();
  const url = serveur.resolvedUrls.local[0];
  const nav = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist', '--use-angle=d3d11', '--autoplay-policy=no-user-gesture-required'] });
  let echecs = 0;
  const verifier = (nom, ok, detail = '') => {
    if (!ok) echecs++;
    console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom}${detail ? ` : ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
  };
  /**
   * Ouvre une page. `partie` : épisodes déjà joués, par exemple { 21: { etape: 2, termine: true } },
   * écrits dans la sauvegarde d'essai avant le chargement.
   */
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
  const pret = async (p) => { const t = Date.now(); await p.goto(url); await p.waitForSelector('body.pret', { timeout: 60_000 }); return Date.now() - t; };
  const capture = (p, nom) => p.screenshot({ path: `${dossier}/${nom}.png` });
  const fin = async () => {
    await nav.close();
    await serveur.close();
    console.log(echecs ? `${echecs} échec(s).` : 'Tout est vérifié.');
    process.exit(echecs ? 1 : 0);
  };
  return { url, nav, page, pret, capture, verifier, fin };
}

/** Progression sauvegardée d'un jour. */
export const progression = (p, jour) => p.evaluate((j) => JSON.parse(localStorage.getItem('noel-2026:essai') ?? '{}').episodes?.[j] ?? {}, jour);

/** Position écran (pixels CSS) d'un objet nommé, ou d'un point local de cet objet. */
export const ecran = (p, nom, local = [0, 0, 0]) =>
  p.evaluate(([nom, l]) => {
    const { scene, cam, THREE } = window.__da, o = scene.getObjectByName(nom);
    if (!o) return null;
    const v = o.localToWorld(new THREE.Vector3(...l)).project(cam);
    return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight];
  }, [nom, local]);

/** Touche le lampion d'un jour (21 à 25). */
export async function toucherLampion(p, jour) {
  const pt = await p.evaluate((i) => {
    const { garland, cam, THREE } = window.__da, L = garland.lamps[i];
    const v = L.g.localToWorld(new THREE.Vector3(0, -0.62, 0)).project(cam);
    return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight];
  }, jour - 21);
  await p.mouse.click(...pt);
}

/** Glisse d'un point à un autre, à la souris, en plusieurs pas. */
export async function glisser(p, de, vers, pas = 12) {
  await p.mouse.move(...de);
  await p.mouse.down();
  for (let i = 1; i <= pas; i++) await p.mouse.move(de[0] + ((vers[0] - de[0]) * i) / pas, de[1] + ((vers[1] - de[1]) * i) / pas);
  await pause(60);
  await p.mouse.up();
}
