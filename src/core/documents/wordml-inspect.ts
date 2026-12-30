/** WordprocessingML : inspection d'un modèle (emplacements trouvés, problèmes signalés). Logique pure. */
import { attr, cloneNode, el, elements, firstElement, innerText, rootElement, type XmlDocument, type XmlElement, type XmlNode } from './xml';
import { inspectSections, parseSectionMarker, type SectionEngine, type SectionTest } from './sections';
import { PLACEHOLDER_RE, SLOT_NAME_PHRASE, TAG_PREFIX, atomsOf, matchesOf } from './wordml-slots';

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
  /** Données lues par une condition `{{si …}}`, et repères mal posés (D-599). */
  tests?: SectionTest[];
  sections?: string[];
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
export function rawParagraphText(p: XmlElement, skipPosControls = false): string {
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

export function placeholdersIn(text: string): string[] {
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

export const PART_ROOTS = new Set(['w:document', 'w:hdr', 'w:ftr', 'w:footnotes', 'w:endnotes']);

export function paragraphsOf(container: XmlElement, skipTables = false): XmlElement[] {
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

export function rowListSlots(tr: XmlElement): string[] {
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

/** Balises qui s'ouvrent et se ferment dans deux paragraphes ; retirer l'une sans l'autre laisse le fichier lisible, mais perd le repère. */
const RANGES = [['w:bookmarkStart', 'w:bookmarkEnd'], ['w:commentRangeStart', 'w:commentRangeEnd'], ['w:permStart', 'w:permEnd']] as const;

function descendants(nodes: readonly XmlNode[], names: ReadonlySet<string>): XmlElement[] {
  const out: XmlElement[] = [];
  const stack = [...nodes].reverse();
  while (stack.length) {
    const n = stack.pop()!;
    if (n.type !== 'element') continue;
    if (names.has(n.name)) out.push(n);
    for (let i = n.children.length - 1; i >= 0; i--) stack.push(n.children[i]!);
  }
  return out;
}

const RANGE_NAMES = new Set<string>(RANGES.flat());
const OTHER_END = new Map<string, string>(RANGES.flatMap(([a, b]) => [[a, b], [b, a]] as const));
const FIELD_NAMES = new Set(['w:fldChar']);
const OBJECT_NAMES = new Set(['w:drawing', 'w:pict', 'w:object', 'w:fldChar', 'w:footnoteReference', 'w:endnoteReference']);
const NOTE_CALLS = new Set(['w:footnoteReference', 'w:endnoteReference']);
const BREAKS = new Set(['w:br']);
const PROPERTIES = new Set(['w:pPr']);
const WRAPPERS = new Set(['w:sdt', 'w:sdtContent', 'w:customXml', 'w:ins', 'w:moveTo']);
const LAST_PARAGRAPH = new Set(['w:tc', 'w:txbxContent', 'w:hdr', 'w:ftr', 'w:footnote', 'w:endnote']);

/** Clé d'une note de bas de page ou de fin : son élément et son numéro. */
export const noteKey = (element: string, id: string | undefined): string => `${element} ${id ?? ''}`;

/** Parties sous condition d'un fichier Word (D-599). */
export const WORD_SECTIONS: SectionEngine = {
  isParagraph: (e) => e.name === 'w:p',
  isRow: (e) => e.name === 'w:tr',
  holdsRows: (e) => e.name === 'w:tbl',
  isTable: (e) => e.name === 'w:tbl',
  skipped: () => false,
  text: (p) => rawParagraphText(p),
  wraps: (e) => WRAPPERS.has(e.name),
  hasObjects: (p) => descendants([p], OBJECT_NAMES).length > 0 || descendants([p], BREAKS).some((b) => ['page', 'column'].includes(attr(b, 'w:type') ?? '')),
  notes: (nodes) => descendants(nodes, NOTE_CALLS).map((n) => noteKey(n.name === 'w:footnoteReference' ? 'w:footnote' : 'w:endnote', attr(n, 'w:id'))),
  needsParagraph: (e) => LAST_PARAGRAPH.has(e.name),
  tablesMerge: true,
  emptyParagraph: () => el('w:p'),
  remains: (removed) => {
    const out: XmlNode[] = [];
    const ranges = descendants(removed, RANGE_NAMES);
    const seen = new Set(ranges.map((r) => `${r.name} ${attr(r, 'w:id')}`));
    for (const r of ranges) if (!seen.has(`${OTHER_END.get(r.name)} ${attr(r, 'w:id')}`)) out.push(r);
    // Saut de section porté par un paragraphe retiré : la mise en page des pages voisines en dépend.
    for (const props of descendants(removed, PROPERTIES)) {
      const sect = firstElement(props, 'w:sectPr');
      if (sect) out.push(el('w:p', {}, [el('w:pPr', {}, [cloneNode(sect)])]));
    }
    return out;
  },
  inseparable: (nodes) => {
    let depth = 0;
    for (const f of descendants(nodes, FIELD_NAMES)) {
      const type = attr(f, 'w:fldCharType');
      if (type === 'begin') depth++;
      else if (type === 'end') depth--;
      if (depth < 0) break;
    }
    return depth === 0 ? null : 'un champ Word (sommaire, renvoi…)';
  },
  names: (p) => matchesOf(atomsOf(p)).flatMap((m) => (m.name ? [m.name] : [])),
};

/** Recense les emplacements d'une partie (lecture seule). */
export function inspectPart(doc: XmlDocument, into?: PartInspection): PartInspection {
  const acc: PartInspection = into ?? { slots: new Map(), malformed: [] };
  const root = rootElement(doc);
  if (!PART_ROOTS.has(root.name)) return acc;
  const sections = inspectSections(root, WORD_SECTIONS);
  acc.tests = [...(acc.tests ?? []), ...sections.tests];
  acc.sections = [...(acc.sections ?? []), ...sections.problems];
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
      if (sections.markers.has(c)) continue;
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
            // Repère de condition au milieu d'un texte : déjà dit.
            if (parseSectionMarker(m.inner)) continue;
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
  const problems: TemplateProblem[] = [...new Set(acc.sections ?? [])].map((message) => ({ message }));
  const tested = new Map<string, number>();
  for (const t of acc.tests ?? []) {
    tested.set(t.slot, (tested.get(t.slot) ?? 0) + 1);
    // Une condition sans colonne ne dit pas si la donnée est simple ou une liste : l'emploi ailleurs le dit, sinon elle est simple.
    let e = acc.slots.get(t.slot);
    if (!e) acc.slots.set(t.slot, (e = { scalar: 0, list: 0, columns: new Set(), outsideRow: 0, rowsWithOtherList: 0 }));
    if (t.column) e.columns.add(t.column);
  }
  for (const t of acc.tests ?? []) {
    if (t.value !== null && acc.slots.get(t.slot)!.columns.size > 0) {
      problems.push({ message: `« {{${t.text}}} » compare une liste à une valeur : écrivez {{si ${t.slot}}} ou {{si pas ${t.slot}}}.` });
      break;
    }
  }
  const conditions = acc.malformed.filter((m) => parseSectionMarker(m));
  if (conditions.length > 0) problems.push({ message: `Une partie sous condition (${conditions.map((m) => `{{${m}}}`).join(', ')}) n’est possible que dans un modèle Word ou un texte LibreOffice (.odt).` });
  problems.push(...acc.malformed.filter((m) => !parseSectionMarker(m)).map((m) => ({
    message: `Emplacement mal formé : « {{${m}}} » (attendu : {{nom}} ou {{liste.colonne}}, ${SLOT_NAME_PHRASE}).`,
  })));
  for (const u of acc.unsupported ?? []) {
    problems.push({
      message: `Emplacement non remplaçable : ${u}. Placez-le dans du texte simple (acceptez les révisions, retirez le lien ou le champ, supprimez le saut de ligne), dans l’éditeur de Project OS si ce modèle s’y ouvre, sinon dans votre logiciel avant un nouvel import.`,
    });
  }
  for (const [slot, e] of [...acc.slots.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const kind = e.columns.size > 0 ? 'list' : 'scalar';
    if (kind === 'list' && e.scalar > 0) problems.push({ message: `« ${slot} » est utilisé à la fois comme valeur simple et comme liste.` });
    if (e.outsideRow > 0) problems.push({ message: `La liste « ${slot} » doit être placée dans une ligne de tableau ({{${slot}.colonne}}).` });
    if (e.rowsWithOtherList > 0) problems.push({ message: `La liste « ${slot} » partage une ligne de tableau avec une autre liste : une seule liste par ligne.` });
    slots.push({ slot, kind, columns: [...e.columns].sort(), occurrences: e.scalar + e.list + (tested.get(slot) ?? 0) });
  }
  return { slots, problems };
}
