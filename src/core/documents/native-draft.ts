/**
 * Brouillon d'une page (D-590) : les blocs à l'écran, chacun avec son rang dans la version de départ. Lu par l'éditeur, par la demande
 * d'enregistrement (`nativeEdits`), par la fusion (`draftForMerge`) et par la fusion de deux versions enregistrées. Logique pure, sans
 * Lexical : l'éditeur (`PageEditorCore.tsx`) est chargé à la demande.
 */
import type { LiveData } from '../contracts/api/documents-live';
import { liveChartTable } from './wordml-live';
import type { NativeBlock, NativeDocument, NativeEditBlock, NativeSpan } from '../contracts/api/documents';
import type { NativeMergeMine } from './native-merge';
import { joinSpans } from './native-spans';

export type TableBlock = Extract<NativeBlock, { kind: 'table' }>;

/** Rangs de départ d'un tableau : chaque ligne et chaque colonne garde le sien, ses valeurs reliées gardent ainsi leur lien. */
export interface TableRanks {
  rowsFrom?: (number | null)[];
  columnsFrom?: (number | null)[];
}

/** Bloc du brouillon : rang dans la version de départ (`null` : nouveau), bloc courant, modifié ou non. */
export interface DraftBlock extends TableRanks {
  key: string;
  from: number | null;
  /** Bloc nouveau : rang du bloc de départ dont il prend la mise en forme de Word. */
  like?: number;
  /** Fusion : rang de départ d'un bloc déplacé (`mergeDraft`). */
  movedFrom?: number;
  block: NativeBlock;
  dirty: boolean;
}

const ranks = (n: number): number[] => Array.from({ length: n }, (_, i) => i);
export const tableRanks = (b: NativeBlock): TableRanks => (b.kind === 'table' ? { rowsFrom: ranks(b.rows.length), columnsFrom: ranks(b.columns.length) } : {});

/** Brouillon de départ d'une version lue. */
export function initialDraft(doc: Pick<NativeDocument, 'blocks'>): DraftBlock[] {
  return doc.blocks.map((block, i) => ({ key: `b${i}`, from: i, block, dirty: false, ...tableRanks(block) }));
}

/** Passages réunis ; un saut de ligne n'a pas de mise en forme visible, il prend celle du passage qui le précède. */
export function flowSpans(spans: readonly NativeSpan[]): NativeSpan[] {
  const out: NativeSpan[] = [];
  for (const s of spans) {
    for (const piece of s.text.split(/(\n)/)) {
      const before = out[out.length - 1];
      if (piece === '\n') out.push(before ? { ...before, text: piece } : { kind: 'text', text: piece });
      else if (piece) out.push({ ...s, text: piece });
    }
  }
  return joinSpans(out);
}

/** Ce que la personne voit d'un bloc : deux blocs de même contenu ont le même. Numéro de liste et style de Word n'y entrent pas. */
export function contentOf(b: NativeBlock): string {
  switch (b.kind) {
    case 'title':
    case 'heading':
      return JSON.stringify([b.kind, b.text, b.kind === 'heading' ? (b.level ?? 0) : 0, b.align ?? '']);
    case 'field':
      return JSON.stringify([b.kind, b.label, b.text]);
    case 'text':
      return JSON.stringify([b.kind, b.text, b.role ?? '', b.depth ?? 0, b.links.length ? [] : flowSpans(b.spans).map((s) => [s.kind, s.text, s.plus ?? [], s.href ?? '', s.color ?? '', s.fill ?? '', ...(s.size ? [s.size] : [])]), b.align ?? '']);
    case 'table':
      return JSON.stringify([b.kind, b.columns, b.rows.map((r) => r.cells), ...(b.look && Object.keys(b.look).length ? [b.look.fill ?? '', b.look.lines ?? '', !!b.look.plain, b.look.widths ?? [], ...(b.look.even ? [true] : [])] : [])]);
    case 'divider':
      return JSON.stringify([b.kind, !!b.page]);
    case 'image':
      return JSON.stringify([b.kind, b.picture, b.alt, b.width, b.height, b.align ?? '', ...(b.wrap ? [b.wrap] : [])]);
    // Ses données suivent le projet : seul ce que la personne a choisi compte comme un changement.
    case 'live':
      return JSON.stringify([b.kind, b.source ?? b.data, !!b.elsewhere]);
    case 'locked':
      return JSON.stringify([b.kind, b.reason, b.preview]);
  }
}

