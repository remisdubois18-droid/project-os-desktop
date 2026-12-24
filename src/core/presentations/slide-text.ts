/**
 * D-288, tranche Doc-G (T-PPTX, L2bis-C1, C4, C5) — texte modifiable d'une diapositive ou de ses notes de l'orateur, pour la
 * modification ciblée d'une présentation reçue. Logique pure sur le XML analysé (`core/documents/xml.ts`) ; texte d'un
 * paragraphe lu par la règle unique du moteur DrawingML (`drawingParagraphText`).
 *
 * Règle « sans perte ou verrouillé » (Doc-A, choix 10) : un paragraphe est modifiable si tous ses passages (et sauts de ligne)
 * ont la même mise en forme, hors marques de vérification orthographique (`dirty`, `err`), et s'il ne contient ni champ
 * (`a:fld`), ni contenu alternatif (`mc:AlternateContent`), ni repère de relecture (FMT-PPTX), ni autre contenu que des
 * passages et des sauts de ligne. Un paragraphe modifiable est réécrit en un seul passage avec la mise en forme commune
 * (`a:pPr` et `a:endParaRPr` gardés ; « \n » écrit `a:br`) ; les autres sont verrouillés avec leur motif et jamais touchés.
 * Dans les notes, seul le cadre « corps » est lu (ni l'image de la diapositive ni le numéro de page). Une cellule de tableau
 * couverte par une fusion est verrouillée ; une ligne ou une fusion ne s'ajoute pas ici.
 */
import { PPTX_MARKER_CHARS, stripMarkers } from '../documents/pptx-divergence';
import { attr, cloneNode, el, elements, firstElement, rootElement, serializeNode, textNode, xmlLineText, type XmlDocument, type XmlElement, type XmlNode } from '../documents/xml';
import { drawingParagraphText } from './drawingml';

export type SlideTextKind = 'slide' | 'notes';

export interface SlideTextParagraph {
  /** Rang du paragraphe (`a:p`) dans la partie, ordre du document, à partir de 0. */
  paragraph: number;
  text: string;
  /** Paragraphe du cadre « titre » (titre ou titre centré). */
  title: boolean;
  cell: { table: number; row: number; col: number } | null;
  /** Motif du verrouillage ; `null` : modifiable. */
  locked: string | null;
}

export interface SlideTextEdit {
  paragraph: number;
  text: string;
}

/** Refus d'une demande (rang inconnu, paragraphe verrouillé, rang visé deux fois) : rien n'est modifié. */
export class SlideTextError extends Error {}

/** Pertes dites avant l'édition d'une présentation, quelle qu'elle soit. */
export const SLIDE_LOSSES: readonly string[] = [
  'La disposition n’est pas recalculée : un texte plus long peut déborder de sa zone.',
  'Les marques de vérification orthographique sont retirées des paragraphes réécrits.',
  'Le texte hérité du masque et des dispositions n’est pas modifiable ici ; masques, dispositions, thème, graphiques, SmartArt et médias sont gardés à l’identique.',
  'L’aperçu fidèle demande LibreOffice ou, sous Windows, PowerPoint sur ce poste ; l’éditeur montre le texte seulement.',
  'Déplacer, dupliquer ou retirer une diapositive ne met pas à jour les renvois écrits dans le texte (« voir la diapositive 3 »).',
];

export const LOCK_FIELD = 'champ calculé (numéro de diapositive, date)';
export const LOCK_ALTERNATE = 'contenu alternatif (selon la version de PowerPoint)';
export const LOCK_MARKER = 'valeur repérée pour la relecture des écarts';
export const LOCK_MIXED = 'mise en forme différente selon les passages';
export const LOCK_OTHER = 'contenu non textuel dans le paragraphe';
export const LOCK_MERGED = 'cellule couverte par une fusion';

/** Enfants d'un paragraphe que la réécriture sait reproduire. */
const KNOWN = new Set(['a:pPr', 'a:r', 'a:br', 'a:endParaRPr']);
const SPELLING = new Set(['dirty', 'err']);

