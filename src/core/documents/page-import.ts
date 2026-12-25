/**
 * Page tirée d'un fichier Markdown ou texte (D-593) : titre et blocs à donner à `documents.createPage`. Le fichier vient de l'extérieur :
 * aucun HTML n'est gardé, une adresse n'est un lien que si `safeRichLink` l'accepte, une image n'est jamais chargée. Logique pure.
 */
import type { NativeEditBlock, NativeFormat, NativeRole, NativeSpan } from '../contracts/api/documents-native';
import { NATIVE_DEPTH_MAX, NATIVE_LIMITS } from '../contracts/api/documents-native';
import { safeRichLink } from '../domain/rich-text-links';
import { joinSpans, oneLineText, spanOf } from './native-spans';

/** Taille du fichier : bien au-delà de ce qu'une page peut contenir, et lue d'un coup. */
export const PAGE_FILE_MAX_BYTES = 2 * 1024 * 1024;
/** Fichier OpenDocument : ses images comptent dans sa taille, son texte garde la même limite. */
export const PAGE_PACKAGE_MAX_BYTES = 20 * 1024 * 1024;
export const PAGE_FILE_EXTENSIONS = ['md', 'markdown', 'txt', 'html', 'htm', 'odt'] as const;

export interface ImportedPage {
  /** Titre lu dans le fichier (premier titre de Markdown) ; `null` : aucun, le nom du fichier sert. */
  title: string | null;
  blocks: NativeEditBlock[];
  /** Ce qui n'est pas repris, en phrases. */
  losses: string[];
}

export type Loss = 'image' | 'link' | 'head' | 'comment' | 'plain' | 'cells' | 'quote' | 'number' | 'media' | 'around' | 'hidden' | 'merged' | 'color' | 'toc' | 'note' | 'changes' | 'field' | 'running' | 'follow' | 'font' | 'rule';
export type Lost = Set<Loss>;
const LOST: Record<Loss, string> = {
  image: 'les images sont remplacées par leur description',
  link: 'certaines adresses de lien ne sont pas permises : seul leur texte est gardé',
  head: 'les réglages écrits en tête du fichier ne sont pas repris',
  comment: 'les commentaires cachés du fichier ne sont pas repris',
  plain: 'dans les titres et les tableaux, seul le texte est repris, sans gras ni adresse de lien',
  cells: 'les cellules en trop d’un tableau ne sont pas reprises',
  quote: 'une liste, un titre ou du code placé dans une citation devient du texte',
  number: 'une liste numérotée interrompue recommence à 1',
  follow: 'certains numéros de liste changent : la page numérote à la suite les éléments qui se suivent',
  font: 'la taille et la police des caractères ne sont pas reprises',
  rule: 'les traits placés autour d’un paragraphe ne sont pas repris',
  media: 'les vidéos et les contenus intégrés ne sont pas repris',
  around: 'le menu, l’en-tête et le pied de la page web ne sont pas repris',
  hidden: 'les passages masqués ne sont pas repris',
  merged: 'les cellules fusionnées d’un tableau sont séparées',
  color: 'les couleurs ne sont pas reprises',
  toc: 'le sommaire n’est pas repris : la page a son propre plan',
  note: 'les notes de bas de page sont écrites dans le texte, entre parenthèses',
  changes: 'les modifications suivies sont reprises comme acceptées',
  field: 'les cases et champs de formulaire ne sont pas repris',
  running: 'l’en-tête et le pied de page ne sont pas repris',
};

/**
 * À appeler après chaque élément numéroté posé dans `blocks`, avec le numéro qu'il avait dans le fichier : s'il n'est pas celui que la page
 * lui donne (même règle que `listNumbers`), la perte est notée.
 */
export function numberCheck(blocks: readonly NativeEditBlock[], lost: Lost): (wanted: number) => void {
  let seen = 0;
  const counts: number[] = [];
  return (wanted) => {
    let shown = 0;
    for (; seen < blocks.length; seen++) {
      const b = blocks[seen]!;
      const { role, depth = 0 } = b.kind === 'text' ? b : {};
      const listed = role === 'bullet' || role === 'number' || role === 'todo' || role === 'done';
      counts.length = listed ? Math.min(counts.length, depth + 1) : 0;
      if (role === 'number') shown = counts[depth] = (counts[depth] ?? 0) + 1;
    }
    if (shown !== wanted) lost.add(shown === 1 ? 'number' : 'follow');
  };
}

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
    } else if (text[i] === '<' || (text[i] === ']' && text[i + 1] === '(')) {
      // Une adresse ou une balise : ses signes ne ferment rien.
      const skip = /^(?:<[^<>\s]{1,2048}>|\]\((?:<[^<>\n]{0,2048}>|[^\s()<>]{0,2048}(?:\([^\s()<>]{0,200}\)[^\s()<>]{0,200})?)\))/.exec(text.slice(i, i + 2500));
      if (skip) i += skip[0].length - 1;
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
        plain += stop < 0 ? run : unpadded(text.slice(i + run.length, stop));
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

