/**
 * Calculs d'un modèle de classeur (D-670, D-711) : ce que la personne tape (`=SI(C6>B6;"Dépassé";"")`), lu dans une grammaire fermée, puis
 * écrit comme une formule du fichier. Hors de cette grammaire, un texte reste un texte : ni lien, ni autre feuille, ni fonction inconnue.
 * La même grammaire relit les formules du fichier pour en écrire le résultat (`calc-results.ts`). Logique pure.
 */
import { columnLetters, columnOfRef } from '../connectors/xlsx-sheet';
import { EMPTY_LIST_TEXT } from '../documents/wordml-slots';
import { cellNumber, typedText } from './typed-cells';

/** Dernière ligne d'une feuille : une liste se répète jusque-là. */
export const LAST_LINE = 1_048_576;
const LAST_COLUMN = 16_383;

/** Case citée ; `lineFixed` et `colFixed` : le « $ » du tableur. */
export interface CellRef { line: number; col: number; lineFixed?: boolean; colFixed?: boolean }
type BinaryOp = '&' | '+' | '-' | '*' | '/' | '=' | '<>' | '<' | '>' | '<=' | '>=';
export type CalcNode =
  | { kind: 'number'; value: number }
  | { kind: 'text'; value: string }
  | { kind: 'ref'; ref: CellRef }
  | { kind: 'range'; from: CellRef; to: CellRef }
  | { kind: 'negative' | 'percent'; of: CalcNode }
  | { kind: 'binary'; op: BinaryOp; left: CalcNode; right: CalcNode }
  | { kind: 'call'; name: string; args: CalcNode[] };

/* ------------------------------------------------------------------ Lecture */

/** Forme des arguments : `values` accepte des plages, `criteria` va par plage et condition. */
type Shape = 'values' | 'exprs' | 'countif' | 'sumif' | 'criteria';
const FUNCTIONS: Readonly<Record<string, { shape: Shape; min: number; max: number }>> = {
  SUM: { shape: 'values', min: 1, max: 30 },
  AVERAGE: { shape: 'values', min: 1, max: 30 },
  COUNT: { shape: 'values', min: 1, max: 30 },
  COUNTA: { shape: 'values', min: 1, max: 30 },
  MIN: { shape: 'values', min: 1, max: 30 },
  MAX: { shape: 'values', min: 1, max: 30 },
  COUNTIF: { shape: 'countif', min: 2, max: 2 },
  SUMIF: { shape: 'sumif', min: 2, max: 3 },
  AVERAGEIF: { shape: 'sumif', min: 2, max: 3 },
  IF: { shape: 'exprs', min: 2, max: 3 },
  AND: { shape: 'exprs', min: 1, max: 30 },
  OR: { shape: 'exprs', min: 1, max: 30 },
  ROUND: { shape: 'exprs', min: 2, max: 2 },
  ABS: { shape: 'exprs', min: 1, max: 1 },
  // Écrites par `fileCalc` seulement.
  COUNTIFS: { shape: 'criteria', min: 2, max: 30 },
  IFERROR: { shape: 'exprs', min: 2, max: 2 },
};
/** Noms tapés par la personne, dans l'ordre de l'aide. */
export const CALC_NAMES: Readonly<Record<string, string>> = {
  SOMME: 'SUM', MOYENNE: 'AVERAGE', NB: 'COUNT', NBVAL: 'COUNTA', MIN: 'MIN', MAX: 'MAX', 'NB.SI': 'COUNTIF', 'SOMME.SI': 'SUMIF', 'MOYENNE.SI': 'AVERAGEIF', SI: 'IF', ET: 'AND', OU: 'OR', ARRONDI: 'ROUND', ABS: 'ABS',
};

type Token = { kind: 'number'; value: number } | { kind: 'text'; value: string } | { kind: 'ref'; ref: CellRef } | { kind: 'name'; value: string } | { kind: 'sign'; value: string };

