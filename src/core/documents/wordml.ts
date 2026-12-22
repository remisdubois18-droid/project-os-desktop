/**
 * Traitement des parties WordprocessingML (document, en-têtes, pieds de page) — logique pure.
 *
 * Syntaxe des modèles (hypothèse réversible, DOCX d'abord) :
 * - `{{nom}}` : emplacement simple, remplacé par une valeur ;
 * - `{{liste.colonne}}` dans une ligne de tableau : la ligne est répétée pour chaque objet de la liste.
 * Word découpe souvent un texte en plusieurs « runs » (correcteur, révisions) : les emplacements sont
 * reconstitués sur l'ensemble du paragraphe.
 *
 * À la génération, chaque emplacement devient un contrôle de contenu (`w:sdt`) balisé `pos:…`, ce qui le
 * garde repérable après modification du document dans un éditeur (relecture des divergences, UC-28).
 * Une valeur absente est écrite comme un marqueur visible (surligné), jamais inventée (UC-25).
 */
import { PosError } from '../contracts/errors';
import {
  attr,
  cloneNode,
  decodeXml,
  el,
  elements,
  firstElement,
  innerText,
  rootElement,
  serializeNode,
  serializeXml,
  textNode,
  walk,
  xmlLineText,
  type XmlDocument,
  type XmlElement,
  type XmlNode,
} from './xml';
// D-288 (Doc-A, ajout) : lecture et réécriture en blocs pour l'éditeur natif.
import type { NativeBlock, NativeEditBlock, NativeLink } from '../contracts/api/documents';
// D-288 (Doc-I, ajout) : commentaires, révisions, en-têtes et pieds lus.
import { NATIVE_REVIEW_LIMITS, type NativeComment, type NativeRevision, type NativeRunningPiece } from '../contracts/api/documents';
import { controlsWithMarker, missingMarker, readValue, rereadValue, withoutSignature } from './missing-marker';
import { valueKey } from './sources';
import { nativeBlocksFromMarks, nativeBlockXml, nativeCellParagraphXml, NATIVE_SPACING, type NativeLang, type NativeRun, type NativeSegment } from './wordml-build';

/* ------------------------------------------------------------------ Emplacements */

export const PLACEHOLDER_RE = /\{\{([^{}\u0000]*)\}\}/g;
/**
 * Grammaire d'un nom d'emplacement (B2) : une lettre (accentuée ou non, de tout alphabet), puis lettres, signes combinants,
 * chiffres ou « _ ». Écrite une seule fois ici : `parsePlaceholder`, `parseTag` et la liste des classeurs ODF la reprennent ;
 * le contrat (`slotName`, `contracts/api/documents.ts`) en garde une copie identique, comparée par un essai. Le nom est
 * ramené à la forme NFC (voir `parsePlaceholder`) ; espaces, tirets, ponctuation et signes invisibles restent refusés.
 */
export const SLOT_NAME_PATTERN = String.raw`\p{L}[\p{L}\p{M}\p{Nd}_]*`;
export const SLOT_NAME_RE = new RegExp(`^${SLOT_NAME_PATTERN}$`, 'u');
/** Fin de la phrase « attendu : … » d'un emplacement mal formé. */
export const SLOT_NAME_PHRASE = 'lettres (accentuées ou non), chiffres et « _ »';
export const TAG_PREFIX = 'pos:';

export interface PlaceholderName {
  slot: string;
  column: string | null;
}

/**
 * Analyse le contenu d'un `{{…}}` ; `null` si mal formé. Le nom est rendu en forme NFC : « é » combiné et « é »
 * précomposé sont un seul emplacement ; casse et accents, eux, ne fusionnent jamais deux emplacements.
 */
export function parsePlaceholder(inner: string): PlaceholderName | null {
  const parts = inner.trim().normalize('NFC').split('.');
  if (parts.length > 2 || !parts.every((p) => SLOT_NAME_RE.test(p))) return null;
  return { slot: parts[0]!, column: parts[1] ?? null };
}

/** Repère visible d'une valeur absente (écrit dans le document, reconnu à la relecture) : règle unique de `missing-marker.ts`. */
export { missingMarker };
export const EMPTY_LIST_TEXT = 'Aucun élément';

/* ------------------------------------------------------------------ Découpage d'un paragraphe */

/** Éléments sans contenu visible que Word insère n'importe où (ils ne coupent pas un emplacement). */
const TRANSPARENT = new Set(['w:proofErr', 'w:bookmarkStart', 'w:bookmarkEnd', 'w:permStart', 'w:permEnd', 'w:lastRenderedPageBreak']);

type Atom =
  | { t: 'c'; ch: string; run: XmlElement }
  /** Nœud à l'intérieur d'un run (tabulation, saut de ligne, dessin…). */
  | { t: 'rn'; node: XmlNode; run: XmlElement; transparent: boolean }
  /** Nœud de niveau paragraphe (propriétés, signets, liens, contrôles existants…). */
  | { t: 'pn'; node: XmlNode; transparent: boolean };

function atomsOf(p: XmlElement): Atom[] {
  checkParagraphChars(p);
  const atoms: Atom[] = [];
  for (const c of p.children) {
    if (c.type === 'element' && c.name === 'w:r') {
      for (const rc of c.children) {
        if (rc.type === 'element' && rc.name === 'w:rPr') continue;
        if (rc.type === 'element' && rc.name === 'w:t') {
          for (const ch of innerText(rc)) atoms.push({ t: 'c', ch, run: c });
        } else if (rc.type === 'element') {
          atoms.push({ t: 'rn', node: rc, run: c, transparent: TRANSPARENT.has(rc.name) });
        }
      }
    } else {
      atoms.push({ t: 'pn', node: c, transparent: c.type !== 'element' || TRANSPARENT.has(c.name) });
    }
  }
  return atoms;
}

interface Match {
  inner: string;
  name: PlaceholderName | null;
  from: number; // premier atome
  to: number; // dernier atome (inclus)
}

function matchesOf(atoms: Atom[]): Match[] {
  let str = '';
  const posToAtom: number[] = [];
  atoms.forEach((a, i) => {
    if (a.t === 'c') {
      str += a.ch;
      posToAtom.push(i);
    } else if (!a.transparent) {
      str += '\u0000';
      posToAtom.push(i);
    }
  });
  if (!str.includes('{{')) return [];
  const out: Match[] = [];
  for (const m of str.matchAll(PLACEHOLDER_RE)) {
    const s = m.index;
    const e = s + m[0].length - 1;
    out.push({ inner: m[1]!, name: parsePlaceholder(m[1]!), from: posToAtom[s]!, to: posToAtom[e]! });
  }
  return out;
}

/** Texte brut d'un paragraphe (tabulations et sauts de ligne compris). */
function paragraphText(p: XmlElement): string {
  return atomsOf(p)
    .map((a) => (a.t === 'c' ? a.ch : a.t === 'rn' && a.node.type === 'element' ? (a.node.name === 'w:tab' ? '\t' : a.node.name === 'w:br' || a.node.name === 'w:cr' ? '\n' : '') : ''))
    .join('');
}

function runProps(run: XmlElement): XmlElement | undefined {
  return firstElement(run, 'w:rPr');
}

/** Contenu textuel d'un run : lignes séparées par `w:br`, tabulations par `w:tab`. */
function textChildren(text: string): XmlNode[] {
  const out: XmlNode[] = [];
  xmlLineText(text).split('\n').forEach((line, i) => {
    if (i > 0) out.push(el('w:br'));
    line.split('\t').forEach((chunk, j) => {
      if (j > 0) out.push(el('w:tab'));
      if (chunk !== '') out.push(el('w:t', { 'xml:space': 'preserve' }, [textNode(chunk)]));
    });
  });
  return out;
}

function makeRun(rPr: XmlElement | undefined, children: XmlNode[]): XmlElement {
  return el('w:r', {}, [...(rPr ? [cloneNode(rPr)] : []), ...children]);
}

/**
 * Reconstruit un paragraphe en remplaçant chaque emplacement par les nœuds fournis par `replace`
 * (`null` : emplacement laissé tel quel). Le paragraphe n'est pas modifié s'il n'a aucun emplacement.
 */
function rewriteParagraph(p: XmlElement, replace: (m: Match, rPr: XmlElement | undefined) => XmlNode[] | null): void {
  const atoms = atomsOf(p);
  const matches = matchesOf(atoms);
  if (matches.length === 0) return;
  const out: XmlNode[] = [];
  let current: { run: XmlElement; children: XmlNode[]; text: string } | null = null;
  const flush = () => {
    if (!current) return;
    const kids: XmlNode[] = [];
    // Regroupe les caractères consécutifs en un seul w:t.
    kids.push(...current.children);
    if (current.text) kids.push(el('w:t', { 'xml:space': 'preserve' }, [textNode(current.text)]));
    out.push(makeRun(runProps(current.run), kids));
    current = null;
  };
  const pushRunAtom = (run: XmlElement, node: XmlNode | null, ch: string | null) => {
    if (!current || current.run !== run) {
      flush();
      current = { run, children: [], text: '' };
    }
    if (ch !== null) current.text += ch;
    else if (node) {
      if (current.text) {
        current.children.push(el('w:t', { 'xml:space': 'preserve' }, [textNode(current.text)]));
        current.text = '';
      }
      current.children.push(node);
    }
  };
  let mi = 0;
  for (let i = 0; i < atoms.length; i++) {
    const m = matches[mi];
    if (m && i === m.from) {
      const a = atoms[i]!;
      const rPr = a.t === 'c' ? runProps(a.run) : undefined;
      const replacement = replace(m, rPr);
      const deferred: XmlNode[] = [];
      if (replacement === null) {
        // Laissé tel quel : réémis à l'identique (texte du paragraphe inchangé).
        for (let k = m.from; k <= m.to; k++) {
          const b = atoms[k]!;
          if (b.t === 'c') pushRunAtom(b.run, null, b.ch);
          else if (b.t === 'rn') pushRunAtom(b.run, b.node, null);
          else {
            flush();
            out.push(b.node);
          }
        }
      } else {
        flush();
        for (let k = m.from; k <= m.to; k++) {
          const b = atoms[k]!;
          if (b.t === 'pn') deferred.push(b.node);
          else if (b.t === 'rn' && b.transparent && b.node.type === 'element' && b.node.name !== 'w:lastRenderedPageBreak') deferred.push(b.node);
        }
        out.push(...replacement, ...deferred);
      }
      i = m.to;
      mi++;
      continue;
    }
    const a = atoms[i]!;
    if (a.t === 'c') pushRunAtom(a.run, null, a.ch);
    else if (a.t === 'rn') pushRunAtom(a.run, a.node, null);
    else {
      flush();
      out.push(a.node);
    }
  }
  flush();
  p.children = out;
}

/* ------------------------------------------------------------------ Inspection d'un modèle */

export interface SlotUsage {
  slot: string;
  /** `list` : utilisé avec une colonne (`{{liste.colonne}}`) ; `scalar` sinon. */
  kind: 'scalar' | 'list';
  columns: string[];
  occurrences: number;
}

export interface TemplateProblem {
  message: string;
}

export interface PartInspection {
  slots: Map<string, { scalar: number; list: number; columns: Set<string>; outsideRow: number; rowsWithOtherList: number }>;
  malformed: string[];
  /** Emplacements présents dans le texte mais non remplaçables (lien, révision, champ, contrôle, saut de ligne…). */
  unsupported?: string[];
}

/** Conteneurs de paragraphe dont le texte n'est pas traité par le remplacement (libellés pour le message). */
const UNSUPPORTED_CONTAINERS: Record<string, string> = {
  'w:hyperlink': 'lien hypertexte',
  'w:ins': 'révision suivie non acceptée',
  'w:moveTo': 'révision suivie non acceptée',
  'w:fldSimple': 'champ Word',
  'w:sdt': 'contrôle de contenu existant',
  'w:smartTag': 'balise active',
  'w:customXml': 'balise XML personnalisée',
};

/**
 * Texte brut d'un paragraphe, tous conteneurs confondus (hors paragraphes imbriqués et texte supprimé des
 * révisions), sans séparateur : sert à repérer les emplacements que le remplacement ne peut pas atteindre.
 */
