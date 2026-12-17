/**
 * Moteur RTF du module Documents (mission 4 de L, FMT-5 : `.rtf`, lu et écrit nativement, sans convertisseur). Logique
 * pure, sans dépendance. Mêmes emplacements que les autres moteurs (`{{nom}}`, `{{liste.colonne}}` dans une ligne de
 * tableau ; `PLACEHOLDER_RE`, `parsePlaceholder`, `summarizeInspection` de `wordml.ts`), même budget de rendu
 * (`RenderBudget`), mêmes étiquettes de relecture (`pos:…`, `parseTag`), écrites comme des signets RTF
 * (`{\*\bkmkstart pos:…}` … `{\*\bkmkend pos:…}`).
 *
 * Lecture : un seul passage sur le texte source (RTF 1.9.1 : mots de contrôle, symboles, groupes, `\binN`), sans arbre ;
 * texte visible du corps, des en-têtes, pieds de page et notes, avec, pour chaque caractère, sa place dans la source et
 * son groupe ; destinations non visibles (tables des polices, des couleurs, des styles, informations, images, objets,
 * instructions de champs, groupes `\*`) sautées mais lues pour les métadonnées, le contenu actif et les signets.
 * Encodage : `\'hh` selon la page de code du document (`\ansicpg`) ou de la police (`\fcharset`), `\uN` avec `\ucN`.
 * Bornes : imbrication de 256 groupes au plus, 20 000 000 de caractères visibles au plus (refus expliqué).
 *
 * Rendu : chaque emplacement remplaçable (caractères d'un même groupe, hors résultat de champ) est remplacé dans la
 * source par la valeur échappée, entourée de signets ; la structure qu'il contenait (accolades, mots de contrôle) est
 * gardée après la valeur (la valeur prend la mise en forme du début de l'emplacement ; la suite ne change pas). Une ligne de tableau (`\trowd` … `\row`) qui porte une liste est répétée
 * pour chaque élément. Le reste de la source est repris à l'identique.
 */
import { PosError } from '../contracts/errors';
import { cellTag, emptyListTag, EMPTY_LIST_TEXT, missingMarker, MISSING_MARKER_RE, parsePlaceholder, parseTag, PLACEHOLDER_RE, RenderBudget, scalarTag, type PartInspection, type ReadControl, type RenderModel, type RenderReport } from './wordml';
import { xmlLineText } from './xml';

export const MAX_RTF_DEPTH = 256;
export const MAX_RTF_TEXT = 20_000_000;

/** Zone d'un paragraphe (relecture du contenu, EC-33). */
export type RtfArea = 'body' | 'header' | 'note';

export interface RtfParagraph {
  start: number;
  end: number;
  area: RtfArea;
}

export interface RtfRow {
  /** Étendue dans la source : du premier `\trowd` à la fin du `\row` (groupe fermant compris). */
  start: number;
  end: number;
  charStart: number;
  charEnd: number;
}

export interface RtfMetadata {
  key: string;
  label: string;
  value: string;
  /** Étendue du groupe dans la source (retrait de la copie anonymisée). */
  start: number;
  end: number;
}

export interface RtfParse {
  source: string;
  /** Texte visible (un caractère par unité UTF-16), paragraphes non séparés. */
  text: string;
  srcStart: Int32Array;
  srcEnd: Int32Array;
  group: Int32Array;
  /** Bit 1 : caractère d'un résultat de champ. */
  flags: Uint8Array;
  paragraphs: RtfParagraph[];
  rows: RtfRow[];
  /** Lignes de tableau mal délimitées (groupes fermés avant `\row`) : jamais répétées. */
  brokenRows: { charStart: number; charEnd: number }[];
  bookmarks: { name: string; kind: 'start' | 'end'; at: number }[];
  metadata: RtfMetadata[];
  activeContent: string[];
  images: { bytes: number }[];
}

const invalid = (detail: string) => new PosError('VALIDATION', `Ce fichier n’est pas un texte enrichi (.rtf) exploitable : ${detail}.`, { detail });

/** Tableau d'entiers qui grandit. */
class Grow {
  a: Int32Array;
  n = 0;
  constructor(size = 1024) {
    this.a = new Int32Array(size);
  }
  push(v: number): void {
    if (this.n === this.a.length) {
      const b = new Int32Array(this.a.length * 2);
      b.set(this.a);
      this.a = b;
    }
    this.a[this.n++] = v;
  }
  done(): Int32Array {
    return this.a.slice(0, this.n);
  }
}

