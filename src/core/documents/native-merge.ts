/**
 * Comparer et fusionner deux versions natives d'un livrable (D-288, tranche Doc-H ; S15-b) — fonction **pure et déterministe**,
 * appelée à l'écran seulement : aucune donnée n'est écrite ici, le résultat choisi s'enregistre par `documents.saveNativeVersion`
 * comme une **nouvelle version** (contrat inchangé).
 *
 * Trois côtés, lus par `documents.readNative` : `base` (la version d'où part le brouillon), `mine` (le brouillon refusé, chaque bloc
 * avec son rang `from` dans `base`, `null` pour un bloc ajouté) et `theirs` (la version arrivée entre-temps). Le résultat se rend
 * **par rapport à `theirs`** (version de départ de l'enregistrement) : un bloc repris de `theirs` est gardé à l'octet (`keep`).
 *
 * Règle, bloc par bloc (puis ligne par ligne et cellule par cellule dans un tableau) :
 * - identique, ou changé d'un seul côté → repris de ce côté ;
 * - changé des deux côtés → la règle de fusion des comptes rendus (`mergeMinutesSections`, `core/meetings/merge.ts`, importée
 *   telle quelle, section unique par bloc ou par cellule) : même modification des deux côtés, ou lignes distinctes d'un paragraphe
 *   simple fusionnées par `node-diff3` ; sinon **conflit**, laissé au choix explicite de la personne (jamais deviné) ;
 * - ajouts, suppressions : un seul côté → repris ; ajouts différents au même endroit, ou supprimé d'un côté et modifié de l'autre →
 *   conflit ;
 * - passage verrouillé (hors du sous-ensemble) : **jamais fusionné ni proposé au choix** ; celui de `theirs` est toujours gardé à
 *   l'octet, une suppression par `theirs` fait foi (le brouillon ne peut pas modifier un passage verrouillé).
 *
 * Le repérage de `mine` dans `base` vient des rangs `from` du brouillon ; celui de `theirs` dans `base` est calculé (plus longue
 * suite commune de `node-diff3`, puis appariement des blocs de même genre les plus proches dans chaque écart). Un bloc du brouillon
 * repris alors que `theirs` a aussi changé ce bloc est réécrit **sans** rang de départ : ses valeurs reliées ne sont jamais
 * rattachées à un autre texte (le lien est retiré, jamais deviné).
 */
import { diffIndices } from 'node-diff3';
import type { NativeBlock, NativeEditBlock, NativeSpan } from '../contracts/api/documents';
import { mergeMinutesSections } from '../meetings/merge';
import { modernMarker } from './missing-marker';

/** Côté retenu pour un conflit : le brouillon, la version arrivée, ou les deux (ajouts au même endroit). */
export type NativeMergeSide = 'mine' | 'theirs' | 'both';

/** Bloc du brouillon : rang dans `base` (`null` : ajouté), bloc tel qu'à l'écran, rangs de départ des lignes d'un tableau. */
export interface NativeMergeMine {
  from: number | null;
  block: NativeBlock;
  /** Tableau : rang de chaque ligne dans le tableau de `base` (`null` : ligne ajoutée). Absent : lignes sans rang. */
  rowsFrom?: readonly (number | null)[];
  /** Bloc déplacé (`from` à `null`) : son rang dans `base`. */
  movedFrom?: number;
  /** Bloc nouveau : rang dans `base` du bloc dont il prend la mise en forme de Word. */
  like?: number;
}

/** État d'un morceau repris sans choix. */
export type NativeMergeStatus = 'same' | 'mine' | 'theirs' | 'merged' | 'locked';

/** Cellule d'un tableau fusionné : texte retenu, ou conflit à trancher (`id`). */
export type NativeMergeCell = { text: string; status: NativeMergeStatus } | { id: string; mine: string; theirs: string };

/** Ligne proposée dans une option de conflit de lignes. */
export interface NativeMergeRowChoice {
  cells: string[];
  /** Rang de la ligne dans le tableau de `theirs` (lien des valeurs reliées gardé), `null` : ligne réécrite sans rang. */
  theirs: number | null;
}

export type NativeMergeRow =
  | { kind: 'row'; cells: NativeMergeCell[]; theirs: number | null; status: NativeMergeStatus }
  | { kind: 'removed'; side: 'mine' | 'theirs' | 'both'; cells: string[] }
  | { kind: 'conflict'; id: string; reason: string; options: { side: NativeMergeSide; rows: NativeMergeRowChoice[] }[] };

/** Morceau repris tel quel d'un côté (seul contenu d'une option de conflit de blocs). */
export type NativeMergeTaken =
  | { kind: 'theirs'; theirs: number; status: 'same' | 'theirs' | 'locked' }
  /** `from` : rang dans `theirs` à rendre comme rang de départ (bloc de `theirs` identique à celui de `base`), sinon `null`. */
  /** `like` (D-590) : rang dans `theirs` du bloc dont la mise en forme de Word est gardée quand le texte vient du brouillon. */
  | { kind: 'mine'; mine: number; from: number | null; like?: number; status: 'mine' };