function rawParagraphText(p: XmlElement, skipPosControls = false): string {
  let out = '';
  const visit = (e: XmlElement) => {
    for (const c of elements(e)) {
      if (c.name === 'w:p' || c.name === 'w:del' || c.name === 'w:moveFrom') continue;
      if (skipPosControls && c.name === 'w:sdt') {
        const tagEl = firstElement(firstElement(c, 'w:sdtPr') ?? el('x'), 'w:tag');
        if ((tagEl ? attr(tagEl, 'w:val') : '')?.startsWith(TAG_PREFIX)) continue;
      }
      if (c.name === 'w:t') out += innerText(c);
      else visit(c);
    }
  };
  visit(p);
  return out;
}

function placeholdersIn(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER_RE)].map((m) => m[0]);
}

/** Motif lisible expliquant pourquoi des emplacements d'un paragraphe ne sont pas remplaçables. */
function unsupportedReason(p: XmlElement): string {
  const where = new Set<string>();
  const visit = (e: XmlElement) => {
    for (const c of elements(e)) {
      if (c.name === 'w:p') continue;
      const label = UNSUPPORTED_CONTAINERS[c.name];
      if (label && placeholdersIn(rawParagraphText(el('w:p', {}, [c]))).length) where.add(label);
      visit(c);
    }
  };
  visit(p);
  return where.size ? [...where].join(', ') : 'coupé par un saut de ligne, une tabulation, une image ou un champ';
}

const PART_ROOTS = new Set(['w:document', 'w:hdr', 'w:ftr', 'w:footnotes', 'w:endnotes']);

function paragraphsOf(container: XmlElement, skipTables = false): XmlElement[] {
  const out: XmlElement[] = [];
  const visit = (e: XmlElement) => {
    for (const c of elements(e)) {
      if (c.name === 'w:p') out.push(c);
      else if (skipTables && c.name === 'w:tbl') continue;
      else visit(c);
    }
  };
  visit(container);
  return out;
}

function rowListSlots(tr: XmlElement): string[] {
  const slots: string[] = [];
  for (const tc of elements(tr, 'w:tc')) {
    for (const p of paragraphsOf(tc, true)) {
      for (const m of matchesOf(atomsOf(p))) {
        if (m.name?.column && !slots.includes(m.name.slot)) slots.push(m.name.slot);
      }
    }
  }
  return slots;
}

/** Recense les emplacements d'une partie (lecture seule). */
export function inspectPart(doc: XmlDocument, into?: PartInspection): PartInspection {
  const acc: PartInspection = into ?? { slots: new Map(), malformed: [] };
  const root = rootElement(doc);
  if (!PART_ROOTS.has(root.name)) return acc;
  const entry = (slot: string) => {
    let e = acc.slots.get(slot);
    if (!e) {
      e = { scalar: 0, list: 0, columns: new Set(), outsideRow: 0, rowsWithOtherList: 0 };
      acc.slots.set(slot, e);
    }
    return e;
  };
  const visit = (container: XmlElement, rowSlot: string | null) => {
    for (const c of elements(container)) {
      if (c.name === 'w:tr') {
        const slots = rowListSlots(c);
        visit(c, slots[0] ?? null);
        for (const other of slots.slice(1)) entry(other).rowsWithOtherList++;
      } else if (c.name === 'w:p') {
        const direct = matchesOf(atomsOf(c));
        const all = placeholdersIn(rawParagraphText(c));
        if (all.length > direct.length) {
          const reachable = direct.map((m) => `{{${m.inner}}}`);
          const missed = all.filter((x) => {
            const i = reachable.indexOf(x);
            if (i >= 0) reachable.splice(i, 1);
            return i < 0;
          });
          (acc.unsupported ??= []).push(`${missed.join(', ')} (${unsupportedReason(c)})`);
        }
        for (const m of direct) {
          if (!m.name) {
            if (!acc.malformed.includes(m.inner)) acc.malformed.push(m.inner);
            continue;
          }
          const e = entry(m.name.slot);
          if (m.name.column) {
            e.list++;
            e.columns.add(m.name.column);
            if (rowSlot === null) e.outsideRow++;
          } else e.scalar++;
        }
        // Paragraphes imbriqués (zones de texte) : parcourus aussi.
        visit(c, rowSlot);
      } else if (c.name === 'w:tbl') {
        visit(c, null);
      } else {
        visit(c, rowSlot);
      }
    }
  };
  visit(root, null);
  return acc;
}

