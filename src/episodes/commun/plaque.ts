interface Options {
  titre: string;
  lignes: string[];
  bouton: string;
  /** Recouverte de neige : on la dégage du doigt pour lire. */
  neige: boolean;
  calme: boolean;
  souffle(): void;
  surFerme(): void;
}

/** Le pli ouvert en ce moment (tenu à jour par le directeur), pour retrouver son mode d'emploi. */
let pliCourant = 0;
export const definirPliCourant = (j: number) => { pliCourant = j; };
/** Le mode d'emploi de chaque pli : la dernière plaque enneigée qu'il a montrée. */
const consignes = new Map<number, Options>();
export const aUneConsigne = (j: number) => consignes.has(j);
/** Un pli déclare son mode d'emploi dès son chargement : on peut le relire même après un rechargement. */
export function enregistrerConsigne(j: number, titre: string, lignes: readonly string[]): void {
  if (!consignes.has(j)) consignes.set(j, { titre, lignes: [...lignes], bouton: 'Compris', neige: false, calme: false, souffle() {}, surFerme() {} });
}
/** Relit le mode d'emploi d'un pli, sans neige et sans rejouer ce que sa fermeture déclenchait. */
export function relireConsigne(j: number, calme: boolean, surFerme: () => void = () => {}): void {
  const o = consignes.get(j);
  if (o && !document.getElementById('plaque')) plaque({ ...o, neige: false, calme, bouton: 'Compris', surFerme }, false);
}

/** Plaque de laiton du mode d'emploi. */
export function plaque(o: Options, memoriser = true): void {
  if (memoriser && o.neige && pliCourant && !consignes.has(pliCourant)) consignes.set(pliCourant, o);
  const fond = document.createElement('div');
  fond.id = 'plaque';
  fond.setAttribute('role', 'dialog');
  fond.setAttribute('aria-label', o.titre);
  fond.innerHTML =
    '<div class="laiton"><i class="vis" style="left:16px;top:16px;--r:20deg"></i><i class="vis" style="right:16px;top:18px;--r:-35deg"></i><h2></h2><div class="texte"></div><button type="button" class="planchette"></button></div>';
  const laiton = fond.firstElementChild as HTMLElement;
  fond.querySelector('h2')!.textContent = o.titre;
  for (const l of o.lignes) fond.querySelector('.texte')!.append(Object.assign(document.createElement('p'), { textContent: l }));
  const b = fond.querySelector('button')!;
  b.textContent = o.bouton;
  let fermee = false, appui = -1;
  const fermer = () => {
    if (fermee) return;
    fermee = true;
    fond.classList.add('part');
    fond.classList.remove('la');
    setTimeout(() => fond.remove(), o.calme ? 0 : 460);
    o.surFerme();
  };
  b.addEventListener('click', fermer);
  // Après un long balayage, Chrome mobile peut ne pas émettre de clic : le doigt levé sur le bouton suffit.
  b.addEventListener('pointerdown', (e) => { appui = e.pointerId; });
  b.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse' && e.pointerId === appui) fermer(); });
  document.body.append(fond);
  if (o.neige) enneiger(laiton, o);
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      fond.classList.add('la');
      b.focus({ preventScroll: true });
    }),
  );
}

function enneiger(laiton: HTMLElement, o: Options): void {
  const c = document.createElement('canvas');
  c.setAttribute('aria-hidden', 'true');
  laiton.append(c);
  const w = laiton.offsetWidth + 52;
  const h = laiton.offsetHeight + 52;
  const d = Math.min(devicePixelRatio, 2);
  c.width = w * d;
  c.height = h * d;
  const g = c.getContext('2d')!;
  g.scale(d, d);
  const rond = (x: number, y: number, a: number, b: number, r = 0) => {
    g.beginPath();
    g.ellipse(x, y, a, b, r, 0, 7);
    g.fill();
  };
  // Congère peinte par touches : ombres prune dessous, crème dessus.
  for (const [couleur, n, dy, t] of [['#8f86c9', 70, 12, 44], ['#d9cdee', 90, 5, 40], ['#fff0de', 170, 0, 38]] as const) {
    g.fillStyle = couleur;
    for (let i = 0; i < n; i++) {
      const q = t * (0.6 + Math.random() * 0.6);
      rond(30 + Math.random() * (w - 60), 30 + Math.random() * (h - 66) + dy, q, q * 0.72, Math.random() * 3);
    }
  }
  g.lineCap = 'round';
  for (let i = 0; i < 60; i++) {
    g.strokeStyle = i % 2 ? '#ffffffaa' : '#e3d3e8aa';
    g.lineWidth = 3 + Math.random() * 5;
    const x = 40 + Math.random() * (w - 110), y = 40 + Math.random() * (h - 90);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 16, y - 8, x + 34, y + 2);
    g.stroke();
  }
  g.fillStyle = '#a79ad6';
  for (const [x, y, a, b] of [[0, 16, 20, 16], [-29, -7, 8, 11], [-10, -24, 8, 11], [10, -24, 8, 11], [29, -7, 8, 11]] as const) rond(w / 2 + x, h / 2 + y, a, b);

  const COLS = 14, LIGNES = 8;
  const vus = new Set<number>();
  let actif = false, px = 0, py = 0, fini = false;
  const pos = (e: PointerEvent): [number, number] => {
    const b = c.getBoundingClientRect();
    return [((e.clientX - b.left) / b.width) * w, ((e.clientY - b.top) / b.height) * h];
  };
  const tomber = () => {
    if (fini) return;
    fini = true;
    c.classList.add('tombe');
    o.souffle();
    setTimeout(() => c.remove(), 950);
  };
  const gommer = (x: number, y: number) => {
    g.globalCompositeOperation = 'destination-out';
    g.lineWidth = 62;
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(x, y + 0.01);
    g.stroke();
    for (let k = 0; k <= 4; k++) {
      const mx = px + ((x - px) * k) / 4, my = py + ((y - py) * k) / 4;
      for (const dx of [-20, 0, 20]) for (const dy of [-20, 0, 20]) {
        const i = Math.floor(((mx + dx) / w) * COLS), j = Math.floor(((my + dy) / h) * LIGNES);
        if (i >= 0 && j >= 0 && i < COLS && j < LIGNES) vus.add(j * COLS + i);
      }
    }
    if (Math.hypot(x - px, y - py) > 3) o.souffle();
    px = x;
    py = y;
    if (vus.size > COLS * LIGNES * 0.55) tomber();
  };
  c.addEventListener('pointerdown', (e) => {
    actif = true;
    c.setPointerCapture(e.pointerId);
    [px, py] = pos(e);
    gommer(px, py);
  });
  c.addEventListener('pointermove', (e) => {
    if (actif && !fini) gommer(...pos(e));
  });
  for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, () => { actif = false; });
  laiton.addEventListener('keydown', (e) => {
    if (fini || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    tomber();
  });
}