const straight = (list: readonly (number | null)[] | undefined, length: number) => !list || (list.length === length && list.every((n, i) => n === i));

/** Le bloc diffère-t-il de celui de la version de départ (contenu, ou lignes et colonnes déplacées) ? */
export function differs(d: Pick<DraftBlock, 'block'> & TableRanks, origin: NativeBlock | undefined): boolean {
  if (!origin || contentOf(d.block) !== contentOf(origin)) return true;
  return origin.kind === 'table' && !(straight(d.rowsFrom, origin.rows.length) && straight(d.columnsFrom, origin.columns.length));
}

/** Quelque chose a-t-il changé depuis la version de départ ? */
export const draftChanged = (draft: readonly DraftBlock[], blocks: readonly NativeBlock[]): boolean => draft.length !== blocks.length || draft.some((d, i) => d.dirty || d.from !== i);

/**
 * Demande d'un bloc du brouillon. Sans `at` : un bloc inchangé est gardé à l'octet (`keep`), un bloc modifié ou nouveau est réécrit
 * avec son rang de départ. Avec `at` (fusion, Doc-H) : le bloc est réécrit avec ce rang dans la version arrivée (tableau identique à
 * celui de départ : rangs de lignes gardés), ou sans aucun rang (`null` : valeurs reliées jamais rattachées à un autre texte).
 */
export function draftEdit(d: DraftBlock, at?: number | null): NativeEditBlock {
  const merging = at !== undefined;
  const start = merging ? at : d.from;
  const from = start === null ? (!merging && d.like !== undefined ? { like: d.like } : {}) : { from: start };
  if (!merging && !d.dirty && d.from !== null) return { kind: 'keep', from: d.from };
  const b = d.block;
  const aligned = 'align' in b && b.align ? { align: b.align } : {};
  switch (b.kind) {
    case 'title':
      return { kind: 'title', text: b.text, ...aligned, ...from };
    case 'heading':
      return { kind: 'heading', text: b.text, ...(b.level ? { level: b.level } : {}), ...aligned, ...from };
    case 'field':
      return { kind: 'field', label: b.label, text: b.text, ...(start === null ? {} : { from: start }) };
    case 'text':
      if (b.links.length > 0) return { kind: 'text', text: b.text, ...from };
      return { kind: 'text', text: b.text, spans: flowSpans(b.spans), ...(b.role ? { role: b.role, ...(b.depth ? { depth: b.depth } : {}) } : {}), ...aligned, ...from };
    case 'table': {
      const columnsFrom = d.columnsFrom;
      return {
        kind: 'table',
        columns: b.columns,
        ...(b.look ? { look: b.look } : {}),
        ...(start !== null && columnsFrom && !straight(columnsFrom, b.columns.length) ? { columnsFrom } : {}),
        rows: b.rows.map((r, n) => {
          const row = d.rowsFrom?.[n] ?? null;
          return { cells: r.cells, ...(row !== null && start !== null ? { from: row } : {}) };
        }),
        ...(start === null ? {} : { from: start }),
      };
    }
    case 'divider':
      return start === null ? { kind: 'divider', ...(b.page ? { page: true as const } : {}) } : { kind: 'keep', from: start };
    case 'image':
      return { kind: 'image', picture: b.picture, alt: b.alt, width: b.width, height: b.height, ...aligned, ...(b.wrap ? { wrap: b.wrap } : {}), ...(start === null ? {} : { from: start }) };
    case 'live':
      if (b.source && !b.elsewhere) return { kind: 'live', source: b.source, ...(start === null ? {} : { from: start }) };
      if (start !== null) return { kind: 'keep', from: start };
      // Réglé ailleurs, ou réglages perdus : ses valeurs restent, plus rien ne les met à jour.
      return frozenEdit(b.data);
    case 'locked':
      // natif-vues (CH-389), comme `savedMergeEdit` de doc-h2 : un passage verrouillé n'est jamais réécrit ; sans rang, aucun
      // autre passage (le rang 0) n'est gardé à sa place.
      if (start === null) throw new Error('Passage verrouillé sans rang dans la version de départ : jamais recopié ni remplacé par un autre passage.');
      return { kind: 'keep', from: start };
  }
}

