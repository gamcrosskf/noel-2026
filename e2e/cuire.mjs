/** Refabrique les précalculs (public/cuit/) : occlusion par sommet et ciel peint. À relancer après un changement de géométrie. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { demarrer } from './outils.mjs';
const { page, url, verifier, fin } = await demarrer({ port: 5189, dossier: 'captures/cuisson' });
const p = await page();
await p.goto(url + '?cuire');
await p.waitForSelector('body.pret', { timeout: 90000 });
const { ao, ciel } = await p.evaluate(() => window.__cuisson());
mkdirSync('public/cuit', { recursive: true });
writeFileSync('public/cuit/ao.bin', Buffer.from(ao, 'base64'));
writeFileSync('public/cuit/ciel.webp', Buffer.from(ciel.split(',')[1], 'base64'));
verifier('occlusion écrite', ao.length > 1000, `${Math.round((ao.length * 3) / 4 / 1024)} Kio`);
verifier('ciel écrit', ciel.startsWith('data:image/webp'), `${Math.round((ciel.length * 3) / 4 / 1024)} Kio`);
verifier('sans erreur', !p.erreurs.length, p.erreurs.join(' | '));
await fin();
