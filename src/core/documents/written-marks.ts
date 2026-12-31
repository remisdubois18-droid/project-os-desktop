/**
 * Description mise en forme, écrite dans un document (D-1493) : telle que la fiche la montre, jamais avec ses signes. Gras, italique et
 * souligné deviennent des passages ; une puce s'écrit « • », un élément numéroté garde son numéro, un titre est une ligne en gras, un lien
 * son texte suivi de son adresse. Chaque ligne de la description donne une ligne du document : c'est ce qui permet le chemin inverse. Logique pure.
 */
import type { NativeSpan } from '../contracts/api/documents-native';
import { normalizeRichText, parseRichText, type RichSpan } from '../domain/rich-text';

export interface WrittenText {
  text: string;
  /** Passages mis en forme, dont la suite donne `text` ; `null` : aucun. */
  spans: NativeSpan[] | null;
}

/** Morceau d'une ligne : ce que le document montre (`text`), et ce que la description écrit (`source`). */
interface Piece {
  text: string;
  kind: 'text' | 'strong' | 'em' | 'u';
  source: string;
  /** Lien : sa fin dans le document (« (adresse) »), et son adresse dans la description. */
  link?: { end: string; href: string };
}

const SIGNS = { strong: '**', em: '*', u: '++' } as const;
const PLAIN = (text: string): Piece => ({ text, kind: 'text', source: text });
const marked = (kind: Piece['kind'], text: string): Piece => ({ text, kind, source: kind === 'text' || text.trim() === '' ? text : `${SIGNS[kind]}${text}${SIGNS[kind]}` });

function pieceOf(s: RichSpan): Piece {
  if (s.kind !== 'link') return marked(s.kind, s.text);
  const address = s.href.replace(/^mailto:/, '');
  const source = `[${s.text}](${s.href})`;
  if (s.text === address || s.text === s.href) return { text: address, kind: 'text', source };
  return { text: `${s.text} (${address})`, kind: 'text', source, link: { end: ` (${address})`, href: s.href } };
}

interface Line {
  /** Ligne de la description. */
  source: string;
  /** Mise en forme qui court sur plusieurs lignes : la première ligne de ce paragraphe et leur nombre. */
  run?: { first: number; count: number };
  /** Repère d'une ligne de liste ou de titre : dans la description, et dans le document. */
  lead: { source: string; text: string };
  pieces: Piece[];
  heading?: true;
}

const NO_LEAD = { source: '', text: '' };
const BULLET = { source: '- ', text: '• ' };
const HEADING = { source: '## ', text: '' };
const NUMBERED = /^\d{1,9}\. /;
const shown = (l: Line): string => l.lead.text + l.pieces.map((p) => p.text).join('');

/** Lignes d'une description, dans l'ordre : autant que dans son texte. */
function linesOf(text: string): Line[] {
  const own = normalizeRichText(text).split('\n');
  const out: Line[] = [];
  const next = (): string => own[out.length] ?? '';
  const blanks = (): void => {
    while (out.length < own.length && !next().trim()) out.push({ source: next(), lead: NO_LEAD, pieces: [PLAIN(next())] });
  };
  for (const b of parseRichText(text)) {
    blanks();
    if (b.kind === 'heading') out.push({ source: next(), lead: HEADING, pieces: b.spans.map(pieceOf), heading: true });
    else if (b.kind === 'list') b.items.forEach((item) => {
      const number = NUMBERED.exec(next())?.[0];
      out.push({ source: next(), lead: number ? { source: number, text: number } : BULLET, pieces: item.map(pieceOf) });
    });
    else {
      const crossing = b.spans.some((s) => s.kind !== 'text' && s.text.includes('\n'));
      const run = { first: out.length, count: 0 };
      let pieces: Piece[] = [];
      const end = (): void => {
        run.count++;
        out.push({ source: next(), lead: NO_LEAD, pieces, ...(crossing ? { run } : {}) });
        pieces = [];
      };
      for (const s of b.spans) {
        if (s.kind === 'link') pieces.push(pieceOf(s));
        else {
          s.text.split('\n').forEach((part, i) => {
            if (i > 0) end();
            if (part) pieces.push(marked(s.kind, part));
          });
        }
      }
      end();
    }
  }
  blanks();
  return out;
}

