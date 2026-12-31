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

/** Pièce d'un message avec son contenu (D-930) : remise seulement à qui la demande, jamais gardée dans le résumé. */
export interface MailPiece extends MailAttachment {
  /** Contenu décodé ; `null` : le message ne porte pas ce contenu. */
  content: Uint8Array | null;
  /** Message Outlook joint à un message Outlook, qui n'est pas un fichier. */
  outlook: boolean;
  /** Image insérée dans le texte (logo de signature…), et non une pièce choisie par l'expéditeur. */
  inline: boolean;
}

/** Ce qu'une lecture remet en plus du résumé. */
export interface MailCollector {
  piece?(piece: MailPiece): void;
  /** Texte HTML d'origine, quand le texte rendu en vient. */
  html?(html: string): void;
  /** Seule pièce dont le contenu est voulu (son rang) : les autres ne sont pas décodées, leur taille est alors 0. */
  only?: number | undefined;
  /** Ces octets ne sont que le début du message : la dernière partie peut être coupée, y compris au milieu d'une balise. */
  partial?: boolean | undefined;
  /** Le texte rendu n'est pas tout le texte : il va jusqu'au bout d'une lecture partielle, ou une autre partie le continue. */
  cut?(): void;
}

/** `access-type` d'une pièce absente qui était un message Outlook (`composeEml`). */
export const OUTLOOK_ABSENT = 'x-outlook';

const invalid = (detail: string) => new PosError('VALIDATION', `Ce fichier n’est pas un message électronique (.eml) exploitable : ${detail}.`, { detail });

function binaryString(bytes: Uint8Array): string {
  // Par `apply` et `join` : cinq fois plus vite que la forme « ... » sur un courriel de 50 Mo.
  const out: string[] = [];
  for (let k = 0; k < bytes.length; k += 8192) out.push(String.fromCharCode.apply(null, bytes.subarray(k, k + 8192) as unknown as number[]));
  return out.join('');
}
function bytesOf(binary: string): Uint8Array {
  const out = new Uint8Array(binary.length);
  for (let k = 0; k < binary.length; k += 1) out[k] = binary.charCodeAt(k) & 0xff;
  return out;
}

/** Texte dont le jeu de caractères n'est pas dit : UTF-8 s'il en est, sinon celui de Windows en Europe. La fin peut être coupée au milieu d'un signe. */
export function decodeUnnamed(bytes: Uint8Array, otherwise = 'windows-1252'): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: true });
  } catch {
    return decodeNamed(bytes, otherwise);
  }
}

/** Texte dans le jeu nommé, ou celui de Windows en Europe quand ce poste ne connaît pas ce nom. */
export function decodeNamed(bytes: Uint8Array, label: string): string {
  for (const l of [label, 'windows-1252']) {
    try {
      return new TextDecoder(l).decode(bytes);
    } catch {
      /* page de code inconnue : repli */
    }
  }
  return binaryString(bytes);
}