export type NativeMergePiece =
  | NativeMergeTaken
  | { kind: 'merged'; theirs: number; block: Extract<NativeBlock, { kind: 'title' | 'heading' | 'field' | 'text' }> }
  | { kind: 'table'; theirs: number; columns: string[]; rows: NativeMergeRow[] }
  /** Bloc de `base` retiré : par le brouillon (`mine`), par la version arrivée (`theirs`) ou des deux côtés. */
  | { kind: 'removed'; side: 'mine' | 'theirs' | 'both'; base: number }
  | { kind: 'conflict'; id: string; reason: string; options: { side: NativeMergeSide; pieces: NativeMergeTaken[] }[] };

export interface NativeMerge {
  pieces: NativeMergePiece[];
  /** Identifiants des conflits à trancher (blocs, lignes, cellules), dans l'ordre du document. */
  conflicts: string[];
}

/** Choix de la personne, par identifiant de conflit. */
export type NativeMergeChoices = Readonly<Record<string, NativeMergeSide>>;

const SECTION = 'bloc';
/**
 * La règle unique : `mergeMinutesSections` sur une seule section. Rend le texte retenu (un côté, ou les lignes fusionnées), ou `null`
 * pour un conflit.
 */
function rule(base: string, mine: string, theirs: string): string | null {
  const r = mergeMinutesSections([{ key: SECTION, body: base }], [{ key: SECTION, body: mine }], [{ key: SECTION, body: theirs }]);
  return 'text' in r ? r.text[0]!.body : null;
}

/** Marque d'un corps structuré (une seule ligne : jamais fusionné ligne à ligne, seulement repris d'un côté). */
const STRUCT = '\u0000';
const linkKeys = (links: readonly { key: string; spans?: NativeSpan[] }[]) => links.map((l) => (l.spans ? [l.key, l.spans.map((s) => [s.kind, s.text])] : l.key));
const plainSpans = (b: Extract<NativeBlock, { kind: 'text' }>) => !b.role && !b.align && b.spans.every((s) => s.kind === 'text' && !s.color && !s.fill && !s.size);
/** D-590 : ce qui distingue un passage à l'écran ; un passage à une seule mise en forme se compare comme avant. */
const spanKey = (s: NativeSpan) => (s.plus || s.href !== undefined || s.color || s.fill || s.size ? [s.kind, s.text, s.plus ?? [], s.href ?? '', ...(s.color || s.fill || s.size ? [s.color ?? '', s.fill ?? ''] : []), ...(s.size ? [s.size] : [])] : [s.kind, s.text]);
const alignKey = (b: { align?: string }) => (b.align ? [{ align: b.align }] : []);

/**
 * Corps comparé d'un bloc. Texte simple (sans valeur reliée ni mise en forme) : son texte, fusionnable ligne à ligne ; champ simple :
 * libellé puis valeur sur deux lignes ; tout le reste : une ligne structurée (mise en forme, valeurs reliées, tableau, passage
 * verrouillé), reprise d'un côté ou en conflit.
 */
function bodyOf(b: NativeBlock): string {
  switch (b.kind) {
    case 'title':
    case 'heading':
      return b.links.length || b.level || b.align ? STRUCT + JSON.stringify([b.kind, b.text, linkKeys(b.links), ...(b.level ? [b.level] : []), ...alignKey(b)]) : b.text;
    case 'divider':
      return STRUCT + JSON.stringify([b.kind, !!b.page]);
    case 'field':
      return b.links.length ? STRUCT + JSON.stringify([b.kind, b.label, b.text, linkKeys(b.links)]) : `${b.label}\n${b.text}`;
    case 'text':
      return b.links.length || !plainSpans(b) ? STRUCT + JSON.stringify([b.kind, b.text, b.spans.map(spanKey), linkKeys(b.links), ...(b.role ? [b.role, b.depth ?? 0] : []), ...alignKey(b)]) : b.text;
    case 'table':
      return STRUCT + JSON.stringify([b.kind, b.columns, b.rows.map((r) => r.cells), ...(b.look ? [b.look] : [])]);
    case 'image':
      return STRUCT + JSON.stringify([b.kind, b.picture, b.alt, b.width, b.height, ...alignKey(b), ...(b.wrap ? [b.wrap] : [])]);
    // Les données suivent le projet : une fusion ne départage que les réglages.
    case 'live':
      return STRUCT + JSON.stringify([b.kind, b.source ?? b.data, !!b.elsewhere]);
    case 'locked':
      return STRUCT + JSON.stringify([b.kind, b.reason, b.preview]);
  }
}
/** Deux versions à lire l'une contre l'autre : des données qui ont changé se voient ; l'heure de leur lecture ne compte pas. */
const readBodyOf = (b: NativeBlock): string => bodyOf(b) + (b.kind === 'live' ? JSON.stringify({ ...b.data, asOf: null }) : '');

/** Valeurs absentes d'un bloc, avec leur texte. */
const missingLinks = (b: NativeBlock) => (b.kind === 'locked' || b.kind === 'divider' || b.kind === 'image' || b.kind === 'live' ? [] : b.kind === 'table' ? b.rows.flatMap((r) => r.links.flat()) : b.links).filter((l) => l.missing);

/**
 * NOV-01, point 5 : le repère d'une valeur absente se dit autrement depuis la version 0.9.1. Des versions à comparer qui n'emploient
 * pas toutes la même façon (un document d'avant, régénéré après) sont ramenées à la nouvelle : une rubrique toujours vide n'est pas
 * une modification. Versions toutes d'avant, ou toutes d'après : rien n'est touché.
 */