const TOKEN = /\s*(?:"((?:[^"]|"")*)"|([A-Za-z][A-Za-z.]*)(?=\s*\()|(\$?)([A-Za-z]{1,3})(\$?)([1-9]\d{0,6})(?![\w.(!])|(\d+(?:[.,]\d+)?)(?![\w])|(<=|>=|<>|[-+*/=<>%();,:&]))/y;
/** Le tableur refuse un texte plus long dans une formule. */
const TEXT_MAX = 255;

function tokensOf(text: string, french: boolean): Token[] | null {
  const out: Token[] = [];
  const source = text.trimEnd();
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < source.length) {
    const m = TOKEN.exec(source);
    if (!m) return null;
    if (m[1] !== undefined) {
      const value = m[1].replace(/""/g, '"');
      if (value.length > TEXT_MAX || value.includes('{{')) return null;
      out.push({ kind: 'text', value });
    } else if (m[2] !== undefined) out.push({ kind: 'name', value: m[2].toUpperCase() });
    else if (m[4] !== undefined) {
      const ref: CellRef = { col: columnOfRef(m[4])!, line: Number(m[6]), ...(m[3] ? { colFixed: true } : {}), ...(m[5] ? { lineFixed: true } : {}) };
      if (ref.col > LAST_COLUMN || ref.line > LAST_LINE) return null;
      out.push({ kind: 'ref', ref });
    } else if (m[7] !== undefined) {
      // La virgule est décimale ici, mais sépare les valeurs dans le fichier.
      if (m[7].includes(french ? '.' : ',')) {
        if (french) return null;
        const [a, b] = m[7].split(',') as [string, string];
        out.push({ kind: 'number', value: Number(a) }, { kind: 'sign', value: ',' }, { kind: 'number', value: Number(b) });
      } else out.push({ kind: 'number', value: Number(m[7].replace(',', '.')) });
    } else if (french && m[8] === '&') return null;
    else out.push({ kind: 'sign', value: m[8]! });
  }
  return out;
}

const COMPARE = ['=', '<>', '<', '>', '<=', '>='];
class Unreadable extends Error {}

function parse(text: string, french: boolean): CalcNode | null {
  if (text.length > 2000) return null;
  const tokens = tokensOf(text, french);
  if (!tokens) return null;
  const separator = french ? ';' : ',';
  let at = 0;
  let depth = 0;
  const sign = (...values: string[]): string | null => {
    const t = tokens[at];
    if (t?.kind !== 'sign' || !values.includes(t.value)) return null;
    at++;
    return t.value;
  };
  const must = (value: string) => {
    if (!sign(value)) throw new Unreadable();
  };
  const levels: readonly (readonly string[])[] = [COMPARE, ['&'], ['+', '-'], ['*', '/']];
  const level = (n: number): CalcNode => {
    if (n === levels.length) return signed();
    let left = level(n + 1);
    for (let op = sign(...levels[n]!); op; op = sign(...levels[n]!)) left = { kind: 'binary', op: op as BinaryOp, left, right: level(n + 1) };
    return left;
  };
  const signed = (): CalcNode => {
    if (++depth > 40) throw new Unreadable();
    let node: CalcNode;
    if (sign('-')) node = { kind: 'negative', of: signed() };
    else if (sign('+')) node = signed();
    else {
      node = atom();
      while (sign('%')) node = { kind: 'percent', of: node };
    }
    depth--;
    return node;
  };
  const atom = (): CalcNode => {
    const t = tokens[at++];
    if (t?.kind === 'number' || t?.kind === 'text') return t;
    if (t?.kind === 'ref') return { kind: 'ref', ref: t.ref };
    if (t?.kind === 'sign' && t.value === '(') {
      const inner = level(0);
      must(')');
      return inner;
    }
    if (t?.kind === 'name') return call(t.value);
    throw new Unreadable();
  };
  /** Plage, ou case seule (`null` : autre chose). */
  const range = (): CalcNode | null => {
    const a = tokens[at];
    const colon = tokens[at + 1];
    const b = tokens[at + 2];
    if (a?.kind !== 'ref' || colon?.kind !== 'sign' || colon.value !== ':' || b?.kind !== 'ref') return null;
    at += 3;
    const [p, q] = [a.ref, b.ref];
    const line = p.line <= q.line ? [p, q] : [q, p];
    const col = p.col <= q.col ? [p, q] : [q, p];
    const corner = (i: 0 | 1): CellRef => ({ line: line[i]!.line, col: col[i]!.col, ...(line[i]!.lineFixed ? { lineFixed: true } : {}), ...(col[i]!.colFixed ? { colFixed: true } : {}) });
    return { kind: 'range', from: corner(0), to: corner(1) };
  };
  const call = (typed: string): CalcNode => {
    const name = french ? CALC_NAMES[typed] : typed;
    const known = name && Object.hasOwn(FUNCTIONS, name) ? FUNCTIONS[name]! : null;
    if (!name || !known) throw new Unreadable();
    must('(');
    const args: CalcNode[] = [];
    do {
      const i = args.length;
      const zone = known.shape === 'countif' ? i === 0 : known.shape === 'sumif' ? i !== 1 : known.shape === 'criteria' ? i % 2 === 0 : false;
      const found = zone || known.shape === 'values' ? range() : null;
      if (zone && !found) {
        // Une seule case fait une plage : `NB.SI(C6;"Fait")`.
        const one = atom();
        if (one.kind !== 'ref') throw new Unreadable();
        args.push({ kind: 'range', from: one.ref, to: { ...one.ref } });
      } else args.push(found ?? level(0));
    } while (sign(separator));
    must(')');
    if (args.length < known.min || args.length > known.max || (known.shape === 'criteria' && args.length % 2)) throw new Unreadable();
    return { kind: 'call', name, args };
  };
  try {
    const node = level(0);
    return at === tokens.length ? node : null;
  } catch (e) {
    if (e instanceof Unreadable) return null;
    throw e;
  }
}

