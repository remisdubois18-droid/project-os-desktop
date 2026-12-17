/**
 * Lecture d'un message électronique au format MIME (`.eml`, RFC 5322, 2045 à 2047, 2231) pour l'import « comme pièce »
 * (mission 4 de L, FMT-6) : en-têtes lisibles (expéditeur, destinataires, date, objet), texte du message (partie
 * `text/plain`, sinon `text/html` réduit à son texte) et liste des pièces jointes (nom, type, taille). Logique pure,
 * sans dépendance ; aucune pièce jointe n'est ouverte ni exécutée. Bornes : 16 niveaux de parties imbriquées, 1 000
 * parties au plus (refus expliqué au-delà).
 */
import { PosError } from '../contracts/errors';

export const MAX_MAIL_DEPTH = 16;
export const MAX_MAIL_PARTS = 1_000;

export interface MailAttachment {
  name: string;
  type: string;
  bytes: number;
}

export interface MailSummary {
  from: string;
  to: string;
  cc: string;
  date: string;
  subject: string;
  /** Texte du message (fins de ligne `\n`). */
  text: string;
  /** Vrai si le texte vient d'une partie HTML réduite à son texte. */
  fromHtml: boolean;
  attachments: MailAttachment[];
}

const invalid = (detail: string) => new PosError('VALIDATION', `Ce fichier n’est pas un message électronique (.eml) exploitable : ${detail}.`, { detail });

function binaryString(bytes: Uint8Array): string {
  let s = '';
  for (let k = 0; k < bytes.length; k += 8192) s += String.fromCharCode(...bytes.subarray(k, k + 8192));
  return s;
}
const bytesOf = (binary: string): Uint8Array => Uint8Array.from(binary, (c) => c.charCodeAt(0) & 0xff);

function decodeCharset(bytes: Uint8Array, charset: string | undefined): string {
  const label = (charset ?? 'utf-8').trim().toLowerCase().replace(/^"|"$/g, '');
  for (const l of [label, 'windows-1252']) {
    try {
      return new TextDecoder(l === 'us-ascii' ? 'windows-1252' : l).decode(bytes);
    } catch {
      /* page de code inconnue : repli */
    }
  }
  return binaryString(bytes);
}

function base64(binary: string): Uint8Array {
  const clean = binary.replace(/[^A-Za-z0-9+/]/g, '');
  const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
  try {
    return bytesOf(atob(padded.length % 4 === 0 ? padded : clean.slice(0, clean.length - (clean.length % 4))));
  } catch {
    return new Uint8Array();
  }
}