function markersMixed(sides: readonly (readonly NativeBlock[])[]): boolean {
  const links = sides.flatMap((blocks) => blocks.flatMap(missingLinks));
  const old = links.filter((l) => modernMarker(l.text) !== l.text).length;
  return old > 0 && old < links.length;
}

function withModernMarkers(b: NativeBlock): NativeBlock {
  const old = missingLinks(b).filter((l) => modernMarker(l.text) !== l.text);
  if (old.length === 0 || b.kind === 'locked' || b.kind === 'divider' || b.kind === 'image' || b.kind === 'live') return b;
  const text = (t: string) => old.reduce((s, l) => s.replace(l.text, () => modernMarker(l.text)), t);
  const link = <T extends { text: string; missing: boolean }>(l: T): T => (l.missing ? { ...l, text: modernMarker(l.text) } : l);
  if (b.kind === 'table') return { ...b, rows: b.rows.map((r) => ({ ...r, cells: r.cells.map(text), links: r.links.map((ls) => ls.map(link)) })) };
  if (b.kind === 'text') return { ...b, text: text(b.text), links: b.links.map(link), spans: b.spans.map((s) => ({ ...s, text: text(s.text) })) };
  return { ...b, text: text(b.text), links: b.links.map(link) };
}

/** Famille d'appariement : deux blocs ne s'apparient que s'ils sont du même genre (et, pour un champ, du même libellé). */
const familyOf = (b: NativeBlock) => (b.kind === 'field' ? `field:${b.label}` : b.kind);
const textOf = (b: NativeBlock): string =>
  b.kind === 'table' ? [b.columns, ...b.rows.map((r) => r.cells)].flat().join('\t') : b.kind === 'locked' ? b.preview : b.kind === 'divider' ? '' : b.kind === 'image' ? `${b.picture} ${b.alt}` : b.kind === 'live' ? JSON.stringify(b.source ?? b.data.title) : b.text;

/** Proximité de deux textes dans [0, 1) : part commune en tête et en queue. */
function closeness(a: string, b: string): number {
  if (a === b) return 0.99;
  const max = Math.max(a.length, b.length);
  if (max === 0) return 0.99;
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p++;
  let s = 0;
  while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
  return (0.98 * (p + s)) / max;
}

/** Au-delà, l'appariement dans un écart se fait dans l'ordre, sans recherche du meilleur (borne de calcul). */
const PAIRING_CELLS = 250_000;

/**
 * Rang dans `base` de chaque élément de `other` (`null` : ajouté par `other`). Éléments identiques : plus longue suite commune
 * (`node-diff3`) ; dans chaque écart, appariement croissant des éléments de même famille qui maximise le nombre de paires puis leur
 * proximité.
 */
function alignToBase(base: readonly string[], other: readonly string[], family: (side: 0 | 1, i: number) => string, text: (side: 0 | 1, i: number) => string): (number | null)[] {
  const from: (number | null)[] = other.map(() => null);
  let bi = 0;
  let oi = 0;
  const pairRegion = (bs: number, bl: number, os: number, ol: number) => {
    if (bl === 0 || ol === 0) return;
    if (bl * ol > PAIRING_CELLS) {
      let next = bs;
      for (let k = os; k < os + ol; k++) {
        for (let j = next; j < bs + bl; j++) {
          if (family(0, j) === family(1, k)) {
            from[k] = j;
            next = j + 1;
            break;
          }
        }
      }
      return;
    }
    // Plus lourde suite commune pondérée (1 + proximité par paire de même famille).
    const w = (j: number, k: number) => (family(0, bs + j) === family(1, os + k) ? 1 + closeness(text(0, bs + j), text(1, os + k)) : -1);
    const score: number[][] = Array.from({ length: bl + 1 }, () => new Array<number>(ol + 1).fill(0));
    for (let j = bl - 1; j >= 0; j--) {
      for (let k = ol - 1; k >= 0; k--) {
        const pair = w(j, k);
        score[j]![k] = Math.max(score[j + 1]![k]!, score[j]![k + 1]!, pair > 0 ? pair + score[j + 1]![k + 1]! : -Infinity);
      }
    }
    let j = 0;
    let k = 0;
    while (j < bl && k < ol) {
      const pair = w(j, k);
      if (pair > 0 && score[j]![k] === pair + score[j + 1]![k + 1]!) {
        from[os + k] = bs + j;
        j++;
        k++;
      } else if (score[j]![k] === score[j + 1]![k]) j++;
      else k++;
    }
  };
  for (const region of diffIndices(base as string[], other as string[])) {
    const [bs, bl] = region.buffer1 as [number, number];
    const [os, ol] = region.buffer2 as [number, number];
    while (oi < os) from[oi++] = bi++;
    pairRegion(bs, bl, os, ol);
    bi = bs + bl;
    oi = os + ol;
  }
  while (oi < other.length) from[oi++] = bi++;
  return from;
}

type Slot = { gap: true; mine: number[]; theirs: number[] } | { gap: false; base: number; mine: number | null; theirs: number | null };