/** Destinations dont le texte n'est jamais visible (lues seulement pour ce qui suit). */
const HIDDEN = new Set([
  'fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'object', 'listtable', 'listoverridetable', 'rsidtbl', 'filetbl', 'revtbl', 'generator',
  'xmlnstbl', 'themedata', 'colorschememapping', 'latentstyles', 'datastore', 'private', 'pgdsctbl', 'nonshppict', 'shppict', 'shp', 'fldinst',
  'bkmkstart', 'bkmkend', 'template', 'company', 'hlinkbase', 'userprops', 'docvar', 'panose', 'falt', 'listpicture', 'pntext', 'pntxta',
  'pntxtb', 'annotation', 'atnid', 'atnauthor', 'atrfstart', 'atrfend', 'xe', 'tc', 'txe', 'ftnsep', 'ftnsepc', 'ftncn', 'aftnsep', 'aftnsepc',
  'aftncn', 'passwordhash', 'protusertbl', 'wgrffmtfilter', 'pgptbl', 'mhtmltag', 'htmltag', 'objdata', 'objclass', 'objname', 'result',
  'bliptag', 'blipuid', 'formfield', 'datafield', 'mmathPr', 'defchp', 'defpap', 'listtext', 'author', 'operator', 'title', 'subject',
  'keywords', 'comment', 'doccomm', 'manager', 'category', 'creatim', 'revtim', 'printim', 'buptim', 'ffdeftext', 'ffname', 'fftype',
]);
const HEADERS = new Set(['header', 'headerl', 'headerr', 'headerf', 'footer', 'footerl', 'footerr', 'footerf']);
const NOTES = new Set(['footnote']);
/** Métadonnées identifiantes (groupes du bloc `\info` et groupes `\*`), libellés communs aux autres formats. */
const METADATA: Record<string, string> = {
  author: 'Auteur',
  operator: 'Dernière modification par',
  company: 'Société',
  manager: 'Responsable',
  template: 'Modèle d’origine',
  hlinkbase: 'Base des liens',
};
/** Mots de contrôle qui produisent un caractère. */
const CHARS: Record<string, string> = {
  tab: '\t', line: '\n', emdash: '—', endash: '–', emspace: ' ', enspace: ' ', qmspace: ' ', bullet: '•', lquote: '‘', rquote: '’',
  ldblquote: '“', rdblquote: '”', zwj: '‍', zwnj: '‌', ltrmark: '‎', rtlmark: '‏',
};
/** Mots de contrôle qui terminent un paragraphe. */
const BREAKS = new Set(['par', 'cell', 'nestcell', 'row', 'nestrow', 'page', 'sect']);
/** Jeu de caractères d'une police → page de code. */
const CHARSET_CP: Record<number, number> = { 0: 1252, 2: 0, 77: 10000, 128: 932, 129: 949, 134: 936, 136: 950, 161: 1253, 162: 1254, 163: 1258, 177: 1255, 178: 1256, 186: 1257, 204: 1251, 222: 874, 238: 1250 };

const tables = new Map<number, string[] | null>();
/** Table de décodage d'une page de code à un octet (`null` : page à plusieurs octets ou inconnue). */
function tableOf(cp: number): string[] | null {
  if (!tables.has(cp)) {
    let t: string[] | null = null;
    if (![932, 936, 949, 950].includes(cp)) {
      try {
        const d = new TextDecoder(cp === 10000 ? 'macintosh' : `windows-${cp}`);
        t = Array.from({ length: 256 }, (_, b) => d.decode(new Uint8Array([b])));
      } catch {
        t = null;
      }
    }
    tables.set(cp, t);
  }
  return tables.get(cp)!;
}
function multiByteDecoder(cp: number): { decode(b: Uint8Array): string } | null {
  try {
    return new TextDecoder(cp === 932 ? 'shift_jis' : cp === 936 ? 'gbk' : cp === 949 ? 'euc-kr' : 'big5');
  } catch {
    return null;
  }
}

interface Capture {
  key: string;
  owner: number;
  start: number;
  parts: string[];
}

interface Frame {
  dest: 'text' | 'hidden';
  area: RtfArea;
  field: boolean;
  uc: number;
  font: number;
  first: boolean;
  starred: boolean;
  id: number;
  /** Position de l'accolade ouvrante. */
  openAt: number;
  /** Destination lue pour son texte (métadonnées, instruction de champ, signet), sous-groupes compris. */
  capture: Capture | null;
  inInfo: boolean;
  inFontTable: boolean;
  object: boolean;
  pictStart: number;
}

