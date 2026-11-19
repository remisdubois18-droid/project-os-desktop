/**
 * Écriture des marques de T7c à partir de blocs (EDITEUR, E1) : fonctions pures, sans Lexical ni DOM.
 * `parseRichText` (noyau) reste la SEULE lecture de la grammaire ; ce fichier n'en est que l'écriture inverse, sans échappement.
 * Le texte « canonique » est celui que l'éditeur écrit : le relire puis le réécrire rend le même texte.
 */
import { parseRichText, type RichBlock, type RichSpan } from '../../../core/domain/rich-text';

const NEWLINES = /^\n+$/;
const same = (a: RichSpan, b: RichSpan): boolean => a.kind === b.kind && (a.kind !== 'link' || (b.kind === 'link' && a.href === b.href));

/** Passages voisins de même genre réunis ; un retour à la ligne pris entre deux passages du même format les réunit aussi. */
function mergeSpans(spans: readonly RichSpan[]): RichSpan[] {
  const merged: RichSpan[] = [];
  for (const s of spans) {
    if (!s.text) continue;
    const last = merged[merged.length - 1];
    if (last && same(last, s)) last.text += s.text;
    else merged.push({ ...s });
  }
  const out: RichSpan[] = [];
  for (let i = 0; i < merged.length; i++) {
    const s = merged[i]!;
    const prev = out[out.length - 1];
    const next = merged[i + 1];
    if (s.kind === 'text' && NEWLINES.test(s.text) && prev && next && prev.kind !== 'text' && prev.kind !== 'link' && same(prev, next)) {
      prev.text += s.text + next.text;
      i++;
    } else out.push(s);
  }
  return out;
}

function markOf(s: RichSpan): string {
  if (s.kind === 'strong') return `**${s.text}**`;
  if (s.kind === 'em') return `*${s.text}*`;
  if (s.kind === 'u') return `++${s.text}++`;
  if (s.kind === 'link') return `[${s.text}](${s.href})`;
  return s.text;
}

/** Les passages d'un bloc, écrits avec leurs marques. */
export function spansToMarks(spans: readonly RichSpan[]): string {
  return mergeSpans(spans).map(markOf).join('');
}

const oneLine = (spans: readonly RichSpan[]): RichSpan[] => spans.map((s) => ({ ...s, text: s.text.replace(/\n/g, ' ') }));

function blockToMarks(block: RichBlock): string {
  if (block.kind === 'list') {
    const items = block.items.map((it) => spansToMarks(oneLine(it))).filter((t) => t.trim());
    return items.map((t, i) => `${block.ordered ? `${i + 1}.` : '-'} ${t}`).join('\n');
  }
  if (block.kind === 'heading') {
    const title = spansToMarks(oneLine(block.spans));
    return title.trim() ? `## ${title}` : '';
  }
  const text = spansToMarks(block.spans).replace(/^\n+|\n+$/g, '');
  return text.trim() ? text : '';
}

/** Des blocs au texte avec ses marques : un bloc par paragraphe, une ligne vide entre deux blocs, listes numérotées de 1. */
export function blocksToMarks(blocks: readonly RichBlock[]): string {
  return blocks.map(blockToMarks).filter(Boolean).join('\n\n');
}

/** Le texte tel que l'éditeur l'écrirait : point fixe de « lire puis écrire » (quelques passes au plus). */
export function canonicalMarks(text: string): string {
  let current = blocksToMarks(parseRichText(text));
  for (let pass = 0; pass < 8; pass++) {
    const again = blocksToMarks(parseRichText(current));
    if (again === current) break;
    current = again;
  }
  return current;
}