/** Place de chaque élément des deux côtés : ajouts avant le rang `g` de `base` (écart `g`), puis l'élément `g` de `base`. */
function slotsOf(baseLength: number, mineFrom: readonly (number | null)[], theirsFrom: readonly (number | null)[]): Slot[] {
  const place = (from: readonly (number | null)[], side: string) => {
    const at: (number | null)[] = new Array<number | null>(baseLength).fill(null);
    const gaps: number[][] = Array.from({ length: baseLength + 1 }, () => []);
    let last = -1;
    from.forEach((f, i) => {
      if (f === null) {
        gaps[last + 1]!.push(i);
        return;
      }
      if (!Number.isInteger(f) || f <= last || f >= baseLength) throw new Error(`Comparaison impossible : ${side} n'est pas dans l'ordre de la version de départ (rang ${f}).`);
      at[f] = i;
      last = f;
    });
    return { at, gaps };
  };
  const m = place(mineFrom, 'le brouillon');
  const t = place(theirsFrom, 'la version arrivée');
  const out: Slot[] = [];
  for (let g = 0; g <= baseLength; g++) {
    if (m.gaps[g]!.length || t.gaps[g]!.length) out.push({ gap: true, mine: m.gaps[g]!, theirs: t.gaps[g]! });
    if (g < baseLength) out.push({ gap: false, base: g, mine: m.at[g]!, theirs: t.at[g]! });
  }
  return out;
}

/** Rang de chaque ligne de `t` dans le tableau `b` (`null` : ligne ajoutée) : plus longue suite commune, puis proximité. */
function alignRows(b: Extract<NativeBlock, { kind: 'table' }>, t: Extract<NativeBlock, { kind: 'table' }>): (number | null)[] {
  const bodies = (x: typeof b) => x.rows.map((r) => JSON.stringify(r.cells));
  return alignToBase(bodies(b), bodies(t), () => 'row', (side, i) => (side === 0 ? b.rows[i]! : t.rows[i]!).cells.join('\t'));
}

/** Fusion d'un tableau modifié des deux côtés : colonnes, puis lignes (ajouts, suppressions), puis cellules. */
function mergeTable(
  id: string,
  b: Extract<NativeBlock, { kind: 'table' }>,
  m: Extract<NativeBlock, { kind: 'table' }>,
  mRowsFrom: readonly (number | null)[],
  t: Extract<NativeBlock, { kind: 'table' }>,
  conflicts: string[],
): { columns: string[]; rows: NativeMergeRow[] } | null {
  const width = b.columns.length;
  if (m.columns.length !== width || t.columns.length !== width) return null;
  const columns: string[] = [];
  for (let c = 0; c < width; c++) {
    const r = rule(b.columns[c]!, m.columns[c]!, t.columns[c]!);
    if (r === null) return null;
    columns.push(r);
  }
  if ([...b.rows, ...m.rows, ...t.rows].some((r) => r.cells.length !== width)) return null;
  const rowBody = (cells: readonly string[]) => JSON.stringify(cells);
  const bBodies = b.rows.map((r) => rowBody(r.cells));
  const tBodies = t.rows.map((r) => rowBody(r.cells));
  const theirsFrom = alignRows(b, t);
  const rows: NativeMergeRow[] = [];
  const local: string[] = [];
  const mineRow = (i: number): NativeMergeRowChoice => ({ cells: [...m.rows[i]!.cells], theirs: null });
  const theirsRow = (i: number): NativeMergeRowChoice => ({ cells: [...t.rows[i]!.cells], theirs: i });
  const conflict = (n: number, reason: string, options: { side: NativeMergeSide; rows: NativeMergeRowChoice[] }[]) => {
    const rid = `${id}.l${n}`;
    local.push(rid);
    rows.push({ kind: 'conflict', id: rid, reason, options });
  };
  slotsOf(b.rows.length, mRowsFrom, theirsFrom).forEach((slot, n) => {
    if (slot.gap) {
      const mineRows = slot.mine.map(mineRow);
      const theirsRows = slot.theirs.map(theirsRow);
      const same = mineRows.length === theirsRows.length && mineRows.every((r, i) => rowBody(r.cells) === rowBody(theirsRows[i]!.cells));
      if (!mineRows.length || same) theirsRows.forEach((r) => rows.push({ kind: 'row', cells: r.cells.map((text) => ({ text, status: same ? 'same' : 'theirs' })), theirs: r.theirs, status: same ? 'same' : 'theirs' }));
      else if (!theirsRows.length) mineRows.forEach((r) => rows.push({ kind: 'row', cells: r.cells.map((text) => ({ text, status: 'mine' })), theirs: null, status: 'mine' }));
      else conflict(n, 'Lignes ajoutées des deux côtés au même endroit', [{ side: 'mine', rows: mineRows }, { side: 'theirs', rows: theirsRows }, { side: 'both', rows: [...mineRows, ...theirsRows] }]);
      return;
    }
    const base = b.rows[slot.base]!.cells;
    if (slot.mine === null && slot.theirs === null) {
      rows.push({ kind: 'removed', side: 'both', cells: [...base] });
      return;
    }
    if (slot.mine === null) {
      if (tBodies[slot.theirs!] === bBodies[slot.base]) rows.push({ kind: 'removed', side: 'mine', cells: [...base] });
      else conflict(n, 'Ligne supprimée dans mon brouillon, modifiée dans la version arrivée', [{ side: 'mine', rows: [] }, { side: 'theirs', rows: [theirsRow(slot.theirs!)] }]);
      return;
    }
    if (slot.theirs === null) {
      if (rowBody(m.rows[slot.mine]!.cells) === bBodies[slot.base]) rows.push({ kind: 'removed', side: 'theirs', cells: [...base] });
      else conflict(n, 'Ligne modifiée dans mon brouillon, supprimée dans la version arrivée', [{ side: 'mine', rows: [mineRow(slot.mine)] }, { side: 'theirs', rows: [] }]);
      return;
    }
    const mc = m.rows[slot.mine]!.cells;
    const tc = t.rows[slot.theirs]!.cells;
    const cells: NativeMergeCell[] = base.map((bc, c) => {
      const r = rule(bc, mc[c]!, tc[c]!);
      if (r === null) {
        const cid = `${id}.l${n}.c${c}`;
        local.push(cid);
        return { id: cid, mine: mc[c]!, theirs: tc[c]! };
      }
      const status: NativeMergeStatus = r === tc[c] ? (r === bc || r === mc[c] ? 'same' : 'theirs') : r === mc[c] ? 'mine' : 'merged';
      return { text: r, status };
    });
    const statuses = new Set(cells.map((c) => ('id' in c ? 'merged' : c.status)));
    statuses.delete('same');
    const status: NativeMergeStatus = statuses.size === 0 ? 'same' : statuses.size === 1 ? [...statuses][0]! : 'merged';
    rows.push({ kind: 'row', cells, theirs: slot.theirs, status });
  });
  conflicts.push(...local);
  return { columns, rows };
}

