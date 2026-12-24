/**
 * Parties sous condition d'un modèle de texte (D-599, UC-25) : `{{si nom}}` … `{{sinon}}` … `{{fin si}}`, chaque repère seul dans son
 * paragraphe (ou seul dans une ligne de tableau, pour montrer ou cacher des lignes). Le passage se fait avant le remplissage : une partie
 * cachée n'est ni remplie, ni comptée, ni signalée comme incomplète. Logique pure, commune à Word et à ODF.
 */
import { normalizeLabel } from '../domain/text';
import { parsePlaceholder, PLACEHOLDER_RE, type PlaceholderName } from './wordml-slots';
import type { RenderModel } from './wordml-render';
import { elements, type XmlElement, type XmlNode } from './xml';

export interface SectionTest {
  slot: string;
  /** `{{si pas nom}}`, ou `≠`. */
  negated: boolean;
  /** Valeur attendue ; `null` : la donnée est remplie. */
  value: string | null;
  /** Texte de la condition, tel qu'écrit dans le modèle. */
  text: string;
}

export type SectionMarker = { kind: 'if'; test: SectionTest } | { kind: 'else' } | { kind: 'end' } | { kind: 'bad'; text: string };

/** Lit le contenu d'un `{{…}}` ; `null` : ce n'est pas un repère. `{{sinon}}` n'est un repère qu'à l'intérieur d'une partie. */
export function parseSectionMarker(inner: string): SectionMarker | null {
  const text = inner.trim().replace(/\s+/g, ' ').normalize('NFC');
  if (/^fin si$/i.test(text)) return { kind: 'end' };
  if (/^sinon$/i.test(text)) return { kind: 'else' };
  if (!/^si /i.test(text)) return null;
  const m = /^si (pas )?([^ =≠!]+) ?(?:(=|≠|!=) ?(.+))?$/i.exec(text);
  const name = m ? parsePlaceholder(m[2]!) : null;
  if (!m || !name || name.column || (m[1] && m[3])) return { kind: 'bad', text };
  const value = m[4] === undefined ? null : m[4].replace(/^[«"“\s]+|[»"”\s]+$/g, '');
  if (value !== null && normalizeLabel(value) === '') return { kind: 'bad', text };
  return { kind: 'if', test: { slot: name.slot, negated: !!m[1] || m[3] === '≠' || m[3] === '!=', value, text } };
}

/**
 * La condition est-elle remplie ? Une donnée simple l'est si elle a une valeur autre que « Non » (case décochée) ; une liste, si elle a au
 * moins une ligne. Une valeur se compare sans accents ni casse.
 */
export function sectionHolds(test: SectionTest, model: RenderModel): boolean {
  const list = model.lists[test.slot];
  const text = model.scalars[test.slot]?.text ?? null;
  const holds = test.value !== null ? text !== null && normalizeLabel(text) === normalizeLabel(test.value) : list ? list.rows.length > 0 : text !== null && text.trim() !== '' && normalizeLabel(text) !== 'non';
  return holds !== test.negated;
}

/** Ce qui dépend du format du fichier. */
export interface SectionEngine {
  isParagraph(e: XmlElement): boolean;
  isRow(e: XmlElement): boolean;
  /** Tableau, ou groupe de lignes : retiré s'il perd toutes ses lignes. */
  holdsRows(e: XmlElement): boolean;
  isTable(e: XmlElement): boolean;
  skipped(e: XmlElement): boolean;
  /** Texte du paragraphe, sans ses paragraphes imbriqués. */
  text(p: XmlElement): string;
  /** Le paragraphe porte autre chose que du texte (image, dessin). */
  hasObjects(p: XmlElement): boolean;
  /** Conteneur qui doit garder un paragraphe à la fin (cellule, zone de texte…). */
  needsParagraph(e: XmlElement): boolean;
  /** Deux tableaux qui se touchent n'en font plus qu'un. */
  tablesMerge: boolean;
  emptyParagraph(): XmlElement;
  /** Ce qui reste d'un passage retiré : saut de section, signets qui s'ouvrent ou se ferment ailleurs. */
  remains(removed: readonly XmlNode[]): XmlNode[];
  /** Raison pour laquelle ce passage ne peut pas être retiré ; `null` : il peut l'être. */
  inseparable(nodes: readonly XmlNode[]): string | null;
  /** Emplacements du paragraphe. */
  names(p: XmlElement): PlaceholderName[];
}

interface Block {
  test: SectionTest;
  start: number;
  elseAt: number | null;
  end: number;
}

