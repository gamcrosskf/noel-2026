/** Icônes des disques (viewBox 40×40), partagées par le papier (SVG) et les disques peints (Path2D). */
export const ICONES = {
  rivet: { plein: 'M20 8a12 12 0 1 1 0 24a12 12 0 1 1 0-24Z', trait: 'M14 16q3-4 8-4' },
  vague: { plein: 'M3 27q5-12 12-7q5 4 9-1q3-4 7-4q5 0 6 6q-4-3-6 0q-4 8-11 6q-5-2-9 1q-4 3-8-1Z', trait: 'M6 33q7-4 14 0t14 0' },
  lune: { plein: 'M25 5a15 15 0 1 0 11 24a12 12 0 1 1-11-24Z', trait: '' },
  plume: { plein: 'M33 4q-17 3-23 17q-3 7-2 15l3 1q10-5 16-14q6-9 6-19Z', trait: 'M9 36q8-14 20-27' },
  soleil: { plein: 'M20 13a7 7 0 1 1 0 14a7 7 0 1 1 0-14ZM18.5 2h3l-.4 7h-2.2ZM18.5 38h3l-.4-7h-2.2ZM2 18.5v3l7-.4v-2.2ZM38 18.5v3l-7-.4v-2.2ZM6.2 8.3l2.1-2.1l4.7 5.3l-1.6 1.6ZM33.8 31.7l-2.1 2.1l-4.7-5.3l1.6-1.6ZM31.7 6.2l2.1 2.1l-5.3 4.7l-1.6-1.6ZM8.3 33.8l-2.1-2.1l5.3-4.7l1.6 1.6Z', trait: '' },
} as const;
export type NomIcone = keyof typeof ICONES;
export const ORDRE_ICONES: NomIcone[] = ['vague', 'lune', 'plume', 'soleil'];

export const svgIcone = (n: NomIcone) =>
  `<svg viewBox="0 0 40 40" aria-hidden="true"><path class="i-plein" d="${ICONES[n].plein}"/>${ICONES[n].trait ? `<path class="i-trait" d="${ICONES[n].trait}"/>` : ''}</svg>`;

/** Résultat d'un temps : rond vide, étoile, ou pâté d'encre avec un bâtonnet par dent. */
export const ETOILE = 'M20 3l4.8 10.6l11.6 1.3l-8.6 7.9l2.4 11.4L20 28.4L9.8 34.2l2.4-11.4l-8.6-7.9l11.6-1.3Z';
export const PATE = 'M20 5q6 0 8 4q5-2 6 3q4 3 1 7q4 4-1 7q1 6-5 6q-3 5-9 3q-6 3-9-2q-6 0-5-6q-5-3-1-7q-3-5 2-7q0-6 6-5q3-4 7-3Z';
export function svgResultat(n: number): string {
  if (n === 0) return '<svg viewBox="0 0 40 40" aria-hidden="true"><circle class="r-vide" cx="20" cy="20" r="9"/></svg>';
  if (n === 1) return `<svg viewBox="0 0 40 40" aria-hidden="true"><path class="r-etoile" d="${ETOILE}"/></svg>`;
  const b = Array.from({ length: Math.min(n, 4) }, (_, i) => { const x = 20 + (i - (Math.min(n, 4) - 1) / 2) * 6; return `<path class="r-baton" d="M${x} 13l${i % 2 ? 1 : -1} 14"/>`; }).join('');
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><path class="r-pate" d="${PATE}"/>${b}</svg>`;
}

/** Martinet gravé : ailes en faux, queue fourchue. */
export const MARTINET = 'M20 17q-4-1-9 2q-6 3-10 2q6-1 10-6q4-4 9-3q2-3 4-2q1 1 0 2q4 1 7 5l5-1l-4 3l4 4l-6-3q-3 2-6 1q4 4 10 7q-8 0-12-5q-2 1-3 0q0-2 1-3q-1-2 0-3Z';