/**
 * Compare et fusionne bloc par bloc. Lève une erreur (texte en français) si les rangs du brouillon ne suivent pas l'ordre de `base`.
 */
export function mergeNativeVersions(baseRead: readonly NativeBlock[], mineRead: readonly NativeMergeMine[], theirsRead: readonly NativeBlock[]): NativeMerge {
  const mixed = markersMixed([baseRead, mineRead.map((x) => x.block), theirsRead]);
  const base = mixed ? baseRead.map(withModernMarkers) : baseRead;
  const mine = mixed ? mineRead.map((x) => ({ ...x, block: withModernMarkers(x.block) })) : mineRead;
  const theirs = mixed ? theirsRead.map(withModernMarkers) : theirsRead;
  const bBodies = base.map(bodyOf);
  const mBodies = mine.map((x) => bodyOf(x.block));
  const tBodies = theirs.map(bodyOf);
  const theirsFrom = alignToBase(bBodies, tBodies, (side, i) => familyOf(side === 0 ? base[i]! : theirs[i]!), (side, i) => textOf(side === 0 ? base[i]! : theirs[i]!));
  const pieces: NativeMergePiece[] = [];
  const conflicts: string[] = [];
  const takeTheirs = (i: number, status: 'same' | 'theirs' | 'locked'): NativeMergeTaken => ({ kind: 'theirs', theirs: i, status });
  const takeMine = (i: number, from: number | null, like?: number): NativeMergeTaken => {
    const t = like === undefined ? undefined : theirs[like]!;
    const shaped = t && (t.kind === 'heading' || t.kind === 'title' || t.kind === 'text') && (t.styled || t.align || (t.kind === 'heading' && t.level) || (t.kind === 'text' && t.role));
    return { kind: 'mine', mine: i, from, ...(shaped ? { like: like! } : {}), status: 'mine' };
  };
  /** Bloc ajouté ou déplacé par le brouillon : un bloc que la version arrivée n'a pas touché garde tout (mise en forme, valeurs reliées) ; sinon sa mise en forme. */
  const takeAdded = (i: number): NativeMergeTaken => {
    const { movedFrom, like } = mine[i]!;
    const at = (rank: number | undefined) => (rank === undefined ? -1 : theirsFrom.indexOf(rank));
    const moved = at(movedFrom);
    if (moved >= 0 && tBodies[moved] === bBodies[movedFrom!]) return takeMine(i, moved);
    const shape = moved >= 0 ? moved : at(like);
    return takeMine(i, null, shape >= 0 ? shape : undefined);
  };
  const conflict = (id: string, reason: string, options: { side: NativeMergeSide; pieces: NativeMergeTaken[] }[]) => {
    conflicts.push(id);
    pieces.push({ kind: 'conflict', id, reason, options });
  };

  slotsOf(base.length, mine.map((x) => x.from), theirsFrom).forEach((slot, n) => {
    const id = `b${n}`;
    if (slot.gap) {
      const locked = slot.theirs.filter((i) => theirs[i]!.kind === 'locked');
      const open = slot.theirs.filter((i) => theirs[i]!.kind !== 'locked');
      const minePieces = slot.mine.map(takeAdded);
      const same = slot.mine.length === slot.theirs.length && slot.mine.every((i, k) => mBodies[i] === tBodies[slot.theirs[k]!]);
      if (same) slot.theirs.forEach((i) => pieces.push(takeTheirs(i, 'same')));
      else if (!slot.mine.length || !open.length) {
        // Un seul côté ajoute (les passages verrouillés ajoutés par la version arrivée sont toujours gardés).
        pieces.push(...minePieces);
        slot.theirs.forEach((i) => pieces.push(takeTheirs(i, theirs[i]!.kind === 'locked' ? 'locked' : 'theirs')));
      } else {
        const theirsPieces = slot.theirs.map((i) => takeTheirs(i, theirs[i]!.kind === 'locked' ? 'locked' : 'theirs'));
        conflict(id, 'Ajouts différents au même endroit', [
          { side: 'mine', pieces: [...minePieces, ...locked.map((i) => takeTheirs(i, 'locked'))] },
          // Un bloc que j'ai déplacé et que la version arrivée a gardé tel quel reste dans le document, quel que soit le choix.
          { side: 'theirs', pieces: [...minePieces.filter((p) => p.kind === 'mine' && p.from !== null), ...theirsPieces] },
          { side: 'both', pieces: [...minePieces, ...theirsPieces] },
        ]);
      }
      return;
    }
    const g = slot.base;
    const b = base[g]!;
    const bb = bBodies[g]!;
    // Passage verrouillé de la version de départ : jamais fusionné ; la version arrivée fait foi (gardé à l'octet, ou retiré).
    if (b.kind === 'locked') {
      pieces.push(slot.theirs === null ? { kind: 'removed', side: 'theirs', base: g } : takeTheirs(slot.theirs, 'locked'));
      return;
    }
    if (slot.mine === null && slot.theirs === null) {
      pieces.push({ kind: 'removed', side: 'both', base: g });
      return;
    }
    // (Un bloc apparié est toujours du même genre que celui de `base` : un paragraphe devenu verrouillé dans la version arrivée est
    // un retrait suivi d'un ajout verrouillé, gardé hors de tout choix dans l'écart qui précède.)
    if (slot.mine === null) {
      const ti = slot.theirs!;
      if (tBodies[ti] === bb) pieces.push({ kind: 'removed', side: 'mine', base: g });
      else conflict(id, 'Supprimé dans mon brouillon, modifié dans la version arrivée', [{ side: 'mine', pieces: [] }, { side: 'theirs', pieces: [takeTheirs(ti, 'theirs')] }]);
      return;
    }
    if (slot.theirs === null) {
      const mi = slot.mine;
      if (mBodies[mi] === bb) pieces.push({ kind: 'removed', side: 'theirs', base: g });
      else conflict(id, 'Modifié dans mon brouillon, supprimé dans la version arrivée', [{ side: 'mine', pieces: [takeMine(mi, null)] }, { side: 'theirs', pieces: [] }]);
      return;
    }
    const mi = slot.mine;
    const ti = slot.theirs;
    const m = mine[mi]!.block;
    const t = theirs[ti]!;
    const bm = mBodies[mi]!;
    const bt = tBodies[ti]!;
    // La même image des deux côtés : mes changements se posent sur celle de la version arrivée, qui garde son cadre, son lien et ses effets.
    const mineOver = () => takeMine(mi, m.kind === 'image' && t.kind === 'image' && m.picture === t.picture ? ti : null, ti);
    const both = () => conflict(id, 'Modifié des deux côtés', [{ side: 'mine', pieces: [mineOver()] }, { side: 'theirs', pieces: [takeTheirs(ti, 'theirs')] }]);
    if (m.kind !== b.kind || t.kind !== b.kind) return both();
    if (bm === bt || bm === bb) return void pieces.push(takeTheirs(ti, bt === bb || bm === bt ? 'same' : 'theirs'));
    if (bt === bb) return void pieces.push(takeMine(mi, ti));
    if (b.kind === 'table' && m.kind === 'table' && t.kind === 'table') {
      const merged = mergeTable(id, b, m, mine[mi]!.rowsFrom ?? m.rows.map(() => null), t, conflicts);
      if (merged === null) return both();
      return void pieces.push({ kind: 'table', theirs: ti, ...merged });
    }
    const r = rule(bb, bm, bt);
    if (r === null || r.includes(STRUCT)) return both();
    if (r === bt) return void pieces.push(takeTheirs(ti, 'theirs'));
    if (r === bm) return void pieces.push(mineOver());
    // Lignes distinctes d'un texte simple modifiées de chaque côté : texte fusionné.
    if (b.kind === 'field') {
      const cut = r.indexOf('\n');
      if (cut < 0) return both();
      return void pieces.push({ kind: 'merged', theirs: ti, block: { kind: 'field', label: r.slice(0, cut), text: r.slice(cut + 1), links: [] } });
    }
    if (b.kind === 'text') return void pieces.push({ kind: 'merged', theirs: ti, block: { kind: 'text', text: r, links: [], spans: r ? [{ kind: 'text', text: r }] : [] } });
    if (b.kind === 'title' || b.kind === 'heading') return void pieces.push({ kind: 'merged', theirs: ti, block: { kind: b.kind, text: r, links: [] } });
    return both();
  });
  return { pieces, conflicts };
}

