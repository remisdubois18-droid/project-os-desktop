/** WordprocessingML : rendu d'un modèle et relecture des emplacements d'un document rendu. Logique pure. */
import { fitColumns, type StyleSizes } from './column-widths';
import { PosError } from '../contracts/errors';
import { attr, cloneNode, el, elements, firstElement, innerText, rootElement, type XmlDocument, type XmlElement, type XmlNode } from './xml';
import type { EmptyChoice } from '../contracts/api/documents-sources';
import type { NativeSpan } from '../contracts/api/documents-native';
import { emptyText, missingMarker, readValue } from './missing-marker';
import type { TypedCell } from '../spreadsheets/typed-cells';
import {
  SLOT_NAME_PATTERN,
  TAG_PREFIX,
  type PlaceholderName,
  emptyListText,
  atomsOf,
  type Match,
  matchesOf,
  paragraphText,
  textChildren,
  makeRun,
  rewriteParagraph,
  elementTextSize,
} from './wordml-slots';
import { rawParagraphText, placeholdersIn, PART_ROOTS, paragraphsOf, rowListSlots, noteKey, WORD_SECTIONS } from './wordml-inspect';
import { SectionPass } from './sections';

/* ------------------------------------------------------------------ Rendu */

export interface RenderCell {
  /** `null` : valeur absente (marqueur visible, signalée au compte rendu). */
  text: string | null;
  label: string;
  /** Ce qui s'écrit quand la valeur est absente (D-882) ; sans choix : rien dans un en-tête ou un pied de page, « À compléter » ailleurs. */
  empty?: EmptyChoice;
  /** Nombre sans sa présentation (« 12,5 » pour « 12,5 % ») : une condition du modèle l'accepte aussi. */
  bare?: string;
  /** Nombre ou date : dans un classeur, sa case en devient un vrai (D-670). */
  typed?: TypedCell;
  /** Passages mis en forme dont la suite donne `text` (D-1493) : Word et PowerPoint les écrivent, les autres formats le texte seul. */
  spans?: readonly NativeSpan[];
}

/** Passages à écrire d'une valeur : une seule mise en forme, ou `null` si le texte s'écrit d'un trait (ou n'est plus celui des passages). */
export const cellSpans = (cell: RenderCell): readonly NativeSpan[] | null =>
  cell.spans?.some((s) => s.kind !== 'text') && cell.spans.map((s) => s.text).join('') === cell.text ? cell.spans : null;

export interface RenderModel {
  scalars: Record<string, RenderCell>;
  /** `toFill` : tableau que la personne remplit dans le document ; sans ligne, il dit « À compléter », jamais « Aucun élément ». */
  lists: Record<string, { label: string; rows: { key: string; cells: Record<string, RenderCell> }[]; toFill?: true }>;
  /** Données d'exemple, sans nombre : un graphique montre alors des parts inventées (aperçu d'un modèle). */
  sample?: true;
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
      return cell?.text != null ? cell.text.length : emptyText(cell?.label ?? `${row.list.label} — ${name.column}`, cell?.empty ?? 'mark').length;
    }
    const list = model.lists[name.slot];
    return missingMarker(list ? `${list.label} — ${name.column}` : `${name.slot}.${name.column}`).length;
  }
  const cell = model.scalars[name.slot];
  // Sans choix, un en-tête n'écrit rien : le plan ne compte jamais plus que le rendu.
  return cell?.text != null ? cell.text.length : cell && !cell.empty ? 0 : emptyText(cell?.label ?? name.slot, cell?.empty ?? 'mark').length;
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

/** Propriétés de caractère avec `prop`, à sa place dans l'ordre du schéma. */
function withRunProp(rPr: XmlElement | undefined, prop: XmlElement): XmlElement {
  const base = rPr ? cloneNode(rPr) : el('w:rPr');
  base.children = base.children.filter((c) => !(c.type === 'element' && c.name === prop.name));
  const pos = RPR_ORDER.indexOf(prop.name);
  const idx = base.children.findIndex((c) => c.type === 'element' && RPR_ORDER.indexOf(c.name) > pos);
  if (idx < 0) base.children.push(prop);
  else base.children.splice(idx, 0, prop);
  return base;
}
const highlighted = (rPr: XmlElement | undefined): XmlElement => withRunProp(rPr, el('w:highlight', { 'w:val': 'yellow' }));