/** Synthèse des emplacements et problèmes détectés dans un ensemble de parties. */
export function summarizeInspection(acc: PartInspection): { slots: SlotUsage[]; problems: TemplateProblem[] } {
  const slots: SlotUsage[] = [];
  const problems: TemplateProblem[] = acc.malformed.map((m) => ({
    message: `Emplacement mal formé : « {{${m}}} » (attendu : {{nom}} ou {{liste.colonne}}, ${SLOT_NAME_PHRASE}).`,
  }));
  for (const u of acc.unsupported ?? []) {
    problems.push({
      message: `Emplacement non remplaçable : ${u}. Placez-le dans du texte simple (acceptez les révisions, retirez le lien ou le champ, supprimez le saut de ligne), puis importez une nouvelle version.`,
    });
  }
  for (const [slot, e] of [...acc.slots.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const kind = e.list > 0 ? 'list' : 'scalar';
    if (e.list > 0 && e.scalar > 0) problems.push({ message: `« ${slot} » est utilisé à la fois comme valeur simple et comme liste.` });
    if (e.outsideRow > 0) problems.push({ message: `La liste « ${slot} » doit être placée dans une ligne de tableau ({{${slot}.colonne}}).` });
    if (e.rowsWithOtherList > 0) problems.push({ message: `La liste « ${slot} » partage une ligne de tableau avec une autre liste : une seule liste par ligne.` });
    slots.push({ slot, kind, columns: [...e.columns].sort(), occurrences: e.scalar + e.list });
  }
  return { slots, problems };
}

/* ------------------------------------------------------------------ Rendu */

export interface RenderCell {
  /** `null` : valeur absente (marqueur visible, signalée au compte rendu). */
  text: string | null;
  label: string;
}

export interface RenderModel {
  scalars: Record<string, RenderCell>;
  lists: Record<string, { label: string; rows: { key: string; cells: Record<string, RenderCell> }[] }>;
}

/**
 * Texte et nœuds XML au plus produits par un rendu (EC-49, relance 6 de la mission 2 de L, M2R5-L-3 et M2R5-L-4) :
 * valeurs insérées (avec leurs contrôles ou signets) et lignes de liste clonées, comptées pendant le rendu par chaque
 * moteur (DOCX, ODF, DrawingML, classeurs) ; refus `VALIDATION` en français dès le dépassement, avant que la mémoire ne
 * soit épuisée (chaque caractère produit est examiné une fois : la borne fixe aussi la durée d'un refus, environ dix
 * secondes). Ce qui n'est pas répété (le reste du modèle) est déjà borné à la lecture (nœuds, caractères par partie).
 */
export const MAX_RENDERED_CHARS = 50_000_000;
/** Nœuds XML au plus produits par un rendu : le budget d'un fichier entier à la lecture (`MAX_FILE_NODES`). */
export const MAX_RENDERED_NODES = 4_000_000;

export class RenderBudget {
  private chars = 0;
  private nodes = 0;
  constructor(
    readonly maxChars = MAX_RENDERED_CHARS,
    readonly maxNodes = MAX_RENDERED_NODES,
  ) {}
  spend(chars: number, nodes = 0): void {
    this.chars += chars;
    this.nodes += nodes;
    if (this.chars > this.maxChars) {
      throw new PosError(
        'VALIDATION',
        `Rendu impossible : le texte produit dépasserait ${this.maxChars.toLocaleString('fr-FR')} caractères (lignes de liste et valeurs insérées comprises). Réduisez la liste, les valeurs ou le modèle.`,
        { maxChars: this.maxChars },
      );
    }
    if (this.nodes > this.maxNodes) {
      throw new PosError(
        'VALIDATION',
        `Rendu impossible : le document produit compterait plus de ${this.maxNodes.toLocaleString('fr-FR')} nœuds XML (lignes de liste et emplacements remplacés compris). Réduisez la liste ou le nombre d’emplacements.`,
        { maxNodes: this.maxNodes },
      );
    }
  }
}

/**
 * Plan du rendu (mission 3 de L, M2R6-L-5, reste d'EC-49) : avant de construire quoi que ce soit, chaque moteur parcourt
 * la partie comme le rendu (lignes de liste, paragraphes) et dépense dans un budget distinct le texte exact et un
 * minimum des nœuds que le rendu produira. Un document à emplacements répétés en très grand nombre est ainsi refusé
 * avant que le rendu n'ait alloué sa sortie (le refus ne dépend plus du pic de mémoire). Le rendu garde son propre
 * décompte (valeurs réelles, propriétés de run copiées) : le plan ne sous-estime que les nœuds, jamais le texte.
 */
export interface RenderPlanEngine {
  /** Emplacements de liste d'une ligne de tableau ; `null` si l'élément n'est pas une ligne. */
  rowListSlots(e: XmlElement): string[] | null;
  /** Paragraphes remplis par le rendu d'une ligne. */
  rowParagraphs(tr: XmlElement): XmlElement[];
  isParagraph(e: XmlElement): boolean;
  /** Le rendu parcourt aussi les enfants d'un paragraphe (zones de texte imbriquées). */
  intoParagraphs: boolean;
  /** Sous-arbres jamais rendus. */
  skipped(e: XmlElement): boolean;
  /** Emplacements reconnus d'un paragraphe, dans l'ordre. */
  names(p: XmlElement): PlaceholderName[];
  /** Nœuds au moins produits par une valeur insérée (hors propriétés de run copiées). */
  valueNodes: number;
}

function plannedValue(name: PlaceholderName, model: RenderModel, row: { slot: string; list: RenderModel['lists'][string]; cells: Record<string, RenderCell> } | null): number {
  if (name.column) {
    if (row && name.slot === row.slot) {
      const cell = row.cells[name.column];
      return cell?.text != null ? cell.text.length : missingMarker(cell?.label ?? `${row.list.label} — ${name.column}`).length;
    }
    const list = model.lists[name.slot];
    return missingMarker(list ? `${list.label} — ${name.column}` : `${name.slot}.${name.column}`).length;
  }
  const cell = model.scalars[name.slot];
  return cell?.text != null ? cell.text.length : missingMarker(cell?.label ?? name.slot).length;
}

export function planRender(root: XmlElement, model: RenderModel, engine: RenderPlanEngine, budget: RenderBudget): void {
  const paragraph = (p: XmlElement) => {
    for (const n of engine.names(p)) budget.spend(plannedValue(n, model, null), engine.valueNodes);
  };
  const stack: XmlElement[] = [root];
  while (stack.length) {
    const container = stack.pop()!;
    for (const c of container.children) {
      if (c.type !== 'element' || engine.skipped(c)) continue;
      const slots = engine.rowListSlots(c);
      if (slots && slots.length > 0) {
        const slot = slots[0]!;
        const list = model.lists[slot];
        const names = engine.rowParagraphs(c).flatMap((p) => engine.names(p));
        const rowSize = elementTextSize(c);
        const rowNodes = elementNodeCount(c);
        if (!list || list.rows.length === 0) {
          budget.spend(rowSize, rowNodes + names.length * engine.valueNodes);
          continue;
        }
        for (const r of list.rows) {
          let chars = rowSize;
          for (const n of names) chars += plannedValue(n, model, { slot, list, cells: r.cells });
          budget.spend(chars, rowNodes + names.length * engine.valueNodes);
        }
        continue;
      }
      if (engine.isParagraph(c)) {
        paragraph(c);
        if (engine.intoParagraphs) stack.push(c);
      } else stack.push(c);
    }
  }
}

/** Nœuds d'un élément (éléments, attributs, textes), comptés sans récursion comme à la lecture : coût d'un clone. */
export function elementNodeCount(e: XmlElement): number {
  let total = 0;
  const stack: XmlElement[] = [e];
  while (stack.length) {
    const x = stack.pop()!;
    total += 1 + x.attrs.length;
    for (const c of x.children) {
      if (c.type === 'element') stack.push(c);
      else total += 1;
    }
  }
  return total;
}

/**
 * Caractères au plus d'un paragraphe examiné pour ses emplacements (relance 6 de la mission 2, M2R5-L-4) : l'examen
 * découpe le paragraphe caractère par caractère ; un paragraphe plus long (aucun modèle réel n'en approche) est refusé
 * avant ce découpage. Distinct de la troncature des textes lus d'un document ODF (`MAX_PARAGRAPH_CHARS` de `odf.ts`,
 * 1 000 000), qui reste en vigueur en deçà.
 */
export const MAX_EXAMINED_PARAGRAPH_CHARS = 2_000_000;

export function checkParagraphChars(p: XmlElement): void {
  const size = elementTextSize(p);
  if (size > MAX_EXAMINED_PARAGRAPH_CHARS) {
    throw new PosError(
      'VALIDATION',
      `Ce fichier ne peut pas être analysé : un paragraphe compte plus de ${MAX_EXAMINED_PARAGRAPH_CHARS.toLocaleString('fr-FR')} caractères. Découpez-le, puis importez une nouvelle version.`,
      { maxChars: MAX_EXAMINED_PARAGRAPH_CHARS },
    );
  }
}

/**
 * Texte d'un élément (nœuds de texte ; espaces ODF `text:s` développés, bornés à 1 000 comme à la lecture ; une
 * tabulation ou un saut de ligne pour un caractère), mesuré sans récursion : coût d'une ligne clonée.
 */
export function elementTextSize(e: XmlElement): number {
  let total = 0;
  const stack: XmlElement[] = [e];
  while (stack.length) {
    const x = stack.pop()!;
    for (const c of x.children) {
      if (c.type === 'text') total += c.raw.length;
      else if (c.type === 'element') {
        if (c.name === 'text:s') {
          const a = c.attrs.find((y) => y.name === 'text:c');
          total += Math.min(1000, Math.max(1, Number(a?.raw ?? '1') || 1));
        } else stack.push(c);
      }
    }
  }
  return total;
}

export function scalarTag(slot: string): string {
  return `${TAG_PREFIX}${slot}`;
}
export function cellTag(slot: string, rowKey: string, column: string): string {
  return `${TAG_PREFIX}${slot}[${rowKey}].${column}`;
}
export function emptyListTag(slot: string): string {
  return `${TAG_PREFIX}${slot}[]`;
}

export type ParsedTag = { kind: 'scalar'; slot: string } | { kind: 'cell'; slot: string; rowKey: string; column: string } | { kind: 'empty'; slot: string };

const TAG_SCALAR_RE = new RegExp(`^(${SLOT_NAME_PATTERN})$`, 'u');
const TAG_EMPTY_RE = new RegExp(`^(${SLOT_NAME_PATTERN})\\[\\]$`, 'u');
const TAG_CELL_RE = new RegExp(`^(${SLOT_NAME_PATTERN})\\[([^\\]]+)\\]\\.(${SLOT_NAME_PATTERN})$`, 'u');

/** Relit une étiquette `pos:…` ; les noms sont ramenés à la forme NFC avant d'être comparés aux emplacements. */
export function parseTag(tag: string): ParsedTag | null {
  if (!tag.startsWith(TAG_PREFIX)) return null;
  const body = tag.slice(TAG_PREFIX.length);
  let m = TAG_SCALAR_RE.exec(body);
  if (m) return { kind: 'scalar', slot: m[1]!.normalize('NFC') };
  m = TAG_EMPTY_RE.exec(body);
  if (m) return { kind: 'empty', slot: m[1]!.normalize('NFC') };
  m = TAG_CELL_RE.exec(body);
  if (m) return { kind: 'cell', slot: m[1]!.normalize('NFC'), rowKey: m[2]!, column: m[3]!.normalize('NFC') };
  return null;
}

/** Ordre imposé des propriétés de run (schéma WordprocessingML, CT_RPr) : utile pour insérer le surlignage. */
const RPR_ORDER = [
  'w:rStyle', 'w:rFonts', 'w:b', 'w:bCs', 'w:i', 'w:iCs', 'w:caps', 'w:smallCaps', 'w:strike', 'w:dstrike', 'w:outline',
  'w:shadow', 'w:emboss', 'w:imprint', 'w:noProof', 'w:snapToGrid', 'w:vanish', 'w:webHidden', 'w:color', 'w:spacing',
  'w:w', 'w:kern', 'w:position', 'w:sz', 'w:szCs', 'w:highlight', 'w:u', 'w:effect', 'w:bdr', 'w:shd', 'w:fitText',
  'w:vertAlign', 'w:rtl', 'w:cs', 'w:em', 'w:lang', 'w:eastAsianLayout', 'w:specVanish', 'w:oMath', 'w:rPrChange',
];

function highlighted(rPr: XmlElement | undefined): XmlElement {
  const base = rPr ? cloneNode(rPr) : el('w:rPr');
  base.children = base.children.filter((c) => !(c.type === 'element' && c.name === 'w:highlight'));
  const pos = RPR_ORDER.indexOf('w:highlight');
  const idx = base.children.findIndex((c) => c.type === 'element' && RPR_ORDER.indexOf(c.name) > pos);
  const h = el('w:highlight', { 'w:val': 'yellow' });
  if (idx < 0) base.children.push(h);
  else base.children.splice(idx, 0, h);
  return base;
}

export interface RenderReport {
  /** Emplacements remplis par une valeur. */
  filled: string[];
  /** Valeurs absentes : emplacement (et ligne), libellé. */
  missing: { slot: string; rowKey: string | null; column: string | null; label: string }[];
  /** Emplacements du document sans correspondance dans le modèle de rendu (laissés visibles). */
  unbound: string[];
  /** Emplacements `{{…}}` restés tels quels après le rendu (non remplaçables) : signalés, jamais ignorés. */
  leftover: string[];
}

/** Plan du rendu WordprocessingML : un contrôle de contenu compte au moins 13 nœuds (`w:sdt` … `w:t`, texte). */
const WORD_PLAN: RenderPlanEngine = {
  rowListSlots: (e) => (e.name === 'w:tr' ? rowListSlots(e) : null),
  rowParagraphs: (tr) => paragraphsOf(tr),
  isParagraph: (e) => e.name === 'w:p',
  intoParagraphs: true,
  skipped: () => false,
  names: (p) => matchesOf(atomsOf(p)).flatMap((m) => (m.name ? [m.name] : [])),
  valueNodes: 13,
};

export class Renderer {
  private nextId = 0x5f000000;
  readonly report: RenderReport = { filled: [], missing: [], unbound: [], leftover: [] };
  private readonly plan: RenderBudget;

  constructor(
    private readonly model: RenderModel,
    private readonly budget = new RenderBudget(),
  ) {
    this.plan = new RenderBudget(budget.maxChars, budget.maxNodes);
  }

  private sdt(tag: string, cell: RenderCell, rPr: XmlElement | undefined, where: { slot: string; rowKey: string | null; column: string | null }): XmlElement {
    const absent = cell.text === null;
    const text = absent ? missingMarker(cell.label) : cell.text!;
    this.budget.spend(text.length);
    if (absent) this.report.missing.push({ ...where, label: cell.label });
    else if (!this.report.filled.includes(where.slot)) this.report.filled.push(where.slot);
    const props = absent ? highlighted(rPr) : rPr;
    const out = el('w:sdt', {}, [
      el('w:sdtPr', {}, [...(rPr ? [cloneNode(rPr)] : []), el('w:alias', { 'w:val': cell.label.slice(0, 250) }), el('w:tag', { 'w:val': tag }), el('w:id', { 'w:val': String(this.nextId++) })]),
      el('w:sdtContent', {}, [makeRun(props, textChildren(text))]),
    ]);
    this.budget.spend(0, elementNodeCount(out));
    return out;
  }

  private scalarReplacement(m: Match, rPr: XmlElement | undefined): XmlNode[] | null {
    if (!m.name) return null;
    if (m.name.column) {
      // Colonne de liste hors d'une ligne répétée : signalée, jamais inventée.
      const list = this.model.lists[m.name.slot];
      const label = list ? `${list.label} — ${m.name.column}` : `${m.name.slot}.${m.name.column}`;
      return [this.sdt(`${TAG_PREFIX}${m.name.slot}.${m.name.column}`, { text: null, label }, rPr, { slot: m.name.slot, rowKey: null, column: m.name.column })];
    }
    const cell = this.model.scalars[m.name.slot];
    if (!cell) {
      if (!this.report.unbound.includes(m.name.slot)) this.report.unbound.push(m.name.slot);
      return [this.sdt(scalarTag(m.name.slot), { text: null, label: m.name.slot }, rPr, { slot: m.name.slot, rowKey: null, column: null })];
    }
    return [this.sdt(scalarTag(m.name.slot), cell, rPr, { slot: m.name.slot, rowKey: null, column: null })];
  }

  private renderRow(tr: XmlElement, slot: string): XmlElement[] {
    const list = this.model.lists[slot];
    if (!list) {
      if (!this.report.unbound.includes(slot)) this.report.unbound.push(slot);
      const clone = cloneNode(tr);
      for (const p of paragraphsOf(clone)) {
        rewriteParagraph(p, (m, rPr) =>
          m.name?.slot === slot && m.name.column
            ? [this.sdt(cellTag(slot, '?', m.name.column), { text: null, label: `${slot}.${m.name.column}` }, rPr, { slot, rowKey: null, column: m.name.column })]
            : this.scalarReplacement(m, rPr),
        );
      }
      return [clone];
    }
    if (list.rows.length === 0) {
      const clone = cloneNode(tr);
      let first = true;
      for (const p of paragraphsOf(clone)) {
        rewriteParagraph(p, (m, rPr) => {
          if (m.name?.slot === slot && m.name.column) {
            const nodes = first
              ? [el('w:sdt', {}, [el('w:sdtPr', {}, [el('w:alias', { 'w:val': list.label.slice(0, 250) }), el('w:tag', { 'w:val': emptyListTag(slot) }), el('w:id', { 'w:val': String(this.nextId++) })]), el('w:sdtContent', {}, [makeRun(rPr, textChildren(EMPTY_LIST_TEXT))])])]
              : [];
            first = false;
            return nodes;
          }
          return this.scalarReplacement(m, rPr);
        });
      }
      if (!this.report.filled.includes(slot)) this.report.filled.push(slot);
      return [clone];
    }
    const rowSize = elementTextSize(tr);
    const rowNodes = elementNodeCount(tr);
    return list.rows.map((row) => {
      this.budget.spend(rowSize, rowNodes);
      const clone = cloneNode(tr);
      for (const p of paragraphsOf(clone)) {
        rewriteParagraph(p, (m, rPr) => {
          if (m.name?.slot === slot && m.name.column) {
            const cell = row.cells[m.name.column] ?? { text: null, label: `${list.label} — ${m.name.column}` };
            return [this.sdt(cellTag(slot, row.key, m.name.column), cell, rPr, { slot, rowKey: row.key, column: m.name.column })];
          }
          return this.scalarReplacement(m, rPr);
        });
      }
      return clone;
    });
  }

  private renderContainer(container: XmlElement): void {
    const out: XmlNode[] = [];
    for (const c of container.children) {
      if (c.type === 'element' && c.name === 'w:tr') {
        const slots = rowListSlots(c);
        if (slots.length > 0) {
          out.push(...this.renderRow(c, slots[0]!));
          continue;
        }
      }
      if (c.type === 'element' && c.name === 'w:p') {
        rewriteParagraph(c, (m, rPr) => this.scalarReplacement(m, rPr));
        // Paragraphes imbriqués (zones de texte).
        this.renderContainer(c);
      } else if (c.type === 'element') {
        this.renderContainer(c);
      }
      out.push(c);
    }
    container.children = out;
  }

  /** Remplit une partie (modifiée en place). */
  renderPart(doc: XmlDocument): void {
    const root = rootElement(doc);
    if (!PART_ROOTS.has(root.name)) return;
    planRender(root, this.model, WORD_PLAN, this.plan);
    this.renderContainer(root);
    // Contrôle après rendu : un emplacement resté brut (hors valeurs insérées) est signalé au compte rendu.
    for (const p of paragraphsOf(root)) {
      for (const x of placeholdersIn(rawParagraphText(p, true))) if (!this.report.leftover.includes(x)) this.report.leftover.push(x);
    }
  }
}

/* ------------------------------------------------------------------ Relecture */

export interface ReadControl {
  tag: string;
  parsed: ParsedTag;
  /** Texte du contrôle ; `null` si c'est encore le marqueur de valeur absente. */
  text: string | null;
  raw: string;
}

function controlText(content: XmlElement): string {
  const paragraphs = elements(content, 'w:p');
  if (paragraphs.length > 0) return paragraphs.map(paragraphText).join('\n');
  // Contrôle en ligne : runs directs (éventuellement dans des révisions, liens…).
  const lines: string[] = [];
  const collect = (e: XmlElement) => {
    for (const c of elements(e)) {
      if (c.name === 'w:t') lines.push(innerText(c));
      else if (c.name === 'w:tab') lines.push('\t');
      else if (c.name === 'w:br' || c.name === 'w:cr') lines.push('\n');
      else if (c.name === 'w:delText' || c.name === 'w:del') continue;
      else collect(c);
    }
  };
  collect(content);
  return lines.join('');
}

/** Contrôles de contenu balisés `pos:` d'une partie, dans l'ordre du document. */
export function readControls(doc: XmlDocument): ReadControl[] {
  const out: ReadControl[] = [];
  const visit = (e: XmlElement) => {
    for (const c of elements(e)) {
      if (c.name === 'w:sdt') {
        const tagEl = firstElement(firstElement(c, 'w:sdtPr') ?? el('x'), 'w:tag');
        const tag = tagEl ? attr(tagEl, 'w:val') : undefined;
        const parsed = tag ? parseTag(tag) : null;
        const content = firstElement(c, 'w:sdtContent');
        if (tag && parsed && content) {
          const raw = controlText(content);
          out.push({ tag, parsed, raw, text: readValue(raw) });
          continue;
        }
      }
      visit(c);
    }
  };
  visit(rootElement(doc));
  return out;
}

/** Texte brut d'une partie (un paragraphe par ligne, contrôles compris), pour la recherche plein texte. */
export function extractText(doc: XmlDocument): string {
  return paragraphTexts(doc)
    .filter((t) => t.trim() !== '')
    .join('\n');
}

/** Texte de chaque paragraphe d'une partie, contrôles de contenu compris (aperçu, recherche). */
export function paragraphTexts(doc: XmlDocument): string[] {
  const root = rootElement(doc);
  if (!PART_ROOTS.has(root.name)) return [];
  return paragraphsOf(root).map(paragraphTextWithControls);
}

/**
 * Texte des paragraphes des zones de texte (DrawingML ou VML) d'une partie, absent de `paragraphTexts` : aide à la
 * relecture du contenu visible (écart EC-33).
 */
export function textBoxParagraphTexts(doc: XmlDocument): string[] {
  const out: string[] = [];
  const visit = (e: XmlElement) => {
    for (const c of elements(e)) {
      if (c.name === 'w:txbxContent') out.push(...paragraphsOf(c).map(paragraphTextWithControls));
      else visit(c);
    }
  };
  visit(rootElement(doc));
  return out;
}

/** Texte des commentaires de relecture (`word/comments.xml`) : aide à la relecture du contenu visible (EC-33). */
export function commentParagraphTexts(doc: XmlDocument): string[] {
  const root = rootElement(doc);
  if (root.name !== 'w:comments') return [];
  return paragraphsOf(root).map(paragraphTextWithControls);
}

function paragraphTextWithControls(p: XmlElement): string {
  let s = '';
  for (const c of elements(p)) {
    if (c.name === 'w:r') s += paragraphText(el('w:p', {}, [c]));
    else if (c.name === 'w:sdt') {
      const content = firstElement(c, 'w:sdtContent');
      if (content) s += controlText(content);
    } else if (c.name === 'w:hyperlink' || c.name === 'w:ins' || c.name === 'w:smartTag') s += paragraphTextWithControls(c);
  }
  return s;
}

/* ------------------------------------------------------------------ Édition dans Project OS (D-288, tranche Doc-A, ajout) */

/**
 * Lecture en blocs du corps d'un document Word, pour l'éditeur natif : le sous-ensemble écrit par `documentXmlOf` (titre,
 * intertitre, champ « libellé : valeur », paragraphe, tableau à une ligne d'en-tête) avec ses valeurs reliées (`pos:`). Règle
 * « sans perte ou verrouillé » : un bloc n'est modifiable que si sa réécriture par `nativeBlockXml` le rend identique hors du
 * texte saisi ; tout autre contenu (image, style, alignement, liste Word, révision, commentaire, champ calculé, lien, cellule
 * fusionnée, mise en forme partielle…) est un bloc verrouillé, gardé à l'octet, avec son motif. Fonctions pures.
 */
export type NativeParsed =
  | { kind: 'title' | 'heading'; segments: NativeSegment[]; lang?: NativeLang }
  | { kind: 'field'; label: string; segments: NativeSegment[]; lang?: NativeLang }
  /** `runs` : paragraphe libre mis en forme (aucune valeur reliée) ; `null` : texte sans mise en forme. */
  | { kind: 'text'; segments: NativeSegment[]; runs: NativeRun[] | null; lang?: NativeLang }
  /** `langs` (tranche word-langue) : langue du paragraphe de chaque cellule, ligne d'en-tête comprise (rang 0), si l'une en porte. */
  | { kind: 'table'; columns: string[]; rows: NativeSegment[][][]; element: XmlElement; langs?: (NativeLang | undefined)[][] }
  | { kind: 'locked'; reason: string; preview: string };

/** Bloc du corps : sa lecture et ses nœuds (l'élément principal `main`, plus signets et blancs qui l'accompagnent). */
export interface NativeBodyBlock {
  parsed: NativeParsed;
  main: XmlNode;
  nodes: XmlNode[];
}

export interface NativeBody {
  body: XmlElement;
  blocks: NativeBodyBlock[];
  /** Fin du corps gardée telle quelle (propriétés de section). */
  tail: XmlNode[];
}

interface RunInfo {
  text: string;
  b: boolean;
  i: boolean;
  u: boolean;
  sz: string | null;
  hl: boolean;
  /** Langue notée par Word (`w:lang` sérialisé), `null` sans langue (tranche word-langue). */
  lang: string | null;
  /** Clé de comparaison de cette langue (attributs triés, valeurs décodées) : même langue écrite dans un autre ordre = même clé. */
  langKey: string | null;
}

type Refusal = { reason: string };
const refuse = (reason: string): Refusal => ({ reason });
const isRefusal = (x: unknown): x is Refusal => typeof x === 'object' && x !== null && 'reason' in x;

const NATIVE_REASONS: Record<string, string> = {
  'w:ins': 'révisions (suivi des modifications)',
  'w:del': 'révisions (suivi des modifications)',
  'w:moveFrom': 'révisions (suivi des modifications)',
  'w:moveTo': 'révisions (suivi des modifications)',
  'w:delText': 'révisions (suivi des modifications)',
  'w:commentRangeStart': 'commentaire de relecture',
  'w:commentRangeEnd': 'commentaire de relecture',
  'w:commentReference': 'commentaire de relecture',
  'w:hyperlink': 'lien',
  'w:fldSimple': 'champ calculé (sommaire, numéro de page…)',
  'w:fldChar': 'champ calculé (sommaire, numéro de page…)',
  'w:instrText': 'champ calculé (sommaire, numéro de page…)',
  'w:drawing': 'image ou objet',
  'w:pict': 'image ou objet',
  'w:object': 'image ou objet',
  'w:footnoteReference': 'note de bas de page',
  'w:endnoteReference': 'note de fin',
  'w:smartTag': 'balisage particulier',
  'w:customXml': 'balisage particulier',
  'w:sym': 'symbole',
  // Relecture R2 : un signet peut être la cible d'un renvoi, une zone de permission protège un passage ; la réécriture d'un bloc
  // les perdrait. Gardés à l'octet dans un bloc verrouillé (ils ne sont transparents qu'entre les blocs du corps).
  'w:bookmarkStart': 'signet (cible possible d’un renvoi)',
  'w:bookmarkEnd': 'signet (cible possible d’un renvoi)',
  'w:permStart': 'zone de permission',
  'w:permEnd': 'zone de permission',
};
// Relance 2 de Doc-I : propriété propre seulement (un élément nommé `constructor` ou `__proto__` n'atteint jamais le prototype).
const reasonOf = (name: string) => (Object.hasOwn(NATIVE_REASONS, name) ? NATIVE_REASONS[name]! : `contenu non pris en charge (${name})`);
const offValue = (e: XmlElement) => ['0', 'false', 'off'].includes(attr(e, 'w:val') ?? '');
/**
 * Propriétés de caractère que l'écrivain natif sait réécrire (`nativeSegmentsXml`, `nativeBlockXml`) : toute autre (vérification,
 * variantes « complexes », police, couleur…) serait perdue par la réécriture : le paragraphe est verrouillé. La langue (`w:lang`,
 * tranche word-langue, constat de Doc-F) est réécrite telle quelle quand elle est la même sur tout le texte du paragraphe.
 */
const RUN_PROPS_ALLOWED = new Set(['w:b', 'w:i', 'w:u', 'w:sz', 'w:highlight', 'w:lang']);
/** Langue d'une liste de propriétés (`w:lang` sérialisé), `null` sans langue ; une seule, sans contenu, sinon `undefined` (refus). */
function langOf(rPr: XmlElement | undefined): string | null | undefined {
  const langs = rPr ? elements(rPr, 'w:lang') : [];
  if (langs.length === 0) return null;
  if (langs.length > 1 || langs[0]!.children.length > 0) return undefined;
  return serializeNode(langs[0]!);
}
/** Clé de comparaison d'une langue lue par `langOf` (attributs triés, valeurs décodées), `null` sans langue. */
function langKeyOf(rPr: XmlElement | undefined): string | null {
  const l = rPr ? firstElement(rPr, 'w:lang') : undefined;
  return l ? l.attrs.map((a) => `${a.name}=${decodeXml(a.raw)}`).sort().join('\u0000') : null;
}
const MIXED_LANGUAGES = 'plusieurs langues dans le paragraphe';
/** Nœuds qu'une réécriture peut laisser sans rien perdre (marques de vérification, cache de saut de page) ; tout autre nœud est lu ou verrouille. */
const NATIVE_DROPPABLE = new Set(['w:proofErr', 'w:lastRenderedPageBreak']);
/** Motif du verrouillage d'une propriété de caractère non réécrite, ou `null`. */
const runPropsRefusal = (rPr: XmlElement): Refusal | null =>
  elements(rPr).some((p) => !RUN_PROPS_ALLOWED.has(p.name))
    ? refuse('mise en forme de caractères (police, couleur, style…)')
    : langOf(rPr) === undefined
      ? refuse('langue notée de façon particulière')
      : null;

function readRun(r: XmlElement): RunInfo | Refusal {
  const info: RunInfo = { text: '', b: false, i: false, u: false, sz: null, hl: false, lang: null, langKey: null };
  for (const c of r.children) {
    if (c.type !== 'element') continue;
    if (c.name === 'w:rPr') {
      const refused = runPropsRefusal(c);
      if (refused) return refused;
      info.lang = langOf(c) ?? null;
      info.langKey = langKeyOf(c);
      for (const p of elements(c)) {
        if (p.name === 'w:b') info.b = !offValue(p);
        else if (p.name === 'w:i') info.i = !offValue(p);
        else if (p.name === 'w:u') {
          const v = attr(p, 'w:val') ?? 'single';
          if (v !== 'single' && v !== 'none') return refuse('soulignement particulier');
          info.u = v === 'single';
        } else if (p.name === 'w:sz') info.sz = attr(p, 'w:val') ?? null;
        else if (p.name === 'w:highlight') {
          const v = attr(p, 'w:val') ?? 'none';
          if (v !== 'yellow' && v !== 'none') return refuse('surlignage');
          info.hl = v === 'yellow';
        }
      }
    } else if (c.name === 'w:t') info.text += innerText(c);
    else if (c.name === 'w:tab') info.text += '\t';
    else if (c.name === 'w:br') {
      const type = attr(c, 'w:type');
      if (type && type !== 'textWrapping') return refuse('saut de page ou de colonne');
      info.text += '\n';
    } else if (c.name === 'w:cr') info.text += '\n';
    else if (NATIVE_DROPPABLE.has(c.name)) continue;
    else return refuse(reasonOf(c.name));
  }
  return info;
}

interface ReadPart {
  info: RunInfo;
  /** Rang du morceau : -1 pour un texte fixe. */
  control: number;
}

function sameAttrs(e: XmlElement | undefined, want: Record<string, string>): boolean {
  const have = e ? e.attrs.filter((a) => !a.name.startsWith('xmlns')) : [];
  const keys = Object.keys(want);
  return have.length === keys.length && keys.every((k) => have.some((a) => a.name === `w:${k}` && decodeXml(a.raw) === want[k]));
}

/** Lecture d'un paragraphe : genre, morceaux, passages ; ou motif du verrouillage. */
function readNativeParagraph(p: XmlElement): Exclude<NativeParsed, { kind: 'table' | 'locked' }> | Refusal {
  let spacing: XmlElement | undefined;
  let markLang: string | null = null;
  const parts: ReadPart[] = [];
  /**
   * Langue de chaque run qui porte du texte (runs des contrôles compris). Un run vide n'en compte pas : la réécriture ne le garde pas
   * et sa langue ne s'applique à aucun caractère (relecture de la coordination).
   */
  const runLangs: RunInfo[] = [];
  const controls: { tag: string; alias: string | null; id: string | null; lang: string | null }[] = [];
  for (const c of p.children) {
    if (c.type !== 'element') continue;
    if (c.name === 'w:pPr') {
      for (const x of elements(c)) {
        if (x.name === 'w:spacing') spacing = x;
        // Propriétés de la marque de paragraphe : l'écrivain n'en écrit aucune, sauf la langue (word-langue) ; une liste vide se perd
        // sans rien perdre.
        else if (x.name === 'w:rPr') {
          const lang = langOf(x);
          if (lang === undefined || elements(x).length > (lang === null ? 0 : 1)) return refuse('mise en forme de la marque de paragraphe');
          markLang = lang;
        } else return refuse('mise en forme de paragraphe (style, alignement, retrait, liste…)');
      }
    } else if (c.name === 'w:r') {
      const info = readRun(c);
      if (isRefusal(info)) return info;
      parts.push({ info, control: -1 });
      if (info.text !== '') runLangs.push(info);
    } else if (c.name === 'w:sdt') {
      const pr = firstElement(c, 'w:sdtPr');
      const tagEl = pr ? firstElement(pr, 'w:tag') : undefined;
      const tag = tagEl ? decodeXml(attr(tagEl, 'w:val') ?? '') : '';
      if (!pr || !parseTag(tag)) return refuse('contrôle de contenu');
      if (elements(pr).some((x) => !['w:rPr', 'w:alias', 'w:tag', 'w:id'].includes(x.name))) return refuse('contrôle de contenu particulier');
      const prRun = firstElement(pr, 'w:rPr');
      const prRefused = prRun ? runPropsRefusal(prRun) : null;
      if (prRefused) return prRefused;
      const aliasEl = firstElement(pr, 'w:alias');
      const idEl = firstElement(pr, 'w:id');
      // Identifiant du contrôle (posé par la génération) : recopié à la réécriture.
      controls.push({ tag, alias: aliasEl ? decodeXml(attr(aliasEl, 'w:val') ?? '') : null, id: idEl ? decodeXml(attr(idEl, 'w:val') ?? '') : null, lang: langOf(prRun) ?? null });
      const content = firstElement(c, 'w:sdtContent');
      for (const r of content ? content.children : []) {
        if (r.type !== 'element' || NATIVE_DROPPABLE.has(r.name)) continue;
        if (r.name !== 'w:r') return refuse(reasonOf(r.name));
        const info = readRun(r);
        if (isRefusal(info)) return info;
        parts.push({ info, control: controls.length - 1 });
        if (info.text !== '') runLangs.push(info);
      }
      // Contrôle vide : il reste un morceau (texte vide).
      if (!parts.some((x) => x.control === controls.length - 1)) parts.push({ info: { text: '', b: false, i: false, u: false, sz: null, hl: false, lang: null, langKey: null }, control: controls.length - 1 });
    } else if (NATIVE_DROPPABLE.has(c.name)) continue;
    else return refuse(reasonOf(c.name));
  }
  // Tranche word-langue : une seule langue (ou aucune) pour tous les runs du texte, ceux des contrôles compris ; la réécriture la
  // recopie sur chaque run. Plusieurs langues : la réécriture ne saurait pas où va chacune, le paragraphe reste verrouillé. La langue
  // des propriétés d'un contrôle est gardée à part (`controlLang`). Paragraphe sans texte : le texte saisi prend la langue de la marque,
  // comme dans Word (une ligne vide écrite en anglais reste en anglais). Deux langues égales à l'ordre des attributs près n'en font
  // qu'une ; la première lue est réécrite.
  const textLangs = new Set(runLangs.map((r) => r.langKey));
  if (textLangs.size > 1) return refuse(MIXED_LANGUAGES);
  const textLang = runLangs.length > 0 ? runLangs[0]!.lang : markLang;
  const lang: { lang?: NativeLang } = textLang !== null || markLang !== null ? { lang: { text: textLang, mark: markLang } } : {};
  const visible = parts.filter((x) => x.info.text !== '');
  const linked = parts.some((x) => x.control >= 0);
  const segmentsOf = (from: ReadPart[]): NativeSegment[] => {
    const out: NativeSegment[] = [];
    let last = -2;
    for (const x of from) {
      const prev = out[out.length - 1];
      if (prev && x.control === last && (x.control >= 0 || prev.tag === null)) prev.text += x.info.text;
      else if (x.control >= 0) out.push({ text: x.info.text, tag: controls[x.control]!.tag, alias: controls[x.control]!.alias, marker: false, ...(controls[x.control]!.id !== null ? { id: controls[x.control]!.id! } : {}), ...(controls[x.control]!.lang !== null ? { controlLang: controls[x.control]!.lang! } : {}) });
      else if (x.info.text) out.push({ text: x.info.text, tag: null, alias: null, marker: false });
      last = x.control;
    }
    for (const s of out) if (s.tag !== null) Object.assign(s, rereadValue(s.text));
    return out;
  };
  // Surlignage : seulement le marqueur d'une valeur absente, dans son contrôle.
  const markers = controlsWithMarker(visible.map((x) => ({ control: x.control, text: x.info.text })));
  if (visible.some((x) => x.info.hl && !markers.has(x.control))) return refuse('surlignage');
  const all = (pred: (r: RunInfo) => boolean) => visible.every((x) => pred(x.info));
  const spacingIs = (want: Record<string, string> | null) => (want === null ? spacing === undefined : spacing !== undefined && sameAttrs(spacing, want));
  if (visible.length > 0 && all((r) => r.b && !r.i && !r.u && r.sz === '32')) {
    return spacingIs(NATIVE_SPACING.title) ? { kind: 'title', segments: segmentsOf(parts), ...lang } : refuse('espacement de paragraphe particulier');
  }
  if (visible.length > 0 && all((r) => r.b && !r.i && !r.u && r.sz === '26')) {
    return spacingIs(NATIVE_SPACING.heading) ? { kind: 'heading', segments: segmentsOf(parts), ...lang } : refuse('espacement de paragraphe particulier');
  }
  if (visible.length === 0) {
    if (spacingIs(NATIVE_SPACING.title)) return { kind: 'title', segments: segmentsOf(parts), ...lang };
    if (spacingIs(NATIVE_SPACING.heading)) return { kind: 'heading', segments: segmentsOf(parts), ...lang };
  }
  if (!spacingIs(null)) return refuse('espacement de paragraphe particulier');
  if (!all((r) => r.sz === null)) return refuse('taille de caractères particulière');
  const plain = (r: RunInfo) => !r.b && !r.i && !r.u;
  // Champ : libellé en gras terminé par « : », puis la valeur sans mise en forme.
  let k = 0;
  while (k < visible.length && visible[k]!.control < 0 && visible[k]!.info.b && !visible[k]!.info.i && !visible[k]!.info.u) k++;
  const label = visible.slice(0, k).map((x) => x.info.text).join('');
  if (k > 0 && label.endsWith(' : ') && visible.slice(k).every((x) => plain(x.info))) {
    const rest = parts.slice(parts.indexOf(visible[k - 1]!) + 1);
    return { kind: 'field', label: label.slice(0, -3), segments: segmentsOf(rest), ...lang };
  }
  if (linked) return all(plain) ? { kind: 'text', segments: segmentsOf(parts), runs: null, ...lang } : refuse('mise en forme d’une valeur reliée');
  if (all(plain)) return { kind: 'text', segments: segmentsOf(parts), runs: null, ...lang };
  const runs: NativeRun[] = [];
  for (const x of visible) {
    const formats = [x.info.b, x.info.i, x.info.u].filter(Boolean).length;
    if (formats > 1) return refuse('mise en forme combinée (gras et italique…)');
    const kind: NativeRun['kind'] = x.info.b ? 'strong' : x.info.i ? 'em' : x.info.u ? 'u' : 'text';
    const prev = runs[runs.length - 1];
    if (prev && prev.kind === kind) prev.text += x.info.text;
    else runs.push({ kind, text: x.info.text });
  }
  return { kind: 'text', segments: segmentsOf(parts), runs, ...lang };
}

const MERGED_CELL = new Set(['w:gridSpan', 'w:vMerge', 'w:hMerge']);

function readNativeTable(tbl: XmlElement): Extract<NativeParsed, { kind: 'table' }> | Refusal {
  const rows: XmlElement[] = [];
  for (const c of tbl.children) {
    if (c.type !== 'element' || c.name === 'w:tblPr' || c.name === 'w:tblGrid' || NATIVE_DROPPABLE.has(c.name)) continue;
    if (c.name !== 'w:tr') return refuse(c.name === 'w:sdt' ? 'contrôle de contenu' : reasonOf(c.name));
    rows.push(c);
  }
  if (rows.length === 0) return refuse('tableau vide');
  const cellsOf = (tr: XmlElement): XmlElement[][] | Refusal => {
    const out: XmlElement[][] = [];
    for (const c of tr.children) {
      if (c.type !== 'element' || c.name === 'w:trPr' || NATIVE_DROPPABLE.has(c.name)) continue;
      if (c.name !== 'w:tc') return refuse(c.name === 'w:tblPrEx' ? 'mise en forme de tableau particulière' : reasonOf(c.name));
      const tcPr = firstElement(c, 'w:tcPr');
      if (tcPr && elements(tcPr).some((x) => MERGED_CELL.has(x.name))) return refuse('cellules fusionnées');
      const paragraphs: XmlElement[] = [];
      for (const x of c.children) {
        if (x.type !== 'element' || x.name === 'w:tcPr' || NATIVE_DROPPABLE.has(x.name)) continue;
        if (x.name === 'w:tbl') return refuse('tableau imbriqué');
        if (x.name !== 'w:p') return refuse(reasonOf(x.name));
        paragraphs.push(x);
      }
      if (paragraphs.length !== 1) return refuse('cellule de plusieurs paragraphes');
      out.push(paragraphs);
    }
    return out;
  };
  const columns: string[] = [];
  const data: NativeSegment[][][] = [];
  const langs: (NativeLang | undefined)[][] = [];
  let width = -1;
  for (const [n, tr] of rows.entries()) {
    const cells = cellsOf(tr);
    if (isRefusal(cells)) return cells;
    if (width >= 0 && cells.length !== width) return refuse('lignes de longueurs différentes');
    width = cells.length;
    const row: NativeSegment[][] = [];
    const rowLangs: (NativeLang | undefined)[] = [];
    langs.push(rowLangs);
    for (const [cp] of cells) {
      const read = readNativeParagraph(cp!);
      if (isRefusal(read)) return read;
      rowLangs.push(read.lang);
      if (n === 0) {
        // En-tête : texte en gras, sans valeur reliée.
        if (read.kind !== 'text' || read.segments.some((s) => s.tag !== null) || (read.runs !== null && read.runs.some((r) => r.kind !== 'strong'))) return refuse('ligne d’en-tête particulière');
        if (read.runs === null && read.segments.some((s) => s.text !== '')) return refuse('ligne d’en-tête particulière');
        columns.push(read.segments.map((s) => s.text).join(''));
      } else {
        if (read.kind !== 'text' || read.runs !== null) return refuse('mise en forme d’une cellule');
        row.push(read.segments);
      }
    }
    if (n > 0) data.push(row);
  }
  if (width === 0) return refuse('tableau vide');
  return { kind: 'table', columns, rows: data, element: tbl, ...(langs.some((r) => r.some((l) => l !== undefined)) ? { langs } : {}) };
}

/** Texte montré pour un bloc verrouillé (borné). */
function lockedPreview(e: XmlElement): string {
  const texts: string[] = [];
  let image = false;
  walk(e, (x) => {
    if (x.name === 'w:t') texts.push(innerText(x));
    if (x.name === 'w:delText') return false;
    if (x.name === 'w:drawing' || x.name === 'w:pict' || x.name === 'w:object') image = true;
    return undefined;
  });
  const t = texts.join('').replace(/\s+/g, ' ').trim();
  const shown = t.length > 300 ? `${t.slice(0, 300)}…` : t;
  return shown || (image ? '[image]' : '');
}

/** Lecture du corps de la partie principale. Refus `VALIDATION` si la partie n'est pas un document Word. */
export function readNativeBody(doc: XmlDocument): NativeBody {
  const root = rootElement(doc);
  const body = root.name === 'w:document' ? firstElement(root, 'w:body') : undefined;
  if (!body) throw new PosError('VALIDATION', 'Ce fichier n’a pas le corps d’un document Word.');
  const blocks: NativeBodyBlock[] = [];
  let pending: XmlNode[] = [];
  const tailStart = body.children.findIndex((c) => c.type === 'element' && c.name === 'w:sectPr');
  const content = tailStart < 0 ? body.children : body.children.slice(0, tailStart);
  for (const c of content) {
    if (c.type !== 'element' || TRANSPARENT.has(c.name)) {
      const last = blocks[blocks.length - 1];
      if (last) last.nodes.push(c);
      else pending.push(c);
      continue;
    }
    let parsed: NativeParsed;
    // D-288 (Doc-I) : un bloc qui porte une révision suivie (même dans les propriétés d'une ligne ou d'une cellule) est verrouillé et
    // le dit ; elle n'est jamais acceptée ni rejetée par une réécriture.
    if (hasRevision(c)) parsed = { kind: 'locked', reason: NATIVE_REASONS['w:ins']!, preview: lockedPreview(c) };
    else if (c.name === 'w:p') {
      const r = readNativeParagraph(c);
      parsed = isRefusal(r) ? { kind: 'locked', reason: r.reason, preview: lockedPreview(c) } : r;
    } else if (c.name === 'w:tbl') {
      const r = readNativeTable(c);
      parsed = isRefusal(r) ? { kind: 'locked', reason: `Tableau : ${r.reason}`, preview: lockedPreview(c) } : r;
    } else {
      parsed = { kind: 'locked', reason: c.name === 'w:sdt' ? 'contrôle de contenu' : reasonOf(c.name), preview: lockedPreview(c) };
    }
    blocks.push({ parsed, main: c, nodes: [...pending, c] });
    pending = [];
  }
  const tail = tailStart < 0 ? pending : [...pending, ...body.children.slice(tailStart)];
  return { body, blocks, tail };
}

/** Clé d'écart d'une valeur reliée (même règle que `documents.divergences`). */
export function nativeLinkKey(tag: string): string {
  const p = parseTag(tag);
  if (!p) return tag;
  return p.kind === 'scalar' ? p.slot : p.kind === 'cell' ? valueKey(p.slot, p.rowKey, p.column) : `${p.slot}[]`;
}

const segText = (segments: readonly NativeSegment[]) => segments.map((s) => s.text).join('');
const linksOf = (segments: readonly NativeSegment[]): NativeLink[] => segments.filter((s) => s.tag !== null).map((s) => ({ key: nativeLinkKey(s.tag!), text: s.text, missing: s.marker }));

/** Blocs rendus par `documents.readNative`. */
export function nativeApiBlocks(body: NativeBody): NativeBlock[] {
  return body.blocks.map(({ parsed: b }): NativeBlock => {
    switch (b.kind) {
      case 'title':
      case 'heading':
        return { kind: b.kind, text: segText(b.segments), links: linksOf(b.segments) };
      case 'field':
        return { kind: 'field', label: b.label, text: segText(b.segments), links: linksOf(b.segments) };
      case 'text':
        return { kind: 'text', text: segText(b.segments), links: linksOf(b.segments), spans: b.runs ?? (segText(b.segments) ? [{ kind: 'text', text: segText(b.segments) }] : []) };
      case 'table':
        return { kind: 'table', columns: b.columns, rows: b.rows.map((r) => ({ cells: r.map(segText), links: r.map(linksOf) })) };
      case 'locked':
        return { kind: 'locked', reason: b.reason, preview: b.preview };
    }
  });
}

/**
 * Morceaux d'un bloc modifié, recalés sur ceux de la version de départ : une valeur reliée garde son lien (contrôle `pos:`) tant que
 * le texte fixe qui l'entoure est retrouvé inchangé, dans l'ordre ; sinon le bloc devient un texte fixe (le lien est retiré, jamais
 * deviné). Un marqueur de valeur absente reste marqueur s'il n'a pas été remplacé.
 */
export function alignSegments(previous: readonly NativeSegment[], text: string): NativeSegment[] {
  const literal = (raw: string, t = withoutSignature(raw)): NativeSegment[] => (t ? [{ text: t, tag: null, alias: null, marker: false }] : []);
  if (previous.map((s) => s.text).join('') === text) return previous.map((s) => ({ ...s }));
  if (!previous.some((s) => s.tag !== null)) return literal(text);
  const linked = (s: NativeSegment, t: string): NativeSegment => ({ ...s, ...rereadValue(t) });
  const out: NativeSegment[] = [];
  let pos = 0;
  let pending: NativeSegment[] = [];
  const flush = (end: number): boolean => {
    const gap = text.slice(pos, end);
    if (pending.length === 0) return gap === '';
    if (pending.length === 1) out.push(linked(pending[0]!, gap));
    else if (gap === pending.map((s) => s.text).join('')) out.push(...pending.map((s) => ({ ...s })));
    else return false;
    pending = [];
    return true;
  };
  for (let i = 0; i < previous.length; i++) {
    const s = previous[i]!;
    if (s.tag !== null) {
      pending.push(s);
      continue;
    }
    if (!s.text) continue;
    const at = pending.length === 0 ? (text.startsWith(s.text, pos) ? pos : -1) : i === previous.length - 1 ? (text.endsWith(s.text) && text.length - s.text.length >= pos ? text.length - s.text.length : -1) : text.indexOf(s.text, pos);
    if (at < 0 || !flush(at)) return literal(text);
    out.push({ ...s });
    pos = at + s.text.length;
  }
  if (!flush(text.length)) return literal(text);
  return out;
}

const raw = (xml: string): XmlNode => ({ type: 'raw', raw: xml });

/** Tableau modifié : propriétés et grille gardées ; chaque ligne reprise garde ses propriétés, une ligne nouvelle copie la forme de la dernière. */
function rewriteNativeTable(table: XmlElement, columns: string[], rows: { source: number | null; cells: NativeSegment[][] }[], langs: readonly (NativeLang | undefined)[][] = []): XmlElement {
  const out = cloneNode(table);
  const trs = out.children.filter((c): c is XmlElement => c.type === 'element' && c.name === 'w:tr');
  const header = trs[0]!;
  const model = trs[trs.length - 1]!;
  // Tranche word-langue : chaque cellule garde la langue de la cellule d'origine (une ligne nouvelle, celle de la ligne copiée).
  const fill = (tr: XmlElement, cells: NativeSegment[][], isHeader: boolean): XmlElement => {
    const row = cloneNode(tr);
    const rowLangs = langs[trs.indexOf(tr)] ?? [];
    let i = 0;
    for (const tc of row.children) {
      if (tc.type !== 'element' || tc.name !== 'w:tc') continue;
      const tcPr = firstElement(tc, 'w:tcPr');
      tc.children = [...(tcPr ? [tcPr] : []), raw(nativeCellParagraphXml(cells[i] ?? [], isHeader, rowLangs[i]))];
      i++;
    }
    return row;
  };
  const literal = (t: string): NativeSegment[] => (t ? [{ text: t, tag: null, alias: null, marker: false }] : []);
  const newRows = [fill(header, columns.map(literal), true), ...rows.map((r) => fill(r.source === null ? model : trs[r.source + 1]!, r.cells, false))];
  const firstRow = out.children.indexOf(header);
  out.children = [...out.children.slice(0, firstRow).filter((c) => !(c.type === 'element' && c.name === 'w:tr')), ...newRows];
  return out;
}

/** Refus d'une demande d'enregistrement mal formée (rien n'est écrit). */
const badEdit = (message: string) => new PosError('VALIDATION', `${message} Rien n’a été enregistré : rouvrez le document dans l’éditeur.`);

/**
 * Nouveau corps à partir des blocs envoyés par l'écran et du corps de la version de départ. Un bloc `keep` reprend les nœuds de
 * départ à l'octet ; un bloc modifié est réécrit (ses valeurs reliées recalées par `alignSegments`) ; un bloc nouveau est écrit
 * sans valeur reliée. Chaque bloc verrouillé doit être gardé une fois ; un rang n'est repris qu'une fois.
 */
export function applyNativeEdits(base: NativeBody, edits: readonly NativeEditBlock[]): XmlNode[] {
  const used = new Set<number>();
  const take = (from: number): NativeBodyBlock => {
    const b = base.blocks[from];
    if (!b) throw badEdit('Un bloc renvoie à un passage absent de la version de départ.');
    if (used.has(from)) throw badEdit('Un même passage de la version de départ est repris deux fois.');
    used.add(from);
    return b;
  };
  const replaceMain = (b: NativeBodyBlock, nodes: XmlNode[]) => b.nodes.flatMap((n) => (n === b.main ? nodes : [n]));
  // Tranche word-langue : un paragraphe repris garde sa langue (texte et marque) ; un paragraphe nouveau n'en porte aucune.
  const langFrom = (b: NativeBodyBlock | null): { lang?: NativeLang } => (b && b.parsed.kind !== 'table' && b.parsed.kind !== 'locked' && b.parsed.lang ? { lang: b.parsed.lang } : {});
  const segmentsFrom = (b: NativeBodyBlock): NativeSegment[] => {
    if (b.parsed.kind === 'table') throw badEdit('Un tableau ne devient pas un paragraphe.');
    if (b.parsed.kind === 'locked') throw badEdit('Un passage verrouillé ne se modifie pas dans Project OS.');
    return b.parsed.segments;
  };
  const out: XmlNode[] = [];
  for (const e of edits) {
    if (e.kind === 'keep') {
      out.push(...take(e.from).nodes);
      continue;
    }
    const from = e.from === undefined ? null : take(e.from);
    const emit = (xml: string) => out.push(...(from ? replaceMain(from, [raw(xml)]) : [raw(xml)]));
    switch (e.kind) {
      case 'title':
      case 'heading':
        emit(nativeBlockXml({ kind: e.kind, segments: alignSegments(from ? segmentsFrom(from) : [], e.text), ...langFrom(from) }));
        break;
      case 'field':
        emit(nativeBlockXml({ kind: 'field', label: e.label, segments: alignSegments(from ? segmentsFrom(from) : [], e.text), ...langFrom(from) }));
        break;
      case 'text': {
        const previous = from ? segmentsFrom(from) : [];
        if (e.marks) {
          if (previous.some((s) => s.tag !== null)) throw badEdit('Un paragraphe qui porte une valeur reliée se modifie en texte simple.');
          emit(nativeBlocksFromMarks(e.text).map((b) => nativeBlockXml({ ...b, ...langFrom(from) })).join(''));
        } else emit(nativeBlockXml({ kind: 'text', segments: alignSegments(previous, e.text), ...langFrom(from) }));
        break;
      }
      case 'table': {
        if (e.rows.some((r) => r.cells.length !== e.columns.length)) throw badEdit('Une ligne du tableau n’a pas le nombre de colonnes de son en-tête.');
        if (!from) {
          emit(nativeBlockXml({ kind: 'table', columns: e.columns, rows: e.rows.map((r) => r.cells.map((c) => alignSegments([], c))) }));
          break;
        }
        if (from.parsed.kind !== 'table') throw badEdit('Seul un tableau devient un tableau.');
        const t = from.parsed;
        if (e.columns.length !== t.columns.length) throw badEdit('Le nombre de colonnes d’un tableau ne change pas dans Project OS.');
        const rowsUsed = new Set<number>();
        const rows = e.rows.map((r) => {
          if (r.from === undefined) return { source: null, cells: r.cells.map((c) => alignSegments([], c)) };
          if (!t.rows[r.from] || rowsUsed.has(r.from)) throw badEdit('Une ligne du tableau renvoie à une ligne absente ou déjà reprise.');
          rowsUsed.add(r.from);
          const prev = t.rows[r.from]!;
          return { source: r.from, cells: r.cells.map((c, i) => alignSegments(prev[i] ?? [], c)) };
        });
        out.push(...replaceMain(from, [rewriteNativeTable(t.element, e.columns, rows, t.langs)]));
        break;
      }
    }
  }
  base.blocks.forEach((b, i) => {
    if (b.parsed.kind === 'locked' && !used.has(i)) throw badEdit('Un passage verrouillé (hors de ce que Project OS modifie) doit être gardé.');
  });
  // Un corps compte au moins un paragraphe (exigence de Word).
  if (!out.some((n) => n.type === 'raw' || (n.type === 'element' && (n.name === 'w:p' || n.name === 'w:tbl')))) out.push(raw('<w:p></w:p>'));
  return out;
}

/** Partie principale réécrite : racine, déclarations et propriétés de section gardées ; corps remplacé. */
export function nativeDocumentXml(doc: XmlDocument, base: NativeBody, content: XmlNode[]): string {
  base.body.children = [...content, ...base.tail];
  return serializeXml(doc);
}

/* ------------------------------------------------------------------ Annotations, en-têtes et pieds (D-288, tranche Doc-I, ajout) */

/** Éléments de révision suivie (WordprocessingML) et leur sorte ; tout autre `…Change` est une mise en forme modifiée. */
const REVISION_KINDS: Record<string, NativeRevision['kind']> = {
  'w:ins': 'insertion',
  'w:del': 'deletion',
  'w:moveFrom': 'moveFrom',
  'w:moveTo': 'moveTo',
  'w:cellIns': 'insertion',
  'w:cellDel': 'deletion',
  'w:cellMerge': 'format',
  'w:numberingChange': 'format',
};
const revisionKind = (name: string): NativeRevision['kind'] | undefined => (Object.hasOwn(REVISION_KINDS, name) ? REVISION_KINDS[name] : /^w:[A-Za-z]+Change$/.test(name) ? 'format' : undefined);

/** Vrai si l'élément porte une révision suivie, à n'importe quelle profondeur. */
function hasRevision(e: XmlElement): boolean {
  let found = false;
  walk(e, (x) => {
    if (found) return false;
    if (revisionKind(x.name)) found = true;
    return found ? false : undefined;
  });
  return found;
}

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max)}…` : s);
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/**
 * Décode au plus `want` caractères d'un texte brut, en n'en examinant que les `look` premiers caractères bruts (comptés par l'appelant).
 * Une entité coupée en fin de préfixe est retirée, jamais décodée à moitié ; une entité plus longue que le préfixe (zéros en tête) rend
 * donc `''` : l'appelant a déjà compté les caractères examinés, rien n'est relu sans compte.
 */
function decodePrefix(raw: string, want: number, look: number): string {
  if (want <= 0 || look <= 0) return '';
  let head = raw.length > look ? raw.slice(0, look) : raw;
  const amp = head.lastIndexOf('&');
  if (head !== raw && amp > head.lastIndexOf(';')) head = head.slice(0, amp);
  const text = decodeXml(head);
  return text.length > want ? text.slice(0, want) : text;
}

/**
 * Relance 4 (R1) : texte d'un `w:t` (ou `w:delText`) décodé sur au plus `want` caractères, par la même règle que `plainText` : enfants et
 * caractères bruts examinés comptés (`want × 10` chacun). `cut` : il reste du texte non lu (l'appelant le dit par « … ») ; `work` :
 * travail fait (enfants et caractères bruts examinés). Sortie identique à `innerText` quand le texte tient dans `want`.
 */
export function boundedElementText(t: XmlElement, want: number): { text: string; cut: boolean; work: number } {
  let s = '';
  let nodes = want * 10;
  let raw = want * 10;
  let work = 0;
  let cut = false;
  for (const n of t.children) {
    if (s.length >= want || nodes <= 0 || raw <= 0) {
      cut = true;
      break;
    }
    nodes--;
    work++;
    if (n.type === 'text') {
      const look = Math.min(n.raw.length, (want - s.length) * 10, raw);
      raw -= look;
      work += look;
      if (look < n.raw.length) cut = true;
      s += decodePrefix(n.raw, want - s.length, look);
    } else if (n.type === 'raw' && n.raw.startsWith('<![CDATA[')) {
      const body = n.raw.slice(9, -3);
      const look = Math.min(body.length, want - s.length, raw);
      raw -= look;
      work += look;
      if (look < body.length) cut = true;
      s += body.slice(0, look);
    }
  }
  if (s.length > want) {
    s = s.slice(0, want);
    cut = true;
  }
  return { text: s, cut, work };
}

/**
 * Texte d'un élément : `w:t` (et `w:delText` si demandé), tabulations en espace, paragraphes séparés par une espace. Bornes (relances 1,
 * 2 et 3) : chaque nœud parcouru, enfants d'un `w:t` compris, compte dans un budget de `max × 10` nœuds ; chaque caractère brut examiné
 * compte dans un budget de `max × 10` caractères ; arrêt dès `max` caractères lus ou l'un des budgets épuisé. Coût borné par appel,
 * quelle que soit la taille de l'élément ; l'appelant mémorise le résultat par cible (`readDocxReview`).
 */
function plainText(e: XmlElement, deleted: boolean, max: number = NATIVE_REVIEW_LIMITS.text + 1, stats?: { work: number }): string {
  let s = '';
  // Relance 4 (R3) : travail fait (nœuds parcourus, caractères bruts examinés), compté pour l'essai seulement.
  const count = (n: number) => {
    if (stats) stats.work += n;
  };
  let budget = max * 10;
  let raw = max * 10;
  const spent = () => s.length >= max || budget < 0 || raw <= 0;
  const take = (t: XmlElement) => {
    for (const n of t.children) {
      if (s.length >= max || --budget < 0 || raw <= 0) return;
      count(1);
      if (n.type === 'text') {
        const look = Math.min(n.raw.length, (max - s.length) * 10, raw);
        raw -= look;
        count(look);
        s += decodePrefix(n.raw, max - s.length, look);
      } else if (n.type === 'raw' && n.raw.startsWith('<![CDATA[')) {
        const look = Math.min(n.raw.length, max - s.length + 12, raw);
        raw -= look;
        s += n.raw.slice(9, Math.min(n.raw.length - 3, 9 + max - s.length));
      }
    }
  };
  const visit = (x: XmlElement) => {
    for (const c of x.children) {
      if (spent() || --budget < 0) return;
      count(1);
      if (c.type !== 'element') continue;
      if (c.name === 'w:t' || (deleted && c.name === 'w:delText')) take(c);
      else if (c.name === 'w:tab') s += ' ';
      else if (c.name === 'w:instrText' || (!deleted && c.name === 'w:delText')) continue;
      else {
        visit(c);
        if (c.name === 'w:p' || c.name === 'w:tc') s += ' ';
      }
    }
  };
  visit(e);
  return s.length > max ? s.slice(0, max) : s;
}

/** Commentaires, révisions et nombre de ceux qui dépassent `NATIVE_REVIEW_LIMITS.items`. */
export interface DocxReview {
  comments: NativeComment[];
  revisions: NativeRevision[];
  omitted: { comments: number; revisions: number };
  /** Relance 3 : nombre de lectures du texte d'une cible (une cible lue une fois : la mémoire est une économie). Pour les essais. */
  textReads: number;
  /** Relance 4 (R3) : travail fait (nœuds parcourus et caractères bruts examinés par les lectures de texte). Pour les essais. */
  work: number;
}

/**
 * Commentaires de relecture (`comments` : partie `word/comments.xml`, ou `null`) et révisions suivies du corps, rattachés au rang
 * du bloc (`body.blocks`) qui les porte. Passage visé : texte entre `commentRangeStart` et `commentRangeEnd` (texte supprimé
 * compris, il reste visible dans Word) ; commentaire sans plage : passage vide, bloc du renvoi. Ordre : celui du document ; un
 * commentaire non rattaché au corps vient à la fin (bloc `null`). Fonction pure, bornée ; rien n'est écrit.
 */
export function readDocxReview(body: NativeBody, comments: XmlDocument | null): DocxReview {
  const revisions: NativeRevision[] = [];
  let omittedRevisions = 0;
  const firstBlock = new Map<string, number>();
  // Relances 2 à 4 : texte mémorisé par cible. C'est une économie, pas une borne : chaque lecture est bornée par `plainText` (relance 3) ;
  // la mémoire évite seulement de relire une cible visée par des milliers de révisions (2 000 `w:pPrChange` sur un paragraphe).
  let textReads = 0;
  const stats = { work: 0 };
  const memo = [new Map<XmlElement, string>(), new Map<XmlElement, string>()] as const;
  const textOf = (target: XmlElement, deleted: boolean): string => {
    const m = memo[deleted ? 1 : 0];
    let t = m.get(target);
    if (t === undefined) {
      textReads++;
      t = oneLine(plainText(target, deleted, undefined, stats));
      m.set(target, t);
    }
    return t;
  };
  // Relance 1 (R1, C1) : un seul tampon du texte du corps ; chaque plage n'en retient que ses rangs de début et de fin (coût linéaire,
  // quel que soit le nombre de plages ouvertes). Le passage est découpé à la fin, pour les seuls commentaires listés.
  const chunks: string[] = [];
  let length = 0;
  const rangeStart = new Map<string, number>();
  const rangeEnd = new Map<string, number>();
  // Relance 2 : le texte n'est retenu (et décodé) que pendant qu'une plage est ouverte ; les rangs sont pris dans ce seul tampon.
  let opened = 0;
  const append = (t: string) => {
    chunks.push(t);
    length += t.length;
  };
  const visit = (e: XmlElement, parent: XmlElement | null, grand: XmlElement | null, block: number | null) => {
    const kind = revisionKind(e.name);
    if (kind) {
      if (revisions.length >= NATIVE_REVIEW_LIMITS.items) omittedRevisions++;
      else {
        // Marque (propriétés d'un paragraphe, d'une ligne, d'une cellule) : le texte est celui de ce qu'elle marque, sauf la marque
        // de paragraphe insérée ou supprimée, sans texte propre. Mise en forme modifiée : texte de l'élément remis en forme.
        const mark = parent !== null && /Pr$/.test(parent.name);
        const target = kind === 'format' ? grand : mark && (parent!.name === 'w:trPr' || parent!.name === 'w:tcPr') ? grand : mark ? null : e;
        const text = target ? textOf(target, kind === 'deletion' || kind === 'moveFrom') : '';
        const date = attr(e, 'w:date');
        revisions.push({ kind, author: clip(attr(e, 'w:author') ?? '', NATIVE_REVIEW_LIMITS.name), date: date === undefined ? null : clip(date, NATIVE_REVIEW_LIMITS.name), text: clip(text, NATIVE_REVIEW_LIMITS.text), block });
      }
    }
    if (e.name === 'w:commentRangeStart' || e.name === 'w:commentReference') {
      const id = attr(e, 'w:id') ?? '';
      if (!firstBlock.has(id) && block !== null) firstBlock.set(id, block);
      if (e.name === 'w:commentRangeStart' && !rangeStart.has(id)) {
        rangeStart.set(id, length);
        opened++;
      }
    } else if (e.name === 'w:commentRangeEnd') {
      const id = attr(e, 'w:id') ?? '';
      if (rangeStart.has(id) && !rangeEnd.has(id)) {
        rangeEnd.set(id, length);
        opened--;
      }
    }
    else if (opened > 0 && (e.name === 'w:t' || e.name === 'w:delText')) {
      // Relance 4 (R1) : préfixe borné (un passage n'en garde que `passage × 4` caractères) ; « … » si le texte a été coupé.
      const read = boundedElementText(e, NATIVE_REVIEW_LIMITS.passage * 4);
      stats.work += read.work;
      append(read.cut ? `${read.text}…` : read.text);
    }
    else if (opened > 0 && e.name === 'w:tab') append(' ');
    // Contenu de remplacement (`mc:Fallback`) : même zone de texte écrite une seconde fois par Word ; lu une seule fois.
    for (const c of elements(e)) if (c.name !== 'mc:Fallback') visit(c, e, parent, block);
    if (opened > 0 && e.name === 'w:p') append(' ');
  };
  body.blocks.forEach((b, i) => {
    for (const n of b.nodes) if (n.type === 'element') visit(n, null, null, i);
  });
  for (const n of body.tail) if (n.type === 'element') visit(n, null, null, null);
  const bodyText = chunks.join('');
  const passageOf = (id: string) => {
    const from = rangeStart.get(id);
    if (from === undefined) return '';
    const to = Math.min(rangeEnd.get(id) ?? bodyText.length, from + NATIVE_REVIEW_LIMITS.passage * 4);
    return bodyText.slice(from, to);
  };

  const listed: NativeComment[] = [];
  let omittedComments = 0;
  if (comments) {
    const root = rootElement(comments);
    if (root.name === 'w:comments') {
      const all = elements(root, 'w:comment').map((c, order) => ({ c, order, id: attr(c, 'w:id') ?? '' }));
      const rank = (x: { id: string; order: number }) => firstBlock.get(x.id) ?? Number.MAX_SAFE_INTEGER;
      all.sort((a, b) => rank(a) - rank(b) || a.order - b.order);
      for (const { c, id } of all) {
        if (listed.length >= NATIVE_REVIEW_LIMITS.items) {
          omittedComments++;
          continue;
        }
        const text = paragraphsOf(c)
          .map((p) => paragraphTextWithControls(p).trim())
          .filter((t) => t !== '')
          .join('\n');
        const date = attr(c, 'w:date');
        listed.push({
          id: clip(id, NATIVE_REVIEW_LIMITS.name),
          author: clip(attr(c, 'w:author') ?? '', NATIVE_REVIEW_LIMITS.name),
          date: date === undefined ? null : clip(date, NATIVE_REVIEW_LIMITS.name),
          text: clip(text, NATIVE_REVIEW_LIMITS.text),
          passage: clip(oneLine(passageOf(id)), NATIVE_REVIEW_LIMITS.passage),
          block: firstBlock.get(id) ?? null,
        });
      }
    }
  }
  return { comments: listed, revisions, omitted: { comments: omittedComments, revisions: omittedRevisions }, textReads, work: stats.work };
}

/**
 * Identifiants de relation (`r:id`) de l'en-tête et du pied « par défaut » de la dernière section (propriétés de section du corps).
 * Les en-têtes « première page » et « pages paires » ne sont pas lus (limite dite).
 */
export function runningReferences(body: NativeBody): { header: string | null; footer: string | null } {
  const sect = [...body.tail].reverse().find((n): n is XmlElement => n.type === 'element' && n.name === 'w:sectPr');
  const pick = (name: string) => {
    if (!sect) return null;
    const ref = elements(sect, name).find((x) => (attr(x, 'w:type') ?? 'default') === 'default');
    return ref ? (attr(ref, 'r:id') ?? null) : null;
  };
  return { header: pick('w:headerReference'), footer: pick('w:footerReference') };
}

/** Vrai si une partie (en-tête, pied) porte une révision suivie : son texte imprimé ne serait pas fidèle (révision non acceptée). */
export function partHasRevision(doc: XmlDocument): boolean {
  return hasRevision(rootElement(doc));
}

/**
 * Bornes d'un en-tête ou d'un pied lu, égales à celles de l'impression (`PRINT_RUNNING_LIMITS`) : au-delà, texte coupé avec « … » (la
 * dernière ligne lue porte « … » s'il en reste) ; champs imbriqués au-delà de `fieldDepth` : partie refusée (`VALIDATION`).
 */
export const RUNNING_LIMITS = { lines: 5, chars: 200, fieldDepth: 32 } as const;

/**
 * Relance 2 (R2, A1) : poids d'un texte d'en-tête ou de pied, tel que l'impression le compte (une tabulation y devient quatre espaces ;
 * caractères en unités UTF-16, jamais moins que les points de code comptés par `cssString`). Règle unique, lecture et impression.
 */
export function runningTextWeight(t: string): number {
  let w = t.length;
  for (const ch of t) if (ch === '\t') w += 3;
  return w;
}

/** Préfixe de `t` de poids au plus `room` (`runningTextWeight`). */
function runningPrefix(t: string, room: number): string {
  let w = 0;
  let i = 0;
  for (; i < t.length; i++) {
    const c = t[i] === '\t' ? 4 : 1;
    if (w + c > room) break;
    w += c;
  }
  return t.slice(0, i);
}

/** Champ PAGE → numéro de la page ; NUMPAGES ou SECTIONPAGES → nombre de pages ; autre champ : son résultat en cache. */
function fieldPiece(instr: string): NativeRunningPiece | null {
  const code = instr.trim().split(/\s+/)[0]?.toUpperCase() ?? '';
  return code === 'PAGE' ? { kind: 'page' } : code === 'NUMPAGES' || code === 'SECTIONPAGES' ? { kind: 'pages' } : null;
}

/**
 * Lignes d'un en-tête ou d'un pied de page (`w:hdr`, `w:ftr`) : une par paragraphe non vide (tableaux compris), texte des valeurs
 * rendues (contrôles de contenu), champs de numéro de page lus comme tels (résultat en cache ignoré), autres champs par leur
 * résultat ; texte supprimé en révision, images et objets ignorés. Fonction pure, bornée en taille (`RUNNING_LIMITS`) et en coût
 * (relance 4 : chaque `w:t` décodé sur un préfixe borné, `boundedElementText`).
 */
export function readRunningText(doc: XmlDocument): NativeRunningPiece[][] {
  const root = rootElement(doc);
  if (root.name !== 'w:hdr' && root.name !== 'w:ftr') return [];
  const lines: NativeRunningPiece[][] = [];
  let more = false;
  for (const p of paragraphsOf(root)) {
    const line: NativeRunningPiece[] = [];
    // Caractères de la ligne : texte, plus un par numéro de page (une suite de champs reste bornée).
    let chars = 0;
    const text = (t: string, cut = false) => {
      if ((t === '' && !cut) || chars >= RUNNING_LIMITS.chars) return;
      const room = RUNNING_LIMITS.chars - chars;
      // Coupe dite par « … », comptée dans la borne (tabulation pour quatre) : la ligne tient dans `RUNNING_LIMITS.chars`, l'impression
      // ne la recoupe pas.
      const kept = cut || runningTextWeight(t) > room ? `${runningPrefix(t, room - 1)}…` : t;
      chars += runningTextWeight(kept);
      const last = line[line.length - 1];
      if (last && last.kind === 'text') last.text += kept;
      else line.push({ kind: 'text', text: kept });
    };
    const piece = (x: NativeRunningPiece) => {
      if (chars >= RUNNING_LIMITS.chars) return;
      chars += 1;
      line.push(x);
    };
    // Champs complexes : pile (instruction lue, résultat montré ou remplacé par un numéro). Relance 1 (R1, C3) : `hiding` compte les
    // champs qui cachent leur contenu (instruction en cours, ou numéro de page à la place du résultat), tenu à jour à chaque marque ;
    // profondeur bornée.
    const fields: { instr: string; phase: 'instr' | 'result'; piece: NativeRunningPiece | null }[] = [];
    let hiding = 0;
    const close = (f: (typeof fields)[number]) => {
      f.phase = 'result';
      f.piece = fieldPiece(f.instr);
      if (f.piece === null) hiding--;
      else if (hiding === 1) piece(f.piece);
    };
    const visit = (e: XmlElement) => {
      for (const c of elements(e)) {
        if (c.name === 'mc:Fallback' || c.name === 'w:pPr' || c.name === 'w:rPr' || c.name === 'w:sdtPr' || c.name === 'w:del' || c.name === 'w:moveFrom' || c.name === 'w:drawing' || c.name === 'w:pict' || c.name === 'w:object') continue;
        if (c.name === 'w:fldSimple') {
          const simple = fieldPiece(attr(c, 'w:instr') ?? '');
          if (simple) {
            if (hiding === 0) piece(simple);
          } else visit(c);
        } else if (c.name === 'w:fldChar') {
          const type = attr(c, 'w:fldCharType');
          if (type === 'begin') {
            if (fields.length >= RUNNING_LIMITS.fieldDepth) throw new PosError('VALIDATION', `champs imbriqués sur plus de ${RUNNING_LIMITS.fieldDepth} niveaux (fichier anormal ou fabriqué)`);
            fields.push({ instr: '', phase: 'instr', piece: null });
            hiding++;
          } else if (type === 'separate' || type === 'end') {
            const f = fields[fields.length - 1];
            if (f && f.phase === 'instr') close(f);
            if (type === 'end' && f) {
              fields.pop();
              if (f.piece !== null) hiding--;
            }
          }
        } else if (c.name === 'w:instrText') {
          const f = fields[fields.length - 1];
          if (f && f.phase === 'instr' && f.instr.length < 1000) f.instr += innerText(c);
        } else if (c.name === 'w:t') {
          if (hiding === 0 && chars < RUNNING_LIMITS.chars) {
            // Relance 4 (R1) : préfixe borné (de quoi remplir la ligne, plus un pour savoir s'il faut couper) ; « … » si coupé.
            const read = boundedElementText(c, RUNNING_LIMITS.chars - chars + 1);
            text(read.text, read.cut);
          }
        } else if (c.name === 'w:br' || c.name === 'w:cr') {
          if (hiding === 0) text(' ');
        } else if (c.name === 'w:tab' || c.name === 'w:ptab') {
          if (hiding === 0) text('\t');
        } else if (c.name === 'w:p' || c.name === 'w:tbl') continue;
        else visit(c);
      }
    };
    visit(p);
    if (!line.some((x) => x.kind !== 'text' || x.text.trim() !== '')) continue;
    if (lines.length >= RUNNING_LIMITS.lines) {
      more = true;
      break;
    }
    lines.push(line);
  }
  // Lignes au-delà de la borne : la dernière ligne lue le dit par « … » (jamais une coupe muette).
  // Relance 2 (R2, A2) : la place du repère « … » (deux caractères) est réservée dans la borne de la ligne.
  const last = lines[lines.length - 1];
  if (more && last) {
    const weight = () => last.reduce((n, x) => n + (x.kind === 'text' ? runningTextWeight(x.text) : 1), 0);
    while (last.length > 0 && weight() + 2 > RUNNING_LIMITS.chars) {
      const end = last[last.length - 1]!;
      const over = weight() + 2 - RUNNING_LIMITS.chars;
      if (end.kind === 'text' && runningTextWeight(end.text) > over) end.text = runningPrefix(end.text, runningTextWeight(end.text) - over);
      else last.pop();
    }
    const end = last[last.length - 1];
    if (end && end.kind === 'text') end.text = `${end.text} …`;
    else last.push({ kind: 'text', text: ' …' });
  }
  return lines;
}
