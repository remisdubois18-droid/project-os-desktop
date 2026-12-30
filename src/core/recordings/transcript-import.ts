/**
 * Lecteur pur d'une transcription fournie par un tiers (mandat D-288, point 1 ; RD-1e) : `.vtt` (WebVTT), `.srt`, `.txt`
 * horodaté ou non. Aucune lecture de disque, aucune bibliothèque : le nom et les octets du fichier entrent, le format et
 * les passages `{ startMs, endMs, text, speaker }` sortent, ou un refus qui nomme la ligne fautive.
 *
 * Transcription Teams en Word (`.docx`, US-041, D-355) : lue par `transcript-docx.ts`, l'archive étant ouverte par
 * l'appelant (`readDocxBody`).
 *
 * Règles (choix prudents de la coordination, à confirmer) :
 * - codage UTF-8 seulement (marque BOM acceptée) ;
 * - locuteur retenu seulement quand le format le marque sans doute possible : la balise `<v Nom>` du WebVTT (une seule
 *   voix dans le passage). Ailleurs (« Nom: » dans le texte d'un export Zoom, `.srt`, `.txt`) : `speaker: null`, texte
 *   gardé tel quel, jamais un nom deviné ;
 * - passages rangés par début ; texte vide : passage ignoré ;
 * - un passage abîmé (horodatage absent ou illisible, fin avant début) est écarté, sa ligne est rendue (`skipped`) et dite à la personne (D-1409) ;
 *   dans un `.txt`, la ligne reste dans le texte du passage voisin (`untimed`). Plus de passages abîmés que de passages lus : refus ;
 * - bornes de la correction d'un texte (20 000 passages, 500 000 caractères) et 10 Mio par fichier.
 */
import { plural } from '../domain/text';
import type { TranscriptionSegment } from '../providers/catalog';
import { DocxTranscriptError, docxParagraphs, parseTeamsDocxParagraphs } from './transcript-docx';
import { TRANSCRIPT_IMPORT_MAX_BYTES, TRANSCRIPT_IMPORT_TYPES } from './transcript-import-types';

export { TRANSCRIPT_IMPORT_MAX_BYTES, TRANSCRIPT_IMPORT_TYPES };

export type TranscriptFormat = 'vtt' | 'srt' | 'txt' | 'docx';

/**
 * Lecture du corps d'une archive Word, fournie par l'appelant (le noyau n'ouvre pas d'archive) : texte XML du corps,
 * `null` s'il manque ; une exception si l'archive est illisible.
 */
export type DocxBodyReader = (bytes: Uint8Array) => string | null;

/** Bornes de la correction d'un texte transcrit (`recordings.correctTranscript`). */
export const TRANSCRIPT_IMPORT_MAX_SEGMENTS = 20_000;
export const TRANSCRIPT_IMPORT_MAX_CHARS = 500_000;
/** Borne d'un passage de la correction (`recordings.correctTranscript`) : un passage plus long est découpé aux espaces, mêmes instants. */
export const TRANSCRIPT_IMPORT_MAX_SEGMENT_CHARS = 20_000;

