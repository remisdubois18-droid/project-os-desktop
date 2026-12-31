/**
 * Emplacements dans le texte DrawingML des présentations PowerPoint (`ppt/slides/*.xml`, notes, dispositions,
 * masques) — mission 2 du chantier L (FMT-3), logique pure. Même syntaxe et mêmes règles que les documents
 * (`wordml.ts`, réutilisé : analyse des noms, synthèse des problèmes, modèle et compte rendu de rendu, marqueur de
 * valeur absente) ; seul le parcours du dialecte diffère : paragraphes `a:p`, runs `a:r` (propriétés `a:rPr`, texte
 * `a:t`), sauts de ligne `a:br`, champs `a:fld`, lignes de tableau `a:tr` répétées pour une liste.
 *
 * Un emplacement découpé en plusieurs runs est reconstitué sur le paragraphe ; la valeur prend la mise en forme du
 * premier caractère de l'emplacement. Les paragraphes sans emplacement ne sont pas touchés. Une valeur absente est
 * écrite comme le marqueur visible, jamais inventée. Limite : les valeurs ne sont pas repérées dans le fichier produit
 * (pas de relecture des divergences pour les présentations PowerPoint).
 */
import { chartSources, fillCharts } from './deck-chart';
import type { GrownRows } from './table-pages';
import { isTimelineItem, layTimeline, moreItem, timelineDate, timelineRoom, timelineRows, type TimelineWord } from './timeline';
import { cellSpans, checkParagraphChars, elementNodeCount, elementTextSize, EMPTY_LIST_TEXT, emptyListText, emptyText, RenderBudget, parsePlaceholder, planRender, PLACEHOLDER_RE, type PartInspection, type RenderPlanEngine, type PlaceholderName, type RenderCell, type RenderModel, type RenderReport } from '../documents/wordml';
import type { NativeSpan } from '../contracts/api/documents-native';
import { attr, cloneNode, el, elements, firstElement, innerText, rootElement, textNode, walk, xmlLineText, type XmlDocument, type XmlElement, type XmlNode } from '../documents/xml';
// FMT-PPTX (UC-28) : pose des repères de relecture autour des valeurs insérées (`core/documents/pptx-divergence.ts`).
import { MARKER_PLAN_NODES, markerTagOf, markValueRuns, valueMarkers } from '../documents/pptx-divergence';

type Atom = { t: 'c'; ch: string; run: XmlElement } | { t: 'n'; node: XmlNode; transparent: boolean };

/** Nœuds de paragraphe sans contenu visible dans le texte (propriétés de paragraphe, fin de paragraphe). */
const TRANSPARENT = new Set(['a:pPr', 'a:endParaRPr']);

function atomsOf(p: XmlElement): Atom[] {
  checkParagraphChars(p);
  const atoms: Atom[] = [];
  for (const c of p.children) {
    if (c.type === 'element' && c.name === 'a:r') {
      const t = firstElement(c, 'a:t');
      for (const ch of t ? innerText(t) : '') atoms.push({ t: 'c', ch, run: c });
    } else atoms.push({ t: 'n', node: c, transparent: c.type !== 'element' || TRANSPARENT.has(c.name) });
  }
  return atoms;
}

interface Match {
  inner: string;
  name: PlaceholderName | null;
  from: number;
  to: number;
}

function matchesOf(atoms: Atom[]): Match[] {
  let str = '';
  const pos: number[] = [];
  atoms.forEach((a, i) => {
    if (a.t === 'c') {
      str += a.ch;
      pos.push(i);
    } else if (!a.transparent) {
      str += '\u0000';
      pos.push(i);
    }
  });
  if (!str.includes('{{')) return [];
  return [...str.matchAll(PLACEHOLDER_RE)].map((m) => ({ inner: m[1]!, name: parsePlaceholder(m[1]!), from: pos[m.index]!, to: pos[m.index + m[0].length - 1]! }));
}

const runProps = (run: XmlElement) => firstElement(run, 'a:rPr');

/** Runs d'un texte : lignes séparées par `a:br` (avec les propriétés du run), tabulations gardées dans `a:t`. */
function textRuns(text: string, rPr: XmlElement | undefined): XmlNode[] {
  const out: XmlNode[] = [];
  xmlLineText(text).split('\n').forEach((line, i) => {
    if (i > 0) out.push(el('a:br', {}, rPr ? [cloneNode(rPr)] : []));
    if (line !== '' || i === 0) out.push(el('a:r', {}, [...(rPr ? [cloneNode(rPr)] : []), el('a:t', {}, [textNode(line)])]));
  });
  return out;
}

