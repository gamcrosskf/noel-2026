/** Imite GitHub Pages : sous-chemin strict, vrais 404, gzip, cache de 10 min, en-tête Date (falsifiable pour les tests). */
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp', '.woff': 'font/woff', '.woff2': 'font/woff2', '.bin': 'application/octet-stream' };

export function servir(dossier, { port = 0, date = () => new Date() } = {}) {
  const racine = resolve(dossier);
  const journal = [];
  const s = createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const base = '/noel-2026/';
    let f = url.startsWith(base) ? resolve(join(racine, url.slice(base.length))) : null;
    if (f && (f === racine || f.startsWith(racine + sep)) && existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
    const ok = f && f.startsWith(racine + sep) && existsSync(f);
    res.setHeader('Date', date().toUTCString());
    if (!ok) {
      journal.push({ url, code: 404, octets: 0 });
      res.statusCode = 404;
      return res.end('404');
    }
    let corps = readFileSync(f);
    res.setHeader('Content-Type', TYPES[extname(f)] ?? 'application/octet-stream');
    res.setHeader('Cache-Control', 'max-age=600');
    if (/\.(html|js|css|json|svg|webmanifest)$/.test(f)) {
      corps = gzipSync(corps);
      res.setHeader('Content-Encoding', 'gzip');
    }
    journal.push({ url, code: 200, octets: corps.length });
    res.end(corps);
  });
  return new Promise((r) => s.listen(port, '127.0.0.1', () => r({ port: s.address().port, journal, fermer: () => new Promise((f) => { s.closeAllConnections(); s.close(f); }) })));
}
