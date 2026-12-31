/**
 * Lecture d'un message Outlook `.msg` (MS-OXMSG, fichier composé OLE lu par `cfb.ts`) pour l'import « comme pièce »
 * (mission 4 de L, FMT-6) : mêmes informations que pour un `.eml` (`MailSummary` de `mail.ts`) : expéditeur,
 * destinataires, date d'envoi, objet, texte (corps texte, sinon corps HTML réduit à son texte), pièces jointes (nom,
 * type, taille), jamais ouvertes. Un message joint à un autre n'est pas un fichier : il est rendu en courriel ordinaire (`.eml`,
 * D-1398). Logique pure, lecture seule.
 */
import { PosError } from '../contracts/errors';
import { openCfb, type CfbEntry } from './cfb';
import { composeEml, type EmlPiece } from './eml';
import { decodeNamed, decodeUnnamed, htmlText, MAX_MAIL_DEPTH, type MailAttachment, type MailCollector, type MailSummary } from './mail';

const PROPERTIES = '__properties_version1.0';
const substg = /^__substg1\.0_([0-9A-F]{4})([0-9A-F]{4})$/i;

function utf16(bytes: Uint8Array): string {
  let s = '';
  for (let k = 0; k + 1 < bytes.length; k += 2) s += String.fromCharCode(bytes[k]! | (bytes[k + 1]! << 8));
  return s.replace(/\u0000+$/, '');
}

/** Pages de codes qui ne se nomment ni « windows-<n> » ni « iso-8859-<n> ». */
const PAGES: Readonly<Record<number, string>> = { 932: 'shift_jis', 936: 'gbk', 949: 'euc-kr', 950: 'big5', 20866: 'koi8-r', 21866: 'koi8-u', 50220: 'iso-2022-jp', 51932: 'euc-jp', 54936: 'gb18030' };

function pageLabel(page: number | undefined): string | null {
  if (page === undefined) return null;
  if (page === 874 || (page >= 1250 && page <= 1258)) return `windows-${page}`;
  if (page >= 28592 && page <= 28605 && page !== 28602) return `iso-8859-${page - 28590}`;
  return PAGES[page] ?? null;
}

/** Langue principale d'un message (dix bits bas de son numéro) écrite en page 1252 : catalan, danois, allemand, espagnol, finnois, français, italien, néerlandais, norvégien, portugais, suédois. */
const WESTERN: ReadonlySet<number> = new Set([0x03, 0x06, 0x07, 0x0a, 0x0b, 0x0c, 0x10, 0x13, 0x14, 0x16, 0x1d]);

/** Texte sur huit bits : en UTF-8 s'il en est, sinon dans la page de codes du message (D-1269). Le japonais sur sept bits se lit d'office. */
function eightBits(bytes: Uint8Array, charset: string): string {
  const s = charset === 'iso-2022-jp' ? decodeNamed(bytes, charset) : decodeUnnamed(bytes, charset);
  return s.replace(/\u0000+$/, '');
}

/** Jeu de caractères écrit dans la page elle-même, cherché dans son début. */
function htmlCharset(bytes: Uint8Array): string | null {
  const label = /<meta[^>]{0,200}charset\s*=\s*["']?([\w-]{1,40})/i.exec(String.fromCharCode(...bytes.subarray(0, 4_096)))?.[1];
  if (!label) return null;
  try {
    return new TextDecoder(label).encoding;
  } catch {
    return null;
  }
}

/** Début des propriétés de taille fixe : après 32 octets dans un message, 24 dans un message joint à un autre, 8 pour un destinataire. */
const FIXED_FROM = { message: 32, inside: 24, recipient: 8 } as const;

/** Flux des propriétés de taille fixe, vide s'il manque. */
function fixedBytes(storage: CfbEntry, read: Read): Uint8Array {
  const stream = storage.children.find((c) => c.name === PROPERTIES);
  return stream ? read(stream) : new Uint8Array();
}

/** Propriétés de taille fixe, en nombres de 32 bits : étiquette → valeur. */
function fixedProps(bytes: Uint8Array, from: number): Map<number, number> {
  const out = new Map<number, number>();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let o = from; o + 16 <= bytes.length; o += 16) out.set(view.getUint32(o, true), view.getUint32(o + 8, true));
  return out;
}