interface Found {
  p: XmlElement;
  ancestors: XmlElement[];
}

/** Paragraphes d'une partie, dans l'ordre du document, avec leurs ancêtres (un paragraphe n'en contient jamais un autre). */
function paragraphs(doc: XmlDocument): Found[] {
  const out: Found[] = [];
  const visit = (e: XmlElement, ancestors: XmlElement[]) => {
    for (const c of elements(e)) {
      if (c.name === 'a:p') out.push({ p: c, ancestors });
      else visit(c, [...ancestors, c]);
    }
  };
  const root = rootElement(doc);
  visit(root, [root]);
  return out;
}

/** Mise en forme d'un passage sans les marques d'orthographe (copie). */
function cleanProps(rPr: XmlElement | undefined, name = 'a:rPr'): XmlElement | undefined {
  if (!rPr) return undefined;
  const c = cloneNode(rPr);
  c.name = name;
  c.attrs = c.attrs.filter((a) => !SPELLING.has(a.name));
  return c;
}

const propsKey = (rPr: XmlElement | undefined) => (rPr ? serializeNode(cleanProps(rPr)!) : '');

function shapeOf(ancestors: XmlElement[]): XmlElement | undefined {
  for (let i = ancestors.length - 1; i >= 0; i--) if (ancestors[i]!.name === 'p:sp') return ancestors[i];
  return undefined;
}

function placeholderType(shape: XmlElement | undefined): string | null {
  const ph = shape ? firstElement(firstElement(firstElement(shape, 'p:nvSpPr') ?? el('x'), 'p:nvPr') ?? el('x'), 'p:ph') : undefined;
  return ph ? (attr(ph, 'type') ?? 'body') : null;
}

function lockOf(p: XmlElement, ancestors: XmlElement[], cell: XmlElement | undefined): string | null {
  if (ancestors.some((a) => a.name === 'mc:AlternateContent')) return LOCK_ALTERNATE;
  if (cell && (attr(cell, 'hMerge') === '1' || attr(cell, 'vMerge') === '1' || attr(cell, 'hMerge') === 'true' || attr(cell, 'vMerge') === 'true')) return LOCK_MERGED;
  const children = elements(p);
  if (children.some((c) => c.name === 'a:fld')) return LOCK_FIELD;
  if (PPTX_MARKER_CHARS.test(drawingParagraphText(p))) return LOCK_MARKER;
  if (children.some((c) => !KNOWN.has(c.name))) return LOCK_OTHER;
  if (p.children.some((c) => c.type === 'raw')) return LOCK_OTHER;
  const keys = new Set(children.filter((c) => c.name === 'a:r' || c.name === 'a:br').map((c) => propsKey(firstElement(c, 'a:rPr'))));
  if (keys.size > 1) return LOCK_MIXED;
  // Un passage qui porte autre chose que sa mise en forme et son texte (extension) n'est pas reproduit.
  if (children.some((c) => c.name === 'a:r' && elements(c).some((x) => x.name !== 'a:rPr' && x.name !== 'a:t'))) return LOCK_OTHER;
  return null;
}

interface Located extends SlideTextParagraph {
  p: XmlElement;
}

function locate(doc: XmlDocument, kind: SlideTextKind): Located[] {
  const tables = new Map<XmlElement, number>();
  const out: Located[] = [];
  paragraphs(doc).forEach(({ p, ancestors }, index) => {
    const shape = shapeOf(ancestors);
    const ph = placeholderType(shape);
    // Notes : seul le cadre « corps » (le texte des notes) ; l'image de la diapositive et le numéro de page sont ignorés.
    if (kind === 'notes' && ph !== 'body') return;
    const tcIndex = ancestors.map((a) => a.name).lastIndexOf('a:tc');
    let cell: SlideTextParagraph['cell'] = null;
    let tc: XmlElement | undefined;
    if (tcIndex >= 2 && ancestors[tcIndex - 1]!.name === 'a:tr' && ancestors[tcIndex - 2]!.name === 'a:tbl') {
      tc = ancestors[tcIndex]!;
      const tr = ancestors[tcIndex - 1]!;
      const tbl = ancestors[tcIndex - 2]!;
      if (!tables.has(tbl)) tables.set(tbl, tables.size);
      cell = { table: tables.get(tbl)!, row: elements(tbl, 'a:tr').indexOf(tr), col: elements(tr, 'a:tc').indexOf(tc) };
    }
    out.push({
      p,
      paragraph: index,
      text: stripMarkers(drawingParagraphText(p)),
      title: kind === 'slide' && cell === null && (ph === 'title' || ph === 'ctrTitle'),
      cell,
      locked: lockOf(p, ancestors, tc),
    });
  });
  return out;
}

