/**
 * Page tirée d'un fichier Markdown ou texte (D-593) : titre et blocs à donner à `documents.createPage`. Le fichier vient de l'extérieur :
 * aucun HTML n'est gardé, une adresse n'est un lien que si `safeRichLink` l'accepte, une image n'est jamais chargée. Logique pure.
 */
import type { NativeEditBlock, NativeFormat, NativeRole, NativeSpan } from '../contracts/api/documents-native';
import { NATIVE_DEPTH_MAX, NATIVE_LIMITS } from '../contracts/api/documents-native';
import { safeRichLink } from '../domain/rich-text-links';
import { joinSpans, spanOf } from './native-spans';

/** Taille du fichier : bien au-delà de ce qu'une page peut contenir, et lue d'un coup. */
export const PAGE_FILE_MAX_BYTES = 2 * 1024 * 1024;
export const PAGE_FILE_EXTENSIONS = ['md', 'markdown', 'txt'] as const;

export interface ImportedPage {
  /** Titre lu dans le fichier (premier titre de Markdown) ; `null` : aucun, le nom du fichier sert. */
  title: string | null;
  blocks: NativeEditBlock[];
  /** Ce qui n'est pas repris, en phrases. */
  losses: string[];
}

type Lost = Set<'image' | 'link' | 'head'>;
const LOST: Record<'image' | 'link' | 'head', string> = {
  image: 'les images sont remplacées par leur description',
  link: 'certaines adresses de lien ne sont pas permises : seul leur texte est gardé',
  head: 'les réglages écrits en tête du fichier ne sont pas repris',
};

const DELIMITERS: readonly [string, NativeFormat][] = [['**', 'strong'], ['__', 'strong'], ['~~', 's'], ['*', 'em'], ['_', 'em']];
const TAGS: Record<string, NativeFormat> = { b: 'strong', strong: 'strong', i: 'em', em: 'em', u: 'u', ins: 'u', s: 's', del: 's', strike: 's' };
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '’', nbsp: '\u00a0' };
const WORD = /[\p{L}\p{N}]/u;
const blank = (c: string | undefined) => c === undefined || /\s/.test(c);