/** État d'un bloc, ou d'une ligne de tableau, dans la comparaison en lecture seule de deux versions enregistrées. */
export type NativeCompareStatus = 'same' | 'changed' | 'added' | 'removed';

/** Ligne d'un tableau modifié : cellules avant (`null` : ajoutée) et après (`null` : retirée). */
export interface NativeCompareRow {
  status: NativeCompareStatus;
  before: string[] | null;
  after: string[] | null;
}

/**
 * Bloc comparé : rang dans la version précédente (`before`) et dans la version comparée (`after`). `rows` : détail ligne par ligne
 * d'un tableau modifié dont le nombre de colonnes n'a pas changé (sinon `null` : le tableau est montré en entier, avant et après).
 */
export type NativeComparePiece =
  | { status: 'same' | 'changed'; before: number; after: number; rows: NativeCompareRow[] | null }
  | { status: 'added'; before: null; after: number; rows: null }
  | { status: 'removed'; before: number; after: null; rows: null };

export interface NativeComparison {
  pieces: NativeComparePiece[];
  counts: Record<NativeCompareStatus, number>;
}

/**
 * Compare **en lecture seule** une version enregistrée (`after`, par exemple un fichier reçu et importé) à une version précédente
 * (`before`), sans brouillon ni version commune : même repérage que la fusion (`alignToBase`, corps `bodyOf`, mise en forme et
 * valeurs reliées comprises), puis ligne par ligne dans un tableau modifié. Rien n'est fusionné ni écrit.
 */
