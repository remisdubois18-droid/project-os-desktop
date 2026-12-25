/**
 * Parties sous condition d'un modèle de texte (D-599, UC-25) : `{{si nom}}` … `{{sinon}}` … `{{fin si}}`, chaque repère seul dans son
 * paragraphe (ou seul dans une ligne de tableau, pour montrer ou cacher des lignes). Le passage se fait avant le remplissage : une partie
 * cachée n'est ni remplie, ni comptée, ni signalée comme incomplète. Logique pure, commune à Word et à ODF.
 */
import { foldText } from '../domain/text';
import { parsePlaceholder, PLACEHOLDER_RE, type PlaceholderName } from './wordml-slots';
import type { RenderModel } from './wordml-render';
import { elements, type XmlElement, type XmlNode } from './xml';

export interface SectionTest {
  slot: string;
  /** `{{si liste.colonne}}` : dit que la donnée est une liste, quand rien d'autre dans le modèle ne le dit. */
  column: string | null;
  /** `{{si pas nom}}`, ou `≠`. */
  negated: boolean;
  /** Valeur attendue ; `null` : la donnée est remplie. */
  value: string | null;
  /** Texte de la condition, tel qu'écrit dans le modèle. */
  text: string;
}

export type SectionMarker = { kind: 'if'; test: SectionTest } | { kind: 'else' } | { kind: 'end' } | { kind: 'bad'; text: string };

/** Parties placées l'une dans l'autre, au plus. */
export const MAX_SECTION_DEPTH = 50;
/** Problèmes dits, au plus : au-delà, ils n'apprennent plus rien. */
const MAX_PROBLEMS = 50;
/** Parties décrites au compte rendu, au plus. */
const MAX_REPORTED = 200;

/** Comparaison d'une valeur : sans accents, casse, espaces doubles ni forme d'apostrophe ; les signes comptent (`-5`, `C++`). */
const plain = (t: string): string => foldText(t).replace(/[’ʼ]/g, "'").replace(/\s+/g, ' ').trim();

/** Lit le contenu d'un `{{…}}` ; `null` : ce n'est pas un repère. `{{sinon}}` n'est un repère qu'à l'intérieur d'une partie. */
export function parseSectionMarker(inner: string): SectionMarker | null {
  const text = inner.trim().replace(/\s+/g, ' ').normalize('NFC');
  if (/^fin si$/i.test(text)) return { kind: 'end' };
  if (/^sinon$/i.test(text)) return { kind: 'else' };
  if (!/^si /i.test(text)) return null;
  const m = /^si (pas )?([^ =≠!]+) ?(?:(=|≠|!=) ?(.+))?$/i.exec(text);
  const name = m ? parsePlaceholder(m[2]!) : null;
  if (!m || !name || (m[1] && m[3]) || (name.column && m[3])) return { kind: 'bad', text };
  const value = m[4] === undefined ? null : m[4].replace(/^[«"“\s]+|[»"”\s]+$/g, '');
  if (value !== null && plain(value) === '') return { kind: 'bad', text };
  return { kind: 'if', test: { slot: name.slot, column: name.column, negated: !!m[1] || m[3] === '≠' || m[3] === '!=', value, text } };
}

/**
 * La condition est-elle remplie ? Une donnée simple l'est si elle a une valeur autre que « Non » (case décochée) ; une liste, si elle a au
 * moins une ligne. Une valeur se compare sans accents ni casse ; un nombre, avec ou sans son unité.
 */
export function sectionHolds(test: SectionTest, model: RenderModel): boolean {
  const list = model.lists[test.slot];
  const cell = model.scalars[test.slot];
  const text = cell?.text ?? null;
  const expected = test.value === null ? null : plain(test.value);
  const holds = expected !== null ? [text, cell?.bare].some((t) => typeof t === 'string' && plain(t) === expected) : list ? list.rows.length > 0 : text !== null && text.trim() !== '' && plain(text) !== 'non';
  return holds !== test.negated;
}