/** Fin d'une mise en forme ouverte avant `from`, ou -1. Un signe précédé de `\` ou dans du code ne ferme rien. */
function closing(text: string, mark: string, from: number, end: number): number {
  for (let i = from; i < end; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === '`') {
      const run = /^`+/.exec(text.slice(i, i + 64))![0];
      const stop = text.indexOf(run, i + run.length);
      if (stop > 0 && stop < end) i = stop + run.length - 1;
      else i += run.length - 1;
    } else if (text.startsWith(mark, i)) {
      const single = mark.length === 1;
      if (single && text[i + 1] === mark) {
        // `**` à l'intérieur d'une étoile seule : une autre mise en forme, sauf si les trois se ferment ensemble.
        if (text[i + 2] !== mark) i++;
        else return i + 2 < end ? i + 2 : -1;
        continue;
      }
      if (i > from && !blank(text[i - 1]) && (mark[0] !== '_' || !WORD.test(text[i + mark.length] ?? ' '))) return single || text[i + mark.length] !== mark[0] ? i : i + 1;
    }
  }
  return -1;
}

/** Passages d'une ligne ou d'un paragraphe Markdown. */
export function markdownSpans(source: string, lost: Lost = new Set()): NativeSpan[] {
  const out: NativeSpan[] = [];
  const walk = (text: string, formats: readonly NativeFormat[], href?: string) => {
    let plain = '';
    const flush = () => {
      if (plain) out.push(spanOf(plain, formats, href));
      plain = '';
    };
    /** Signes dont aucune fin n'existe plus loin : ils ne sont pas recherchés de nouveau. */
    const hopeless = new Set<string>();
    for (let i = 0; i < text.length; i++) {
      const c = text[i]!;
      if (c === '\\' && i + 1 < text.length) {
        plain += /[\n!-/:-@[-`{-~]/.test(text[i + 1]!) ? text[++i]! : c;
      } else if (c === '`' && !hopeless.has('`')) {
        const run = /^`+/.exec(text.slice(i, i + 64))![0];
        const stop = text.indexOf(run, i + run.length);
        if (stop < 0) hopeless.add('`');
        plain += stop < 0 ? run : text.slice(i + run.length, stop).replace(/^ (.*\S.*) $/s, '$1');
        i = stop < 0 ? i + run.length - 1 : stop + run.length - 1;
      } else if (c === '&') {
        const m = /^&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]{2,6}));/i.exec(text.slice(i, i + 12));
        const code = m ? (m[1] ? Number(m[1]) : m[2] ? parseInt(m[2], 16) : 0) : 0;
        const value = m?.[3] ? ENTITIES[m[3].toLowerCase()] : code >= 32 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : undefined;
        plain += value ?? c;
        if (value !== undefined) i += m![0].length - 1;
      } else if (c === '<') {
        const tag = /^<(\/?)([a-z]{1,6})\s*\/?>/i.exec(text.slice(i, i + 16));
        const name = tag?.[2]!.toLowerCase() ?? '';
        const auto = tag ? null : /^<((?:https?:\/\/|mailto:)[^\s<>]{1,2048})>/i.exec(text.slice(i, i + 2060));
        if (name === 'br') {
          plain += '\n';
          i += tag![0].length - 1;
        } else if (TAGS[name] && tag![1] === '' && !hopeless.has(name)) {
          const end = `</${tag![2]}>`;
          const stop = text.indexOf(end, i);
          if (stop < 0) {
            hopeless.add(name);
            plain += c;
            continue;
          }
          flush();
          walk(text.slice(i + tag![0].length, stop), [...new Set([...formats, TAGS[name]!])], href);
          i = stop + end.length - 1;
        } else if (auto && href === undefined && safeRichLink(auto[1]!)) {
          flush();
          out.push(spanOf(auto[1]!.replace(/^mailto:/i, ''), formats, safeRichLink(auto[1]!)!.href));
          i += auto[0].length - 1;
        } else plain += c;
      } else if ((c === '[' || (c === '!' && text[i + 1] === '[')) && !hopeless.has('[')) {
        const image = c === '!';
        const label = /^\[((?:\\[\s\S]|[^\\[\]]){0,2000})\]\(\s*(?:<([^<>\n]{0,2048})>|([^\s()<>]{0,2048}(?:\([^\s()<>]{0,200}\)[^\s()<>]{0,200})?))(?:\s+(?:"[^"\n]{0,500}"|'[^'\n]{0,500}'))?\s*\)/.exec(text.slice(image ? i + 1 : i, i + 5000));
        if (!label) {
          if (text.indexOf('](', i) < 0) hopeless.add('[');
          plain += c;
          continue;
        }
        const address = label[2] ?? label[3] ?? '';
        const safe = image || href !== undefined ? null : safeRichLink(address);
        if (image) {
          lost.add('image');
          plain += label[1]!.replace(/\\(.)/g, '$1') || 'Image';
        } else {
          flush();
          if (!safe && href === undefined) lost.add('link');
          walk(label[1]!, formats, href ?? safe?.href);
        }
        i += label[0].length - (image ? 0 : 1);
      } else {
        const found = DELIMITERS.find(([mark]) => text.startsWith(mark, i) && !hopeless.has(mark));
        const [mark, format] = found ?? ['', 'em' as const];
        const opens = found && !formats.includes(format) && !blank(text[i + mark.length]) && (mark[0] !== '_' || !WORD.test(text[i - 1] ?? ' '));
        const stop = opens ? closing(text, mark, i + mark.length, text.length) : -1;
        if (opens && stop < 0) hopeless.add(mark);
        if (stop < 0) {
          plain += mark || c;
          i += Math.max(mark.length, 1) - 1;
          continue;
        }
        flush();
        walk(text.slice(i + mark.length, stop), [...formats, format], href);
        i = stop + mark.length - 1;
      }
    }
    flush();
  };
  walk(source, []);
  return joinSpans(out);
}

const plainOf = (source: string, lost: Lost) => markdownSpans(source, lost).map((s) => s.text).join('');
const LIST = /^([ \t]*)([-*+]|\d{1,9}[.)])(?:[ \t]+(.*)|$)/;
const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
const RULE = /^ {0,3}(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*))?$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const width = (indent: string) => [...indent].reduce((n, c) => (c === '\t' ? n + 4 - (n % 4) : n + 1), 0);

/** Lignes d'un paragraphe réunies : deux espaces ou `\` en fin de ligne gardent le saut, sinon il devient une espace. */
const joined = (lines: readonly string[]) => lines.map((l, i) => (i === lines.length - 1 ? l.trimEnd() : / {2,}$/.test(l) ? `${l.trimEnd()}\n` : /(^|[^\\])(\\\\)*\\$/.test(l) ? `${l}\n` : `${l.trimEnd()} `)).join('').replace(/\\\n/g, '\n');

const cellsOf = (line: string): string[] => {
  const cells = [''];
  const body = line.trim().replace(/^\|/, '');
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '\\' && i + 1 < body.length) cells[cells.length - 1] += body[i + 1] === '|' ? body[++i]! : body[i]! + body[++i]!;
    else if (body[i] === '|') cells.push('');
    else cells[cells.length - 1] += body[i]!;
  }
  if (cells.length > 1 && cells[cells.length - 1]!.trim() === '') cells.pop();
  return cells;
};