const own = (e: XmlElement, engine: SectionEngine): XmlElement[] => {
  const out: XmlElement[] = [];
  const visit = (x: XmlElement) => {
    for (const c of elements(x)) {
      if (engine.skipped(c)) continue;
      if (engine.isParagraph(c)) out.push(c);
      visit(c);
    }
  };
  if (engine.isParagraph(e)) out.push(e);
  visit(e);
  return out;
};

/** Repère porté par un enfant d'un conteneur : un paragraphe, ou une ligne de tableau, dont c'est tout le contenu. */
function markerOf(c: XmlNode, engine: SectionEngine): SectionMarker | null {
  if (c.type !== 'element' || !(engine.isParagraph(c) || engine.isRow(c))) return null;
  const paragraphs = own(c, engine);
  if (engine.isRow(c)) {
    // Longue ligne : lue seulement tant qu'elle peut n'être qu'un repère.
    if (paragraphs.filter((p) => engine.text(p).trim() !== '').length !== 1) return null;
  }
  const text = paragraphs.map((p) => engine.text(p)).join('').trim();
  if (!text.startsWith('{{') || !text.endsWith('}}') || text.indexOf('{{', 2) >= 0) return null;
  const marker = parseSectionMarker(text.slice(2, -2));
  return marker && !paragraphs.some((p) => engine.hasObjects(p)) ? marker : null;
}

function blocksOf(container: XmlElement, engine: SectionEngine): { blocks: Block[]; markers: Set<XmlNode>; problems: string[] } {
  const blocks: Block[] = [];
  const markers = new Set<XmlNode>();
  const problems: string[] = [];
  const open: { test: SectionTest; start: number; elseAt: number | null }[] = [];
  container.children.forEach((c, i) => {
    const m = markerOf(c, engine);
    if (!m || (m.kind === 'else' && open.length === 0)) return;
    markers.add(c);
    if (m.kind === 'bad') problems.push(`Condition non comprise : « {{${m.text}}} ». Écrivez {{si nom}}, {{si pas nom}} ou {{si nom = valeur}}.`);
    else if (m.kind === 'if') open.push({ test: m.test, start: i, elseAt: null });
    else if (m.kind === 'else') {
      const top = open[open.length - 1]!;
      if (top.elseAt !== null) problems.push(`La partie « {{${top.test.text}}} » a deux {{sinon}} : gardez-en un.`);
      top.elseAt = i;
    } else {
      const top = open.pop();
      if (!top) problems.push('Un {{fin si}} n’a pas de {{si …}} avant lui, au même endroit du texte.');
      else blocks.push({ ...top, end: i });
    }
  });
  for (const o of open) problems.push(`La partie « {{${o.test.text}}} » n’est pas fermée : ajoutez {{fin si}} seul sur sa ligne, au même endroit (même cellule, même liste).`);
  for (const b of blocks) {
    const middle = b.elseAt ?? b.end;
    for (const [from, to] of [[b.start, middle], [middle, b.end]] as const) {
      const why = engine.inseparable(container.children.slice(from + 1, to));
      if (why) problems.push(`La partie « {{${b.test.text}}} » coupe ${why} : placez les repères avant et après, ou retirez-le.`);
    }
  }
  return { blocks, markers, problems };
}

export interface SectionInspection {
  tests: string[];
  problems: string[];
  /** Paragraphes et lignes qui sont des repères : à ne pas lire comme des emplacements. */
  markers: Set<XmlNode>;
}

/** Repères d'une partie de document (lecture seule), et ce qui empêcherait de les appliquer. */
export function inspectSections(root: XmlElement, engine: SectionEngine): SectionInspection {
  const out: SectionInspection = { tests: [], problems: [], markers: new Set() };
  const visit = (container: XmlElement) => {
    const { blocks, markers, problems } = blocksOf(container, engine);
    out.problems.push(...problems);
    for (const m of markers) out.markers.add(m);
    for (const b of blocks) out.tests.push(b.test.slot);
    for (const c of elements(container)) if (!markers.has(c) && !engine.skipped(c)) visit(c);
  };
  visit(root);
  // Un repère au milieu d'un texte n'est jamais appliqué : dit, pas ignoré.
  const read = new Set([...out.markers].flatMap((x) => (x.type === 'element' ? own(x, engine) : [])));
  for (const p of own(root, engine)) {
    if (read.has(p)) continue;
    for (const m of engine.text(p).matchAll(PLACEHOLDER_RE)) {
      const marker = parseSectionMarker(m[1]!);
      if (marker && marker.kind !== 'else') out.problems.push(`Le repère « ${m[0]} » doit être seul sur sa ligne.`);
    }
  }
  return out;
}