/** Ce qui dépend du format du fichier. */
export interface SectionEngine {
  isParagraph(e: XmlElement): boolean;
  isRow(e: XmlElement): boolean;
  /** Tableau, ou groupe de lignes : retiré s'il perd toutes ses lignes. */
  holdsRows(e: XmlElement): boolean;
  isTable(e: XmlElement): boolean;
  /** Enveloppe sans mise en forme propre (contrôle de contenu) : ce qu'elle contient compte comme placé à côté. */
  wraps(e: XmlElement): boolean;
  skipped(e: XmlElement): boolean;
  /** Texte du paragraphe, sans ses paragraphes imbriqués. */
  text(p: XmlElement): string;
  /** Le paragraphe porte autre chose que du texte (image, saut de page, appel de note, champ) : il ne peut pas être retiré. */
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
  /** Notes appelées par ce passage, rangées ailleurs dans le fichier. */
  notes(nodes: readonly XmlNode[]): string[];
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

const ALONE = 'seul sur sa ligne, sans image, saut de page, note ni champ';

function blocksOf(container: XmlElement, engine: SectionEngine): { blocks: Block[]; markers: Set<XmlNode>; problems: string[] } {
  const blocks: Block[] = [];
  const markers = new Set<XmlNode>();
  const found = new Set<string>();
  const say = (message: string) => {
    if (found.size < MAX_PROBLEMS) found.add(message);
  };
  const open: { test: SectionTest; start: number; elseAt: number | null }[] = [];
  container.children.forEach((c, i) => {
    const m = markerOf(c, engine);
    if (!m) {
      // « sinon » est aussi un nom de champ permis : dans une partie, il ne peut être que le repère mal posé.
      if (open.length > 0 && c.type === 'element' && engine.isParagraph(c) && [...engine.text(c).matchAll(PLACEHOLDER_RE)].some((x) => parseSectionMarker(x[1]!)?.kind === 'else')) say(`Le repère « {{sinon}} » doit être ${ALONE}.`);
      return;
    }
    if (m.kind === 'else' && open.length === 0) return;
    markers.add(c);
    if (m.kind === 'bad') say(`Condition non comprise : « {{${m.text}}} ». Écrivez {{si nom}}, {{si pas nom}} ou {{si nom = valeur}}.`);
    else if (m.kind === 'if') {
      open.push({ test: m.test, start: i, elseAt: null });
      if (open.length > MAX_SECTION_DEPTH) say(`Trop de parties placées l’une dans l’autre : ${MAX_SECTION_DEPTH} au plus.`);
    } else if (m.kind === 'else') {
      const top = open[open.length - 1]!;
      if (top.elseAt !== null) say(`La partie « {{${top.test.text}}} » a deux {{sinon}} : gardez-en un.`);
      top.elseAt = i;
    } else {
      const top = open.pop();
      if (!top) say('Un {{fin si}} n’a pas de {{si …}} avant lui, au même endroit du texte.');
      else blocks.push({ ...top, end: i });
    }
  });
  for (const o of open) say(`La partie « {{${o.test.text}}} » n’est pas fermée : ajoutez {{fin si}} seul sur sa ligne, dans la même cellule. Dans LibreOffice, pas dans une liste à puces.`);
  // Une profondeur bornée borne aussi ce second examen : chaque passage est relu une fois par partie qui le contient.
  if (found.size === 0) {
    for (const b of blocks) {
      const middle = b.elseAt ?? b.end;
      for (const [from, to] of [[b.start, middle], [middle, b.end]] as const) {
        const why = engine.inseparable(container.children.slice(from + 1, to));
        if (why) say(`La partie « {{${b.test.text}}} » coupe ${why} : placez les repères avant et après, ou retirez-le.`);
      }
    }
  }
  return { blocks, markers, problems: [...found] };
}

export interface SectionInspection {
  tests: SectionTest[];
  problems: string[];
  /** Paragraphes et lignes qui sont des repères : à ne pas lire comme des emplacements. */
  markers: Set<XmlNode>;
}

/** Repères d'une partie de document (lecture seule), et ce qui empêcherait de les appliquer. */
export function inspectSections(root: XmlElement, engine: SectionEngine): SectionInspection {
  const tests: SectionTest[] = [];
  const problems = new Set<string>();
  const markers = new Set<XmlNode>();
  const say = (message: string) => {
    if (problems.size < MAX_PROBLEMS) problems.add(message);
  };
  const visit = (container: XmlElement) => {
    const found = blocksOf(container, engine);
    found.problems.forEach(say);
    for (const m of found.markers) markers.add(m);
    for (const b of found.blocks) tests.push(b.test);
    for (const c of elements(container)) if (!found.markers.has(c) && !engine.skipped(c)) visit(c);
  };
  visit(root);
  // Un repère au milieu d'un texte n'est jamais appliqué : dit, pas ignoré.
  const read = new Set([...markers].flatMap((x) => (x.type === 'element' ? own(x, engine) : [])));
  for (const p of own(root, engine)) {
    if (read.has(p)) continue;
    for (const m of engine.text(p).matchAll(PLACEHOLDER_RE)) {
      const marker = parseSectionMarker(m[1]!);
      if (marker && marker.kind !== 'else') say(`Le repère « ${m[0]} » doit être ${ALONE}.`);
    }
  }
  return { tests, problems: [...problems], markers };
}

/** Applique les conditions d'un document, partie après partie, et retient ce que le rendu ne montrera pas. */
export class SectionPass {
  readonly parts: { condition: string; shown: boolean }[] = [];
  /** Données de condition sans correspondance. */
  readonly unbound = new Set<string>();
  /** Notes dont l'appel a été retiré. */
  readonly notes = new Set<string>();
  private readonly dropped = new Set<string>();
  private readonly shown = new Set<string>();