/** Calcul tapé par la personne ; `null` : ce texte n'en est pas un. */
export function readCalc(text: string): CalcNode | null {
  const m = /^\s*=(.*)$/s.exec(text);
  return m ? parse(m[1]!, true) : null;
}
/** Formule d'un fichier, sans son « = » ; `null` : hors de la grammaire. */
export const readFileCalc = (formula: string): CalcNode | null => parse(formula, false);

/* ------------------------------------------------------------------ Écriture */

const LEVEL: Readonly<Record<BinaryOp, number>> = { '=': 1, '<>': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, '&': 2, '+': 3, '-': 3, '*': 4, '/': 4 };
const refText = (r: CellRef): string => `${r.colFixed ? '$' : ''}${columnLetters(r.col)}${r.lineFixed ? '$' : ''}${r.line}`;
export const quoted = (text: string): string => `"${text.replace(/"/g, '""')}"`;

/** Nombre écrit sans exposant : « 1e-7 » n'est pas un nombre de cette grammaire. */
export const plainNumber = (n: number): string => {
  const text = String(n);
  if (!text.includes('e')) return text;
  return Math.abs(n) >= 1 ? BigInt(n).toString() : n.toFixed(Math.min(100, Number(text.split('e-')[1]) + 17)).replace(/0+$/, '');
};

/** Formule telle que le fichier l'écrit. */
export function fileText(n: CalcNode, above = 0): string {
  const held = (level: number, text: string) => (level < above ? `(${text})` : text);
  switch (n.kind) {
    case 'number': return plainNumber(n.value);
    case 'text': return quoted(n.value);
    case 'ref': return refText(n.ref);
    case 'range': return `${refText(n.from)}:${refText(n.to)}`;
    case 'negative': return held(5, `-${fileText(n.of, 6)}`);
    case 'percent': return `${fileText(n.of, 6)}%`;
    case 'binary': return held(LEVEL[n.op], `${fileText(n.left, LEVEL[n.op])}${n.op}${fileText(n.right, LEVEL[n.op] + 1)}`);
    case 'call': return `${n.name}(${n.args.map((a) => fileText(a)).join(',')})`;
  }
}