function frozenEdit(d: LiveData): NativeEditBlock {
  const table = d.body.kind === 'chart' ? liveChartTable(d.body.chart) : d.body.kind === 'table' ? d.body : null;
  return table ? { kind: 'table', columns: table.columns, rows: table.rows.map((cells) => ({ cells })) } : { kind: 'text', text: [d.title, 'text' in d.body ? d.body.text : ''].filter(Boolean).join(' : ') };
}

/** Demande d'enregistrement : un bloc inchangé est gardé à l'octet (`keep`), un bloc modifié ou nouveau est réécrit. */
export function nativeEdits(draft: readonly DraftBlock[]): NativeEditBlock[] {
  return draft.map((d) => draftEdit(d));
}

/** Rangs qui restent dans l'ordre de la version de départ (plus longue suite croissante) : les autres blocs ont été déplacés. */
export function inOrder(froms: readonly (number | null)[]): Set<number> {
  const tails: number[] = [];
  const before = new Map<number, number | null>();
  for (const f of froms) {
    if (f === null) continue;
    let at = tails.findIndex((t) => t >= f);
    if (at < 0) at = tails.length;
    before.set(f, at === 0 ? null : tails[at - 1]!);
    tails[at] = f;
  }
  const kept = new Set<number>();
  for (let f: number | null = tails[tails.length - 1] ?? null; f !== null; f = before.get(f) ?? null) kept.add(f);
  return kept;
}

/**
 * Le brouillon tel que la fusion le compare (Doc-H) : chaque bloc avec son rang de départ, dans l'ordre de la version de départ. Un bloc
 * déplacé est présenté comme retiré d'un endroit et ajouté à l'autre ; un passage verrouillé déplacé reste à la place que lui donne la
 * version arrivée. La même liste sert à écrire les blocs retenus (`draftEdit`).
 */
export function mergeDraft(draft: readonly DraftBlock[]): DraftBlock[] {
  const kept = inOrder(draft.map((d) => d.from));
  return draft.flatMap((d): DraftBlock[] => {
    if (d.from === null || kept.has(d.from)) return [d];
    return d.block.kind === 'locked' ? [] : [{ ...d, from: null, dirty: true, movedFrom: d.from }];
  });
}

/**
 * Le même texte, repéré dans une autre version que celle d'où il part (`mine` : `alignSavedVersion`) : chaque bloc et chaque ligne de tableau
 * a son rang dans la version commune d'une fusion.
 */
export function draftAgainst(draft: readonly Pick<DraftBlock, 'key' | 'block'>[], mine: readonly NativeMergeMine[]): DraftBlock[] {
  return draft.map(({ key, block }, i) => ({ key, block, from: mine[i]!.from, dirty: true, ...(block.kind === 'table' ? { rowsFrom: block.rows.map((_, n) => mine[i]!.rowsFrom?.[n] ?? null) } : {}) }));
}

/** Blocs du brouillon (`mergeDraft`) au format de la fusion. */
export function draftForMerge(draft: readonly DraftBlock[]): NativeMergeMine[] {
  return draft.map((d): NativeMergeMine => {
    const b = d.block;
    const place = { ...(d.movedFrom === undefined ? {} : { movedFrom: d.movedFrom }), ...(d.like === undefined ? {} : { like: d.like }) };
    if (b.kind !== 'table') return { from: d.from, block: b, ...place };
    // Colonnes changées : les lignes ne se comparent plus une à une à celles de départ.
    const rows = straight(d.columnsFrom, b.columns.length) ? d.rowsFrom : undefined;
    const known = rows ? inOrder(rows) : new Set<number>();
    return { from: d.from, block: b, ...place, rowsFrom: b.rows.map((_, n) => (rows?.[n] != null && known.has(rows[n]!) ? rows[n]! : null)) };
  });
}

