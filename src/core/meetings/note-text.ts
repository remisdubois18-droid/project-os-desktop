/**
 * Notes de réunion avec listes et cases (D-1071). Une note reste du texte : une ligne « - … » est une puce, « 1. … » un numéro, « [ ] … » une
 * case à cocher et « [x] … » une case cochée. Fonctions pures sur un texte et une sélection ; aucune ligne n'est jamais perdue.
 */
export type NoteMark = 'bullet' | 'number' | 'box';

const MARK = /^(\s*)(?:(?:[-*•]\s+)?\[([ xX])\](?:\s+|$)|([-*•])\s+|(\d{1,3})[.)]\s+)/;

interface Line {
  indent: string;
  kind: NoteMark | null;
  done: boolean;
  /** Numéro écrit, pour un numéro. */
  number: number;
  /** Longueur de l'indentation et de la marque. */
  head: number;
  text: string;
}

function read(line: string): Line {
  const m = MARK.exec(line);
  if (!m) {
    const indent = /^\s*/.exec(line)![0];
    return { indent, kind: null, done: false, number: 0, head: indent.length, text: line.slice(indent.length) };
  }
  const kind: NoteMark = m[2] !== undefined ? 'box' : m[3] !== undefined ? 'bullet' : 'number';
  return { indent: m[1]!, kind, done: m[2] === 'x' || m[2] === 'X', number: Number(m[4] ?? 0), head: m[0].length, text: line.slice(m[0].length) };
}

const markOf = (kind: NoteMark, number: number, done = false): string => (kind === 'bullet' ? '- ' : kind === 'number' ? `${number}. ` : done ? '[x] ' : '[ ] ');

export interface NoteEdit {
  text: string;
  start: number;
  end: number;
}

/** Met la marque sur les lignes choisies, ou la retire si toutes l'ont déjà. Les lignes vides au milieu d'une sélection ne changent pas. */
export function toggleNoteMark({ text, start, end }: NoteEdit, kind: NoteMark): NoteEdit {
  const from = text.lastIndexOf('\n', start - 1) + 1;
  // Une sélection qui finit au tout début d'une ligne ne prend pas cette ligne.
  const last = end > start && text[end - 1] === '\n' ? end - 1 : end;
  const next = text.indexOf('\n', last);
  const to = next === -1 ? text.length : next;
  const lines = text.slice(from, to).split('\n');
  const counted = (l: string) => lines.length === 1 || l.trim() !== '';
  const off = lines.every((l) => !counted(l) || read(l).kind === kind);
  let n = 0;
  const done = lines.map((l) => {
    if (!counted(l)) return l;
    const r = read(l);
    n += 1;
    return off ? r.indent + r.text : r.indent + markOf(kind, n) + r.text;
  });
  const body = done.join('\n');
  const out = text.slice(0, from) + body + text.slice(to);
  if (start !== end) return { text: out, start: from, end: from + body.length };
  const at = Math.max(from, Math.min(from + body.length, start + body.length - (to - from)));
  return { text: out, start: at, end: at };
}

/** Entrée au bout d'une ligne marquée : la ligne suivante reçoit la même marque ; sur une marque sans texte, la liste se termine. `null` : Entrée ordinaire. */
export function continueNoteList({ text, start, end }: NoteEdit): NoteEdit | null {
  if (start !== end) return null;
  const from = text.lastIndexOf('\n', start - 1) + 1;
  const next = text.indexOf('\n', start);
  const line = text.slice(from, next === -1 ? text.length : next);
  const r = read(line);
  if (r.kind === null || start - from < r.head) return null;
  if (r.text.trim() === '') return { text: text.slice(0, from) + r.indent + text.slice(from + line.length), start: from + r.indent.length, end: from + r.indent.length };
  const add = `\n${r.indent}${markOf(r.kind, r.number + 1)}`;
  return { text: text.slice(0, start) + add + text.slice(start), start: start + add.length, end: start + add.length };
}

export interface NoteBox {
  /** Rang de la ligne dans la note. */
  line: number;
  done: boolean;
  text: string;
}

export const noteBoxes = (text: string): NoteBox[] =>
  text.split('\n').flatMap((l, line) => {
    const r = read(l);
    return r.kind === 'box' && r.text.trim() ? [{ line, done: r.done, text: r.text.trim() }] : [];
  });

/** Coche ou décoche la case de cette ligne ; une ligne qui n'est pas une case ne change pas. */
export function setNoteBox(text: string, line: number, done: boolean): string {
  const lines = text.split('\n');
  const r = lines[line] === undefined ? null : read(lines[line]!);
  if (!r || r.kind !== 'box') return text;
  lines[line] = r.indent + markOf('box', 0, done) + r.text;
  return lines.join('\n');
}

/** Note telle qu'elle se lit hors de l'écran (compte rendu, dossier, impression) : cases dessinées ; le reste ne change pas. */
export const readableNote = (text: string): string =>
  text
    .split('\n')
    .map((l) => {
      const r = read(l);
      return r.kind === 'box' ? `${r.indent}${r.done ? '☑' : '☐'} ${r.text}` : l;
    })
    .join('\n');

/** Ajoute un texte à la fin d'une note, sur sa propre ligne. */
export const appendToNote = (note: string, added: string): string => (note.trim() ? `${note.trimEnd()}\n${added}` : added);