/** Remplace chaque nœud de bas en haut. */
function mapped(n: CalcNode, change: (n: CalcNode) => CalcNode): CalcNode {
  if (n.kind === 'negative' || n.kind === 'percent') return change({ ...n, of: mapped(n.of, change) });
  if (n.kind === 'binary') return change({ ...n, left: mapped(n.left, change), right: mapped(n.right, change) });
  if (n.kind === 'call') return change({ ...n, args: n.args.map((a) => mapped(a, change)) });
  return change(n);
}

/** Formule recopiée `by` lignes plus bas, comme dans le tableur : les lignes sans « $ » suivent. `null` : elle sortirait de la feuille. */
export function copiedDown(n: CalcNode, by: number): CalcNode | null {
  let out = false;
  const moved = (r: CellRef): CellRef => {
    const line = r.lineFixed ? r.line : r.line + by;
    out ||= line > LAST_LINE;
    return { ...r, line };
  };
  const next = mapped(n, (x) => (x.kind === 'ref' ? { ...x, ref: moved(x.ref) } : x.kind === 'range' ? { ...x, from: moved(x.from), to: moved(x.to) } : x));
  return out ? null : next;
}

/** Zones citées par un calcul. */
export function zonesOf(n: CalcNode): { from: CellRef; to: CellRef }[] {
  if (n.kind === 'ref') return [{ from: n.ref, to: n.ref }];
  if (n.kind === 'range') return [{ from: n.from, to: n.to }];
  if (n.kind === 'negative' || n.kind === 'percent') return zonesOf(n.of);
  if (n.kind === 'binary') return [...zonesOf(n.left), ...zonesOf(n.right)];
  return n.kind === 'call' ? n.args.flatMap(zonesOf) : [];
}
const holds = (z: { from: CellRef; to: CellRef }, line: number, col: number) => line >= z.from.line && line <= z.to.line && col >= z.from.col && col <= z.to.col;

/* ------------------------------------------------------------------ Du modèle au fichier */

class Refused extends Error {}
const AGGREGATES = new Set(['SUM', 'AVERAGE', 'COUNT', 'COUNTA', 'MIN', 'MAX']);
const COUNTS = new Set(['COUNT', 'COUNTA', 'COUNTIF', 'COUNTIFS']);
const EMPTY_LIST: CalcNode = { kind: 'text', value: EMPTY_LIST_TEXT };
const ORDERED = new Set(['<', '>', '<=', '>=']);

/** Zones réelles d'un calcul placé ligne `line` : la ligne d'une liste (`listLine`) se répète jusqu'au bas de la feuille. */
export function placedCalc(node: CalcNode, line: number, listLine: number | null): CalcNode {
  if (listLine === null) return node;
  const inList = line === listLine;
  const whole = (from: CellRef, to: CellRef): CalcNode => ({ kind: 'range', from: { ...from, ...(inList ? { lineFixed: true } : {}) }, to: { ...to, line: LAST_LINE, ...(inList ? { lineFixed: true } : {}) } });
  const fixed = (r: CellRef): CellRef => (inList ? { ...r, lineFixed: true } : r);
  const place = (n: CalcNode, counted = false): CalcNode => {
    switch (n.kind) {
      case 'ref': {
        if (n.ref.line > listLine) throw new Refused(`Ce calcul cite la case ${columnLetters(n.ref.col)}${n.ref.line}, sous la ligne d’une liste : cette place est prise par les lignes ajoutées.`);
        if (n.ref.line < listLine) return { ...n, ref: fixed(n.ref) };
        // Un « $ » tapé sur la ligne de la liste la figerait sur le premier élément.
        if (inList) return { ...n, ref: { line: n.ref.line, col: n.ref.col, ...(n.ref.colFixed ? { colFixed: true } : {}) } };
        if (counted) return whole(n.ref, n.ref);
        throw new Refused(`La case ${columnLetters(n.ref.col)}${n.ref.line} se répète pour chaque élément de la liste. Comptez toute la colonne, par exemple avec =SOMME(${columnLetters(n.ref.col)}${n.ref.line}).`);
      }
      case 'range':
        if (n.to.line < listLine) return { ...n, from: fixed(n.from), to: fixed(n.to) };
        if (n.from.line > listLine) throw new Refused(`Ce calcul cite la plage ${refText(n.from)}:${refText(n.to)}, sous la ligne d’une liste : cette place est prise par les lignes ajoutées.`);
        // Plusieurs colonnes de la ligne répétée : le total de cette ligne ; une seule : toute la colonne.
        if (inList && n.from.line === listLine && n.from.col !== n.to.col) return { ...n, from: { line: listLine, col: n.from.col }, to: { line: listLine, col: n.to.col } };
        return whole(n.from, n.to);
      case 'negative':
      case 'percent': return { ...n, of: place(n.of) };
      case 'binary': return { ...n, left: place(n.left), right: place(n.right) };
      case 'call': return { ...n, args: n.args.map((a) => place(a, AGGREGATES.has(n.name))) };
      default: return n;
    }
  };
  return place(node);
}

