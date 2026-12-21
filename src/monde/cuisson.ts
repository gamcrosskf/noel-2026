/**
 * Précalculs livrés avec le site, pour un chargement rapide : l'occlusion ambiante par sommet
 * (lancers de rayons) et le ciel peint au pinceau. Tout est déterministe : `npm run cuire`
 * les refabrique (e2e/cuire.mjs) après un changement de géométrie ou de ciel.
 * Si un fichier manque ou ne correspond plus (empreinte différente), on recalcule sur place.
 */
const BASE = import.meta.env.BASE_URL;
/** Mode cuisson (hors production) : on recalcule tout et on garde les résultats pour les écrire. */
const CUIRE = import.meta.env.MODE !== 'production' && new URLSearchParams(location.search).has('cuire');

interface Ao { n: number; empreinte: number; v: Uint8Array }
let aos: Ao[] = [];
let ciel: HTMLImageElement | null = null;
const enregistres: Ao[] = [];

/** Empreinte bon marché des positions : détecte une géométrie qui a changé depuis la cuisson. */
export function empreinte(p: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < p.length; i += 37) s = (s * 31 + Math.round(p[i]! * 1000)) | 0;
  return s;
}

export async function prechauffer(): Promise<void> {
  if (CUIRE) return;
  const lireAo = fetch(`${BASE}cuit/ao.bin`)
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .then((b) => {
      if (!b) return;
      const d = new DataView(b), n = d.getUint32(0, true);
      let o = 4 + n * 8;
      for (let i = 0; i < n; i++) {
        const len = d.getUint32(4 + i * 8, true);
        aos.push({ n: len, empreinte: d.getInt32(8 + i * 8, true), v: new Uint8Array(b, o, len) });
        o += len;
      }
    })
    .catch(() => { aos = []; });
  const lireCiel = new Promise<void>((ok) => {
    const i = new Image();
    i.onload = () => i.decode().then(() => { ciel = i; ok(); }, () => ok());
    i.onerror = () => ok();
    i.src = `${BASE}cuit/ciel.webp`;
  });
  await Promise.all([lireAo, lireCiel]);
}

let suivant = 0;
/** Occlusion cuite pour la prochaine géométrie, dans l'ordre des appels, ou null. */
export function aoCuite(positions: ArrayLike<number>, n: number): Float32Array | null {
  const a = aos[suivant++];
  if (!a || a.n !== n || a.empreinte !== empreinte(positions)) {
    if (a) aos = [];
    return null;
  }
  const f = new Float32Array(n);
  for (let i = 0; i < n; i++) f[i] = a.v[i]! / 255;
  return f;
}
export function garderAo(positions: ArrayLike<number>, v: ArrayLike<number>, n: number): void {
  if (!CUIRE) return;
  const q = new Uint8Array(n);
  for (let i = 0; i < n; i++) q[i] = Math.round(Math.min(1, Math.max(0, v[i]!)) * 255);
  enregistres.push({ n, empreinte: empreinte(positions), v: q });
}
export const cielCuit = () => ciel;

if (CUIRE) {
  (window as unknown as { __cuisson: () => { ao: string; ciel: string } }).__cuisson = () => {
    const tete = new DataView(new ArrayBuffer(4 + enregistres.length * 8));
    tete.setUint32(0, enregistres.length, true);
    enregistres.forEach((a, i) => { tete.setUint32(4 + i * 8, a.n, true); tete.setInt32(8 + i * 8, a.empreinte, true); });
    const tout = new Uint8Array(tete.byteLength + enregistres.reduce((s, a) => s + a.n, 0));
    tout.set(new Uint8Array(tete.buffer), 0);
    let o = tete.byteLength;
    for (const a of enregistres) { tout.set(a.v, o); o += a.n; }
    let s = '';
    for (let i = 0; i < tout.length; i += 8192) s += String.fromCharCode(...tout.subarray(i, i + 8192));
    const cv = (window as unknown as { __cielCanvas?: HTMLCanvasElement }).__cielCanvas;
    return { ao: btoa(s), ciel: cv ? cv.toDataURL('image/webp', 0.9) : '' };
  };
}