const SPAN_PROPS: Partial<Record<NativeSpan['kind'], () => XmlElement>> = { strong: () => el('w:b'), em: () => el('w:i'), u: () => el('w:u', { 'w:val': 'single' }) };
/** Un emplacement déjà en gras, en italique ou souligné impose sa mise en forme à toute la valeur. */
const setsOwnForm = (rPr: XmlElement | undefined): boolean => !!rPr && ['w:b', 'w:i', 'w:u'].some((name) => firstElement(rPr, name));

export interface RenderReport {
  /** Emplacements remplis par une valeur. */
  filled: string[];
  /** Valeurs absentes : emplacement (et ligne), libellé. */
  missing: { slot: string; rowKey: string | null; column: string | null; label: string }[];
  /** Emplacements du document sans correspondance dans le modèle de rendu (laissés visibles). */
  unbound: string[];
  /** Emplacements `{{…}}` restés tels quels après le rendu (non remplaçables) : signalés, jamais ignorés. */
  leftover: string[];
  /** Parties sous condition du modèle (D-599), dans l'ordre : montrées ou non. */
  parts?: { condition: string; shown: boolean }[];
  /** Emplacements (`nom`, `liste.colonne`) lus par une condition ou restés dans une partie cachée, écrits nulle part dans le document. */
  hidden?: string[];
}