/** Ce que le document écrit d'une description ; un texte sans mise en forme ressort tel quel. */
export function writtenMarks(text: string): WrittenText {
  const lines = linesOf(text);
  const out = lines.map(shown).join('\n');
  if (out === normalizeRichText(text)) return { text, spans: null };
  const spans: NativeSpan[] = [];
  const put = (kind: Piece['kind'], t: string): void => {
    const last = spans.at(-1);
    if (last?.kind === kind) last.text += t;
    else if (t) spans.push({ kind, text: t });
  };
  lines.forEach((l, i) => {
    if (i > 0) put('text', '\n');
    put('text', l.lead.text);
    for (const p of l.pieces) put(l.heading ? 'strong' : p.kind, p.text);
  });
  return { text: out, spans: spans.some((s) => s.kind !== 'text') ? spans : null };
}

/** Changement d'un texte : les signes `from` à `to` deviennent `middle`. */
interface Change {
  from: number;
  to: number;
  middle: string;
}

/** Au-delà, un passage changé est pris d'un bloc : le travail reste borné, pour une valeur (`MAX_COMPARED`) et pour toutes ses lignes. */
const MAX_COMPARED = 250_000;
const MAX_LINES_COMPARED = 5_000_000;
const tokens = (t: string): string[] => t.match(/\s+|[\p{L}\p{N}\p{M}]+|[^\s\p{L}\p{N}\p{M}]/gu) ?? [];
const isBlank = (t: string): boolean => /^\s/.test(t);
const isWord = (t: string): boolean => /[\p{L}\p{N}]/u.test(t);
/** Même mot, ou même blanc : « a\u00a0: » et « a : » se suivent de la même façon, un saut de ligne reste un saut de ligne. */
const sameToken = (a: string, b: string): boolean => a === b || (isBlank(a) && isBlank(b) && a.split('\n').length === b.split('\n').length);

/** Mots communs, dans l'ordre : rang dans `a` de chaque mot de `b`, ou -1. */
function matched(a: readonly string[], b: readonly string[], most: number): number[] {
  const out = b.map(() => -1);
  let head = 0;
  while (head < a.length && head < b.length && sameToken(a[head]!, b[head]!)) out[head] = head++;
  let tail = 0;
  while (tail < Math.min(a.length, b.length) - head && sameToken(a[a.length - 1 - tail]!, b[b.length - 1 - tail]!)) {
    out[b.length - 1 - tail] = a.length - 1 - tail;
    tail++;
  }
  const rows = a.length - head - tail;
  const cols = b.length - head - tail;
  if (rows === 0 || cols === 0 || rows * cols > most) return out;
  const wide = cols + 1;
  const best = new Uint32Array((rows + 1) * wide);
  for (let i = rows - 1; i >= 0; i--) {
    for (let j = cols - 1; j >= 0; j--) best[i * wide + j] = sameToken(a[head + i]!, b[head + j]!) ? best[(i + 1) * wide + j + 1]! + 1 : Math.max(best[(i + 1) * wide + j]!, best[i * wide + j + 1]!);
  }
  for (let i = 0, j = 0; i < rows && j < cols; ) {
    if (sameToken(a[head + i]!, b[head + j]!)) out[head + j++] = head + i++;
    else if (best[(i + 1) * wide + j]! >= best[i * wide + j + 1]!) i++;
    else j++;
  }
  // Un blanc ou une virgule qui se retrouve seul entre deux mots changés ne dit rien : le passage a changé d'un bloc.
  for (let j = head; j < head + cols; ) {
    if (out[j] === -1) {
      j++;
      continue;
    }
    let end = j + 1;
    while (end < head + cols && out[end] === out[end - 1]! + 1) end++;
    if (!b.slice(j, end).some(isWord)) out.fill(-1, j, end);
    j = end;
  }
  return out;
}

/** Ce qui a changé entre deux textes, du début à la fin. `blanks` : un blanc écrit autrement est un changement. */
function changesOf(old: string, text: string, blanks: boolean, most: number): Change[] {
  const a = tokens(old);
  const b = tokens(text);
  const pairs = matched(a, b, most);
  const out: Change[] = [];
  /** Le début et la fin communs d'un mot changé (« réserve », « réserves ») ne changent pas. Un signe écrit sur deux unités ne se coupe pas. */
  const add = (from: number, was: string, now: string): void => {
    const max = Math.min(was.length, now.length);
    let head = 0;
    while (head < max && was[head] === now[head]) head++;
    let tail = 0;
    while (tail < max - head && was[was.length - 1 - tail] === now[now.length - 1 - tail]) tail++;
    if (/[\ud800-\udbff]/.test(was[head - 1] ?? '')) head--;
    if (/[\udc00-\udfff]/.test(was[was.length - tail] ?? '')) tail--;
    if (head + tail < Math.max(was.length, now.length)) out.push({ from: from + head, to: from + was.length - tail, middle: now.slice(head, now.length - tail) });
  };
  let i = 0;
  let at = 0;
  let written = '';
  const upTo = (end: number): void => {
    const was = a.slice(i, end).join('');
    if (was || written) add(at, was, written);
    at += was.length;
    i = end;
    written = '';
  };
  b.forEach((t, j) => {
    const k = pairs[j]!;
    if (k === -1) {
      written += t;
      return;
    }
    upTo(k);
    if (blanks && a[k] !== t) add(at, a[k]!, t);
    at += a[k]!.length;
    i = k + 1;
  });
  upTo(a.length);
  return out;
}

