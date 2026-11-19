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

const WORD = /[\p{L}\p{N}]/u;
const BLANK = /\s/u;
const firstSign = (s: string): string => (s ? String.fromCodePoint(s.codePointAt(0)!) : '');
const lastSign = (s: string): string => (s ? [...s.slice(-2)].pop()! : '');

/**
 * Un passage `core` peut-il s'écrire `++core++` entre le signe `before` et le signe `after` et se relire souligné, en entier ?
 * Reprend les règles de lecture de `parseRichText` : `++` n'ouvre que hors d'un mot et devant un signe non blanc, ne ferme qu'après
 * un signe non blanc et pas devant une lettre ou un chiffre, et une suite de `+` d'une autre longueur que 2 n'est pas une marque.
 * Aucun `++` du passage ne doit fermer avant la fin. Sert à l'écriture et aux transformations de l'éditeur (ce qui est vu est ce
 * qui est stocké).
 */
export function underlineFits(before: string, core: string, after: string): boolean {
  if (!core || BLANK.test(firstSign(core)) || BLANK.test(lastSign(core))) return false;
  if (core.startsWith('+') || core.endsWith('+')) return false;
  const b = lastSign(before);
  const a = firstSign(after);
  if (b === '+' || WORD.test(b) || a === '+' || WORD.test(a)) return false;
  for (let j = core.indexOf('++'); j >= 0; j = core.indexOf('++', j)) {
    let end = j + 2;
    while (core[end] === '+') end++;
    if (end === j + 2 && !BLANK.test(core[j - 1]!) && !WORD.test(firstSign(core.slice(end)))) return false;
    j = end;
  }
  return true;
}

/** Blancs de bord d'un passage : `[devant, cœur, derrière]`. */
export function splitBlankEdges(text: string): [string, string, string] {
  const lead = /^\s*/u.exec(text)![0];
  const rest = text.slice(lead.length);
  const trail = /\s*$/u.exec(rest)![0];
  return [lead, rest.slice(0, rest.length - trail.length), trail];
}

/**
 * Les passages d'un bloc, écrits avec leurs marques. Ce qui est écrit se relit pareil : les blancs de bord d'un souligné sortent de
 * la marque ; un souligné qui ne se relirait pas (collé à une lettre, à un chiffre ou à un `+`) est écrit sans marque ; un lien
 * collé derrière « ! » (`![…](…)` reste du texte) en est séparé par une espace.
 */
export function spansToMarks(spans: readonly RichSpan[]): string {
  const merged = mergeSpans(spans);
  let out = '';
  merged.forEach((s, i) => {
    if (s.kind === 'u') {
      const [lead, core, trail] = splitBlankEdges(s.text);
      const next = merged[i + 1];
      const after = trail || (next ? markOf(next) : '');
      out += underlineFits(out + lead, core, after) ? `${lead}++${core}++${trail}` : s.text;
    } else if (s.kind === 'link' && out.endsWith('!')) out += ` ${markOf(s)}`;
    else out += markOf(s);
  });
  return out;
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