/** Applique les conditions d'un document, partie après partie, et retient ce que le rendu ne montrera pas. */
export class SectionPass {
  readonly parts: { condition: string; shown: boolean }[] = [];
  readonly unbound: string[] = [];
  private readonly dropped = new Set<string>();
  private readonly shown = new Set<string>();

  constructor(
    private readonly model: RenderModel,
    private readonly engine: SectionEngine,
  ) {}

  /** Emplacements lus par une condition ou restés dans une partie cachée, et montrés nulle part ailleurs. */
  hidden(): string[] {
    return [...this.dropped].filter((k) => !this.shown.has(k)).sort();
  }

  /** Emplacement que le rendu écrira (appelé par le plan du rendu). */
  note(names: PlaceholderName[]): PlaceholderName[] {
    for (const n of names) this.shown.add(keyOf(n));
    return names;
  }

  apply(container: XmlElement): void {
    const { blocks, problems } = blocksOf(container, this.engine);
    // Repères mal posés : laissés visibles, et signalés par le contrôle d'après rendu.
    if (blocks.length > 0 && problems.length === 0) this.cut(container, blocks);
    const emptied = new Set<XmlNode>();
    for (const c of elements(container)) {
      if (this.engine.skipped(c)) continue;
      const rows = this.engine.holdsRows(c) && hasRow(c, this.engine);
      this.apply(c);
      if (rows && !hasRow(c, this.engine)) emptied.add(c);
    }
    // Un tableau sans aucune ligne n'est pas un fichier valable : il part avec sa dernière ligne.
    if (emptied.size > 0) container.children = container.children.flatMap((c) => (!emptied.has(c) ? [c] : this.engine.isTable(c as XmlElement) && this.engine.tablesMerge ? [this.engine.emptyParagraph()] : []));
  }

  private cut(container: XmlElement, blocks: Block[]): void {
    const removed = new Set<number>();
    const markers = new Set<number>();
    // De l'extérieur vers l'intérieur : une condition placée dans une partie cachée n'est pas évaluée.
    for (const b of [...blocks].sort((x, y) => x.start - y.start)) {
      const inHidden = removed.has(b.start);
      for (const i of [b.start, b.end, ...(b.elseAt === null ? [] : [b.elseAt])]) {
        markers.add(i);
        removed.add(i);
      }
      this.dropped.add(b.test.slot);
      if (inHidden) continue;
      if (!this.model.scalars[b.test.slot] && !this.model.lists[b.test.slot] && !this.unbound.includes(b.test.slot)) this.unbound.push(b.test.slot);
      const holds = sectionHolds(b.test, this.model);
      this.parts.push({ condition: b.test.text, shown: holds });
      const middle = b.elseAt ?? b.end;
      for (let i = holds ? middle : b.start; i < (holds ? b.end : middle); i++) removed.add(i);
    }
    const out: XmlNode[] = [];
    let gap: XmlNode[] = [];
    const isTable = (n: XmlNode | undefined) => n?.type === 'element' && this.engine.isTable(n);
    const lastElement = () => [...out].reverse().find((n) => n.type === 'element');
    const close = (next?: XmlNode) => {
      if (gap.length === 0) return;
      out.push(...this.engine.remains(gap));
      if (this.engine.tablesMerge && isTable(next) && isTable(lastElement())) out.push(this.engine.emptyParagraph());
      gap = [];
    };
    container.children.forEach((c, i) => {
      if (!removed.has(i)) {
        if (c.type === 'element') close(c);
        out.push(c);
        return;
      }
      gap.push(c);
      if (!markers.has(i) && c.type === 'element') for (const p of own(c, this.engine)) for (const n of this.engine.names(p)) this.dropped.add(keyOf(n));
    });
    close();
    const last = [...out].reverse().find((n): n is XmlElement => n.type === 'element');
    if (this.engine.needsParagraph(container) && !(last && this.engine.isParagraph(last))) out.push(this.engine.emptyParagraph());
    container.children = out;
  }
}

/** Clé d'un emplacement : `nom` ou `liste.colonne`. */
const keyOf = (n: PlaceholderName): string => (n.column ? `${n.slot}.${n.column}` : n.slot);

function hasRow(e: XmlElement, engine: SectionEngine): boolean {
  return elements(e).some((c) => engine.isRow(c) || (engine.holdsRows(c) && hasRow(c, engine)));
}