const isLetter = (x: number) => (x >= 0x61 && x <= 0x7a) || (x >= 0x41 && x <= 0x5a);
const isDigit = (x: number) => x >= 0x30 && x <= 0x39;

/** Lit un fichier RTF (octets) ; refus expliqué s'il n'en est pas un. */
export function parseRtf(bytes: Uint8Array): RtfParse {
  let src = '';
  for (let k = 0; k < bytes.length; k += 8192) src += String.fromCharCode(...bytes.subarray(k, k + 8192));
  if (!/^\s*\{\\rtf/.test(src.slice(0, 64))) throw invalid('il ne commence pas par « {\\rtf »');
  const codes = new Grow();
  const srcStart = new Grow();
  const srcEnd = new Grow();
  const group = new Grow();
  const flags = new Grow();
  const paragraphs: RtfParagraph[] = [];
  const rows: RtfRow[] = [];
  const brokenRows: { charStart: number; charEnd: number }[] = [];
  const bookmarks: RtfParse['bookmarks'] = [];
  const metadata: RtfMetadata[] = [];
  const active = new Map<string, number>();
  const images: { bytes: number }[] = [];
  const fontCp = new Map<number, number>();
  let ansiCp = 1252;
  let nextId = 0;
  const stack: Frame[] = [];
  let frame: Frame = { dest: 'hidden', area: 'body', field: false, uc: 1, font: -1, first: true, starred: false, id: nextId++, openAt: 0, capture: null, inInfo: false, inFontTable: false, object: false, pictStart: -1 };
  let paraStart = 0;
  let skip = 0;
  let lastUnicode = -1;
  let fontDef = -1;
  // Octets en attente de décodage (`\'hh` et caractères littéraux) : position source de chacun.
  let pending: number[] = [];
  let pendingPos: number[] = [];
  let pendingEnd: number[] = [];
  let row: { start: number; depth: number; charStart: number } | null = null;
  let rowEnd = false;

  const visible = () => frame.dest === 'text' && !frame.capture;
  const addChar = (code: number, s: number, e: number) => {
    if (frame.capture) {
      frame.capture.parts.push(String.fromCharCode(code));
      return;
    }
    if (frame.dest !== 'text') return;
    if (codes.n >= MAX_RTF_TEXT) throw invalid(`plus de ${MAX_RTF_TEXT.toLocaleString('fr-FR')} caractères de texte`);
    codes.push(code);
    srcStart.push(s);
    srcEnd.push(e);
    group.push(frame.id);
    flags.push(frame.field ? 1 : 0);
  };
  const flushBytes = () => {
    if (!pending.length) return;
    const cp = (frame.font >= 0 ? fontCp.get(frame.font) : undefined) ?? ansiCp;
    const table = cp === 0 ? null : tableOf(cp);
    const multi = !table && cp !== 0 ? multiByteDecoder(cp) : null;
    if (multi) {
      const text = multi.decode(new Uint8Array(pending));
      const s = pendingPos[0]!;
      const e = pendingEnd[pendingEnd.length - 1]!;
      for (let k = 0; k < text.length; k++) addChar(text.charCodeAt(k), s, e);
    } else {
      for (let k = 0; k < pending.length; k++) {
        const b = pending[k]!;
        const ch = b < 0x80 || !table ? String.fromCharCode(b) : table[b]!;
        for (let x = 0; x < ch.length; x++) addChar(ch.charCodeAt(x), pendingPos[k]!, pendingEnd[k]!);
      }
    }
    pending = [];
    pendingPos = [];
    pendingEnd = [];
  };
  /** Élément de texte (caractère littéral, `\'hh`) : sauté s'il sert de repli à un `\uN` précédent. */
  const item = (byte: number, s: number, e: number): void => {
    if (skip > 0) {
      skip--;
      if (lastUnicode >= 0) srcEnd.a[lastUnicode] = e;
      return;
    }
    lastUnicode = -1;
    pending.push(byte);
    pendingPos.push(s);
    pendingEnd.push(e);
  };
  /** Fin de paragraphe : explicite (`\par`, `\cell`…) ou implicite (fin d'une zone), qui ne garde pas un paragraphe vide. */
  const endParagraph = (explicit = true) => {
    flushBytes();
    if (visible() && (explicit || codes.n > paraStart)) {
      paragraphs.push({ start: paraStart, end: codes.n, area: frame.area });
      paraStart = codes.n;
    }
  };
  const addActive = (label: string) => active.set(label, (active.get(label) ?? 0) + 1);
  const closeCapture = (c: Capture, end: number, parent: Frame) => {
    const value = c.parts.join('').replace(/;\s*$/, '').trim();
    if (c.key === 'bkmkstart' || c.key === 'bkmkend') {
      if (parent.dest === 'text' && !parent.capture) bookmarks.push({ name: value, kind: c.key === 'bkmkstart' ? 'start' : 'end', at: codes.n });
    } else if (c.key === 'fldinst') {
      const m = /^\s*(INCLUDEPICTURE|INCLUDETEXT|LINK|DDEAUTO|DDE|IMPORT)\b\s*(?:\\[a-z*]\s+)*(?:"([^"]*)"|(\S+))?/i.exec(value);
      if (m) addActive(`Ressource externe chargée à l’ouverture (champ ${m[1]!.toUpperCase()} : ${m[2] ?? m[3] ?? '?'}).`);
      else if (/^\s*MACROBUTTON\b/i.test(value)) addActive('Champ MACROBUTTON : il lance une macro à la demande de la personne qui lit le fichier.');
    } else if (METADATA[c.key] && value) {
      metadata.push({ key: c.key, label: METADATA[c.key]!, value, start: c.start, end });
      // SEC-N07 (D-377) : un modèle attaché sur un partage réseau ou une adresse est chargé par Word à l'ouverture.
      if (c.key === 'template' && /^(\\\\|\/\/|[a-z][a-z0-9+.-]*:\/\/)/i.test(value)) addActive(`Ressource externe chargée à l’ouverture (modèle attaché : ${value}).`);
    }
  };

  const len = src.length;
  let i = 0;
  while (i < len) {
    const c = src.charCodeAt(i);
    if (c === 0x7b /* { */) {
      flushBytes();
      skip = 0;
      if (stack.length >= MAX_RTF_DEPTH) throw invalid(`imbrication de plus de ${MAX_RTF_DEPTH} groupes`);
      stack.push(frame);
      frame = { ...frame, first: true, starred: false, id: nextId++, openAt: i, object: false, pictStart: -1 };
      if (stack.length === 1) frame.dest = 'text';
      i++;
      continue;
    }
    if (c === 0x7d /* } */) {
      flushBytes();
      skip = 0;
      if (stack.length === 0) throw invalid('accolade fermante sans groupe ouvert');
      const closing = frame;
      const parent = stack[stack.length - 1]!;
      if (closing.capture && closing.capture.owner === closing.id) closeCapture(closing.capture, i + 1, parent);
      if (closing.pictStart >= 0) images.push({ bytes: Math.round((i - closing.pictStart) / 2) });
      // Fin d'une destination visible imbriquée (en-tête, note) : son paragraphe en cours est clos.
      if (visible() && (closing.area !== parent.area || parent.dest !== 'text')) endParagraph(false);
      frame = stack.pop()!;
      i++;
      if (row && rowEnd && stack.length === row.depth) {
        rows.push({ start: row.start, end: i, charStart: row.charStart, charEnd: codes.n });
        row = null;
        rowEnd = false;
      } else if (row && stack.length < row.depth) {
        brokenRows.push({ charStart: row.charStart, charEnd: codes.n });
        row = null;
        rowEnd = false;
      }
      continue;
    }
    if (c === 0x5c /* \ */) {
      const start = i;
      const n = src.charCodeAt(i + 1);
      if (isLetter(n)) {
        let j = i + 1;
        while (j < len && j - i <= 33 && isLetter(src.charCodeAt(j))) j++;
        const word = src.slice(i + 1, j);
        let param: number | null = null;
        const numStart = j;
        if (src[j] === '-' || isDigit(src.charCodeAt(j))) {
          j++;
          while (j < len && j - numStart <= 11 && isDigit(src.charCodeAt(j))) j++;
          param = Number(src.slice(numStart, j));
          if (!Number.isFinite(param)) param = 0;
        }
        if (src[j] === ' ') j++;
        i = j;
        // `\binN` : N octets bruts qui suivent (images, objets).
        if (word === 'bin') {
          flushBytes();
          i += Math.max(0, param ?? 0);
          continue;
        }
        if (frame.first) {
          frame.first = false;
          // Première commande du groupe : nature de la destination.
          if (frame.dest === 'text' && (frame.starred || HIDDEN.has(word))) {
            flushBytes();
            frame.dest = 'hidden';
          }
          if (HEADERS.has(word) || NOTES.has(word)) {
            endParagraph(false);
            frame.area = HEADERS.has(word) ? 'header' : 'note';
          }
          if (word === 'fldrslt') frame.field = true;
          if (word === 'fonttbl') frame.inFontTable = true;
          if (word === 'info') frame.inInfo = true;
          if (word === 'pict') frame.pictStart = i;
          if (word === 'object') frame.object = true;
          if (!frame.capture && (word === 'bkmkstart' || word === 'bkmkend' || word === 'fldinst' || ((frame.inInfo || frame.starred) && METADATA[word] !== undefined))) {
            frame.capture = { key: word, owner: frame.id, start: frame.openAt, parts: [] };
          }
        }
        if (skip > 0 && word !== 'u') {
          // Mot de contrôle dans le repli d'un `\uN` : compte pour un caractère.
          skip--;
          continue;
        }
        switch (word) {
          case 'ansicpg':
            if (param !== null && param > 0) ansiCp = param;
            break;
          case 'uc':
            frame.uc = Math.max(0, param ?? 1);
            break;
          case 'f':
            flushBytes();
            if (frame.inFontTable) fontDef = param ?? -1;
            else frame.font = param ?? -1;
            break;
          case 'fcharset':
            if (frame.inFontTable && fontDef >= 0 && param !== null && CHARSET_CP[param] !== undefined) fontCp.set(fontDef, CHARSET_CP[param]!);
            break;
          case 'cpg':
            if (frame.inFontTable && fontDef >= 0 && param) fontCp.set(fontDef, param);
            break;
          case 'u': {
            flushBytes();
            addChar(param === null ? 0x3f : param < 0 ? param + 65536 : param, start, i);
            lastUnicode = visible() ? codes.n - 1 : -1;
            skip = frame.uc;
            continue;
          }
          case 'trowd':
            if (visible() && frame.area === 'body' && !row) row = { start, depth: stack.length, charStart: codes.n };
            break;
          case 'row':
            if (visible() && row) {
              endParagraph(false);
              if (stack.length === row.depth) {
                rows.push({ start: row.start, end: i, charStart: row.charStart, charEnd: codes.n });
                row = null;
              } else rowEnd = true;
              continue;
            }
            break;
          case 'objemb':
          case 'objocx':
          case 'objicemb':
          case 'objhtml':
          case 'objsub':
          case 'objpub':
            addActive(`Objet incorporé (RTF, \\${word}) : il peut contenir un programme ou un autre fichier.`);
            break;
          case 'objlink':
          case 'objautlink':
            addActive(`Objet lié (RTF, \\${word}) : ressource externe chargée ou mise à jour à l’ouverture.`);
            break;
          default:
            break;
        }
        if (BREAKS.has(word)) {
          // Fin de ligne de tableau : la dernière cellule est déjà close (pas de paragraphe vide en plus).
          endParagraph(word !== 'row' && word !== 'nestrow');
          continue;
        }
        const ch = CHARS[word];
        if (ch !== undefined) {
          flushBytes();
          lastUnicode = -1;
          addChar(ch.charCodeAt(0), start, i);
        }
        continue;
      }
      // Symbole de contrôle.
      const sym = src[i + 1];
      if (sym === "'") {
        const hex = src.slice(i + 2, i + 4);
        const ok = /^[0-9a-fA-F]{2}$/.test(hex);
        i += ok ? 4 : 2;
        frame.first = false;
        item(ok ? parseInt(hex, 16) : 0x3f, start, i);
        continue;
      }
      i += 2;
      if (sym === '*') {
        frame.starred = true;
        continue;
      }
      frame.first = false;
      if (sym === '\\' || sym === '{' || sym === '}') item(sym.charCodeAt(0), start, i);
      else if (sym === '~' || sym === '_') {
        if (skip > 0) skip--;
        else {
          flushBytes();
          lastUnicode = -1;
          addChar(sym === '~' ? 0xa0 : 0x2011, start, i);
        }
      } else if (sym === '\n' || sym === '\r') endParagraph();
      continue;
    }
    if (c === 0x0d || c === 0x0a) {
      i++;
      continue;
    }
    frame.first = false;
    if (c === 0x09) {
      flushBytes();
      addChar(0x09, i, i + 1);
    } else item(c, i, i + 1);
    i++;
  }
  flushBytes();
  if (stack.length > 0) throw invalid('groupe non fermé en fin de fichier');
  if (codes.n > paraStart) paragraphs.push({ start: paraStart, end: codes.n, area: 'body' });
  const all = codes.done();
  let text = '';
  for (let k = 0; k < all.length; k += 8192) text += String.fromCharCode(...all.subarray(k, k + 8192));
  return {
    source: src,
    text,
    srcStart: srcStart.done(),
    srcEnd: srcEnd.done(),
    group: group.done(),
    flags: Uint8Array.from(flags.done()),
    paragraphs,
    rows,
    brokenRows,
    bookmarks,
    metadata,
    activeContent: [...active.entries()].map(([label, k]) => (k > 1 ? `${label} (${k} occurrences)` : label)),
    images,
  };
}

