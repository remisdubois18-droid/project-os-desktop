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
  el,
  elements,
  firstElement,
  innerText,
  rootElement,
  textNode,
  xmlLineText,
  type XmlDocument,
  type XmlElement,
  type XmlNode,
} from './xml';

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

/** Marqueur visible d'une valeur absente (écrit dans le document, reconnu à la relecture). */
export function missingMarker(label: string): string {
  return `[Valeur absente : ${label}]`;
}
export const MISSING_MARKER_RE = /^\[Valeur absente : .*\]$/s;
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
          out.push({ tag, parsed, raw, text: MISSING_MARKER_RE.test(raw.trim()) ? null : raw });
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