/** Code entre accents graves : une espace de chaque côté n'en fait pas partie. */
const unpadded = (code: string) => (code.startsWith(' ') && code.endsWith(' ') && code.trim() ? code.slice(1, -1) : code);

const plainOf = (source: string, lost: Lost) => {
  const spans = markdownSpans(source, lost);
  if (spans.some((s) => s.kind !== 'text')) lost.add('plain');
  return spans.map((s) => s.text).join('');
};
const LIST = /^([ \t]*)([-*+]|\d{1,9}[.)])(?:[ \t]+(.*)|$)/;
/** Ligne de tirets sous les titres d'un tableau. */
const isTableRule = (line: string | undefined): line is string => line !== undefined && line.includes('-') && /^[\s|:-]+$/.test(line) && cellsOf(line).every((c) => /^:?-+:?$/.test(c.trim()));
const RULE = /^ {0,3}(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*))?$/;
const FENCE = /^ {0,3}(`{3,}(?!.*`)|~{3,})/;
const width = (indent: string) => [...indent].reduce((n, c) => (c === '\t' ? n + 4 - (n % 4) : n + 1), 0);

/** Fin d'un titre : les `#` de fermeture, précédés d'une espace, n'en font pas partie. */
const withoutClosing = (raw: string): string => {
  const t = raw.trimEnd();
  let end = t.length;
  while (t[end - 1] === '#') end--;
  return end < t.length && blank(t[end - 1]) ? t.slice(0, end).trim() : t.trim();
};
const endsWithBackslash = (line: string): boolean => {
  let n = 0;
  while (line[line.length - 1 - n] === '\\') n++;
  return n % 2 === 1;
};

/** Lignes d'un paragraphe réunies : deux espaces ou `\` en fin de ligne gardent le saut, sinon il devient une espace. */
const joined = (lines: readonly string[]) =>
  lines.map((l, i) => {
    const t = l.trimEnd();
    if (i === lines.length - 1) return t;
    return l.endsWith('  ') ? `${t}\n` : endsWithBackslash(l) ? `${l.slice(0, -1)}\n` : `${t} `;
  }).join('');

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

export type FoundHeading = { level: number; block: Extract<NativeEditBlock, { kind: 'title' | 'heading' }> };

/** Fin d'une lecture : titre de la page, niveaux des intertitres ramenés de 1 à 3, pertes en phrases. */
export function settled(title: string | null, blocks: NativeEditBlock[], headings: FoundHeading[], lost: Lost): ImportedPage {
  // Un seul titre de premier niveau, en tête : c'est celui de la page, les autres montent d'un cran.
  const first = headings[0];
  const own = first !== undefined && blocks[0] === first.block && first.level <= 1 && headings.filter((x) => x.level === first.level).length === 1;
  if (own) {
    title = first.block.text;
    blocks.shift();
    headings.shift();
  }
  const top = headings.reduce((n, x) => Math.min(n, x.level), 6);
  for (const x of headings) x.block.level = Math.min(3, x.level - top + 1) as 1 | 2 | 3;
  return { title, blocks, losses: [...lost].map((k) => LOST[k]) };
}

