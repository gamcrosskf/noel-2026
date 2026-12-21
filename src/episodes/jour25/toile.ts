import * as THREE from 'three';
import { COLS, LIGNES, ombre, type NomPiece } from './regles';

/**
 * La toile du théâtre d'ombres, peinte sur une texture canvas.
 * Pas d'ombres temps réel : chaque pièce est aplatie en projection parallèle (a·cos t + b·sin t),
 * en noir bleuté, bord légèrement flou. Identique à tous les paliers de qualité.
 * Repère : unités du fichier des pièces, u de gauche à droite (socles en 70, 110, 150, 190),
 * v du bas vers le haut ; les ombres des pièces sont levées de LEVE (la lampe est basse).
 */
export const U0 = -5.5, U1 = 265.5, V1 = 284;
export const LEVE = 62;
const NOIR = '#191c3f';
const PX = 2.4; // pixels du canvas par unité

export interface Main { u: number; v: number; a: number; caresse: number }
interface Morceau { nom: NomPiece | null; deg: number; c: HTMLCanvasElement; g: CanvasRenderingContext2D; vu: string }

export class Toile {
  readonly canvas = document.createElement('canvas');
  readonly texture: THREE.CanvasTexture;
  private g: CanvasRenderingContext2D;
  private calque = document.createElement('canvas');
  private gc: CanvasRenderingContext2D;
  private fond = document.createElement('canvas');
  private trame = document.createElement('canvas');
  private fondVu = -1;
  morceaux: Morceau[];
  /** 0 : lampe éteinte ; 1 : allumée. */
  lampe = 0;
  /** Point chaud derrière Bella : la lumière la traverse. */
  traverse = 0;
  traverseUV = { u: 130, v: 205 };
  /** Balançoire de Bella : son ombre, à elle, existe. */
  balancoire = { u: 130, v: 172, a: 0, vu: 0 };
  /** L'ombre devient chat : 0 = quatre pièces, 1 = vivante. */
  vivant = 0;
  sens = 1;
  queue = 0;
  tete = 0;
  couche = 0;
  oeil = 1;
  frotte = 0;
  frotteVers = { u: 240, v: 90 };
  texte = 0;
  phrase = 'Il en reste toujours un.';
  vibre = 0;
  main: Main = { u: 0, v: 0, a: 0, caresse: 0 };
  sale = true;

  constructor() {
    this.canvas.width = Math.round((U1 - U0) * PX);
    this.canvas.height = Math.round(V1 * PX);
    this.g = this.canvas.getContext('2d')!;
    for (const c of [this.calque, this.fond]) { c.width = this.canvas.width; c.height = this.canvas.height; }
    this.gc = this.calque.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.morceaux = [0, 1, 2, 3].map(() => {
      const c = document.createElement('canvas');
      c.width = COLS;
      c.height = LIGNES;
      return { nom: null, deg: 0, c, g: c.getContext('2d')!, vu: '' };
    });
    this.tisser();
  }

  /** Les quatre ombres réunies, sans toile ni lampe : la silhouette exacte que le joueur a trouvée. */
  silhouette(): HTMLCanvasElement {
    const c = document.createElement('canvas'), g = c.getContext('2d')!;
    c.width = 300 * 2;
    c.height = LIGNES + 24;
    for (let i = 0; i < 4; i++) {
      const m = this.morceau(i);
      if (m.nom) g.drawImage(m.c, (70 + 40 * i - 80 + 20) * 2, 12);
    }
    return c;
  }

  /** Conversion unités → pixels du canvas. */
  px(u: number, v: number): [number, number] { return [(u - U0) * PX, (V1 - v) * PX]; }

  private tisser() {
    const t = this.trame;
    t.width = t.height = 64;
    const g = t.getContext('2d')!;
    for (let i = 0; i < 64; i += 2) {
      g.fillStyle = `rgba(90,60,70,${0.05 + Math.random() * 0.05})`;
      g.fillRect(0, i, 64, 1);
      g.fillStyle = `rgba(255,255,255,${0.03 + Math.random() * 0.04})`;
      g.fillRect(i, 0, 1, 64);
    }
  }