const toBottom = (n: CalcNode): n is Extract<CalcNode, { kind: 'range' }> => n.kind === 'range' && n.to.line === LAST_LINE;

/** Condition « >8000,5 » ou « <01/03/2027 » : son nombre s'écrit à part, sinon un tableur d'une autre langue le lirait comme un texte. */
function wantedNode(n: CalcNode): CalcNode {
  const m = n.kind === 'text' ? /^(<=|>=|<>|<|>|=)?(.+)$/s.exec(n.value) : null;
  const typed = m && typedText(m[2]!);
  const value = typed && cellNumber(typed);
  if (!m || value === null) return n;
  return m[1] ? { kind: 'binary', op: '&', left: { kind: 'text', value: m[1] }, right: { kind: 'number', value } } : { kind: 'number', value };
}

/** Écritures plus sûres du même calcul : une valeur absente ne passe jamais pour un nombre, une liste vide ne compte pour rien. */
function safer(n: CalcNode): CalcNode {
  return mapped(n, (x) => {
    // Pour un tableur, tout texte est plus grand qu'un nombre : « À compléter » dépasserait n'importe quel budget. La différence, elle, échoue.
    if (x.kind === 'binary' && ORDERED.has(x.op) && x.left.kind !== 'text' && x.right.kind !== 'text') return { ...x, left: { kind: 'binary', op: '-', left: x.left, right: x.right }, right: { kind: 'number', value: 0 } };
    if (x.kind !== 'call') return x;
    // Sans « sinon », la case reste vide au lieu d'afficher FAUX.
    if (x.name === 'IF' && x.args.length === 2) return { ...x, args: [...x.args, { kind: 'text', value: '' }] };
    if (x.name === 'COUNTA') return x.args.filter(toBottom).reduce<CalcNode>((left, zone) => ({ kind: 'binary', op: '-', left, right: { kind: 'call', name: 'COUNTIF', args: [zone, EMPTY_LIST] } }), x);
    if (x.name === 'SUMIF' || x.name === 'AVERAGEIF') return { ...x, args: x.args.map((a, i) => (i === 1 ? wantedNode(a) : a)) };
    if (x.name === 'COUNTIF') {
      const zone = x.args[0]!;
      const typed = x.args[1]!;
      const wanted = wantedNode(typed);
      if (!toBottom(zone)) return { ...x, args: [zone, wanted] };
      const plain = typed.kind === 'number' || (typed.kind === 'text' && typed.value !== '' && !/^(?:<>|=$)/.test(typed.value));
      // « Différent de » compterait aussi toutes les lignes vides de la feuille.
      return plain ? { ...x, args: [zone, wanted] } : { kind: 'call', name: 'COUNTIFS', args: [zone, wanted, zone, { kind: 'text', value: '<>' }, zone, { kind: 'text', value: `<>${EMPTY_LIST_TEXT}` }] };
    }
    return x;
  });
}

/** Un calcul qui ne peut pas échouer : il compte des cases, sans rien diviser ni comparer. */
const neverFails = (n: CalcNode): boolean =>
  n.kind === 'ref' || n.kind === 'range' || n.kind === 'number' || n.kind === 'text' || (n.kind === 'call' && n.name !== 'AVERAGE' && (AGGREGATES.has(n.name) || COUNTS.has(n.name) || n.name === 'SUMIF') && n.args.every(neverFails)) || (n.kind === 'binary' && n.op === '-' && [n.left, n.right].every((x) => x.kind === 'call' && COUNTS.has(x.name) && neverFails(x))) || (n.kind === 'binary' && n.op === '&' && n.left.kind === 'text' && n.right.kind === 'number');

