/**
 * Fiche citée dans une page (D-1080) : un lien vers une fiche du projet. Dans la page, une adresse `fiche:<identifiant>` ; dans le
 * fichier Word, un renvoi interne (`w:anchor`), qui n'ouvre rien hors de Project OS et ne désigne aucune adresse. Logique pure.
 */
import type { NativeBlock, NativeSpan } from '../contracts/api/documents-native';
import { safeRichLink } from '../domain/rich-text-links';
import { spanFormats, spanOf } from './native-spans';

const ADDRESS = /^fiche:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
// 38 signes : Word en admet 40 dans un renvoi.
const ANCHOR = /^fiche_([0-9a-f]{8})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{12})$/;

export const citeAddress = (itemId: string): string => `fiche:${itemId}`;
/** Fiche que désigne une adresse ; `null` : c'est une adresse ordinaire. */
export const citedId = (address: string | undefined): string | null => ADDRESS.exec(address ?? '')?.[1] ?? null;
export const citeAnchor = (itemId: string): string => `fiche_${itemId.replaceAll('-', '')}`;
export const anchoredId = (anchor: string | undefined): string | null => ANCHOR.exec(anchor ?? '')?.slice(1).join('-') ?? null;

/** Adresse qu'une page peut porter : une fiche citée, ou une adresse sûre sous sa forme normalisée. */
export const pageAddress = (raw: string): string | null => (citedId(raw) ? raw : (safeRichLink(raw)?.href ?? null));

/** Fiches citées par le texte d'un `word/document.xml`, sans l'analyser. */
export const citedInWord = (documentXml: string): Set<string> => new Set([...documentXml.matchAll(/<w:hyperlink [^>]*w:anchor="([^"]*)"/g)].flatMap((m) => anchoredId(m[1]) ?? []));

/** Les mêmes passages, chaque fiche citée en texte ordinaire : une copie qui sort du projet, ou un modèle. */
export const uncitedSpans = (spans: readonly NativeSpan[]): NativeSpan[] => spans.map((s) => (citedId(s.href) ? spanOf(s.text, spanFormats(s), undefined, s) : s));
export const uncited = <B extends NativeBlock>(blocks: readonly B[]): B[] => blocks.map((b) => (b.kind === 'text' && b.spans.some((s) => citedId(s.href)) ? { ...b, spans: uncitedSpans(b.spans) } : b));

/** Fiche proposée par « @ ». */
export interface CiteChoice {
  id: string;
  ref: string;
  title: string;
  /** Sorte de fiche (Tâche, Risque…). */
  type: string;
}
export const citeText = (c: Pick<CiteChoice, 'ref' | 'title'>): string => `${c.ref} ${c.title}`.replace(/[\n\r\]]/g, ' ').trim();

const CITE_PROPOSALS = 8;
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** Fiches proposées : d'abord la référence, puis un mot du titre qui commence ainsi, puis le reste. Rien de tapé : les premières de la liste. */
export function findCites(choices: readonly CiteChoice[], query: string): CiteChoice[] {
  const q = fold(query.trim());
  if (!q) return choices.slice(0, CITE_PROPOSALS);
  const rank = (c: CiteChoice): number => {
    const [ref, title] = [fold(c.ref), fold(c.title)];
    if (ref === q) return 0;
    if (ref.startsWith(q)) return 1;
    if (title.startsWith(q)) return 2;
    if (title.split(/[^\p{L}\p{N}]+/u).some((w) => w.startsWith(q)) || title.includes(` ${q}`)) return 3;
    return `${ref} ${title} ${fold(c.type)}`.includes(q) ? 4 : 9;
  };
  return choices.map((c) => ({ c, r: rank(c) })).filter((x) => x.r < 9).sort((a, b) => a.r - b.r).slice(0, CITE_PROPOSALS).map((x) => x.c);
}
