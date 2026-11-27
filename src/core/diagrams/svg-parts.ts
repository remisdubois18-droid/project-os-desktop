/**
 * Pièces communes des écrivains SVG du noyau des schémas : palette, mesures du texte, écriture d'un attribut et d'une balise,
 * coupe d'un libellé, bloc de texte, point du bord d'une forme. Fichier **interne** de la zone SCHEMAS (créé par passage,
 * TABLEAU-BLANC TB-3, demande TB-D9) : `index.ts` ne le réexporte pas ; `svg-writer.ts` réexporte par leur nom
 * `displayLabel` et `wrapLabel`, `geometry.ts` réexporte `borderPoint`, seuls noms publics.
 *
 * Il n'importe aucune valeur d'un autre module du dossier (`model-rules.ts` et `geometry.ts` : types seuls) : `svg-writer.ts`
 * (qui importe `whiteboard-svg.ts`) et `whiteboard-svg.ts` s'en servent tous deux sans cycle de chargement (essai
 * `tableau-blanc-3-chargement`).
 *
 * Sûreté (règles de `svg-writer.ts`) : tout texte et toute valeur d'attribut passent par `escapeXml` ; `escapeXml` n'échappe
 * pas `'` : **tout attribut s'écrit entre guillemets doubles**, par l'aide `attrs`, seule à écrire un attribut ; couleurs
 * tirées d'une palette fixe par jeton. Fonctions pures.
 */
import { escapeXml } from '../documents/xml';
import type { Box } from './geometry';
import type { DiagramColor } from './model-rules';

/** Palette fixe de l'export (fond clair) : fond, trait. Le texte est toujours sombre. */
export const PALETTE: Readonly<Record<DiagramColor, { fill: string; stroke: string }>> = {
  neutral: { fill: '#f4f5f7', stroke: '#5f6b7a' },
  blue: { fill: '#dbeafe', stroke: '#1d4ed8' },
  green: { fill: '#dcfce7', stroke: '#15803d' },
  yellow: { fill: '#fef9c3', stroke: '#a16207' },
  orange: { fill: '#ffedd5', stroke: '#c2410c' },
  red: { fill: '#fee2e2', stroke: '#b91c1c' },
  purple: { fill: '#f3e8ff', stroke: '#7e22ce' },
};
export const INK = '#111111';
export const LINE = '#5f6b7a';
export const FONT = 'Segoe UI, Liberation Sans, Arial, sans-serif';
export const FONT_SIZE = 13;
export const LINE_HEIGHT = 16;
/** Largeur moyenne d'un caractère à cette taille (estimation : aucun moteur de rendu dans le noyau). */
export const CHAR_W = 7;
export const MARGIN = 24;

export const num = (v: number) => String(Math.round(v * 100) / 100);

/** Seule écriture d'un attribut : nom fixe (du code), valeur échappée, guillemets doubles. */
export function attrs(values: Record<string, string | number>): string {
  let out = '';
  for (const [name, value] of Object.entries(values)) out += ` ${name}="${escapeXml(typeof value === 'number' ? num(value) : value)}"`;
  return out;
}

export const el = (tag: string, a: Record<string, string | number>, inner?: string) => (inner === undefined ? `<${tag}${attrs(a)}/>` : `<${tag}${attrs(a)}>${inner}</${tag}>`);

/** Libellé affiché : un nœud sans texte se lit « (sans titre) ». */
export function displayLabel(text: string): string {
  const t = text.trim();
  return t === '' ? '(sans titre)' : t;
}

/** Nombre de signes d'un texte (un caractère hors du plan de base compte pour un, pas pour deux unités UTF-16). */
export const signs = (text: string): number => Array.from(text).length;
/** Début et suite d'un texte coupé après `n` signes : un caractère n'est jamais coupé en deux. */
export function splitSigns(text: string, n: number): [string, string] {
  const all = Array.from(text);
  return [all.slice(0, n).join(''), all.slice(n).join('')];
}

/** Coupe un libellé en lignes d'au plus `maxChars` signes, `maxLines` lignes ; la suite est remplacée par « … ». */
export function wrapLabel(text: string, maxChars: number, maxLines: number): string[] {
  const width = Math.max(4, Math.floor(maxChars));
  const limit = Math.max(1, Math.floor(maxLines));
  const lines: string[] = [];
  let current = '';
  for (const raw of text.split(' ')) {
    let word = raw;
    while (word !== '') {
      const candidate = current ? `${current} ${word}` : word;
      if (signs(candidate) <= width) {
        current = candidate;
        break;
      }
      if (current) {
        lines.push(current);
        current = '';
        continue;
      }
      // Mot plus long que la ligne : coupé entre deux signes.
      const [head, rest] = splitSigns(word, width);
      lines.push(head);
      word = rest;
    }
  }
  if (current) lines.push(current);
  if (lines.length <= limit) return lines;
  const kept = lines.slice(0, limit);
  kept[limit - 1] = `${splitSigns(kept[limit - 1]!, width - 1)[0]}…`;
  return kept;
}

export function textBlock(lines: readonly string[], cx: number, cy: number, extra: Record<string, string | number> = {}): string {
  const first = cy - ((lines.length - 1) * LINE_HEIGHT) / 2;
  const spans = lines.map((line, k) => el('tspan', { x: cx, y: first + k * LINE_HEIGHT }, escapeXml(line))).join('');
  return el('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': FONT, 'font-size': FONT_SIZE, fill: INK, ...extra }, spans);
}

/** Point du bord du rectangle `box` sur la demi-droite qui part de son centre vers `(tx, ty)`. */
export function borderPoint(box: Box, tx: number, ty: number, diamond = false): { x: number; y: number } {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const dx = tx - cx;
  const dy = ty - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const hw = box.w / 2;
  const hh = box.h / 2;
  // Losange : |dx|/hw + |dy|/hh = 1 ; rectangle : max(|dx|/hw, |dy|/hh) = 1.
  const k = diamond ? 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh) : 1 / Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh);
  return { x: cx + dx * k, y: cy + dy * k };
}