/**
 * Passages d'un texte qui vient de changer : ce qui n'a pas bougé garde sa mise en forme ; ce qui a été écrit prend celle du passage où il
 * se trouve, sinon aucune (`plain`). `blanks` : faux pour garder les blancs d'origine, que la relecture d'un document a pu ramener à une espace.
 */
export function respanned<S extends { text: string }>(spans: readonly S[], text: string, plain: (text: string) => S, blanks = true, most = MAX_COMPARED): S[] {
  const out: S[] = [];
  /** Passage d'origine du dernier morceau écrit : ce qui vient du même passage le prolonge. */
  let last = -1;
  const put = (t: string, rank: number): void => {
    if (t === '') return;
    if (rank !== -1 && rank === last) out[out.length - 1]!.text += t;
    else out.push(rank === -1 ? plain(t) : { ...spans[rank]!, text: t });
    last = rank;
  };
  let rank = 0;
  let start = 0;
  let at = 0;
  /** Recopie (ou saute) le texte d'origine jusqu'à `end`. */
  const move = (end: number, copied: boolean): void => {
    while (at < end) {
      const s = spans[rank]!;
      const stop = Math.min(end, start + s.text.length);
      if (copied) put(s.text.slice(at - start, stop - start), rank);
      at = stop;
      if (at === start + s.text.length) {
        start = at;
        rank++;
      }
    }
  };
  const old = spans.map((s) => s.text).join('');
  for (const c of changesOf(old, text, blanks, most)) {
    move(c.from, true);
    while (spans[rank]?.text === '') rank++;
    const own = spans[rank];
    const inside = own !== undefined && c.to <= start + own.text.length && (c.from < c.to || start < c.from);
    put(c.middle, inside ? rank : -1);
    move(c.to, false);
  }
  move(old.length, true);
  return out;
}