const SPAN_ATTRS: Partial<Record<NativeSpan['kind'], [name: string, value: string]>> = { strong: ['b', '1'], em: ['i', '1'], u: ['u', 'sng'] };
/** Un emplacement déjà en gras, en italique ou souligné impose sa mise en forme à toute la valeur, comme dans Word. */
const setsOwnForm = (rPr: XmlElement | undefined): boolean => Object.values(SPAN_ATTRS).some(([name]) => !['', '0', 'false', 'none'].includes((rPr && attr(rPr, name)) ?? ''));
/** Morceaux d'une valeur mise en forme (D-1493). */
function spanRuns(spans: readonly NativeSpan[], rPr: XmlElement | undefined): XmlNode[] {
  const runs = (s: NativeSpan): XmlNode[] => {
    const set = SPAN_ATTRS[s.kind];
    if (!set) return textRuns(s.text, rPr);
    const own = rPr ? cloneNode(rPr) : el('a:rPr');
    own.attrs = [...own.attrs.filter((a) => a.name !== set[0]), { name: set[0], raw: set[1] }];
    return textRuns(s.text, own);
  };
  // Un passage qui commence par un saut de ligne n'écrit pas de morceau vide devant lui.
  return spans.flatMap((s) => runs(s).filter((n) => n.type !== 'element' || n.name === 'a:br' || innerText(firstElement(n, 'a:t')!) !== ''));
}

function rewriteParagraph(p: XmlElement, replace: (m: Match, rPr: XmlElement | undefined) => XmlNode[] | null): void {
  const atoms = atomsOf(p);
  const matches = matchesOf(atoms);
  if (matches.length === 0) return;
  const out: XmlNode[] = [];
  let current: { run: XmlElement; text: string } | null = null;
  const flush = () => {
    if (current) out.push(el('a:r', {}, [...(runProps(current.run) ? [cloneNode(runProps(current.run)!)] : []), el('a:t', {}, [textNode(current.text)])]));
    current = null;
  };
  const emit = (a: Atom) => {
    if (a.t === 'c') {
      if (!current || current.run !== a.run) {
        flush();
        current = { run: a.run, text: '' };
      }
      current.text += a.ch;
    } else {
      flush();
      out.push(a.node);
    }
  };
  let mi = 0;
  for (let i = 0; i < atoms.length; i++) {
    const m = matches[mi];
    if (m && i === m.from) {
      const first = atoms[i]!;
      const replacement = replace(m, first.t === 'c' ? runProps(first.run) : undefined);
      if (replacement === null) for (let k = m.from; k <= m.to; k++) emit(atoms[k]!);
      else {
        flush();
        out.push(...replacement);
      }
      i = m.to;
      mi++;
      continue;
    }
    emit(atoms[i]!);
  }
  flush();
  p.children = out;
}

/** Texte d'un paragraphe DrawingML (runs, champs, sauts de ligne). */
export function drawingParagraphText(p: XmlElement): string {
  return elements(p)
    .map((c) => (c.name === 'a:r' || c.name === 'a:fld' ? innerText(firstElement(c, 'a:t') ?? el('x')) : c.name === 'a:br' ? '\n' : ''))
    .join('');
}

function paragraphsOf(e: XmlElement): XmlElement[] {
  const out: XmlElement[] = [];
  const visit = (x: XmlElement) => {
    for (const c of elements(x)) {
      if (c.name === 'a:p') out.push(c);
      else visit(c);
    }
  };
  visit(e);
  return out;
}

/** Texte de chaque paragraphe d'une partie (diapositive, notes, masque), dans l'ordre. */
export function drawingParagraphTexts(doc: XmlDocument): string[] {
  return paragraphsOf(rootElement(doc)).map(drawingParagraphText);
}

const placeholdersIn = (text: string) => [...text.matchAll(PLACEHOLDER_RE)].map((m) => m[0]);

function rowListSlots(tr: XmlElement): string[] {
  const slots: string[] = [];
  for (const p of paragraphsOf(tr)) for (const m of matchesOf(atomsOf(p))) if (m.name?.column && !slots.includes(m.name.slot)) slots.push(m.name.slot);
  return slots;
}