  private peindreFond() {
    const k = Math.round(this.lampe * 40) / 40;
    if (k === this.fondVu) return;
    this.fondVu = k;
    const g = this.fond.getContext('2d')!, w = this.fond.width, h = this.fond.height;
    const [cx, cy] = this.px(130, 120);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#d8c7aa';
    g.fillRect(0, 0, w, h);
    if (k > 0) {
      const r = g.createRadialGradient(cx, cy, 10, cx, cy, w * 0.78);
      r.addColorStop(0, `rgba(255,246,222,${k})`);
      r.addColorStop(0.45, `rgba(255,214,150,${k})`);
      r.addColorStop(1, `rgba(176,104,92,${k})`);
      g.fillStyle = r;
      g.fillRect(0, 0, w, h);
    }
    // grain de la toile et coutures
    g.fillStyle = g.createPattern(this.trame, 'repeat')!;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = `rgba(110,70,70,${0.18 - k * 0.08})`;
    g.lineWidth = 2;
    for (const x of [0.34, 0.67]) { g.beginPath(); g.moveTo(w * x, 0); g.lineTo(w * x + 3, h); g.stroke(); }
    // bord assombri : vignettage de la lanterne
    const v = g.createRadialGradient(w / 2, h * 0.55, w * 0.3, w / 2, h * 0.55, w * 0.85);
    v.addColorStop(0, 'rgba(40,20,50,0)');
    v.addColorStop(1, `rgba(40,20,50,${0.25 + k * 0.3})`);
    g.fillStyle = v;
    g.fillRect(0, 0, w, h);
  }

  /** Ombre d'une pièce, mise en cache tant que l'angle ne change pas. */
  private morceau(i: number): Morceau {
    const m = this.morceaux[i]!, cle = `${m.nom}:${m.deg.toFixed(2)}`;
    if (m.vu === cle) return m;
    m.vu = cle;
    m.g.clearRect(0, 0, COLS, LIGNES);
    if (!m.nom) return m;
    m.g.fillStyle = NOIR;
    const o = ombre(m.nom, m.deg);
    for (let r = 0; r < LIGNES; r++) for (const [a, b] of o[r]!) m.g.fillRect(a!, r, b! - a! + 1, 1.15);
    return m;
  }

  poser(i: number, nom: NomPiece | null, deg: number) {
    const m = this.morceaux[i]!;
    if (m.nom === nom && Math.abs(m.deg - deg) < 0.01) return;
    m.nom = nom;
    m.deg = deg;
    this.sale = true;
  }

  dessiner(t: number) {
    const g = this.g, c = this.gc, w = this.canvas.width, h = this.canvas.height;
    this.peindreFond();
    g.globalCompositeOperation = 'source-over';
    g.filter = 'none';
    g.globalAlpha = 1;
    g.drawImage(this.fond, 0, 0);
    if (this.traverse > 0.01 && this.lampe > 0.01) {
      const [x, y] = this.px(this.traverseUV.u, this.traverseUV.v), r = g.createRadialGradient(x, y, 4, x, y, 150);
      r.addColorStop(0, `rgba(255,250,232,${0.75 * this.traverse * this.lampe})`);
      r.addColorStop(1, 'rgba(255,240,200,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, w, h);
    }
    if (this.lampe < 0.02) { this.ecrire(g); this.texture.needsUpdate = true; this.sale = false; return; }

    // ── calque des ombres, en aplat, puis flouté légèrement et posé sur la toile
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, w, h);
    const vib = this.vibre * 1.6;
    if (vib) c.translate((Math.random() - 0.5) * vib, (Math.random() - 0.5) * vib);
    const s = this.sens, viv = this.vivant;
    for (let i = 0; i < 4; i++) {
      const m = this.morceau(i);
      if (!m.nom) continue;
      const cu = 70 + 40 * i, [x0, y0] = this.px(cu - 80, LEVE + 96);
      // queue et tête bougent quand l'ombre devient vivante
      const queue = (s > 0 ? i === 0 : i === 3) ? viv : 0, tete = (s > 0 ? i === 3 : i === 0) ? viv : 0;
      c.save();
      if (queue) {
        const [px, py] = this.px(cu + s * 14, LEVE + 8);
        c.translate(px, py);
        c.rotate(this.queue * 0.22 * queue * s);
        c.translate(-px, -py);
      }
      if (tete) {
        const [px, py] = this.px(cu - s * 12, LEVE + 40), d = this.frotte;
        c.translate(px + d * s * 22, py + this.couche * 14 * PX * 0.4);
        c.rotate((this.tete * 0.18 + this.couche * 0.12) * s * tete);
        c.translate(-px, -py);
      }
      c.drawImage(m.c, x0, y0, COLS * (PX / 2), LIGNES * (PX / 2));
      if (tete) {
        // l'œil : une fente de lumière qui cligne
        const [ex, ey] = this.px(cu + s * 11.5, LEVE + 71);
        c.globalCompositeOperation = 'destination-out';
        c.beginPath();
        c.ellipse(ex, ey, 2.6 * PX, Math.max(0.05, 1.5 * PX * this.oeil), s * 0.25, 0, 7);
        c.fill();
        c.globalCompositeOperation = 'source-over';
      }
      c.restore();
    }
    // la balançoire (bois, cordes) a son ombre ; celle qui s'y assoit, non
    if (this.balancoire.vu > 0.01) {
      const b = this.balancoire;
      c.save();
      c.globalAlpha = b.vu;
      c.fillStyle = NOIR;
      const [x, y] = this.px(b.u, b.v), [, yh] = this.px(0, V1);
      c.translate(x, y);
      c.rotate(b.a);
      c.fillRect(-38 * PX, -2.5 * PX, 76 * PX, 5 * PX);
      c.fillRect(-34 * PX, yh - y - 10, 1.4 * PX, y - yh + 10);
      c.fillRect(32.6 * PX, yh - y - 10, 1.4 * PX, y - yh + 10);
      c.restore();
    }
    if (this.main.a > 0.01) this.dessinerMain(c);
    g.globalAlpha = 0.97 * Math.min(1, this.lampe * 1.4);
    g.filter = 'blur(1.6px)';
    g.drawImage(this.calque, 0, 0);
    g.filter = 'none';
    g.globalAlpha = 1;
    this.ecrire(g);
    void t;
    this.texture.needsUpdate = true;
    this.sale = false;
  }