/** Propriétés en flux (`__substg1.0_IIIITTTT`) d'un stockage : identifiant → valeur. */
function streamProps(storage: CfbEntry): Map<number, { type: number; entry: CfbEntry }> {
  const out = new Map<number, { type: number; entry: CfbEntry }>();
  for (const c of storage.children) {
    const m = substg.exec(c.name);
    if (m) out.set(parseInt(m[1]!, 16), { type: parseInt(m[2]!, 16), entry: c });
  }
  return out;
}

type Read = (entry: CfbEntry) => Uint8Array;

function text(props: Map<number, { type: number; entry: CfbEntry }>, id: number, read: Read, charset: string): string {
  const p = props.get(id);
  if (!p || p.entry.type !== 'stream') return '';
  if (p.type === 0x001f) return utf16(read(p.entry));
  if (p.type === 0x001e || p.type === 0x0102) return eightBits(read(p.entry), charset);
  return '';
}

/** Corps HTML : dans le jeu que la page annonce, sinon dans celui que le message annonce à Internet. */
function htmlBody(props: Map<number, { type: number; entry: CfbEntry }>, read: Read, charset: string): string {
  const p = props.get(0x1013);
  if (p?.type !== 0x0102 || p.entry.type !== 'stream') return text(props, 0x1013, read, charset);
  const bytes = read(p.entry);
  return eightBits(bytes, htmlCharset(bytes) ?? charset);
}

/** Adresse lisible : un message interne d'Exchange porte le chemin de la personne dans l'annuaire (« /O=… »), qui ne dit rien (D-1269). */
const readableAddress = (address: string): string => (/^\/o=/i.test(address) ? '' : address);

/** Date d'envoi (PR_CLIENT_SUBMIT_TIME, sinon PR_MESSAGE_DELIVERY_TIME) lue dans le flux des propriétés fixes. */
function sentDate(data: Uint8Array, from: number): string {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  for (const wanted of [0x00390040, 0x0e060040]) {
    for (let o = from; o + 16 <= data.length; o += 16) {
      if (view.getUint32(o, true) !== wanted) continue;
      const ticks = view.getBigUint64(o + 8, true);
      const ms = Number(ticks / 10000n) - 11_644_473_600_000;
      if (!Number.isFinite(ms) || ms < 0) return '';
      return new Date(ms).toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC');
    }
  }
  return '';
}

/** Lit un message `.msg` (octets). `collect` : comme `parseMail`. */
export function parseMsg(bytes: Uint8Array, collect: MailCollector = {}): MailSummary {
  let root: CfbEntry;
  try {
    root = openCfb(bytes);
  } catch (e) {
    const detail = PosError.is(e) ? (e.details as { detail?: string } | undefined)?.detail ?? e.message : String(e);
    throw new PosError('VALIDATION', `Ce fichier n’est pas un message Outlook (.msg) exploitable : ${detail}.`, { detail });
  }
  // Deux flux d'un vrai message ne partagent aucun secteur : ensemble, ils ne dépassent pas le fichier. Au-delà, les pièces d'un fichier
  // piégé montrent toutes le même contenu, et les lire remplirait la mémoire.
  let total = 0;
  const read: Read = (entry) => {
    const data = entry.read();
    total += data.length;
    if (total > bytes.length) throw new PosError('VALIDATION', 'Ce fichier n’est pas un message Outlook (.msg) exploitable : contenu plus grand que le fichier.', { detail: 'contenu plus grand que le fichier' });
    return data;
  };
  return readMessage(root, read, collect, 0);
}

/** Destinataires avec leur adresse, d'un message joint : `to` ou `cc`. */
function recipients(root: CfbEntry, read: Read, page: string): { to: string; cc: string } {
  const out = { to: [] as string[], cc: [] as string[] };
  for (const c of root.children) {
    if (c.type !== 'storage' || !c.name.startsWith('__recip_version1.0_')) continue;
    const r = streamProps(c);
    const name = text(r, 0x3001, read, page);
    const address = readableAddress(text(r, 0x39fe, read, page)) || readableAddress(text(r, 0x3003, read, page));
    const kind = fixedProps(fixedBytes(c, read), FIXED_FROM.recipient).get(0x0c150003);
    if (kind === 1 || kind === 2) out[kind === 1 ? 'to' : 'cc'].push(name && address && name !== address ? `${name} <${address}>` : name || address);
  }
  return { to: out.to.join(', '), cc: out.cc.join(', ') };
}