export function pageFromMarkdown(source: string): ImportedPage {
  const lost: Lost = new Set();
  let lines = clean(source).split('\n');
  let title: string | null = null;
  if (/^---\s*$/.test(lines[0]!)) {
    const end = lines.findIndex((l, i) => i > 0 && /^(?:---|\.\.\.)\s*$/.test(l));
    if (end > 0 && lines.slice(1, end).every((l) => /^\s*$|^\s*#|^\s|^-\s|^[\w-]+\s*:/.test(l))) {
      const own = lines.slice(1, end).find((l) => /^title[ \t]*:/i.test(l));
      title = own?.slice(own.indexOf(':') + 1).trim().replace(/^(["'])(.*)\1$/, '$2') || null;
      lines = lines.slice(end + 1);
      lost.add('head');
    }
  }
  const blocks: NativeEditBlock[] = [];
  const text = (lines_: readonly string[], role?: NativeRole, depth = 0) => {
    // `&nbsp;` seul sur sa ligne : une ligne vide, gardée ainsi par les outils d'écriture.
    const spans = joinSpans(markdownSpans(joined(lines_), lost).map((s) => ({ ...s, text: s.text.replace(/(^|\n)\u00a0(?=\n|$)/g, '$1') })));
    const plain = spans.map((s) => s.text).join('');
    if (plain.trim() || role) blocks.push({ kind: 'text', text: plain, spans, ...(role ? { role } : {}), ...(depth ? { depth } : {}) });
  };
  const headings: FoundHeading[] = [];
  const heading = (level: number, raw: string) => {
    const block = { kind: 'heading' as const, text: oneLineText(plainOf(withoutClosing(raw), lost)) };
    if (!block.text) return;
    headings.push({ level, block });
    blocks.push(block);
  };
  /** Retraits des listes ouvertes, du premier niveau au plus profond. */
  let indents: number[] = [];
  /** Signe et dernier numéro de chacune : un autre signe commence une autre liste. */
  let marks: { sign: string; n: number }[] = [];
  const check = numberCheck(blocks, lost);
  /** Dernière ligne qui ferme un commentaire : au-delà, `<!--` est du texte. */
  const lastClose = lines.reduce((last, l, k) => (l.includes('-->') ? k : last), -1);
  for (let i = 0; i < lines.length; ) {
    const line = lines[i]!;
    if (!line.trim()) {
      i++;
      continue;
    }
    const indent = width(/^[ \t]*/.exec(line)![0]);
    const item = LIST.exec(line);
    if (!item && indent === 0) {
      indents = [];
      marks = [];
    }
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
    if (line.trimStart().startsWith('<!--') && (indent < 4 || indents.length > 0) && i <= lastClose && (line.includes('-->') || i < lastClose)) {
      const from = i;
      // Un commentaire entre deux listes les sépare.
      marks = marks.filter((_, k) => indents[k]! < indent);
      while (!lines[i]!.includes('-->')) i++;
      const end = lines[i]!.indexOf('-->');
      if (from !== i || line.trimStart().slice(4, end - indent).trim()) lost.add('comment');
      // Ce qui suit le commentaire sur la même ligne est gardé.
      lines[i] = lines[i]!.slice(end + 3).trimStart();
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
      const started = /^\d+/.exec(item[2]!)?.[0];
      const sign = item[2]!.at(-1)!;
      const list = marks[indents.length - 1];
      const n = list?.sign === sign ? list.n + 1 : Number(started ?? 0);
      marks = [...marks.slice(0, indents.length - 1), { sign, n }];
      const box = /^\[([ xX])\](?:\s+|$)/.exec(item[3] ?? '');
      const body = [(item[3] ?? '').slice(box?.[0].length ?? 0)];
      for (i++; i < lines.length && lines[i]!.trim() && !starts(lines, i); i++) body.push(lines[i]!.trimStart());
      text(body, box ? (box[1] === ' ' ? 'todo' : 'done') : started !== undefined ? 'number' : 'bullet', Math.min(indents.length - 1, NATIVE_DEPTH_MAX));
      if (!box && started !== undefined) check(n);
      continue;
    }
    if (/^ {0,3}>/.test(line)) {
      const quoted: string[] = [];
      for (; i < lines.length && /^ {0,3}>/.test(lines[i]!); i++) quoted.push(lines[i]!.replace(/^ {0,3}> ?/, ''));
      const callout = /^\s*\[![A-Za-z]+\]\s*$/.test(quoted[0]!);
      if (callout) quoted.shift();
      let part: string[] = [];
      if (quoted.some((q) => LIST.test(q) || HEADING.test(q) || FENCE.test(q))) lost.add('quote');
      for (const q of [...quoted, '']) {
        if (q.trim()) {
          // Une ligne qui commencerait un autre bloc garde sa propre ligne.
          if (part.length && (LIST.test(q) || HEADING.test(q) || FENCE.test(q))) part[part.length - 1] = `${part[part.length - 1]!.trimEnd()}  `;
          part.push(q.trimStart());
        }
        else if (part.length) {
          text(part, callout ? 'callout' : 'quote');
          part = [];
        }
      }
      continue;
    }
    if (line.includes('|') && i + 1 < lines.length && isTableRule(lines[i + 1]) && cellsOf(line).length === cellsOf(lines[i + 1]!).length) {
      const columns = cellsOf(line);
      const cell = (raw: string | undefined) => plainOf((raw ?? '').trim(), lost);
      const rows: { cells: string[] }[] = [];
      for (i += 2; i < lines.length && lines[i]!.trim() && lines[i]!.includes('|'); i++) {
        const cells = cellsOf(lines[i]!);
        if (cells.slice(columns.length).some((c) => c.trim())) lost.add('cells');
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
    else {
      const item_ = blocks[blocks.length - 1];
      const count = blocks.length;
      text(body);
      const more = blocks[count];
      // Suite d'un élément de liste, après une ligne vide : elle reste dans l'élément, et la liste garde ses numéros.
      if (indent >= 2 && indents.length > 0 && item_?.kind === 'text' && item_.role && item_.role !== 'code' && more?.kind === 'text') {
        item_.text += `\n${more.text}`;
        item_.spans = joinSpans([...(item_.spans ?? []), { kind: 'text', text: '\n' }, ...(more.spans ?? [])]);
        blocks.pop();
      }
    }
  }
  return settled(title, blocks, headings, lost);
}

/** Une ligne commence-t-elle un autre bloc que le paragraphe en cours ? */
function starts(lines: readonly string[], i: number): boolean {
  const line = lines[i]!;
  return HEADING.test(line) || FENCE.test(line.trimStart()) || /^ {0,3}>/.test(line) || RULE.test(line) || LIST.test(line) || (line.includes('|') && isTableRule(lines[i + 1]) && lines[i + 1]!.includes('|'));
}

/** Fins de ligne réunies, signes de contrôle retirés (une tabulation reste). */
const clean = (source: string) => source.replace(/^\ufeff/, '').replace(/\r\n?|[\u2028\u2029]/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\ufffe\uffff]/g, '');

/** Texte simple : une ligne vide sépare deux paragraphes, les autres sauts de ligne sont gardés. Rien n'est interprété. */
export function pageFromText(source: string): ImportedPage {
  const paragraphs: string[][] = [[]];
  for (const line of clean(source).split('\n')) {
    if (line.trim()) paragraphs[paragraphs.length - 1]!.push(line.trimEnd());
    else if (paragraphs[paragraphs.length - 1]!.length) paragraphs.push([]);
  }
  const blocks = paragraphs.filter((p) => p.length).map((p) => p.join('\n')).map((text): NativeEditBlock => ({ kind: 'text', text, spans: [{ kind: 'text', text }] }));
  return { title: null, blocks, losses: [] };
}

/** Pourquoi ces blocs ne tiennent pas dans une page ; `null` : ils tiennent. Un fichier repris reçoit en plus son titre. */
export function pageTooLong(blocks: readonly NativeEditBlock[], from: 'file' | 'page' = 'file'): string | null {
  const n = (x: number) => x.toLocaleString('fr-FR');
  const file = from === 'file';
  const most = file ? NATIVE_LIMITS.blocks - 1 : NATIVE_LIMITS.blocks;
  const of = file ? 'de ce fichier' : 'de cette page';
  const then = file ? 'Partagez-le, puis recommencez.' : 'Partagez-le en deux.';
  if (blocks.length > most) return file ? `Ce fichier compte ${n(blocks.length)} paragraphes ; une page en contient ${n(most)} au plus. Partagez-le en plusieurs fichiers.` : `Cette page compte ${n(blocks.length)} paragraphes ; ${n(most)} au plus. Mettez la suite dans une autre page.`;
  const cells = blocks.reduce((sum, b) => sum + (b.kind === 'table' ? (b.rows.length + 1) * b.columns.length : 0), 0);
  if (cells > NATIVE_LIMITS.cells || blocks.some((b) => b.kind === 'table' && (b.columns.length > NATIVE_LIMITS.columns || b.rows.length > NATIVE_LIMITS.rows))) return `Un tableau ${of} est trop grand${file ? ' pour une page' : ''} (${NATIVE_LIMITS.columns} colonnes et ${n(NATIVE_LIMITS.rows)} lignes au plus).`;
  const long = (t: string) => t.length > NATIVE_LIMITS.text;
  if (blocks.some((b) => (b.kind === 'table' ? [...b.columns, ...b.rows.flatMap((r) => r.cells)].some(long) : 'text' in b && long(b.text)))) return `Un paragraphe ${of} dépasse ${n(NATIVE_LIMITS.text)} caractères. ${then}`;
  if (blocks.some((b) => b.kind === 'text' && (b.spans?.length ?? 0) > NATIVE_LIMITS.paragraphs)) return `Un paragraphe ${of} change de mise en forme plus de ${n(NATIVE_LIMITS.paragraphs)} fois. ${then}`;
  return null;
}