/** Une ligne, à ses blancs près ; « - » tapé dans Word et « • » sont la même puce. */
const lineKey = (t: string): string => t.replace(/[\u00a0\u202f\t ]+/g, ' ').trim().replace(/^(?:•\s*|- )/, '• ');
const BULLET_LINE = /^\s*(?:•\s*|-\s+)/;
/** Ligne d'un paragraphe : ni vide, ni titre, ni élément de liste. */
const inParagraph = (l: string): boolean => l.trim() !== '' && !/^(?:## |- |\d{1,9}\. )/.test(l);

/** Les passages que la ligne tapée met elle-même en forme (« **mot** ») le sont aussi dans `l`. */
const carries = (l: Line, typed: Line): boolean => typed.pieces.every((s) => s.source === s.text || l.pieces.some((p) => p.kind === s.kind && p.text === s.text));

/** Ligne changée dans le document : la mise en forme de ce qui n'a pas bougé est gardée. */
function changedLine(line: string, own: Line | null, most = MAX_COMPARED): string {
  const number = NUMBERED.exec(line)?.[0];
  const bullet = BULLET_LINE.exec(line)?.[0];
  const lead = bullet !== undefined ? BULLET : number ? { source: number, text: number } : own?.lead === HEADING ? HEADING : NO_LEAD;
  const body = line.slice((bullet ?? number ?? '').length);
  const typed = lead.source + body;
  if (!own) return typed;
  const pieces = respanned<Piece & { was: string }>(own.pieces.map((p) => ({ ...p, was: p.text })), body, (t) => ({ ...PLAIN(t), was: t }), false, most);
  const out = lead.source + pieces.map((p) => {
    if (p.text === p.was) return p.source;
    const label = p.link && p.text.endsWith(p.link.end) ? p.text.slice(0, -p.link.end.length) : '';
    return label && !/[[\]]/.test(label) ? `[${label}](${p.link!.href})` : marked(p.kind, p.text).source;
  }).join('');
  // Un signe ne s'ouvre ni ne se ferme au milieu d'un mot : la ligne est alors reprise comme elle est tapée, avec ses propres signes.
  const now = linesOf(out)[0]!;
  const alone = linesOf(typed)[0]!;
  return lineKey(shown(now)) === lineKey(line) || (lineKey(shown(now)) === lineKey(shown(alone)) && carries(now, alone)) ? out : typed;
}

/**
 * Chemin inverse : le texte relu dans le document redevient une description. Une ligne retrouvée garde son écriture (`before`) ; une ligne
 * changée garde la mise en forme de ce qui n'y a pas bougé ; une ligne nouvelle est reprise comme elle est tapée, « • » y redevient une puce.
 * Un document d'avant D-1493 porte les signes : ses lignes se retrouvent par leur écriture. Repris une seconde fois, le même texte ne change
 * plus rien.
 */
export function marksBack(text: string, before: string): string {
  const own = linesOf(before);
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const ranks = (keyOf: (l: Line) => string): Map<string, number[]> => {
    const out = new Map<string, number[]>();
    own.forEach((l, i) => {
      const same = out.get(keyOf(l));
      if (same) same.push(i);
      else out.set(keyOf(l), [i]);
    });
    for (const list of out.values()) list.reverse();
    return out;
  };
  const byText = ranks((l) => lineKey(shown(l)));
  const bySource = ranks((l) => lineKey(l.source));
  const used = new Set<number>();
  const take = (list: number[] | undefined, fits: (l: Line) => boolean = () => true): number | null => {
    while (list?.length && used.has(list.at(-1)!)) list.pop();
    const rank = list?.at(-1);
    if (rank === undefined || !fits(own[rank]!)) return null;
    used.add(rank);
    return rank;
  };
  /** Ligne tapée avec des signes que la description porte déjà : elle a été reprise la fois d'avant. */
  const taken = (line: string): number | null => {
    const typed = linesOf(changedLine(line, null))[0]!;
    return typed.pieces.every((p) => p.source === p.text) ? null : take(byText.get(lineKey(shown(typed))), (l) => carries(l, typed));
  };
  const from = lines.map((l) => take(byText.get(lineKey(l))) ?? take(bySource.get(lineKey(l))) ?? taken(l));
  // Mise en forme qui court sur plusieurs lignes : écrite comme avant si toutes ses lignes se suivent encore, sinon sur chacune d'elles.
  const intact = new Set<number>();
  from.forEach((rank, i) => {
    const run = rank === null ? undefined : own[rank]!.run;
    if (run?.first !== rank) return;
    let n = 0;
    while (n < run.count && from[i + n] === run.first + n) n++;
    if (n === run.count) for (let k = 0; k < n; k++) intact.add(i + k);
  });
  const kept = (i: number): string => {
    const l = own[from[i]!]!;
    return !l.run || intact.has(i) ? l.source : l.pieces.map((p) => p.source).join('');
  };
  const out: string[] = [];
  const most = Math.min(MAX_COMPARED, MAX_LINES_COMPARED / Math.max(1, from.filter((r) => r === null).length));
  /** Ce que chaque ligne doit montrer. */
  const wanted: string[] = [];
  for (let i = 0; i < lines.length; ) {
    if (from[i] !== null) {
      out.push(kept(i));
      wanted.push(lineKey(shown(own[from[i]!]!)));
      i++;
      continue;
    }
    let end = i;
    while (end < lines.length && from[end] === null) end++;
    // Autant de lignes changées ici que de lignes d'origine sans suite au même endroit : elles vont deux à deux.
    const first = i === 0 ? 0 : from[i - 1]! + 1;
    const last = end === lines.length ? own.length : from[end]!;
    const lost = own.slice(first, Math.max(first, last)).filter((_, k) => !used.has(first + k));
    for (let k = i; k < end; k++) {
      const line = changedLine(lines[k]!, lost.length === end - i ? lost[k - i]! : null, most);
      out.push(line);
      wanted.push(lineKey(writtenMarks(line).text));
    }
    i = end;
  }
  // Une marque restée ouverte sur une ligne en rejoindrait une autre du même paragraphe : lui seul est repris comme il est tapé.
  const got = writtenMarks(out.join('\n')).text.split('\n');
  for (let i = 0; i < out.length; i++) {
    if (lineKey(got[i] ?? '') === wanted[i]) continue;
    let k = i;
    while (k > 0 && inParagraph(out[k - 1]!)) k--;
    let end = i + 1;
    while (end < out.length && inParagraph(out[end]!)) end++;
    for (; k < end; k++) out[k] = changedLine(lines[k]!, null);
    i = end - 1;
  }
  return out.join('\n');
}
