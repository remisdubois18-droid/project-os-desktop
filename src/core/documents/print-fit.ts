/**
 * Largeur des tableaux imprimés (registres-4) : un montant, une date, une référence ou un mot n'est coupé que s'il est plus large que la
 * place. Le navigateur sait répartir les colonnes, pas réduire le texte d'un tableau trop large : la taille et les coupures permises
 * sont donc choisies ici, d'après une largeur estimée des mots. Fonctions pures.
 */
import { escapeXml } from './xml';

/** Largeur utile d'une page A4 (marges de 12 mm), en points. */
export const PRINT_WIDTH = { portrait: 527, landscape: 773 } as const;

const TEXT_SIZE = 9.5;
/** Plus petit, un tableau ne se lit plus : on coupe alors les mots les plus longs. */
const MIN_SIZE = 6.5;
/** Longueurs de mot gardées entières, de la plus large à la plus étroite. */
const STEPS = [40, 24, 18, 14, 11, 8, 6, 4, 2, 1];
/** Un mot plus long peut se couper tous les huit caractères : il n'élargit plus sa colonne aux dépens des autres. */
const cutOf = (keep: number): number => Math.min(keep, 8);
/** Au-delà, un point de coupure tous les huit caractères alourdirait le document : le navigateur coupe où il veut. */
const ENDLESS = 400;

/** Montant ou quantité (« 12 000,00 € », « −3 j », « 80 % »), date ou référence (« B-12 ») : coupés en dernier, jamais avant un mot. */
const SOLID = /^(?:[−+-]?\d[\d\s.,/]*(?:\s\S{1,3})?|\p{L}{1,8}-\d+)$/u;
const SOLID_MAX = 30;
const isSolid = (text: string): boolean => text.length <= SOLID_MAX && SOLID.test(text);

/** Taille du texte (`null` : taille ordinaire), longueur de mot gardée entière, et si les montants restent entiers. */
export interface TableFit {
  size: number | null;
  keep: number;
  solid: boolean;
}

/** Tableau écrit à la taille ordinaire, sans mesure. */
export const PLAIN_FIT: TableFit = { size: null, keep: STEPS[0]!, solid: true };

/** Largeur d'un caractère, en cadratins : un peu au-dessus de Segoe UI et d'Arial, pour ne jamais annoncer trop de place. */
function charWidth(c: string): number {
  if (/[mwMWŒœ@%—…]/.test(c)) return 0.9;
  if (/[ijltfrI.,;:!|()[\]'’\-\s/]/.test(c)) return 0.36;
  return /\p{Lu}/u.test(c) ? 0.7 : 0.59;
}

const pieces = (word: string, n: number): string[] => word.match(new RegExp(`(?:[^\\p{M}]\\p{M}*|\\p{M}+){1,${n}}`, 'gsu')) ?? [word];

/** Taille et coupures d'un tableau pour qu'il tienne dans `width` points. */
export function fitTable(columns: readonly string[], rows: readonly (readonly string[])[], width: number): TableFit {
  /* Par colonne, en cadratins : plus large montant, et plus large morceau de mot pour chaque pas de coupure. */
  const solids = columns.map(() => 0);
  const words = columns.map(() => STEPS.map(() => 0));
  const seen = columns.map(() => new Set<string>());
  const widths = new Map<string, number>();
  const em = (text: string) => {
    let n = 0;
    for (const c of text) {
      let w = widths.get(c);
      if (w === undefined) widths.set(c, (w = charWidth(c)));
      n += w;
    }
    return n;
  };
  const read = (text: string, column: number, factor: number) => {
    if (isSolid(text)) {
      solids[column] = Math.max(solids[column]!, factor * em(text));
      return;
    }
    // Un trait d'union suivi d'une lettre permet déjà de passer à la ligne.
    for (const full of text.split(/[ \t\r\n]+|(?<=-)(?=\p{L})/u)) {
      // Le début d'un très long mot suffit à le mesurer.
      const word = full.length > ENDLESS ? full.slice(0, ENDLESS) : full;
      if (seen[column]!.has(word)) continue;
      seen[column]!.add(word);
      STEPS.forEach((n, i) => {
        const w = factor * (word.length <= n ? em(word) : Math.max(...pieces(word, cutOf(n)).map(em)));
        if (w > words[column]![i]!) words[column]![i] = w;
      });
    }
  };
  columns.forEach((c, i) => read(c, i, 1.06));
  for (const r of rows) for (let i = 0; i < columns.length; i++) read(r[i] ?? '', i, 1);
  /* Place prise par le texte, les marges des cellules et les traits. */
  const fits = (size: number, step: number, solid = true) => {
    const cap = solid ? Infinity : STEPS[step]! * 0.9;
    const text = words.reduce((n, w, i) => n + Math.max(w[step]!, Math.min(solids[i]!, cap)), 0) * size;
    const padding = size === TEXT_SIZE ? 9.1 : 0.5 * size;
    return text + columns.length * (padding + 0.5) <= width;
  };
  for (const step of [0, 1]) if (fits(TEXT_SIZE, step)) return { size: null, keep: STEPS[step]!, solid: true };
  for (let size = 9; size >= MIN_SIZE; size -= 0.5) if (fits(size, 1)) return { size, keep: STEPS[1]!, solid: true };
  for (let step = 2; step < STEPS.length; step++) if (fits(MIN_SIZE, step)) return { size: MIN_SIZE, keep: STEPS[step]!, solid: true };
  for (let step = 4; step < STEPS.length; step++) if (fits(MIN_SIZE, step, false)) return { size: MIN_SIZE, keep: STEPS[step]!, solid: false };
  return { size: MIN_SIZE, keep: 1, solid: false };
}

/** Règles d'un tableau réduit : marges des cellules à la mesure du texte. */
export const FIT_STYLE = `td.n { white-space: nowrap; }
span.l { overflow-wrap: anywhere; }
table.fit th, table.fit td { padding: 0.35em 0.25em; }
`;

export const tableTag = (fit: TableFit, style = ''): string => {
  const all = [style, fit.size === null ? '' : `font-size: ${fit.size}pt;`].filter(Boolean).join(' ');
  return `<table${fit.size === null ? '' : ' class="fit"'}${all ? ` style="${all}"` : ''}>`;
};

/** Texte d'une case, coupé seulement où la largeur l'exige. */
export function fitText(text: string, fit: TableFit): string {
  return text
    .split(/([ \t\r\n]+)/)
    .map((w) => {
      if (w.length <= fit.keep) return escapeXml(w);
      return w.length > ENDLESS ? `<span class="l">${escapeXml(w)}</span>` : pieces(w, cutOf(fit.keep)).map(escapeXml).join('<wbr>');
    })
    .join('');
}

/** Cellule échappée : montant, date et référence insécables ; point de coupure dans les seuls mots plus longs que `keep`. */
export function fitCell(tag: 'th' | 'td', text: string, fit: TableFit): string {
  // Une date ou un nombre seul n'a rien à retenir : la classe n'est écrite que s'il y a une espace ou un trait d'union.
  if (fit.solid && isSolid(text)) return /[\s-]/.test(text) ? `<${tag} class="n">${escapeXml(text)}</${tag}>` : `<${tag}>${escapeXml(text)}</${tag}>`;
  return `<${tag}>${fitText(text, fit)}</${tag}>`;
}