/* ------------------------------------------------------------------ Emplacements */

interface RtfMatch {
  inner: string;
  raw: string;
  charStart: number;
  charEnd: number;
  /** Étendue dans la source ; `null` si l'emplacement n'est pas remplaçable. */
  src: [number, number] | null;
  reason: string | null;
  name: ReturnType<typeof parsePlaceholder>;
}

function matchesOf(p: RtfParse): RtfMatch[] {
  const out: RtfMatch[] = [];
  for (const para of p.paragraphs) {
    const text = p.text.slice(para.start, para.end);
    for (const m of text.matchAll(PLACEHOLDER_RE)) {
      const a = para.start + m.index!;
      const b = a + m[0].length;
      let reason: string | null = null;
      for (let k = a; k < b; k++) if (p.flags[k]! & 1) reason = 'champ';
      out.push({ inner: m[1]!, raw: m[0], charStart: a, charEnd: b, src: reason ? null : [p.srcStart[a]!, p.srcEnd[b - 1]!], reason, name: parsePlaceholder(m[1]!) });
    }
  }
  return out;
}

const rowOf = (p: RtfParse, charIndex: number) => p.rows.find((r) => r.charStart <= charIndex && charIndex < r.charEnd);

/** Recense les emplacements (lecture seule) ; même synthèse que les autres moteurs (`summarizeInspection`). */
export function inspectRtf(p: RtfParse): PartInspection {
  const acc: PartInspection = { slots: new Map(), malformed: [], unsupported: [] };
  const entry = (slot: string) => {
    let e = acc.slots.get(slot);
    if (!e) {
      e = { scalar: 0, list: 0, columns: new Set(), outsideRow: 0, rowsWithOtherList: 0 };
      acc.slots.set(slot, e);
    }
    return e;
  };
  const rowLists = new Map<RtfRow, string[]>();
  for (const m of matchesOf(p)) {
    if (!m.src) {
      acc.unsupported!.push(`${m.raw} (${m.reason})`);
      continue;
    }
    if (!m.name) {
      if (!acc.malformed.includes(m.inner)) acc.malformed.push(m.inner);
      continue;
    }
    const e = entry(m.name.slot);
    if (!m.name.column) {
      e.scalar++;
      continue;
    }
    e.list++;
    e.columns.add(m.name.column);
    const row = rowOf(p, m.charStart);
    if (!row) {
      e.outsideRow++;
      continue;
    }
    const lists = rowLists.get(row) ?? [];
    if (!lists.includes(m.name.slot)) lists.push(m.name.slot);
    rowLists.set(row, lists);
  }
  for (const lists of rowLists.values()) for (const other of lists.slice(1)) entry(other).rowsWithOtherList++;
  return acc;
}