function quotedPrintable(binary: string): Uint8Array {
  const s = binary.replace(/=\r?\n/g, '').replace(/=([0-9A-Fa-f]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
  return bytesOf(s);
}

/** Mots encodés (RFC 2047) d'une valeur d'en-tête, espaces entre deux mots encodés retirés. */
export function decodeHeader(value: string): string {
  return value
    .replace(/(=\?[^?\s]+\?[BbQq]\?[^?\s]*\?=)\s+(?==\?[^?\s]+\?[BbQq]\?[^?\s]*\?=)/g, '$1')
    .replace(/=\?([^?\s]+)\?([BbQq])\?([^?\s]*)\?=/g, (_, charset: string, enc: string, text: string) => {
      const bytes = enc.toUpperCase() === 'B' ? base64(text) : quotedPrintable(text.replace(/_/g, ' '));
      return decodeCharset(bytes, charset.split('*')[0]);
    })
    .replace(/\s+/g, ' ')
    .trim();
}

interface Headers {
  get(name: string): string | undefined;
}

function splitMessage(raw: string): { headers: Headers; body: string } {
  const m = /\r?\n\r?\n/.exec(raw);
  const head = m ? raw.slice(0, m.index) : raw;
  const body = m ? raw.slice(m.index + m[0].length) : '';
  const map = new Map<string, string>();
  for (const line of head.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i <= 0) continue;
    const name = line.slice(0, i).trim().toLowerCase();
    if (!map.has(name)) map.set(name, line.slice(i + 1).trim());
  }
  return { headers: { get: (n) => map.get(n) }, body };
}

/** Valeur principale et paramètres d'un en-tête (`type/sous-type; nom=valeur`), RFC 2231 simple compris. */
function params(value: string | undefined): { value: string; params: Record<string, string> } {
  if (!value) return { value: '', params: {} };
  const parts = value.match(/(?:[^;"]|"(?:[^"\\]|\\.)*")+/g) ?? [];
  const out: Record<string, string> = {};
  for (const p of parts.slice(1)) {
    const i = p.indexOf('=');
    if (i < 0) continue;
    let key = p.slice(0, i).trim().toLowerCase();
    let v = p.slice(i + 1).trim().replace(/^"|"$/g, '').replace(/\\(.)/g, '$1');
    if (key.endsWith('*')) {
      key = key.slice(0, -1);
      const m = /^([^']*)'[^']*'(.*)$/.exec(v);
      if (m) v = decodeCharset(bytesOf(decodeURIComponentBytes(m[2]!)), m[1] || 'utf-8');
    }
    out[key] = decodeHeader(v);
  }
  return { value: (parts[0] ?? '').trim().toLowerCase(), params: out };
}

function decodeURIComponentBytes(s: string): string {
  return s.replace(/%([0-9A-Fa-f]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
}

/**
 * Texte d'une partie HTML : balises retirées, blocs en fins de ligne, entités usuelles décodées. Durée proportionnelle à
 * la taille (SEC-N19) : une balise jamais refermée (« < » sans « > », « <script » sans « </script> ») ou une longue suite
 * d'espaces ne fait plus relire la fin du texte depuis chaque signe.
 */
export function htmlText(html: string): string {
  return trimLineEnds(
    withoutTags(
      withoutBlocks(html, ['script', 'style', 'head'])
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|tr|li|h[1-6]|table)\s*>/gi, '\n'),
    )
      .replace(/&nbsp;/gi, ' ')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&#(\d{1,7});/g, (_, d: string) => safeCodePoint(Number(d)))
      .replace(/&#x([0-9a-f]{1,6});/gi, (_, h: string) => safeCodePoint(parseInt(h, 16)))
      .replace(/&amp;/gi, '&'),
  )
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Blocs retirés avec leur contenu, de l'ouverture (« <script », sans égard à la casse) à la première fermeture de même nom
 * (« </script > ») ; une ouverture sans fermeture reste. Une fois une fermeture absente, ce nom n'est plus cherché.
 */
function withoutBlocks(html: string, names: readonly string[]): string {
  const opening = new RegExp(`<(${names.join('|')})`, 'gi');
  const unclosed = new Set<string>();
  let out = '';
  let at = 0;
  for (let m = opening.exec(html); m; m = opening.exec(html)) {
    const name = m[1]!.toLowerCase();
    if (unclosed.has(name)) continue;
    const closing = new RegExp(`<\\/${name}\\s*>`, 'gi');
    closing.lastIndex = m.index + m[0].length;
    const end = closing.exec(html);
    if (!end) {
      unclosed.add(name);
      if (unclosed.size === names.length) break;
      continue;
    }
    out += html.slice(at, m.index);
    at = end.index + end[0].length;
    opening.lastIndex = at;
  }
  return out + html.slice(at);
}

/** Balises retirées (« <…> ») ; un « < » qui n'est suivi d'aucun « > » reste tel quel. */
function withoutTags(html: string): string {
  const last = html.lastIndexOf('>');
  return html.slice(0, last + 1).replace(/<[^>]*>/g, '') + html.slice(last + 1);
}

/** Espaces et tabulations retirés en fin de ligne (pas en fin de texte : `trim` s'en charge). */
function trimLineEnds(text: string): string {
  const lines = text.split('\n');
  for (let i = 0; i < lines.length - 1; i += 1) {
    const line = lines[i]!;
    let end = line.length;
    while (end > 0 && (line[end - 1] === ' ' || line[end - 1] === '\t')) end -= 1;
    if (end < line.length) lines[i] = line.slice(0, end);
  }
  return lines.join('\n');
}

const safeCodePoint = (n: number) => (n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : '');

/** Lit un message MIME (octets). */
export function parseMail(bytes: Uint8Array): MailSummary {
  const raw = binaryString(bytes);
  const top = splitMessage(raw);
  if (!top.headers.get('from') && !top.headers.get('subject') && !top.headers.get('date') && !top.headers.get('content-type')) {
    throw invalid('aucun en-tête de message (De, Objet, Date, type de contenu)');
  }
  let plain: string | null = null;
  let html: string | null = null;
  const attachments: MailAttachment[] = [];
  let parts = 0;

  const visit = (headers: Headers, body: string, depth: number) => {
    if (depth > MAX_MAIL_DEPTH) throw invalid(`parties imbriquées sur plus de ${MAX_MAIL_DEPTH} niveaux`);
    if (++parts > MAX_MAIL_PARTS) throw invalid(`plus de ${MAX_MAIL_PARTS} parties`);
    const type = params(headers.get('content-type') ?? 'text/plain; charset=us-ascii');
    const disposition = params(headers.get('content-disposition'));
    const encoding = (headers.get('content-transfer-encoding') ?? '').trim().toLowerCase();
    const name = disposition.params['filename'] ?? type.params['name'];
    if (type.value.startsWith('multipart/') && type.params['boundary']) {
      const boundary = `--${type.params['boundary']}`;
      const lines = body.split(/\r?\n/);
      let current: string[] | null = null;
      for (const line of lines) {
        if (line === boundary || line === `${boundary}--`) {
          if (current) {
            const sub = splitMessage(current.join('\n'));
            visit(sub.headers, sub.body, depth + 1);
          }
          if (line === `${boundary}--`) {
            current = null;
            break;
          }
          current = [];
        } else if (current) current.push(line);
      }
      if (current && current.length) {
        const sub = splitMessage(current.join('\n'));
        visit(sub.headers, sub.body, depth + 1);
      }
      return;
    }
    const data = encoding === 'base64' ? base64(body) : encoding === 'quoted-printable' ? quotedPrintable(body) : bytesOf(body);
    const attached = disposition.value === 'attachment' || (!!name && !type.value.startsWith('text/'));
    if (!attached && type.value === 'text/plain' && plain === null) plain = decodeCharset(data, type.params['charset']);
    else if (!attached && type.value === 'text/html' && html === null) html = decodeCharset(data, type.params['charset']);
    else attachments.push({ name: name ?? (type.value === 'message/rfc822' ? 'message joint' : 'sans nom'), type: type.value || 'application/octet-stream', bytes: data.length });
  };
  visit(top.headers, top.body, 0);
  const h = (n: string) => decodeHeader(top.headers.get(n) ?? '');
  const text = plain !== null ? (plain as string) : html !== null ? htmlText(html) : '';
  return { from: h('from'), to: h('to'), cc: h('cc'), date: h('date'), subject: h('subject'), text: text.replace(/\r\n?/g, '\n'), fromHtml: plain === null && html !== null, attachments };
}

/** Paragraphes d'aperçu d'un message : en-têtes, texte, pièces jointes. */
export function mailParagraphs(m: MailSummary): string[] {
  const out: string[] = [];
  if (m.from) out.push(`De : ${m.from}`);
  if (m.to) out.push(`À : ${m.to}`);
  if (m.cc) out.push(`Cc : ${m.cc}`);
  if (m.date) out.push(`Date : ${m.date}`);
  out.push(`Objet : ${m.subject || '(sans objet)'}`);
  out.push('', ...m.text.split('\n'));
  if (m.attachments.length) out.push('', `Pièces jointes (jamais ouvertes) : ${m.attachments.map((a) => `${a.name} (${a.type}, ${a.bytes} octets)`).join(' ; ')}`);
  return out;
}