/** Recense les emplacements d'une partie DrawingML dans la synthèse commune. */
export function inspectDrawingPart(doc: XmlDocument, acc: PartInspection): void {
  const entry = (slot: string) => {
    let e = acc.slots.get(slot);
    if (!e) {
      e = { scalar: 0, list: 0, columns: new Set(), outsideRow: 0, rowsWithOtherList: 0 };
      acc.slots.set(slot, e);
    }
    return e;
  };
  const visit = (x: XmlElement, rowSlot: string | null) => {
    for (const c of elements(x)) {
      if (c.name === 'a:tr' || isTimelineItem(c)) {
        const slots = rowListSlots(c);
        visit(c, slots[0] ?? null);
        for (const other of slots.slice(1)) entry(other).rowsWithOtherList++;
      } else if (c.name === 'a:p') {
        const direct = matchesOf(atomsOf(c));
        const all = placeholdersIn(drawingParagraphText(c));
        if (all.length > direct.length) (acc.unsupported ??= []).push(`${all.join(', ')} (coupé par un saut de ligne ou un champ)`);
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
      } else visit(c, c.name === 'a:tbl' ? null : rowSlot);
    }
  };
  visit(rootElement(doc), null);
  // Graphique du projet (D-694) : ses parts naissent de la liste entière.
  for (const s of chartSources(doc)) {
    const e = entry(s.slot);
    for (const column of [s.category, s.sum]) {
      if (column === null) continue;
      e.list++;
      e.columns.add(column);
    }
  }
}

/** Corps du texte d'un paragraphe, en points (18 : celui de PowerPoint quand rien ne le dit). */
const sizeOf = (p: XmlElement): number => {
  let size = 0;
  walk(p, (e) => {
    if (e.name === 'a:rPr') size = Math.max(size, Number(attr(e, 'sz') ?? 0) / 100 || 0);
  });
  return size || 18;
};

/** Plan du rendu DrawingML : une valeur insérée compte au moins 3 nœuds (`a:r`, `a:t`, texte). */
const DRAWING_PLAN: RenderPlanEngine = {
  rowListSlots: (e) => (e.name === 'a:tr' || isTimelineItem(e) ? rowListSlots(e) : null),
  rowParagraphs: (tr) => paragraphsOf(tr),
  isParagraph: (e) => e.name === 'a:p',
  intoParagraphs: false,
  skipped: () => false,
  names: (p) => matchesOf(atomsOf(p)).flatMap((m) => (m.name ? [m.name] : [])),
  valueNodes: 3,
};

export class DrawingRenderer {
  readonly report: RenderReport = { filled: [], missing: [], unbound: [], leftover: [] };
  /**
   * FMT-PPTX : sceau de la génération pour la présentation produite (jamais l'aperçu) : chaque valeur insérée est
   * encadrée de ses repères ; `null` : aucun repère.
   */
  markers: string | null = null;
  /** Tableaux de la dernière partie remplie dont une liste a ajouté des lignes (D-671). */
  grown: GrownRows[] = [];
  private readonly plan: RenderBudget;
  /** Colonnes écrites en toutes lettres, avec leurs repères ; colonnes montrées sans l'être (graphique, fin d'une longue frise). */
  private readonly written = new Set<string>();
  private readonly drawn = new Set<string>();
  private readonly cut = new Set<string>();

  constructor(
    private readonly model: RenderModel,
    private readonly budget = new RenderBudget(),
  ) {
    this.plan = new RenderBudget(budget.maxChars, budget.maxNodes);
  }

  private value(cell: RenderCell, rPr: XmlElement | undefined, where: { slot: string; rowKey: string | null; column: string | null }): XmlNode[] {
    if (cell.text === null) this.report.missing.push({ ...where, label: cell.label });
    else if (!this.report.filled.includes(where.slot)) this.report.filled.push(where.slot);
    if (this.markers !== null) this.written.add(where.column ? `${where.slot}.${where.column}` : where.slot);
    const text = cell.text === null ? emptyText(cell.label, cell.empty ?? 'mark') : cell.text;
    const spans = setsOwnForm(rPr) ? null : cellSpans(cell);
    const out = spans ? spanRuns(spans, rPr) : textRuns(text, rPr);
    // FMT-PPTX, relance 1 (m1) : les caractères des repères comptent dans le budget du rendu.
    if (this.markers !== null) this.budget.spend(markValueRuns(out, where, this.markers));
    this.budget.spend(text.length, out.reduce((n, x) => n + (x.type === 'element' ? elementNodeCount(x) : 1), 0));
    return out;
  }