/* ------------------------------------------------------------------ Rendu */

/** Texte RTF d'une valeur : caractères spéciaux échappés, hors ASCII en `\uN?`, fins de ligne en `\line`. */
export function rtfEscape(value: string): string {
  const text = xmlLineText(value);
  let out = '';
  for (let k = 0; k < text.length; k++) {
    const c = text.charCodeAt(k);
    if (c === 0x5c || c === 0x7b || c === 0x7d) out += `\\${text[k]}`;
    else if (c === 0x0a) out += '\\line ';
    else if (c === 0x09) out += '\\tab ';
    else if (c < 0x20) continue;
    else if (c < 0x80) out += text[k];
    else out += `\\u${c > 32767 ? c - 65536 : c}?`;
  }
  return out;
}

/**
 * Structure d'un emplacement dans la source (accolades, mots de contrôle, groupes cachés) : la source de l'emplacement
 * sans ses caractères visibles. Gardée après la valeur remplacée : la valeur prend la mise en forme du début de
 * l'emplacement (comme le moteur DOCX), et l'équilibre des groupes et la mise en forme qui suit ne changent pas.
 */
function structureOf(p: RtfParse, m: RtfMatch): string {
  const [from, to] = m.src!;
  const cut: [number, number][] = [];
  for (let k = m.charStart; k < m.charEnd; k++) {
    const s = p.srcStart[k]!;
    const e = p.srcEnd[k]!;
    const last = cut[cut.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else cut.push([s, e]);
  }
  let out = '';
  let at = from;
  for (const [s, e] of cut) {
    out += p.source.slice(at, s);
    at = e;
  }
  out += p.source.slice(at, to);
  // Un mot de contrôle final garde son délimiteur : le texte qui suit n'y est jamais collé.
  return /\\[a-zA-Z]{1,32}-?\d*$/.test(out) ? `${out} ` : out;
}

function bookmarked(tag: string, text: string): string {
  const name = rtfEscape(tag);
  return `{\\*\\bkmkstart ${name}}{\\uc1 ${rtfEscape(text)}}{\\*\\bkmkend ${name}}`;
}

/** Rendu d'un document RTF ; `report` décrit les valeurs écrites, absentes et les emplacements laissés tels quels. */
export function renderRtf(p: RtfParse, model: RenderModel, budget = new RenderBudget()): { source: string; report: RenderReport } {
  const report: RenderReport = { filled: [], missing: [], unbound: [], leftover: [] };
  const matches = matchesOf(p);
  for (const m of matches) if (!m.src && !report.leftover.includes(m.raw)) report.leftover.push(m.raw);
  const usable = matches.filter((m) => m.src && m.name);
  // Lignes qui portent une liste : la première liste de la ligne est répétée (une seule liste par ligne).
  const listRows = new Map<RtfRow, string>();
  for (const m of usable) {
    if (!m.name!.column) continue;
    const row = rowOf(p, m.charStart);
    if (row && !listRows.has(row)) listRows.set(row, m.name!.slot);
  }

  // Plan : texte produit, calculé avant toute construction (refus avant allocation, comme les autres moteurs).
  const plan = new RenderBudget(budget.maxChars, budget.maxNodes);
  const valueSize = (m: RtfMatch, row: { cells: Record<string, { text: string | null; label: string }> } | null): number => {
    const n = m.name!;
    if (n.column) {
      const cell = row?.cells[n.column];
      return cell?.text?.length ?? 64;
    }
    return model.scalars[n.slot]?.text?.length ?? 64;
  };
  for (const [row, slot] of listRows) {
    const list = model.lists[slot];
    const inRow = usable.filter((m) => m.charStart >= row.charStart && m.charStart < row.charEnd);
    for (const r of list?.rows.length ? list.rows : [null]) plan.spend(row.end - row.start + inRow.reduce((s, m) => s + valueSize(m, r), 0));
  }
  for (const m of usable) if (![...listRows.keys()].some((r) => m.charStart >= r.charStart && m.charStart < r.charEnd)) plan.spend(valueSize(m, null));

  const value = (tag: string, cell: { text: string | null; label: string }, where: { slot: string; rowKey: string | null; column: string | null }): string => {
    const absent = cell.text === null;
    const text = absent ? missingMarker(cell.label) : cell.text!;
    budget.spend(text.length);
    if (absent) report.missing.push({ ...where, label: cell.label });
    else if (!report.filled.includes(where.slot)) report.filled.push(where.slot);
    return bookmarked(tag, text);
  };
  const scalar = (m: RtfMatch): string => {
    const n = m.name!;
    if (n.column) {
      const list = model.lists[n.slot];
      return value(`pos:${n.slot}.${n.column}`, { text: null, label: list ? `${list.label} — ${n.column}` : `${n.slot}.${n.column}` }, { slot: n.slot, rowKey: null, column: n.column });
    }
    const cell = model.scalars[n.slot];
    if (!cell) {
      if (!report.unbound.includes(n.slot)) report.unbound.push(n.slot);
      return value(scalarTag(n.slot), { text: null, label: n.slot }, { slot: n.slot, rowKey: null, column: null });
    }
    return value(scalarTag(n.slot), cell, { slot: n.slot, rowKey: null, column: null });
  };
  /** Source de `[from, to)` avec les emplacements de `inside` remplacés par `replace`. */
  const edit = (from: number, to: number, inside: RtfMatch[], replace: (m: RtfMatch) => string): string => {
    const parts: string[] = [];
    let at = from;
    for (const m of inside.sort((x, y) => x.src![0] - y.src![0])) {
      parts.push(p.source.slice(at, m.src![0]), replace(m), structureOf(p, m));
      at = m.src![1];
    }
    parts.push(p.source.slice(at, to));
    return parts.join('');
  };

  const out: string[] = [];
  let at = 0;
  const rowsInOrder = [...listRows.keys()].sort((a, b) => a.start - b.start);
  const outside = usable.filter((m) => !rowsInOrder.some((r) => m.charStart >= r.charStart && m.charStart < r.charEnd));
  let pendingOutside = outside.sort((x, y) => x.src![0] - y.src![0]);
  for (const row of rowsInOrder) {
    const before = pendingOutside.filter((m) => m.src![1] <= row.start);
    pendingOutside = pendingOutside.filter((m) => m.src![1] > row.start);
    out.push(edit(at, row.start, before, scalar));
    const slot = listRows.get(row)!;
    const inRow = usable.filter((m) => m.charStart >= row.charStart && m.charStart < row.charEnd);
    const list = model.lists[slot];
    if (!list) {
      if (!report.unbound.includes(slot)) report.unbound.push(slot);
      out.push(edit(row.start, row.end, inRow, (m) => (m.name!.slot === slot && m.name!.column ? value(cellTag(slot, '?', m.name!.column), { text: null, label: `${slot}.${m.name!.column}` }, { slot, rowKey: null, column: m.name!.column }) : scalar(m))));
    } else if (list.rows.length === 0) {
      let first = true;
      out.push(
        edit(row.start, row.end, inRow, (m) => {
          if (m.name!.slot === slot && m.name!.column) {
            const t = first ? bookmarked(emptyListTag(slot), EMPTY_LIST_TEXT) : '';
            first = false;
            return t;
          }
          return scalar(m);
        }),
      );
      if (!report.filled.includes(slot)) report.filled.push(slot);
    } else {
      for (const r of list.rows) {
        budget.spend(row.end - row.start);
        out.push(
          edit(row.start, row.end, inRow, (m) => {
            if (m.name!.slot === slot && m.name!.column) {
              const cell = r.cells[m.name!.column] ?? { text: null, label: `${list.label} — ${m.name!.column}` };
              return value(cellTag(slot, r.key, m.name!.column), cell, { slot, rowKey: r.key, column: m.name!.column });
            }
            return scalar(m);
          }),
        );
      }
    }
    at = row.end;
  }
  out.push(edit(at, p.source.length, pendingOutside, scalar));
  return { source: out.join(''), report };
}

/* ------------------------------------------------------------------ Relecture, texte, métadonnées */

/** Valeurs balisées `pos:` (signets), dans l'ordre du texte. */
export function readRtfControls(p: RtfParse): ReadControl[] {
  const out: ReadControl[] = [];
  const open = new Map<string, number>();
  for (const b of p.bookmarks) {
    if (b.kind === 'start') {
      open.set(b.name, b.at);
      continue;
    }
    const from = open.get(b.name);
    if (from === undefined) continue;
    open.delete(b.name);
    const parsed = parseTag(b.name);
    if (!parsed) continue;
    const raw = p.text.slice(from, b.at);
    out.push({ tag: b.name, parsed, raw, text: MISSING_MARKER_RE.test(raw.trim()) ? null : raw });
  }
  return out;
}

/** Texte de chaque paragraphe d'une zone (tous par défaut). */
export function rtfParagraphTexts(p: RtfParse, area?: RtfArea): string[] {
  return p.paragraphs.filter((x) => !area || x.area === area).map((x) => p.text.slice(x.start, x.end));
}

/** Métadonnées identifiantes (« Auteur : … »), sans doublon. */
export function rtfIdentifying(p: RtfParse): string[] {
  return [...new Set(p.metadata.map((m) => `${m.label} : ${m.value}`))];
}

/** Source sans les groupes de métadonnées identifiantes ; rend aussi ce qui a été retiré. */
export function withoutRtfMetadata(p: RtfParse): { source: string; removed: string[] } {
  const spans = [...p.metadata].sort((a, b) => a.start - b.start);
  const parts: string[] = [];
  let at = 0;
  for (const m of spans) {
    if (m.start < at) continue;
    parts.push(p.source.slice(at, m.start));
    at = m.end;
  }
  parts.push(p.source.slice(at));
  return { source: parts.join(''), removed: rtfIdentifying(p) };
}