function decodeCharset(bytes: Uint8Array, charset: string | undefined): string {
  const label = (charset ?? '').trim().toLowerCase().replace(/^"|"$/g, '');
  return label === '' || label === 'us-ascii' ? decodeUnnamed(bytes) : decodeNamed(bytes, label);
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

/** En-têtes tels que reçus, un signe par octet : une ligne accentuée écrite sans codage est lue en UTF-8, sinon en Windows-1252 (D-1269). */
export const headerText = (binary: string): string =>
  /[\x80-\xff]/.test(binary) ? binary.split('\n').map((l) => (/[\x80-\xff]/.test(l) ? decodeUnnamed(bytesOf(l)) : l)).join('\n') : binary;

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
  const head = headerText(m ? raw.slice(0, m.index) : raw);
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

/**
 * Morceaux d'un en-tête entre « ; », ceux d'un texte entre guillemets mis à part. Une seule traversée (SEC-N19) : un guillemet jamais refermé
 * coupe le morceau, et les suivants aussi.
 */
function headerParts(value: string): string[] {
  const out: string[] = [];
  let start = 0;
  let open = true;
  const cut = (at: number) => {
    if (at > start) out.push(value.slice(start, at));
    start = at + 1;
  };
  for (let k = 0; k < value.length; k += 1) {
    if (value[k] === ';') cut(k);
    else if (value[k] === '"') {
      let end = k + 1;
      while (open && end < value.length && value[end] !== '"') end += value[end] === '\\' ? 2 : 1;
      if (open && end < value.length) k = end;
      else {
        open = false;
        cut(k);
      }
    }
  }
  cut(value.length);
  return out;
}

/** Valeur principale et paramètres d'un en-tête (`type/sous-type; nom=valeur`), RFC 2231 compris (nom en plusieurs morceaux : `nom*0*=…; nom*1=…`). */
function params(value: string | undefined): { value: string; params: Record<string, string> } {
  if (!value) return { value: '', params: {} };
  const parts = headerParts(value);
  const out: Record<string, string> = {};
  const pieces = new Map<string, { charset: string; text: string[] }>();
  for (const p of parts.slice(1)) {
    const i = p.indexOf('=');
    if (i < 0) continue;
    let key = p.slice(0, i).trim().toLowerCase();
    let v = p.slice(i + 1).trim().replace(/^"|"$/g, '').replace(/\\(.)/g, '$1');
    const piece = /^([^*]+)\*(\d{1,3})(\*?)$/.exec(key);
    if (piece) {
      const of = pieces.get(piece[1]!) ?? { charset: 'utf-8', text: [] };
      pieces.set(piece[1]!, of);
      const first = piece[3] && Number(piece[2]) === 0 ? /^([^']*)'[^']*'(.*)$/.exec(v) : null;
      if (first) of.charset = first[1] || 'utf-8';
      of.text[Number(piece[2])] = piece[3] ? decodeURIComponentBytes(first ? first[2]! : v) : v;
      continue;
    }
    if (key.endsWith('*')) {
      key = key.slice(0, -1);
      const m = /^([^']*)'[^']*'(.*)$/.exec(v);
      if (m) v = decodeCharset(bytesOf(decodeURIComponentBytes(m[2]!)), m[1] || 'utf-8');
    }
    out[key] = decodeHeader(v);
  }
  for (const [key, { charset, text }] of pieces) out[key] = decodeHeader(decodeCharset(bytesOf(text.join('')), charset));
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
  let out = '';
  let at = 0;
  for (;;) {
    const open = html.indexOf('<', at);
    const close = open < 0 ? -1 : html.indexOf('>', open);
    if (close < 0) return out + html.slice(at);
    out += html.slice(at, open);
    at = close + 1;
  }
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

export const HIDDEN_TEXT_NOTE = '[Ce message contient du texte caché, montré ici.]';
/** Balise dont le contenu ne s'affiche pas dans le message de l'expéditeur, mais se lit ici (D-851). */
const HIDING_TAG = /display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0(?![.\d]|\s*\.)/i;
export const hidesContent = (tag: string): boolean => HIDING_TAG.test(tag) || /\shidden[\s/>=]/i.test(tag.replace(/"[^"]*"|'[^']*'/g, '""'));

/** Le message cache-t-il du texte que `htmlText` montre ? */
export function hidesText(html: string): boolean {
  const body = withoutBlocks(html, ['script', 'style', 'head']);
  return (body.slice(0, body.lastIndexOf('>') + 1).match(/<[^>]*>/g) ?? []).some(hidesContent);
}

const safeCodePoint = (n: number) => (n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : '');

/**
 * Parties d'un corps `multipart` : ce qui est entre deux lignes de séparation, octet pour octet (la fin de ligne qui précède une
 * séparation n'en fait pas partie, RFC 2046).
 */
function partsOf(body: string, boundary: string): string[] {
  const out: string[] = [];
  let start = -1;
  for (let at = 0; at <= body.length; ) {
    const end = body.indexOf('\n', at);
    const next = end < 0 ? body.length + 1 : end + 1;
    // Seule une ligne qui commence comme la séparation est copiée : un courriel de 50 Mo en compte plus de 600 000.
    const line = body.startsWith(boundary, at) ? body.slice(at, end < 0 ? body.length : end > at && body[end - 1] === '\r' ? end - 1 : end) : '';
    if (line === boundary || line === `${boundary}--`) {
      if (start >= 0) out.push(body.slice(start, Math.max(start, at - (body[at - 2] === '\r' ? 2 : 1))));
      start = next;
      if (line !== boundary) return out;
    }
    at = next;
  }
  // Message coupé avant sa dernière séparation : ce qui a été reçu.
  if (start >= 0 && start < body.length) out.push(body.slice(start));
  return out;
}

/** Début d'une page, sans la balise que la fin de la lecture a coupée : une image écrite dans la page se lirait comme du texte. */
function closed(html: string): string {
  const open = html.indexOf('<', html.lastIndexOf('>') + 1);
  return open < 0 ? html : html.slice(0, open);
}

/** Lit un message MIME (octets). `collect` reçoit au passage le contenu des pièces et le HTML d'origine. */
export function parseMail(bytes: Uint8Array, collect: MailCollector = {}): MailSummary {
  const raw = binaryString(bytes);
  const top = splitMessage(raw);
  if (!top.headers.get('from') && !top.headers.get('subject') && !top.headers.get('date') && !top.headers.get('content-type')) {
    throw invalid('aucun en-tête de message (De, Objet, Date, type de contenu)');
  }
  let plain: string | null = null;
  let html: string | null = null;
  /** Texte simple et HTML dont la suite manque. */
  const short = { plain: false, html: false };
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
      for (const part of partsOf(body, boundary)) {
        const sub = splitMessage(part);
        visit(sub.headers, sub.body, depth + 1);
      }
      return;
    }
    const attached = disposition.value === 'attachment' || (!!name && !type.value.startsWith('text/'));
    const isText = !attached && ((type.value === 'text/plain' && plain === null) || (type.value === 'text/html' && html === null));
    // Pièce dont le contenu n'est pas demandé : comptée, pas décodée.
    const skipped = !isText && collect.only !== undefined && collect.only !== attachments.length;
    const decoded = () => (encoding === 'base64' ? base64(body) : encoding === 'quoted-printable' ? quotedPrintable(body) : bytesOf(body));
    // Contenu laissé ailleurs par l'expéditeur (RFC 2046) : le corps ne dit que comment l'obtenir.
    const absent = type.value === 'message/external-body';
    const data = skipped || absent ? new Uint8Array() : decoded();
    /** Texte d'une partie, fins de ligne `\n`. */
    const written = (from = data) => decodeCharset(from, type.params['charset']).replace(/\r\n/g, '\n');
    if (isText) {
      const toEnd = collect.partial === true && raw.endsWith(body);
      if (type.value === 'text/plain') [plain, short.plain] = [written(), toEnd];
      else [html, short.html] = [toEnd ? closed(written()) : written(), toEnd];
    } else {
      // Texte écrit après une pièce : il reste une pièce, mais le texte rendu n'est pas complet.
      if (collect.cut && !attached && !name && type.value === 'text/plain') short.plain ||= written(decoded()).trim() !== '';
      else if (collect.cut && !attached && !name && type.value === 'text/html') short.html ||= htmlText(written(decoded())) !== '';
      const piece = { name: name ?? (type.value === 'message/rfc822' ? 'message joint' : 'sans nom'), type: type.value || 'application/octet-stream', bytes: data.length };
      attachments.push(piece);
      collect.piece?.({ ...piece, content: absent ? null : data, outlook: absent && type.params['access-type'] === OUTLOOK_ABSENT, inline: disposition.value !== 'attachment' && type.value.startsWith('image/') && (disposition.value === 'inline' || headers.get('content-id') !== undefined) });
    }
  };
  visit(top.headers, top.body, 0);
  const h = (n: string) => decodeHeader(top.headers.get(n) ?? '');
  // Partie texte absente, ou laissée vide par l'expéditeur : le HTML porte le message.
  const fromHtml = html !== null && !(plain as string | null)?.trim();
  const text = fromHtml ? htmlText(html!) : (plain ?? '');
  if (fromHtml) collect.html?.(html!);
  if (fromHtml ? short.html : short.plain) collect.cut?.();
  return { from: h('from'), to: h('to'), cc: h('cc'), date: h('date'), subject: h('subject'), text: text.replace(/\r\n?/g, '\n'), fromHtml, attachments };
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