/** Découpe un passage trop long en morceaux d'au plus `TRANSCRIPT_IMPORT_MAX_SEGMENT_CHARS` caractères, coupés à un blanc si possible. */
function splitLong(seg: TranscriptionSegment): TranscriptionSegment[] {
  if (seg.text.length <= TRANSCRIPT_IMPORT_MAX_SEGMENT_CHARS) return [seg];
  const out: TranscriptionSegment[] = [];
  let rest = seg.text;
  while (rest.length > TRANSCRIPT_IMPORT_MAX_SEGMENT_CHARS) {
    let cut = rest.lastIndexOf(' ', TRANSCRIPT_IMPORT_MAX_SEGMENT_CHARS);
    const nl = rest.lastIndexOf('\n', TRANSCRIPT_IMPORT_MAX_SEGMENT_CHARS);
    cut = Math.max(cut, nl);
    if (cut <= 0) cut = TRANSCRIPT_IMPORT_MAX_SEGMENT_CHARS;
    out.push({ ...seg, text: rest.slice(0, cut).trim() });
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push({ ...seg, text: rest });
  return out.filter((x) => x.text);
}

export type TranscriptImportResult =
  | { ok: true; format: TranscriptFormat; mimeType: string; segments: TranscriptionSegment[]; text: string; skipped: number[]; untimed: number[] }
  | { ok: false; line: number | null; message: string };

class Refusal extends Error {
  constructor(
    readonly line: number | null,
    message: string,
  ) {
    super(line === null ? message : `Ligne ${line} : ${message}`);
  }
}

const extOf = (name: string): string => {
  const base = name.split(/[\\/]/).pop() ?? '';
  const i = base.lastIndexOf('.');
  return i > 0 ? base.slice(i).toLowerCase() : '';
};

/** Horodatage `hh:mm:ss.mmm` ou `mm:ss.mmm` (séparateur des millièmes `sep`) ; `null` s'il est illisible. */
function timestamp(s: string, seps: string): number | null {
  const m = new RegExp(`^(?:(\\d{1,3}):)?(\\d{2}):(\\d{2})[${seps}](\\d{3})$`).exec(s.trim());
  if (!m) return null;
  const [h, mi, se, ms] = [Number(m[1] ?? 0), Number(m[2]), Number(m[3]), Number(m[4])];
  if (mi > 59 || se > 59) return null;
  return ((h * 60 + mi) * 60 + se) * 1000 + ms;
}

/** Ligne d'horodatage « début --> fin [réglages] » ; `null` si la ligne n'en est pas une. */
function timing(line: string, seps: string, n: number): { startMs: number; endMs: number } | null {
  if (!line.includes('-->')) return null;
  const m = /^\s*(\S+)\s+-->\s+(\S+)(?:\s.*)?$/.exec(line);
  const startMs = m ? timestamp(m[1]!, seps) : null;
  const endMs = m ? timestamp(m[2]!, seps) : null;
  if (startMs === null || endMs === null) throw new Refusal(n, `horodatage illisible (« ${line.trim().slice(0, 80)} »).`);
  if (endMs < startMs) throw new Refusal(n, 'fin avant le début du passage.');
  return { startMs, endMs };
}

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&nbsp;': ' ', '&lrm;': '', '&rlm;': '', '&quot;': '"', '&#39;': "'" };

const TAG = /<[^>]*>?/g;

/** Nom porté par une balise `<v Nom>` ou `<v.classe Nom>`, même précédée d'un « < » isolé ; vide sinon. */
function voiceOf(tag: string): string {
  const at = tag.search(/<v[.\s]/);
  if (at < 0 || !tag.endsWith('>')) return '';
  const inside = tag.slice(at + 2, -1);
  const blank = inside.search(/\s/);
  return blank < 0 ? '' : inside.slice(blank).trim();
}

/** Texte sans ses balises, chacune du « < » au premier « > » qui suit ; un « < » jamais refermé reste, avec la suite. Le résultat est du texte, jamais du HTML. */
function withoutTags(raw: string): string {
  let out = '';
  let from = 0;
  for (let at = raw.indexOf('<'); at >= 0; at = raw.indexOf('<', from)) {
    const end = raw.indexOf('>', at);
    if (end < 0) break;
    out += raw.slice(from, at);
    from = end + 1;
  }
  return out + raw.slice(from);
}

/** Texte d'un passage WebVTT : balises retirées ; locuteur si toutes les balises `<v>` nomment la même personne. */
function vttCue(raw: string): { text: string; speaker: string | null } {
  // Balises relevées en un seul passage ; un « < » jamais refermé est pris jusqu'au bout, une seule fois, et reste tel quel (D-650).
  const tags = raw.match(TAG) ?? [];
  const voices = tags.map(voiceOf).filter(Boolean);
  const speaker = voices.length > 0 && voices.every((v) => v === voices[0]) ? voices[0]! : null;
  const text = withoutTags(raw)
    .replace(/&(?:amp|lt|gt|nbsp|lrm|rlm|quot|#39);/g, (e) => ENTITIES[e] ?? e)
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
  return { text, speaker };
}

/** Blocs séparés par une ligne vide, avec le numéro (1 à n) de leur première ligne. */
function blocks(lines: string[]): { start: number; lines: string[] }[] {
  const out: { start: number; lines: string[] }[] = [];
  let cur: { start: number; lines: string[] } | null = null;
  lines.forEach((l, i) => {
    if (l.trim() === '') {
      cur = null;
      return;
    }
    if (!cur) {
      cur = { start: i + 1, lines: [] };
      out.push(cur);
    }
    cur.lines.push(l);
  });
  return out;
}

/** Passages lus, et lignes de ceux qui ne se lisent pas. */
interface Read {
  segments: TranscriptionSegment[];
  bad: Refusal[];
}

/** Lit chaque bloc ; un bloc abîmé est écarté et sa ligne notée, sans perdre les autres. */
function eachBlock(list: { start: number; lines: string[] }[], read: (b: { start: number; lines: string[] }) => TranscriptionSegment | null): Read {
  const out: Read = { segments: [], bad: [] };
  for (const b of list) {
    try {
      const seg = read(b);
      if (seg) out.segments.push(seg);
    } catch (e) {
      if (!(e instanceof Refusal)) throw e;
      out.bad.push(e);
    }
  }
  return out;
}

function parseVtt(lines: string[]): Read {
  if (!/^WEBVTT(?:[ \t].*)?$/.test(lines[0] ?? '')) throw new Refusal(1, 'en-tête « WEBVTT » absent : ce fichier n’est pas un WebVTT.');
  // Le premier bloc est l'en-tête ; un passage collé à l'en-tête (sans ligne vide) commence à sa ligne « --> » : il est coupé là.
  const all = blocks(lines);
  const head = all[0]!;
  const glued = head.lines.findIndex((l) => l.includes('-->'));
  const cues = glued > 0 ? [{ start: head.start + glued, lines: head.lines.slice(glued) }, ...all.slice(1)] : all.slice(1);
  return eachBlock(cues, (b) => {
    const first = b.lines[0]!;
    if (/^(NOTE|STYLE|REGION)(?:[ \t]|$)/.test(first)) return null;
    const timedAt = first.includes('-->') ? 0 : b.lines[1]?.includes('-->') ? 1 : -1;
    if (timedAt < 0) throw new Refusal(b.start, 'passage sans horodatage « début --> fin ».');
    const t = timing(b.lines[timedAt]!, '.', b.start + timedAt)!;
    const { text, speaker } = vttCue(b.lines.slice(timedAt + 1).join('\n'));
    return text ? { ...t, text, speaker } : null;
  });
}

function parseSrt(lines: string[]): Read {
  return eachBlock(blocks(lines), (b) => {
    const timedAt = b.lines[0]!.includes('-->') ? 0 : /^\s*\d+\s*$/.test(b.lines[0]!) ? 1 : -1;
    if (timedAt < 0 || !b.lines[timedAt]) throw new Refusal(b.start, 'passage sans horodatage « début --> fin ».');
    const t = timing(b.lines[timedAt]!, ',.', b.start + timedAt);
    if (!t) throw new Refusal(b.start + timedAt, `horodatage illisible (« ${b.lines[timedAt]!.trim().slice(0, 80)} »).`);
    const text = b.lines
      .slice(timedAt + 1)
      .map((l) => l.trim())
      .filter(Boolean)
      .join('\n');
    return text ? { ...t, text, speaker: null } : null;
  });
}

const TXT_STAMP = /^\s*(\[)?(\d{1,2}):(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?(\])?(?=\s|$)\s*(.*)$/;

function parseTxt(lines: string[]): Read {
  const bad: Refusal[] = [];
  const opened: { line: number; startMs: number; text: string[] }[] = [];
  const before: string[] = [];
  lines.forEach((l, i) => {
    const m = TXT_STAMP.exec(l);
    const stamped = m && !!m[1] === !!m[6];
    const readable = stamped && Number(m[3]) <= 59 && Number(m[4]) <= 59 && m[3]!.length === 2 && m[4]!.length === 2;
    if (stamped && !readable) bad.push(new Refusal(i + 1, `horodatage illisible (« ${l.trim().slice(0, 80)} »).`));
    if (readable) {
      const [h, mi, se] = [Number(m[2]), Number(m[3]), Number(m[4])];
      const ms = m[5] ? Number(m[5].padEnd(3, '0')) : 0;
      opened.push({ line: i + 1, startMs: ((h * 60 + mi) * 60 + se) * 1000 + ms, text: m[7] ? [m[7]] : [] });
    } else if (opened.length) opened[opened.length - 1]!.text.push(l);
    else before.push(l);
  });
  const clean = (t: string[]) => t.map((x) => x.trimEnd()).join('\n').trim();
  // Plus d'heures illisibles que d'heures lues : même refus que pour les autres formats, avant de tout ranger dans un seul passage.
  if (bad.length > opened.length) throw bad[0]!;
  // Aucun horodatage : un seul passage « sans repère de temps ».
  if (!opened.length) {
    const text = clean(lines);
    return { segments: text ? [{ startMs: 0, endMs: 0, text, speaker: null }] : [], bad };
  }
  const out: TranscriptionSegment[] = [];
  const head = clean(before);
  if (head) out.push({ startMs: 0, endMs: 0, text: head, speaker: null });
  opened.forEach((o, i) => {
    const next = opened[i + 1];
    const endMs = next ? Math.max(o.startMs, next.startMs) : o.startMs;
    const text = clean(o.text);
    if (text) out.push({ startMs: o.startMs, endMs, text, speaker: null });
  });
  return { segments: out, bad };
}

/** Contrôles communs aux formats : texte présent, bornes, passages trop longs découpés, rangement par début. */
function finish(format: TranscriptFormat, mimeType: string, parsed: TranscriptionSegment[], bad: Refusal[] = [], untimed: number[] = []): TranscriptImportResult {
  // Plus de passages abîmés que de passages lus : ce fichier n'est sans doute pas ce qu'il dit être. La première ligne fautive est nommée.
  if (bad.length > parsed.length) throw bad[0]!;
  if (!parsed.length) throw new Refusal(null, 'Aucun passage de texte dans ce fichier : rien n’a été importé.');
  const chars0 = parsed.reduce((n, s) => n + s.text.length, 0);
  if (chars0 > TRANSCRIPT_IMPORT_MAX_CHARS) throw new Refusal(null, `Le texte dépasse 500 000 caractères : rien n’a été importé.`);
  // Passage trop long pour la correction : découpé (texte inchangé, mêmes instants) ; la correction reste possible.
  parsed.splice(0, parsed.length, ...parsed.flatMap(splitLong));
  if (parsed.length > TRANSCRIPT_IMPORT_MAX_SEGMENTS) throw new Refusal(null, `Le fichier compte plus de 20 000 passages : rien n’a été importé.`);
  const chars = parsed.reduce((n, s) => n + s.text.length, 0);
  if (chars > TRANSCRIPT_IMPORT_MAX_CHARS) throw new Refusal(null, `Le texte dépasse 500 000 caractères : rien n’a été importé.`);
  // Passages rangés par début (tri stable : l'ordre du fichier départage).
  const segments = parsed.map((s, i) => ({ s, i })).sort((a, b) => a.s.startMs - b.s.startMs || a.i - b.i).map((x) => x.s);
  const text = segments.map((s) => s.text.trim()).filter(Boolean).join(' ');
  return { ok: true, format, mimeType, segments, text, skipped: bad.flatMap((b) => b.line ?? []), untimed };
}

const linesText = (at: number[]): string => {
  const shown = at.slice(0, 10).join(', ');
  return `${at.length > 1 ? 'lignes' : 'ligne'} ${shown}${at.length > 10 ? '…' : ''}`;
};

/** Ce qui n'a pas pu être lu dans un fichier importé, en clair ; `null` si tout l'a été. */
export function importRemark(r: { skipped: number[]; untimed: number[] }): string | null {
  const out: string[] = [];
  if (r.skipped.length) out.push(`${plural(r.skipped.length, 'passage abîmé, écarté', 'passages abîmés, écartés')} (${linesText(r.skipped)} du fichier)`);
  if (r.untimed.length) out.push(`${plural(r.untimed.length, 'heure illisible', 'heures illisibles')} : le texte est gardé avec le passage voisin (${linesText(r.untimed)} du fichier)`);
  return out.length ? `${out.join('. ')}.` : null;
}

/** Passages d'une transcription Teams en Word ; refus si l'archive ou son texte est illisible. */
function readDocx(bytes: Uint8Array, readPart: DocxBodyReader | undefined): TranscriptionSegment[] {
  if (!readPart) throw new Refusal(null, 'La lecture des fichiers Word n’est pas disponible ici : rien n’a été importé.');
  let xml: string | null;
  try {
    xml = readPart(bytes);
  } catch {
    throw new Refusal(null, 'Ce fichier n’est pas un document Word lisible (archive endommagée) : rien n’a été importé.');
  }
  if (xml === null) throw new Refusal(null, 'Ce fichier n’est pas un document Word (corps du document absent) : rien n’a été importé.');
  try {
    return parseTeamsDocxParagraphs(docxParagraphs(xml, TRANSCRIPT_IMPORT_MAX_CHARS));
  } catch (e) {
    if (e instanceof DocxTranscriptError) throw new Refusal(null, e.message);
    throw e;
  }
}

/** Lit un fichier de transcription : format et passages, ou refus (la ligne fautive est nommée quand elle est connue). */
export function parseTranscriptFile(name: string, bytes: Uint8Array, readDocxBody?: DocxBodyReader): TranscriptImportResult {
  try {
    const ext = extOf(name);
    const mimeType = TRANSCRIPT_IMPORT_TYPES[ext];
    if (!mimeType) throw new Refusal(null, `Format non accepté (${ext || 'sans extension'}) : ${Object.keys(TRANSCRIPT_IMPORT_TYPES).join(', ')}.`);
    if (bytes.byteLength > TRANSCRIPT_IMPORT_MAX_BYTES) throw new Refusal(null, `Le fichier dépasse ${TRANSCRIPT_IMPORT_MAX_BYTES / 1024 / 1024} Mio : rien n’a été importé.`);
    if (ext === '.docx') return finish('docx', mimeType, readDocx(bytes, readDocxBody));
    if (bytes.byteLength >= 2 && ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff))) {
      throw new Refusal(null, 'Le fichier n’est pas codé en UTF-8 (UTF-16 détecté) : enregistrez-le en UTF-8 puis recommencez.');
    }
    let content: string;
    try {
      content = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes);
    } catch {
      throw new Refusal(null, 'Le fichier n’est pas codé en UTF-8 : enregistrez-le en UTF-8 puis recommencez.');
    }
    if (content.charCodeAt(0) === 0xfeff) content = content.slice(1);
    // UTF-16 sans marque : il se lit en UTF-8 « valide » rempli de caractères nuls. Refus qui nomme la ligne.
    const nul = content.indexOf('\u0000');
    if (nul >= 0) {
      throw new Refusal(content.slice(0, nul).split(/\r\n?|\n/).length, 'caractère nul : le fichier n’est sans doute pas codé en UTF-8 (UTF-16 ?) ; enregistrez-le en UTF-8 puis recommencez.');
    }
    if (!content.trim()) throw new Refusal(null, 'Le fichier est vide : rien n’a été importé.');
    const lines = content.replace(/\r\n?/g, '\n').split('\n');
    const format: TranscriptFormat = ext === '.vtt' ? 'vtt' : ext === '.srt' ? 'srt' : 'txt';
    if (format === 'txt') {
      const { segments, bad } = parseTxt(lines);
      return finish(format, mimeType, segments, [], bad.flatMap((b) => b.line ?? []));
    }
    const { segments, bad } = format === 'vtt' ? parseVtt(lines) : parseSrt(lines);
    return finish(format, mimeType, segments, bad);
  } catch (e) {
    if (e instanceof Refusal) return { ok: false, line: e.line, message: e.message };
    throw e;
  }
}