/** Message joint à un autre, recomposé en courriel ordinaire ; `null` : trop imbriqué, ou illisible. */
function messageInside(entry: CfbEntry, read: Read, depth: number): { subject: string; content: Uint8Array } | null {
  if (depth > MAX_MAIL_DEPTH || !streamProps(entry).size) return null;
  const pieces: EmlPiece[] = [];
  let html: string | null = null;
  const m = readMessage(entry, read, { piece: (p) => void pieces.push(p), html: (h) => void (html = h) }, depth);
  return { subject: m.subject, content: composeEml({ ...m, html }, pieces, depth) };
}

function readMessage(root: CfbEntry, read: Read, collect: MailCollector, depth: number): MailSummary {
  const fixedFrom = depth ? FIXED_FROM.inside : FIXED_FROM.message;
  const props = streamProps(root);
  if (!props.size) throw new PosError('VALIDATION', 'Ce fichier n’est pas un message Outlook (.msg) exploitable : aucune propriété de message.', { detail: 'aucune propriété' });
  const fixedData = fixedBytes(root, read);
  const fixed = fixedProps(fixedData, fixedFrom);
  const internet = pageLabel(fixed.get(0x3fde0003));
  const western = WESTERN.has((fixed.get(0x3ff10003) ?? 0) & 0x3ff) ? 'windows-1252' : null;
  const page = pageLabel(fixed.get(0x3ffd0003)) ?? western ?? (internet === 'iso-2022-jp' ? 'shift_jis' : internet) ?? 'windows-1252';
  const said = (id: number): string => text(props, id, read, page);
  const senderName = said(0x0c1a);
  const senderAddress = readableAddress(said(0x5d01)) || readableAddress(said(0x0c1f));
  const from = senderName && senderAddress && senderName !== senderAddress ? `${senderName} <${senderAddress}>` : senderName || senderAddress;
  // Une partie texte faite d'espaces ne cache pas la partie HTML (D-1269).
  const written = said(0x1000);
  const plain = written.trim() ? written : '';
  const html = plain ? '' : htmlBody(props, read, internet ?? page);
  const attachments: MailAttachment[] = [];
  for (const c of root.children) {
    if (c.type !== 'storage' || !c.name.startsWith('__attach_version1.0_')) continue;
    const a = streamProps(c);
    const data = a.get(0x3701);
    const embedded = data?.type === 0x000d;
    const wanted = collect.only === undefined || collect.only === attachments.length;
    const inside = embedded && data.entry.type === 'storage' && collect.piece && wanted ? messageInside(data.entry, read, depth + 1) : null;
    const content = inside ? inside.content : !data || (embedded ? wanted : data.entry.type !== 'stream') ? null : wanted ? read(data.entry) : new Uint8Array();
    const named = text(a, 0x3707, read, page) || text(a, 0x3704, read, page);
    const piece = {
      name: embedded ? `${inside?.subject || named || text(a, 0x3001, read, page) || 'message joint'}.eml` : named || 'sans nom',
      type: embedded ? 'message/rfc822' : text(a, 0x370e, read, page) || 'application/octet-stream',
      bytes: content?.length ?? 0,
    };
    attachments.push(piece);
    // Une image citée par le texte porte un identifiant de contenu ; Outlook en pose parfois un sur une vraie pièce : l'écran la montre donc aussi.
    collect.piece?.({ ...piece, content, outlook: embedded, inline: a.has(0x3712) && (piece.type.startsWith('image/') || /\.(png|jpe?g|gif|bmp)$/i.test(piece.name)) });
  }
  if (!plain && html) collect.html?.(html);
  const known = depth ? recipients(root, read, page) : { to: '', cc: '' };
  return {
    from,
    to: known.to || said(0x0e04),
    cc: known.cc || said(0x0e03),
    date: sentDate(fixedData, fixedFrom),
    subject: said(0x0037),
    text: (plain || htmlText(html)).replace(/\r\n?/g, '\n'),
    fromHtml: !plain && !!html,
    attachments,
  };
}