/** Rangs, dans une liste enregistrée, des lignes ou colonnes du brouillon : par rang de départ, puis par contenu pour celles ajoutées depuis. */
function rebasedRanks<T>(now: readonly T[], nowFrom: readonly (number | null)[], then: readonly T[], thenFrom: readonly (number | null)[]): (number | null)[] {
  const used = new Set<number>();
  const take = (at: number): number | null => {
    if (at < 0) return null;
    used.add(at);
    return at;
  };
  const known = now.map((_, i) => (nowFrom[i] == null ? null : take(thenFrom.findIndex((x, k) => !used.has(k) && x === nowFrom[i]))));
  const same = known.map((k, i) => {
    if (k !== null || nowFrom[i] != null) return k;
    const text = JSON.stringify(now[i]);
    return take(then.findIndex((x, at) => !used.has(at) && thenFrom[at] == null && JSON.stringify(x) === text));
  });
  // Autant d'ajouts des deux côtés : ceux qui restent ont seulement été retouchés, ils se répondent dans l'ordre.
  const left = same.flatMap((k, i) => (k === null && nowFrom[i] == null ? [i] : []));
  const free = then.flatMap((_, at) => (!used.has(at) && thenFrom[at] == null ? [at] : []));
  return left.length === free.length ? same.map((k, i) => (left.includes(i) ? free[left.indexOf(i)]! : k)) : same;
}

/**
 * Le brouillon, vu depuis une version enregistrée en cours d'écriture (Ctrl + S) : `written` est ce qui a été envoyé, `saved` les blocs
 * relus de cette version, un pour un. Les rangs suivent, donc une valeur reliée reste sous sa donnée et un passage verrouillé reste
 * lui-même après un déplacement ou un changement de colonnes. `null` : les deux listes ne se correspondent pas.
 */
export function rebaseDraft(draft: readonly DraftBlock[], written: readonly DraftBlock[], saved: readonly NativeBlock[]): DraftBlock[] | null {
  if (written.length !== saved.length || written.some((w, i) => w.block.kind !== saved[i]!.kind)) return null;
  const pictures = new Map(written.flatMap((w, i) => (w.block.kind === 'image' && saved[i]!.kind === 'image' ? [[w.block.picture, (saved[i] as Extract<NativeBlock, { kind: 'image' }>).picture] as const] : [])));
  const used = new Set<number>();
  const take = (at: number): number | null => {
    if (at < 0) return null;
    used.add(at);
    return at;
  };
  const byRank = draft.map((d) => (d.from === null ? null : take(written.findIndex((w, k) => !used.has(k) && w.from === d.from))));
  const ranked = draft.map((d, i) => byRank[i] ?? (d.from === null ? take(written.findIndex((w, k) => !used.has(k) && w.from === null && w.key === d.key && w.block.kind === d.block.kind)) : null));
  return draft.map((d, i): DraftBlock => {
    const { like, rowsFrom, columnsFrom, ...rest } = d;
    const from = ranked[i] ?? take(written.findIndex((w, k) => !used.has(k) && w.from === null && d.from === null && contentOf(w.block) === contentOf(d.block)));
    const near = like === undefined ? -1 : written.findIndex((w) => w.from === like);
    const block = d.block.kind === 'image' && pictures.has(d.block.picture) ? { ...d.block, picture: pictures.get(d.block.picture)! } : d.block;
    if (from === null) return { ...rest, block, from: null, dirty: true, ...(near < 0 ? {} : { like: near }), ...(rowsFrom ? { rowsFrom: rowsFrom.map(() => null) } : {}), ...(columnsFrom ? { columnsFrom: columnsFrom.map(() => null) } : {}) };
    const w = written[from]!;
    let table: TableRanks = {};
    if (block.kind === 'table' && w.block.kind === 'table') {
      const columns = (b: TableBlock, x: TableRanks) => x.columnsFrom ?? b.columns.map(() => null);
      const rows = (b: TableBlock, x: TableRanks) => x.rowsFrom ?? b.rows.map(() => null);
      table = {
        rowsFrom: rebasedRanks(block.rows.map((r) => r.cells), rows(block, d), w.block.rows.map((r) => r.cells), rows(w.block, w)),
        columnsFrom: rebasedRanks(block.columns, columns(block, d), w.block.columns, columns(w.block, w)),
      };
    }
    const changed = contentOf(d.block) !== contentOf(w.block) || differs({ block: w.block, ...table }, w.block);
    // Non touché depuis l'enregistrement : le bloc relu lui-même, gardé à l'octet.
    return { ...rest, block: changed ? block : saved[from]!, from, dirty: changed, ...table };
  });
}