export function compareNativeVersions(beforeRead: readonly NativeBlock[], afterRead: readonly NativeBlock[]): NativeComparison {
  const mixed = markersMixed([beforeRead, afterRead]);
  const before = mixed ? beforeRead.map(withModernMarkers) : beforeRead;
  const after = mixed ? afterRead.map(withModernMarkers) : afterRead;
  const bBodies = before.map(readBodyOf);
  const aBodies = after.map(readBodyOf);
  const afterFrom = alignToBase(bBodies, aBodies, (side, i) => familyOf(side === 0 ? before[i]! : after[i]!), (side, i) => textOf(side === 0 ? before[i]! : after[i]!));
  const pieces: NativeComparePiece[] = [];
  for (const slot of slotsOf(before.length, before.map((_, i) => i), afterFrom)) {
    if (slot.gap) {
      for (const i of slot.theirs) pieces.push({ status: 'added', before: null, after: i, rows: null });
      continue;
    }
    const g = slot.base;
    if (slot.theirs === null) {
      pieces.push({ status: 'removed', before: g, after: null, rows: null });
      continue;
    }
    const a = slot.theirs;
    if (bBodies[g] === aBodies[a]) {
      pieces.push({ status: 'same', before: g, after: a, rows: null });
      continue;
    }
    const b = before[g]!;
    const t = after[a]!;
    pieces.push({ status: 'changed', before: g, after: a, rows: b.kind === 'table' && t.kind === 'table' && b.columns.length === t.columns.length ? compareRows(b, t) : null });
  }
  const counts: Record<NativeCompareStatus, number> = { same: 0, changed: 0, added: 0, removed: 0 };
  for (const p of pieces) counts[p.status]++;
  return { pieces, counts };
}

/** Lignes de deux tableaux de même largeur : même repérage que la fusion des tableaux (plus longue suite commune, puis proximité). */
function compareRows(b: Extract<NativeBlock, { kind: 'table' }>, t: Extract<NativeBlock, { kind: 'table' }>): NativeCompareRow[] {
  const bodies = (x: typeof b) => x.rows.map((r) => JSON.stringify(r.cells));
  const bBodies = bodies(b);
  const tBodies = bodies(t);
  const from = alignRows(b, t);
  const rows: NativeCompareRow[] = [];
  for (const slot of slotsOf(b.rows.length, b.rows.map((_, i) => i), from)) {
    if (slot.gap) {
      for (const i of slot.theirs) rows.push({ status: 'added', before: null, after: [...t.rows[i]!.cells] });
      continue;
    }
    const cells = [...b.rows[slot.base]!.cells];
    if (slot.theirs === null) rows.push({ status: 'removed', before: cells, after: null });
    else rows.push({ status: bBodies[slot.base] === tBodies[slot.theirs] ? 'same' : 'changed', before: cells, after: [...t.rows[slot.theirs]!.cells] });
  }
  return rows;
}

/** Choix encore attendus (identifiants), dans l'ordre du document. */
export function missingChoices(merge: NativeMerge, choices: NativeMergeChoices): string[] {
  const valid = (id: string, sides: readonly NativeMergeSide[]) => sides.includes(choices[id]!);
  const missing: string[] = [];
  for (const p of merge.pieces) {
    if (p.kind === 'conflict' && !valid(p.id, p.options.map((o) => o.side))) missing.push(p.id);
    if (p.kind !== 'table') continue;
    for (const r of p.rows) {
      if (r.kind === 'conflict' && !valid(r.id, r.options.map((o) => o.side))) missing.push(r.id);
      if (r.kind === 'row') for (const c of r.cells) if ('id' in c && !valid(c.id, ['mine', 'theirs'])) missing.push(c.id);
    }
  }
  return missing;
}

/**
 * Demande d'enregistrement (`documents.saveNativeVersion`, version de départ = `theirs`) du résultat choisi. `mineEdit` rend la
 * demande d'un bloc du brouillon (rang `from` dans `theirs`, ou `null` : bloc réécrit sans rang). Tant qu'un conflit n'est pas
 * tranché : `{ missing }`, aucune demande (jamais de choix deviné).
 */