/** Paragraphes lisibles d'une diapositive (cadres, groupes, tableaux) ou de ses notes (cadre « corps »), avec leur motif de verrouillage. */
export function readSlideText(doc: XmlDocument, kind: SlideTextKind): SlideTextParagraph[] {
  return locate(doc, kind).map(({ p: _p, ...rest }) => rest);
}

/** Passages d'un texte : lignes séparées par `a:br`, chacun avec la mise en forme commune. */
function runsOf(text: string, rPr: XmlElement | undefined): XmlNode[] {
  const out: XmlNode[] = [];
  const props = () => (rPr ? [cloneNode(rPr)] : []);
  const lines = xmlLineText(text.replace(/\r\n?/g, '\n')).split('\n');
  if (lines.length === 1 && lines[0] === '') return out;
  lines.forEach((line, i) => {
    if (i > 0) out.push(el('a:br', {}, props()));
    if (line !== '') out.push(el('a:r', {}, [...props(), el('a:t', {}, [textNode(line)])]));
  });
  return out;
}

/** Réécrit un paragraphe modifiable : `a:pPr`, passages de la mise en forme commune, `a:endParaRPr`. */
function rewrite(p: XmlElement, text: string): void {
  const children = elements(p);
  const pPr = children.find((c) => c.name === 'a:pPr');
  const end = children.find((c) => c.name === 'a:endParaRPr');
  const first = children.find((c) => c.name === 'a:r' || c.name === 'a:br');
  // Mise en forme commune : celle des passages ; paragraphe vide : celle de la fin de paragraphe.
  const rPr = first ? cleanProps(firstElement(first, 'a:rPr')) : cleanProps(end, 'a:rPr');
  p.children = [...(pPr ? [pPr] : []), ...runsOf(text, rPr), ...(end ? [end] : [])];
}

/**
 * Applique `edits` à une partie (diapositive ou notes). Toute la demande est contrôlée avant la première écriture : un rang
 * inconnu, un paragraphe verrouillé ou un rang visé deux fois fait refuser la demande entière (`SlideTextError`) ; la partie
 * n'est alors pas modifiée. Un texte identique au texte lu n'est pas réécrit. Rend le nombre de paragraphes réécrits.
 */
export function rewriteSlideText(doc: XmlDocument, kind: SlideTextKind, edits: readonly SlideTextEdit[]): number {
  const located = new Map(locate(doc, kind).map((l) => [l.paragraph, l]));
  const seen = new Set<number>();
  for (const e of edits) {
    const l = located.get(e.paragraph);
    if (!l) throw new SlideTextError(`le paragraphe ${e.paragraph + 1} n’existe pas ou n’est pas modifiable ici`);
    if (seen.has(e.paragraph)) throw new SlideTextError(`le paragraphe ${e.paragraph + 1} est visé deux fois`);
    seen.add(e.paragraph);
    if (l.locked !== null) throw new SlideTextError(`le paragraphe « ${l.text.slice(0, 60)} » est verrouillé (${l.locked})`);
  }
  let n = 0;
  for (const e of edits) {
    const l = located.get(e.paragraph)!;
    if (l.text === e.text) continue;
    rewrite(l.p, e.text);
    n++;
  }
  return n;
}