export function pageFromMarkdown(source: string): ImportedPage {
  const lost: Lost = new Set();
  let lines = clean(source).split('\n');
  let title: string | null = null;
  if (/^---\s*$/.test(lines[0]!)) {
    const end = lines.findIndex((l, i) => i > 0 && /^(?:---|\.\.\.)\s*$/.test(l));
    if (end > 0 && lines.slice(1, end).every((l) => /^\s*$|^\s*#|^\s|^-\s|^[\w-]+\s*:/.test(l))) {
      title = /^title\s*:\s*(.+)$/im.exec(lines.slice(1, end).join('\n'))?.[1]?.trim().replace(/^(["'])(.*)\1$/, '$2') || null;
      lines = lines.slice(end + 1);
      lost.add('head');
    }
  }
  const blocks: NativeEditBlock[] = [];
  const text = (lines_: readonly string[], role?: NativeRole, depth = 0) => {
    const spans = markdownSpans(joined(lines_), lost);
    const plain = spans.map((s) => s.text).join('');
    if (plain.trim() || role) blocks.push({ kind: 'text', text: plain, spans, ...(role ? { role } : {}), ...(depth ? { depth } : {}) });
  };
  const headings: { level: number; block: Extract<NativeEditBlock, { kind: 'title' | 'heading' }> }[] = [];
  const heading = (level: number, raw: string) => {
    const block = { kind: 'heading' as const, text: plainOf(raw.replace(/[ \t]+#+[ \t]*$/, '').trim(), lost).replace(/\s*\n\s*/g, ' ') };
    if (!block.text) return;
    headings.push({ level, block });
    blocks.push(block);
  };
  /** Retraits des listes ouvertes, du premier niveau au plus profond. */
  let indents: number[] = [];
  for (let i = 0; i < lines.length; ) {
    const line = lines[i]!;
    if (!line.trim()) {
      i++;
      continue;
    }
    const indent = width(/^[ \t]*/.exec(line)![0]);
    const item = LIST.exec(line);
    if (!item && indent === 0) indents = [];
    const fence = FENCE.exec(line.trimStart());
    if (fence) {
      const code: string[] = [];
      const closes = new RegExp(`^\\s*${fence[1]![0] === '`' ? '`' : '~'}{${Math.min(fence[1]!.length, 1000)},}\\s*$`);
      for (i++; i < lines.length && !closes.test(lines[i]!); i++) code.push(lines[i]!.replace(new RegExp(`^ {0,${Math.min(indent, 40)}}`), ''));
      i++;
      const value = code.join('\n');
      blocks.push({ kind: 'text', text: value, spans: value ? [{ kind: 'text', text: value }] : [], role: 'code' });
      continue;
    }
    if (/^ {0,3}<!--/.test(line)) {
      while (i < lines.length && !lines[i]!.includes('-->')) i++;
      i++;
      continue;
    }
    if (RULE.test(line)) {
      blocks.push({ kind: 'divider' });
      i++;
      continue;
    }
    const h = HEADING.exec(line);
    if (h) {
      heading(h[1]!.length, h[2] ?? '');
      i++;
      continue;
    }
    if (item && (indents.length > 0 || indent < 4)) {
      while (indents.length > 0 && indent < indents[indents.length - 1]!) indents.pop();
      if (indents.length === 0 || indent >= indents[indents.length - 1]! + 2) indents.push(indent);
      const box = /^\[([ xX])\](?:\s+|$)/.exec(item[3] ?? '');
      const body = [(item[3] ?? '').slice(box?.[0].length ?? 0)];
      for (i++; i < lines.length && lines[i]!.trim() && !starts(lines, i); i++) body.push(lines[i]!.trimStart());
      text(body, box ? (box[1] === ' ' ? 'todo' : 'done') : /\d/.test(item[2]!) ? 'number' : 'bullet', Math.min(indents.length - 1, NATIVE_DEPTH_MAX));
      continue;
    }
    if (/^ {0,3}>/.test(line)) {
      const quoted: string[] = [];
      for (; i < lines.length && /^ {0,3}>/.test(lines[i]!); i++) quoted.push(lines[i]!.replace(/^ {0,3}> ?/, ''));
      const callout = /^\s*\[![A-Za-z]+\]\s*$/.test(quoted[0]!);
      if (callout) quoted.shift();
      let part: string[] = [];
      for (const q of [...quoted, '']) {
        if (q.trim()) part.push(q.trimStart());
        else if (part.length) {
          text(part, callout ? 'callout' : 'quote');
          part = [];
        }
      }
      continue;
    }
    if (line.includes('|') && i + 1 < lines.length && TABLE_RULE.test(lines[i + 1]!) && cellsOf(line).length === cellsOf(lines[i + 1]!).length) {
      const columns = cellsOf(line);
      const cell = (raw: string | undefined) => plainOf((raw ?? '').trim(), lost);
      const rows: { cells: string[] }[] = [];
      for (i += 2; i < lines.length && lines[i]!.trim() && lines[i]!.includes('|'); i++) {
        const cells = cellsOf(lines[i]!);
        rows.push({ cells: columns.map((_, c) => cell(cells[c])) });
      }
      blocks.push({ kind: 'table', columns: columns.map(cell), rows });
      continue;
    }
    if (indent >= 4 && indents.length === 0) {
      const code: string[] = [];
      for (; i < lines.length && (!lines[i]!.trim() || width(/^[ \t]*/.exec(lines[i]!)![0]) >= 4); i++) code.push(lines[i]!.replace(/^(?: {4}| {0,3}\t)/, ''));
      const value = code.join('\n').trimEnd();
      blocks.push({ kind: 'text', text: value, spans: [{ kind: 'text', text: value }], role: 'code' });
      continue;
    }
    const body = [line.trimStart()];
    let underline = 0;
    for (i++; i < lines.length && lines[i]!.trim(); i++) {
      const rule = /^ {0,3}(=+|-+)\s*$/.exec(lines[i]!);
      if (rule) {
        underline = rule[1]![0] === '=' ? 1 : 2;
        i++;
        break;
      }
      if (starts(lines, i)) break;
      body.push(lines[i]!.trimStart());
    }
    if (underline) heading(underline, body.join(' '));
    // Suite d'un élément de liste, après une ligne vide : gardée dans la même liste, au même retrait.
    else text(body);
  }
  // Un seul titre de premier niveau, en tête : c'est celui de la page, les autres montent d'un cran.
  const first = headings[0];
  const own = first !== undefined && blocks[0] === first.block && headings.filter((x) => x.level === 1).length <= 1 && first.level === 1;
  if (own) {
    title = first.block.text;
    blocks.shift();
    headings.shift();
  }
  const top = Math.min(...headings.map((x) => x.level));
  for (const x of headings) x.block.level = Math.min(3, x.level - top + 1) as 1 | 2 | 3;
  return { title, blocks, losses: [...lost].map((k) => LOST[k]) };
}

/** Une ligne commence-t-elle un autre bloc que le paragraphe en cours ? */
function starts(lines: readonly string[], i: number): boolean {
  const line = lines[i]!;
  return HEADING.test(line) || FENCE.test(line.trimStart()) || /^ {0,3}>/.test(line) || RULE.test(line) || LIST.test(line) || (line.includes('|') && i + 1 < lines.length && TABLE_RULE.test(lines[i + 1]!) && lines[i + 1]!.includes('|'));
}

/** Fins de ligne réunies, signes de contrôle retirés (une tabulation reste). */
const clean = (source: string) => source.replace(/^\ufeff/, '').replace(/\r\n?|[\u2028\u2029]/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\ufffe\uffff]/g, '');

/** Texte simple : une ligne vide sépare deux paragraphes, les autres sauts de ligne sont gardés. Rien n'est interprété. */
export function pageFromText(source: string): ImportedPage {
  const blocks = clean(source).split(/\n[ \t]*(?:\n[ \t]*)+/).map((p) => p.replace(/^\n+|\s+$/g, '')).filter((p) => p.trim()).map((text): NativeEditBlock => ({ kind: 'text', text, spans: [{ kind: 'text', text }] }));
  return { title: null, blocks, losses: [] };
}

/** Pourquoi ces blocs ne tiennent pas dans une page ; `null` : ils tiennent. */
export function pageTooLong(blocks: readonly NativeEditBlock[]): string | null {
  const n = (x: number) => x.toLocaleString('fr-FR');
  if (blocks.length > NATIVE_LIMITS.blocks - 1) return `Ce fichier compte ${n(blocks.length)} paragraphes ; une page en contient ${n(NATIVE_LIMITS.blocks - 1)} au plus. Partagez-le en plusieurs fichiers.`;
  const cells = blocks.reduce((sum, b) => sum + (b.kind === 'table' ? (b.rows.length + 1) * b.columns.length : 0), 0);
  if (cells > NATIVE_LIMITS.cells || blocks.some((b) => b.kind === 'table' && (b.columns.length > NATIVE_LIMITS.columns || b.rows.length > NATIVE_LIMITS.rows))) return `Un tableau de ce fichier est trop grand pour une page (${NATIVE_LIMITS.columns} colonnes et ${n(NATIVE_LIMITS.rows)} lignes au plus).`;
  const long = (t: string) => t.length > NATIVE_LIMITS.text;
  if (blocks.some((b) => (b.kind === 'table' ? [...b.columns, ...b.rows.flatMap((r) => r.cells)].some(long) : 'text' in b && long(b.text)))) return `Un paragraphe de ce fichier dépasse ${n(NATIVE_LIMITS.text)} caractères. Partagez-le, puis recommencez.`;
  return null;
}
