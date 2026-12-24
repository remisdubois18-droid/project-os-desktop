/**
 * Textes et gestes de la description mise en forme (T7c) : français clair, fonctions pures essayées sans écran.
 * Les gestes de la barre posent des marques de TEXTE (`**`, `*`, `## `, `- `, `1. `) ; rien d'autre n'est écrit dans le champ.
 */
export const RICH_TOOLBAR_LABEL = 'Mise en forme de la description';
export const RICH_BOLD = 'Gras';
export const RICH_ITALIC = 'Italique';
export const RICH_UNDERLINE = 'Souligné';
export const RICH_HEADING = 'Titre';
export const RICH_BULLETS = 'Liste à puces';
export const RICH_NUMBERS = 'Liste numérotée';
export const RICH_LINK = 'Lien';
export const RICH_PREVIEW = 'Voir la mise en forme';
export const RICH_PREVIEW_ON = 'La mise en forme est affichée. Le texte saisi est gardé tel quel.';
export const RICH_PREVIEW_EMPTY = 'Rien à afficher : la description est vide.';
export const RICH_HINT = 'Marques simples : **gras**, *italique*, ++souligné++, ## Titre, - puce, 1. numéro, [texte du lien](https://adresse). Ni image ; une adresse écrite seule reste du texte.';
export const RICH_BADGE = 'Description';

export type RichGesture = 'bold' | 'italic' | 'underline' | 'heading' | 'bullets' | 'numbers' | 'link';
export interface RichEdit {
  value: string;
  start: number;
  end: number;
}

const MARKS: Record<'bold' | 'italic' | 'underline', string> = { bold: '**', italic: '*', underline: '++' };

/** Pose le geste sur la sélection : marques autour du texte choisi, ou préfixe de chaque ligne touchée. Sans sélection, le curseur se place entre les marques. */
export function applyGesture(value: string, start: number, end: number, gesture: RichGesture): RichEdit {
  const a = Math.max(0, Math.min(start, end, value.length));
  const b = Math.max(a, Math.min(Math.max(start, end), value.length));
  if (gesture === 'bold' || gesture === 'italic' || gesture === 'underline') {
    const m = MARKS[gesture];
    return { value: `${value.slice(0, a)}${m}${value.slice(a, b)}${m}${value.slice(b)}`, start: a + m.length, end: b + m.length };
  }
  if (gesture === 'link') {
    // Le texte choisi devient celui du lien ; reste à taper l'adresse, ou le texte s'il manque.
    const at = b + 3;
    const next = `${value.slice(0, a)}[${value.slice(a, b)}](https://)${value.slice(b)}`;
    return a === b ? { value: next, start: a + 1, end: a + 1 } : { value: next, start: at, end: at + 'https://'.length };
  }
  const lineStart = value.lastIndexOf('\n', a - 1) + 1;
  const nl = value.indexOf('\n', b);
  const lineEnd = nl < 0 ? value.length : nl;
  const lines = value.slice(lineStart, lineEnd).split('\n');
  const out = lines.map((l, i) => (gesture === 'heading' ? `## ${l}` : gesture === 'bullets' ? `- ${l}` : `${i + 1}. ${l}`));
  const block = out.join('\n');
  return { value: `${value.slice(0, lineStart)}${block}${value.slice(lineEnd)}`, start: lineStart, end: lineStart + block.length };
}