/** Calcul prêt pour le fichier, ou la raison pour laquelle il restera du texte. `line` à partir de 1, `col` à partir de 0. */
export function fileCalc(text: string, line: number, col: number, listLine: number | null): { node: CalcNode } | { why: string } {
  const read = readCalc(text);
  if (!read) {
    const why = /\{\{/.test(text)
      ? 'Une donnée du projet ne se place pas dans un calcul : posez-la dans sa case, puis citez cette case.'
      : text.includes('#REF!')
        ? 'Ce calcul cite une case supprimée : il restera du texte. Choisissez une autre case.'
        : `Ce calcul restera du texte. Fonctions possibles ici : ${Object.keys(CALC_NAMES).join(', ')}. Les autres s’ajoutent dans Excel.`;
    return { why };
  }
  if (listLine !== null && line > listLine) return { why: 'Rien ne suit la ligne d’une liste : placez ce calcul au-dessus.' };
  if (!sameSizes(read)) return { why: 'Les deux plages de ce calcul n’ont pas la même taille : il restera du texte.' };
  try {
    const placed = placedCalc(read, line, listLine);
    if (zonesOf(placed).some((z) => holds(z, line, col))) return { why: 'Ce calcul se compte lui-même : il restera du texte. Placez-le hors des cases qu’il compte.' };
    if (placed.kind === 'call' && placed.name === 'AVERAGE' && placed.args.length === 1) return { node: { kind: 'call', name: 'IF', args: [{ kind: 'binary', op: '=', left: { kind: 'call', name: 'COUNT', args: placed.args }, right: { kind: 'number', value: 0 } }, { kind: 'text', value: '' }, placed] } };
    const node = safer(placed);
    return { node: neverFails(node) ? node : { kind: 'call', name: 'IFERROR', args: [node, { kind: 'text', value: '' }] } };
  } catch (e) {
    if (e instanceof Refused) return { why: `${e.message} Il restera du texte.` };
    throw e;
  }
}

/** Le tableur décale sans le dire une seconde plage d'une autre taille. */
function sameSizes(n: CalcNode): boolean {
  let same = true;
  mapped(n, (x) => {
    if (x.kind === 'call' && (x.name === 'SUMIF' || x.name === 'AVERAGEIF') && x.args.length === 3) {
      const [a, , b] = x.args as Extract<CalcNode, { kind: 'range' }>[];
      same &&= a!.to.line - a!.from.line === b!.to.line - b!.from.line && a!.to.col - a!.from.col === b!.to.col - b!.from.col && a!.from.line === b!.from.line;
    }
    return x;
  });
  return same;
}

/** Pourquoi un texte qui commence par « = » ne calculera pas ; `null` : tout va bien. */
export function calcIssue(text: string, line: number, col: number, listLine: number | null): string | null {
  if (!text.trim().startsWith('=')) return null;
  const made = fileCalc(text, line, col, listLine);
  return 'why' in made ? made.why : null;
}

/** Formule du fichier ; `null` : ce texte n'est pas un calcul. */
export function calcFormula(text: string, line: number, col: number, listLine: number | null): string | null {
  const made = fileCalc(text, line, col, listLine);
  return 'node' in made ? fileText(made.node) : null;
}

/** Case d'un calcul qui, par d'autres calculs, revient à se compter elle-même. */
export function loopedCalcs(cells: readonly { line: number; col: number; text: string }[], listLine: number | null): Set<string> {
  const calcs = cells.flatMap((c) => {
    const made = fileCalc(c.text, c.line, c.col, listLine);
    return 'node' in made ? [{ id: `${c.line}:${c.col}`, ...c, zones: zonesOf(made.node) }] : [];
  });
  const reads = new Map(calcs.map((c) => [c.id, calcs.filter((x) => c.zones.some((z) => holds(z, x.line, x.col))).map((x) => x.id)]));
  const looped = new Set<string>();
  for (const { id } of calcs) {
    const seen = new Set<string>();
    const todo = [...reads.get(id)!];
    while (todo.length > 0) {
      const at = todo.pop()!;
      if (at === id) { looped.add(id); break; }
      if (!seen.has(at)) { seen.add(at); todo.push(...reads.get(at)!); }
    }
  }
  return looped;
}

/* ------------------------------------------------------------------ Lignes et colonnes ajoutées, retirées ou déplacées */

const CITED = /"(?:[^"]|"")*"|(?<![\w.$])(\$?)([A-Z]{1,3})(\$?)([1-9]\d{0,6})(?:(\s*:\s*)(\$?)([A-Z]{1,3})(\$?)([1-9]\d{0,6}))?(?![\w.(!])/gi;
type Zone = [from: { line: number; col: number }, to: { line: number; col: number }];
const GONE = '#REF!';