/** Reporte au compte rendu ce que les conditions ont montré et caché ; rien si le modèle n'en a pas. */
export function reportSections(report: RenderReport, pass: SectionPass): void {
  if (pass.parts.length === 0) return;
  report.parts = pass.parts;
  report.hidden = pass.hidden();
  for (const slot of pass.unbound) if (!report.unbound.includes(slot)) report.unbound.push(slot);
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

/** Au-delà, ce qui précède la ligne répétée est un formulaire, pas des titres. */
const MAX_TITLE_ROWS = 2;

export class Renderer {
  private nextId = 0x5f000000;
  readonly report: RenderReport = { filled: [], missing: [], unbound: [], leftover: [] };
  private readonly plan: RenderBudget;
  private readonly sections: SectionPass;
  /** Partie en cours : un en-tête ou un pied de page, répété sur chaque page. */
  private running = false;

  constructor(
    private readonly model: RenderModel,
    private readonly budget = new RenderBudget(),
    /** Tailles des styles du fichier, pour les colonnes d'une liste (D-1422). */
    private readonly sizeOf?: StyleSizes,
  ) {
    this.sections = new SectionPass(model, WORD_SECTIONS);
    this.plan = new RenderBudget(budget.maxChars, budget.maxNodes);
  }

  private sdt(tag: string, cell: RenderCell, rPr: XmlElement | undefined, where: { slot: string; rowKey: string | null; column: string | null }): XmlElement {
    const absent = cell.text === null;
    const how = cell.empty ?? 'mark';
    const text = absent ? emptyText(cell.label, how) : cell.text!;
    this.budget.spend(text.length);
    if (absent) this.report.missing.push({ ...where, label: cell.label });
    else if (!this.report.filled.includes(where.slot)) this.report.filled.push(where.slot);
    const props = absent && how === 'mark' ? highlighted(rPr) : rPr;
    const spans = setsOwnForm(rPr) ? null : cellSpans(cell);
    const out = el('w:sdt', {}, [
      el('w:sdtPr', {}, [...(rPr ? [cloneNode(rPr)] : []), el('w:alias', { 'w:val': cell.label.slice(0, 250) }), el('w:tag', { 'w:val': tag }), el('w:id', { 'w:val': String(this.nextId++) })]),
      el('w:sdtContent', {}, spans ? spans.map((s) => makeRun(SPAN_PROPS[s.kind] ? withRunProp(rPr, SPAN_PROPS[s.kind]!()) : rPr, textChildren(s.text))) : [makeRun(props, textChildren(text))]),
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
    return [this.sdt(scalarTag(m.name.slot), this.running ? { empty: 'blank', ...cell } : cell, rPr, { slot: m.name.slot, rowKey: null, column: null })];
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
              ? [el('w:sdt', {}, [el('w:sdtPr', {}, [el('w:alias', { 'w:val': list.label.slice(0, 250) }), el('w:tag', { 'w:val': emptyListTag(slot) }), el('w:id', { 'w:val': String(this.nextId++) })]), el('w:sdtContent', {}, [makeRun(rPr, textChildren(emptyListText(list)))])])]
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

  /**
   * Tableau qui s'allonge avec la liste (D-883) : les titres au-dessus de la ligne répétée reviennent en haut de chaque page, et une ligne n'est
   * plus coupée entre deux pages. Un réglage déjà écrit dans le modèle, même éteint, reste.
   */
  private repeatHeader(table: XmlElement, listRow: XmlElement): void {
    const rows = elements(table, 'w:tr');
    const at = rows.indexOf(listRow);
    const has = (r: XmlElement, name: string) => elements(r, 'w:trPr').some((p) => firstElement(p, name));
    const set = (r: XmlElement, name: string) => {
      let props = firstElement(r, 'w:trPr');
      if (!props) {
        props = el('w:trPr');
        const before = r.children.findIndex((c) => c.type === 'element' && !['w:tblPrEx', 'w:trPr'].includes(c.name));
        r.children.splice(before < 0 ? r.children.length : before, 0, props);
      }
      // Les marques de révision d'une ligne ferment ses propriétés.
      const end = props.children.findIndex((c) => c.type === 'element' && ['w:ins', 'w:del', 'w:trPrChange'].includes(c.name));
      props.children.splice(end < 0 ? props.children.length : end, 0, el(name));
    };
    if (!has(listRow, 'w:cantSplit')) set(listRow, 'w:cantSplit');
    if (at < 1 || at > MAX_TITLE_ROWS || rows.some((r) => has(r, 'w:tblHeader'))) return;
    for (const r of rows.slice(0, at)) {
      if (!has(r, 'w:cantSplit')) set(r, 'w:cantSplit');
      set(r, 'w:tblHeader');
    }
  }

  private renderContainer(container: XmlElement): void {
    const out: XmlNode[] = [];
    let listed = false;
    for (const c of container.children) {
      if (c.type === 'element' && c.name === 'w:tr') {
        const slots = rowListSlots(c);
        if (slots.length > 0) {
          if (container.name === 'w:tbl') {
            this.repeatHeader(container, c);
            listed = true;
          }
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
    // Une fois les lignes écrites : la place de chaque colonne dépend de ce qu'elle contient (D-1422).
    if (listed) fitColumns(container, this.sizeOf);
  }

  /** Remplit une partie (modifiée en place). */
  renderPart(doc: XmlDocument): void {
    const root = rootElement(doc);
    if (!PART_ROOTS.has(root.name)) return;
    // Note dont l'appel était dans une partie cachée : vidée, ni remplie ni signalée. Le corps est rendu avant ses notes.
    for (const n of elements(root)) {
      if (!this.sections.notes.has(noteKey(n.name, attr(n, 'w:id')))) continue;
      this.sections.drop(n);
      n.children = [el('w:p')];
    }
    this.running = root.name === 'w:hdr' || root.name === 'w:ftr';
    this.sections.apply(root);
    planRender(root, this.model, { ...WORD_PLAN, names: (p) => this.sections.note(WORD_PLAN.names(p)) }, this.plan);
    reportSections(this.report, this.sections);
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
  /** Valeur telle que le tableur la range, sans le texte écrit à la génération (D-670). */
  bare?: true;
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

export function paragraphTextWithControls(p: XmlElement): string {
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
