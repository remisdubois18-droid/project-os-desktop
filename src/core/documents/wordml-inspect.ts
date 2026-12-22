/** WordprocessingML : inspection d'un modèle (emplacements trouvés, problèmes signalés). Logique pure. */
import { attr, el, elements, firstElement, innerText, rootElement, type XmlDocument, type XmlElement } from './xml';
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