  private scalar(m: Match, rPr: XmlElement | undefined): XmlNode[] | null {
    if (!m.name) return null;
    if (m.name.column) {
      const list = this.model.lists[m.name.slot];
      return this.value({ text: null, label: list ? `${list.label} — ${m.name.column}` : `${m.name.slot}.${m.name.column}` }, rPr, { slot: m.name.slot, rowKey: null, column: m.name.column });
    }
    const cell = this.model.scalars[m.name.slot];
    if (!cell && !this.report.unbound.includes(m.name.slot)) this.report.unbound.push(m.name.slot);
    return this.value(cell ?? { text: null, label: m.name.slot }, rPr, { slot: m.name.slot, rowKey: null, column: null });
  }

  private renderRow(tr: XmlElement, slot: string, rows = this.model.lists[slot]?.rows ?? []): XmlElement[] {
    const list = this.model.lists[slot];
    const fill = (clone: XmlElement, cellOf: (column: string, rPr: XmlElement | undefined) => XmlNode[]) => {
      for (const p of paragraphsOf(clone)) rewriteParagraph(p, (m, rPr) => (m.name?.slot === slot && m.name.column ? cellOf(m.name.column, rPr) : this.scalar(m, rPr)));
      return clone;
    };
    if (!list) {
      if (!this.report.unbound.includes(slot)) this.report.unbound.push(slot);
      return [fill(cloneNode(tr), (column, rPr) => this.value({ text: null, label: `${slot}.${column}` }, rPr, { slot, rowKey: null, column }))];
    }
    if (rows.length === 0) {
      let first = true;
      const clone = fill(cloneNode(tr), (_c, rPr) => {
        const nodes = first ? textRuns(emptyListText(list), rPr) : [];
        first = false;
        return nodes;
      });
      if (!this.report.filled.includes(slot)) this.report.filled.push(slot);
      return [clone];
    }
    const rowSize = elementTextSize(tr);
    const rowNodes = elementNodeCount(tr);
    return rows.map((row) => {
      this.budget.spend(rowSize, rowNodes);
      return fill(cloneNode(tr), (column, rPr) => this.value(row.cells[column] ?? { text: null, label: `${list.label} — ${column}` }, rPr, { slot, rowKey: row.key, column }));
    });
  }

  /** Frise (D-694) : un élément par ligne, rangés sur sa largeur. */
  private renderTimeline(item: XmlElement, slot: string): XmlElement[] {
    const zone = timelineDate(item);
    const columns = (e: XmlElement) => paragraphsOf(e).flatMap((p) => matchesOf(atomsOf(p)).flatMap((m) => (m.name?.slot === slot && m.name.column ? [m.name.column] : [])));
    const rows = this.model.lists[slot]?.rows ?? [];
    const dateColumn = (zone && columns(zone)[0]) ?? null;
    const words = paragraphsOf(item).flatMap((p) =>
      matchesOf(atomsOf(p)).flatMap((m): TimelineWord[] => {
        const column = m.name?.slot === slot ? m.name.column : undefined;
        const texts = column ? timelineRows(rows, dateColumn).shown.flatMap((r) => (r.cells[column]?.text ?? '').split(/\s+/)) : [];
        return [{ signs: Math.max(0, ...texts.map((t) => [...t].length)), size: sizeOf(p) }];
      }),
    );
    const room = timelineRoom(item, rows.length, words);
    const { shown, more } = timelineRows(rows, dateColumn, room.max);
    const made = this.renderRow(item, slot, shown);
    if (more > 0) {
      made.push(moreItem(made.at(-1)!, more));
      for (const c of columns(item)) this.cut.add(`${slot}.${c}`);
    }
    layTimeline(made, room.scale, () => ++this.lastId);
    return made;
  }
  /** Identifiants des formes ajoutées : loin de ceux d'un modèle, uniques dans le fichier. */
  private lastId = 100_000;