  /** « Il en reste toujours un. », écrit à l'encre d'ombre, lettre après lettre. */
  private ecrire(g: CanvasRenderingContext2D) {
    if (this.texte <= 0) return;
    const [x, y] = this.px(130, 238);
    g.save();
    g.font = `600 ${Math.round(17 * PX)}px Grenze, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const l = g.measureText(this.phrase).width, d = x - l / 2;
    g.beginPath();
    g.rect(d - 10, y - 40 * PX, l * Math.min(1, this.texte) + 10, 80 * PX);
    g.clip();
    g.fillStyle = NOIR;
    g.globalAlpha = Math.max(0.4, this.lampe);
    g.filter = 'blur(0.8px)';
    g.fillText(this.phrase, x, y);
    g.restore();
    // une plume d'ombre au bout de la ligne qui s'écrit
    if (this.texte < 1) {
      g.save();
      g.fillStyle = NOIR;
      g.globalAlpha = 0.6;
      g.filter = 'blur(2px)';
      g.beginPath();
      g.ellipse(d + l * this.texte, y + 4 * PX, 5 * PX, 3 * PX, -0.6, 0, 7);
      g.fill();
      g.restore();
    }
  }

  /** L'ombre d'une main, dessinée à la main : paume, quatre doigts serrés, pouce, poignet. */
  private dessinerMain(c: CanvasRenderingContext2D) {
    const m = this.main, [x, y] = this.px(m.u, m.v), k = PX * 0.95;
    c.save();
    c.globalAlpha = m.a;
    c.fillStyle = NOIR;
    c.translate(x, y);
    c.rotate(-0.18 + Math.sin(m.caresse) * 0.08);
    c.scale(k, k);
    traceMain(c);
    c.fill();
    c.restore();
  }
}

/** Le contour de l'ombre de main (repère propre, ~120 × 160 unités, doigts vers la gauche). */
export function traceMain(c: CanvasRenderingContext2D) {
  c.beginPath();
  // poignet et avant-bras, qui sortent par le bas
  c.moveTo(14, 18);
  c.bezierCurveTo(22, 40, 30, 70, 40, 140);
  c.lineTo(78, 140);
  c.bezierCurveTo(62, 80, 54, 40, 44, 14);
  // dos de la main, vers les doigts
  c.bezierCurveTo(40, 2, 30, -10, 14, -16);
  c.bezierCurveTo(4, -20, -14, -22, -30, -22);
  // bout des doigts (doigts serrés, légèrement courbés)
  c.bezierCurveTo(-40, -22, -44, -16, -40, -12);
  c.bezierCurveTo(-36, -9, -24, -9, -16, -8);
  c.bezierCurveTo(-28, -6, -38, -3, -38, 2);
  c.bezierCurveTo(-37, 7, -26, 6, -14, 3);
  c.bezierCurveTo(-24, 8, -30, 12, -27, 16);
  c.bezierCurveTo(-22, 20, -12, 15, -4, 10);
  // pouce
  c.bezierCurveTo(-8, 18, -10, 26, -4, 28);
  c.bezierCurveTo(4, 30, 10, 22, 14, 18);
  c.closePath();
}