  constructor(
    private readonly model: RenderModel,
    /** Remplacé pour chaque partie quand il dépend de ses styles (ODF). */
    public engine: SectionEngine,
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

  /** Emplacements d'un contenu retiré. */
  drop(e: XmlElement): void {
    for (const p of own(e, this.engine)) for (const n of this.engine.names(p)) this.dropped.add(keyOf(n));
  }

  apply(container: XmlElement): void {
    const { blocks, problems } = blocksOf(container, this.engine);
    // Repères mal posés : laissés visibles, et signalés par le contrôle d'après rendu.
    if (blocks.length > 0 && problems.length === 0) this.cut(container, blocks);
    const emptied = new Set<XmlNode>();
    for (const c of elements(container)) {
      if (this.engine.skipped(c)) continue;
      const rows = (this.engine.holdsRows(c) || this.engine.wraps(c)) && hasRow(c, this.engine);
      this.apply(c);
      if (rows && !hasRow(c, this.engine)) emptied.add(c);
    }
    // Un tableau sans aucune ligne n'est pas un fichier valable : il part avec sa dernière ligne.
    if (emptied.size > 0) container.children = container.children.flatMap((c) => (!emptied.has(c) ? [c] : this.engine.isTable(c as XmlElement) && this.engine.tablesMerge ? [this.engine.emptyParagraph()] : []));
  }

  private cut(container: XmlElement, blocks: Block[]): void {
    const engine = this.engine;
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
      if (b.test.column) this.dropped.add(keyOf(b.test));
      if (inHidden) continue;
      if (!this.model.scalars[b.test.slot] && !this.model.lists[b.test.slot]) this.unbound.add(b.test.slot);
      const holds = sectionHolds(b.test, this.model);
      if (this.parts.length < MAX_REPORTED) this.parts.push({ condition: b.test.text, shown: holds });
      const middle = b.elseAt ?? b.end;
      for (let i = holds ? middle : b.start; i < (holds ? b.end : middle); i++) removed.add(i);
    }
    const out: XmlNode[] = [];
    let gap: XmlNode[] = [];
    /** Dernier contenu gardé (les signets ne séparent rien), et retrait fait depuis. */
    let last: XmlElement | null = null;
    let cutSince = false;
    const close = () => {
      if (gap.length === 0) return;
      for (const n of engine.remains(gap)) {
        out.push(n);
        if (n.type === 'element' && engine.isParagraph(n)) last = n;
      }
      gap = [];
      cutSince = true;
    };
    container.children.forEach((c, i) => {
      if (removed.has(i)) {
        gap.push(c);
        if (markers.has(i) || c.type !== 'element') return;
        this.drop(c);
        for (const id of engine.notes([c])) this.notes.add(id);
        return;
      }
      if (c.type === 'element') {
        close();
        if (engine.isParagraph(c) || engine.isTable(c) || engine.wraps(c)) {
          if (engine.tablesMerge && cutSince && engine.isTable(c) && last && engine.isTable(last)) out.push(engine.emptyParagraph());
          last = c;
          cutSince = false;
        }
      }
      out.push(c);
    });
    close();
    const end = last as XmlElement | null;
    // Une cellule finit par un paragraphe ; un contrôle de contenu vidé de ses paragraphes en garde un.
    const hadParagraph = container.children.some((c, i) => removed.has(i) && c.type === 'element' && engine.isParagraph(c));
    if (engine.needsParagraph(container) ? !end || engine.isTable(end) : engine.wraps(container) && hadParagraph && !end) out.push(engine.emptyParagraph());
    container.children = out;
  }
}

/** Clé d'un emplacement : `nom` ou `liste.colonne`. */
const keyOf = (n: PlaceholderName): string => (n.column ? `${n.slot}.${n.column}` : n.slot);

/** L'élément a-t-il au moins une ligne à lui, directement ou dans un groupe de lignes ou une enveloppe ? Un tableau placé dedans ne compte pas. */
function hasRow(e: XmlElement, engine: SectionEngine): boolean {
  return elements(e).some((c) => engine.isRow(c) || (!engine.isTable(c) && (engine.holdsRows(c) || engine.wraps(c)) && hasRow(c, engine)));
}