/** Réécrit les cases citées par un calcul, hors des textes entre guillemets. `change` rend `null` quand la zone n'existe plus. */
function recited(text: string, change: (z: Zone) => Zone | null): string {
  return text.replace(CITED, (whole, d1: string | undefined, c1: string | undefined, d2: string, l1: string, colon: string | undefined, d3: string, c2: string, d4: string, l2: string) => {
    if (c1 === undefined) return whole;
    const a = { line: Number(l1), col: columnOfRef(c1)! };
    const b = colon ? { line: Number(l2), col: columnOfRef(c2)! } : a;
    const next = change([{ line: Math.min(a.line, b.line), col: Math.min(a.col, b.col) }, { line: Math.max(a.line, b.line), col: Math.max(a.col, b.col) }]);
    if (!next) return GONE;
    const said = (z: Zone[number], $c: string, $l: string) => `${$c}${columnLetters(z.col)}${$l}${z.line}`;
    return said(next[0], d1!, d2) + (colon ? `${colon}${said(next[1], d3, d4)}` : '');
  });
}

/** Zone après l'ajout (`by` 1) ou le retrait (-1) de la ligne ou de la colonne `at` (à partir de 0) ; `null` : elle a disparu. */
function shiftedZone([from, to]: Zone, axis: 'row' | 'column', at: number, by: 1 | -1): Zone | null {
  const [a, b] = axis === 'row' ? [from.line - 1, to.line - 1] : [from.col, to.col];
  const start = by === 1 ? (a >= at ? a + 1 : a) : a > at ? a - 1 : a;
  const end = by === 1 ? (b >= at ? b + 1 : b) : b >= at ? b - 1 : b;
  if (end < start) return null;
  return axis === 'row' ? [{ ...from, line: start + 1 }, { ...to, line: end + 1 }] : [{ ...from, col: start }, { ...to, col: end }];
}

/** Calcul après l'ajout ou le retrait d'une ligne ou d'une colonne ; vide si tout ce qu'il comptait a disparu. */
export function shiftCalc(text: string, axis: 'row' | 'column', at: number, by: 1 | -1): string {
  if (!readCalc(text)) return text;
  const next = recited(text, (z) => shiftedZone(z, axis, at, by));
  return next.includes(GONE) && zonesOf(readCalc(text)!).length === 1 ? '' : next;
}

/** Plage écrite seule (« C6:C6 »), décalée de même ; `null` : elle a disparu. */
export function shiftRange(range: string, axis: 'row' | 'column', at: number, by: 1 | -1): string | null {
  const next = recited(range, (z) => shiftedZone(z, axis, at, by));
  return next.includes(GONE) ? null : next;
}

/** Calcul ou plage quand les lignes `a` et `b` (à partir de 0) échangent leur place : ce qui tient sur une de ces lignes la suit. */
export const swapLines = (text: string, a: number, b: number): string =>
  recited(text, (z) => {
    if (z[0].line !== z[1].line || (z[0].line !== a + 1 && z[0].line !== b + 1)) return z;
    const line = z[0].line === a + 1 ? b + 1 : a + 1;
    return [{ ...z[0], line }, { ...z[1], line }];
  });