  /** Remplit une partie de graphique (D-694). Rien n'y est repéré : la relecture ne compare ces données qu'à celles du projet. */
  renderChart(doc: XmlDocument): void {
    const marked = this.markers;
    this.markers = null;
    for (const p of paragraphsOf(rootElement(doc))) for (const m of matchesOf(atomsOf(p))) if (m.name && !m.name.column) this.drawn.add(m.name.slot);
    this.renderPart(doc);
    this.markers = marked;
    for (const c of fillCharts(doc, this.model, EMPTY_LIST_TEXT)) {
      if (c.state === 'unbound') {
        if (!this.report.unbound.includes(c.slot)) this.report.unbound.push(c.slot);
        continue;
      }
      if (!this.report.filled.includes(c.slot)) this.report.filled.push(c.slot);
      for (const column of [c.category, c.sum]) if (column !== null) this.drawn.add(`${c.slot}.${column}`);
    }
  }

  /** À lire une fois toutes les parties remplies : ce que le fichier montre sans qu'on puisse l'y relire. */
  unread(): string[] {
    return [...new Set([...[...this.drawn].filter((x) => !this.written.has(x)), ...this.cut])];
  }

  private renderContainer(container: XmlElement): void {
    const out: XmlNode[] = [];
    for (const c of container.children) {
      if (c.type === 'element' && isTimelineItem(c)) {
        const slot = rowListSlots(c)[0];
        if (slot !== undefined) {
          out.push(...this.renderTimeline(c, slot));
          continue;
        }
      }
      if (c.type === 'element' && c.name === 'a:tr') {
        const slots = rowListSlots(c);
        if (slots.length) {
          const made = this.renderRow(c, slots[0]!);
          if (made.length > 1 && container.name === 'a:tbl') this.grown.push({ table: container, from: out.filter((x) => x.type === 'element' && x.name === 'a:tr').length, count: made.length });
          out.push(...made);
          continue;
        }
      }
      if (c.type === 'element' && c.name === 'a:p') rewriteParagraph(c, (m, rPr) => this.scalar(m, rPr));
      else if (c.type === 'element') this.renderContainer(c);
      out.push(c);
    }
    container.children = out;
  }

  /**
   * FMT-PPTX, relance 1 (m1) : plan d'une présentation repérée : chaque valeur compte aussi les nœuds de ses deux repères,
   * et le texte exact des repères (étiquette de chaque ligne de liste comprise) est dépensé dans le budget du plan.
   */
  private markedPlan(seal: string): RenderPlanEngine {
    let row: { slot: string; keys: (string | null)[] } | null = null;
    const markerChars = (n: PlaceholderName, rowKey: string | null) => {
      const tag = markerTagOf({ slot: n.slot, rowKey: n.column && row && n.slot === row.slot ? rowKey : null, column: n.column ?? null });
      if (tag === null) return 0;
      const [open, close] = valueMarkers(tag, seal);
      return open.length + close.length;
    };
    return {
      ...DRAWING_PLAN,
      valueNodes: DRAWING_PLAN.valueNodes + MARKER_PLAN_NODES,
      rowListSlots: (e) => {
        row = null;
        return DRAWING_PLAN.rowListSlots(e);
      },
      rowParagraphs: (tr) => {
        const slot = DRAWING_PLAN.rowListSlots(tr)?.[0];
        const list = slot === undefined ? undefined : this.model.lists[slot];
        row = slot === undefined ? null : { slot, keys: list && list.rows.length > 0 ? list.rows.map((r) => r.key) : [null] };
        return DRAWING_PLAN.rowParagraphs(tr);
      },
      names: (p) => {
        const names = DRAWING_PLAN.names(p);
        for (const n of names) for (const k of row ? row.keys : [null]) this.plan.spend(markerChars(n, k));
        return names;
      },
    };
  }

  /** Remplit une partie DrawingML (modifiée en place). */
  renderPart(doc: XmlDocument): void {
    const root = rootElement(doc);
    this.grown = [];
    planRender(root, this.model, this.markers === null ? DRAWING_PLAN : this.markedPlan(this.markers), this.plan);
    this.renderContainer(root);
    for (const p of paragraphsOf(root)) for (const x of placeholdersIn(drawingParagraphText(p))) if (!this.report.leftover.includes(x)) this.report.leftover.push(x);
  }
}