export function nativeMergeEdits(merge: NativeMerge, choices: NativeMergeChoices, mineEdit: (mine: number, from: number | null) => NativeEditBlock): { edits: NativeEditBlock[] } | { missing: string[] } {
  const missing = missingChoices(merge, choices);
  if (missing.length) return { missing };
  const taken = (p: NativeMergeTaken): NativeEditBlock => {
    if (p.kind === 'theirs') return { kind: 'keep', from: p.theirs };
    const edit = mineEdit(p.mine, p.from);
    return p.like !== undefined && (edit.kind === 'title' || edit.kind === 'heading' || edit.kind === 'text') ? { ...edit, like: p.like } : edit;
  };
  const edits: NativeEditBlock[] = [];
  for (const p of merge.pieces) {
    switch (p.kind) {
      case 'theirs':
      case 'mine':
        edits.push(taken(p));
        break;
      case 'conflict':
        edits.push(...p.options.find((o) => o.side === choices[p.id])!.pieces.map(taken));
        break;
      case 'merged': {
        const b = p.block;
        edits.push(b.kind === 'field' ? { kind: 'field', label: b.label, text: b.text, from: p.theirs } : { kind: b.kind, text: b.text, from: p.theirs });
        break;
      }
      case 'table': {
        const rows: { cells: string[]; from?: number }[] = [];
        const push = (cells: string[], theirs: number | null) => rows.push({ cells, ...(theirs === null ? {} : { from: theirs }) });
        for (const r of p.rows) {
          if (r.kind === 'row') push(r.cells.map((c) => ('id' in c ? (choices[c.id] === 'mine' ? c.mine : c.theirs) : c.text)), r.theirs);
          else if (r.kind === 'conflict') r.options.find((o) => o.side === choices[r.id])!.rows.forEach((x) => push([...x.cells], x.theirs));
        }
        edits.push({ kind: 'table', from: p.theirs, columns: p.columns, rows });
        break;
      }
      case 'removed':
        break;
    }
  }
  return { edits };
}

/**
 * D-288, tranche doc-h2 (S15-b, reste) : une version **enregistrée** vue comme un côté de la fusion, à la place d'un brouillon.
 * Chaque bloc est repéré dans la version commune par le même repérage que la version arrivée (`alignToBase`) ; les lignes d'un
 * tableau apparié, dans le tableau commun (`alignRows`) ; un tableau ajouté n'a aucune ligne repérée.
 */
export function alignSavedVersion(common: readonly NativeBlock[], version: readonly NativeBlock[]): NativeMergeMine[] {
  const from = alignToBase(common.map(bodyOf), version.map(bodyOf), (side, i) => familyOf(side === 0 ? common[i]! : version[i]!), (side, i) => textOf(side === 0 ? common[i]! : version[i]!));
  return version.map((block, i): NativeMergeMine => {
    const f = from[i]!;
    if (block.kind !== 'table') return { from: f, block };
    const c = f === null ? null : common[f]!;
    return { from: f, block, rowsFrom: c?.kind === 'table' ? alignRows(c, block) : block.rows.map(() => null) };
  });
}

/** Version lue en blocs, avec son numéro. */
export interface NativeSavedSide {
  version: number;
  blocks: readonly NativeBlock[];
}

/**
 * Fusion de deux versions enregistrées (doc-h2) : `kept` dit laquelle est gardée à l'octet (côté « version arrivée » de la règle,
 * version de départ de l'enregistrement), `mine` l'autre, repérée dans la version commune ; `merge` : la règle unique
 * (`mergeNativeVersions`). La plus récente est gardée ; si seule la plus ancienne ajoute, remplace ou retire un passage verrouillé
 * (que Project OS ne sait pas recopier d'un fichier à l'autre), c'est elle qui est gardée. Les deux en touchent : `refusal` (rien
 * n'est perdu ni deviné, la fusion se fait dans l'éditeur du poste).
 */
export type NativeSavedMerge = { kept: 'first' | 'second'; mine: NativeMergeMine[]; merge: NativeMerge } | { refusal: string };

export function mergeSavedVersions(common: NativeSavedSide, first: NativeSavedSide, second: NativeSavedSide): NativeSavedMerge {
  const a = alignSavedVersion(common.blocks, first.blocks);
  const b = alignSavedVersion(common.blocks, second.blocks);
  // Passage verrouillé ajouté, remplacé ou retiré par une version : seul le fichier de cette version porte ce changement (Project OS
  // ne recopie jamais un passage verrouillé d'un fichier à l'autre) ; elle doit donc être celle gardée à l'octet.
  const touchesLocked = (side: readonly NativeMergeMine[]) => {
    if (side.some((m) => m.block.kind === 'locked' && (m.from === null || bodyOf(m.block) !== bodyOf(common.blocks[m.from]!)))) return true;
    const kept = new Set(side.map((m) => m.from));
    return common.blocks.some((c, i) => c.kind === 'locked' && !kept.has(i));
  };
  const [older, newer] = first.version <= second.version ? (['first', 'second'] as const) : (['second', 'first'] as const);
  const sides = { first: a, second: b };
  if (touchesLocked(a) && touchesLocked(b)) {
    const [x, y] = [first.version, second.version].sort((m, n) => m - n);
    return {
      refusal: `Les versions ${x} et ${y} ajoutent, changent ou retirent chacune un passage que Project OS ne sait pas recopier d’un fichier à l’autre. C’est une révision, une mise en forme particulière, ou une image placée dans le texte, rognée ou tournée. Aucune fusion n’est proposée ici, pour ne rien perdre. Fusionnez ces deux versions dans l’éditeur du poste.`,
    };
  }
  const kept = touchesLocked(sides[older]) ? older : newer;
  const other = kept === 'first' ? 'second' : 'first';
  const theirs = kept === 'first' ? first : second;
  return { kept, mine: sides[other], merge: mergeNativeVersions(common.blocks, sides[other], theirs.blocks) };
}
