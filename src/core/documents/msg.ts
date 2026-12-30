/**
 * Lecture d'un message Outlook `.msg` (MS-OXMSG, fichier composé OLE lu par `cfb.ts`) pour l'import « comme pièce »
 * (mission 4 de L, FMT-6) : mêmes informations que pour un `.eml` (`MailSummary` de `mail.ts`) : expéditeur,
 * destinataires, date d'envoi, objet, texte (corps texte, sinon corps HTML réduit à son texte), pièces jointes (nom,
 * type, taille), jamais ouvertes. Logique pure, lecture seule.
 */
import { PosError } from '../contracts/errors';
import { openCfb, type CfbEntry } from './cfb';
import { htmlText, type MailAttachment, type MailCollector, type MailSummary } from './mail';

const PROPERTIES = '__properties_version1.0';
const substg = /^__substg1\.0_([0-9A-F]{4})([0-9A-F]{4})$/i;

function utf16(bytes: Uint8Array): string {
  let s = '';
  for (let k = 0; k + 1 < bytes.length; k += 2) s += String.fromCharCode(bytes[k]! | (bytes[k + 1]! << 8));
  return s.replace(/\u0000+$/, '');
}

function ansi(bytes: Uint8Array): string {
  try {
    return new TextDecoder('windows-1252').decode(bytes).replace(/\u0000+$/, '');
  } catch {
    return String.fromCharCode(...bytes.subarray(0, 100_000));
  }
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

function text(props: Map<number, { type: number; entry: CfbEntry }>, id: number, read: Read): string {
  const p = props.get(id);
  if (!p || p.entry.type !== 'stream') return '';
  if (p.type === 0x001f) return utf16(read(p.entry));
  if (p.type === 0x001e || p.type === 0x0102) return ansi(read(p.entry));
  return '';
}

/** Date d'envoi (PR_CLIENT_SUBMIT_TIME, sinon PR_MESSAGE_DELIVERY_TIME) lue dans le flux des propriétés fixes. */
function sentDate(root: CfbEntry, read: Read): string {
  const stream = root.children.find((c) => c.name === PROPERTIES);
  if (!stream) return '';
  const data = read(stream);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  for (const wanted of [0x00390040, 0x0e060040]) {
    for (let o = 32; o + 16 <= data.length; o += 16) {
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
  const props = streamProps(root);
  if (!props.size) throw new PosError('VALIDATION', 'Ce fichier n’est pas un message Outlook (.msg) exploitable : aucune propriété de message.', { detail: 'aucune propriété' });
  const senderName = text(props, 0x0c1a, read);
  const senderAddress = text(props, 0x5d01, read) || text(props, 0x0c1f, read);
  const from = senderName && senderAddress && senderName !== senderAddress ? `${senderName} <${senderAddress}>` : senderName || senderAddress;
  const plain = text(props, 0x1000, read);
  const html = plain ? '' : text(props, 0x1013, read);
  const attachments: MailAttachment[] = [];
  for (const c of root.children) {
    if (c.type !== 'storage' || !c.name.startsWith('__attach_version1.0_')) continue;
    const a = streamProps(c);
    const data = a.get(0x3701);
    const embedded = data?.type === 0x000d;
    const content = !data || data.entry.type !== 'stream' ? null : collect.only !== undefined && collect.only !== attachments.length ? new Uint8Array() : read(data.entry);
    const piece = {
      name: text(a, 0x3707, read) || text(a, 0x3704, read) || (embedded ? 'message joint' : 'sans nom'),
      type: text(a, 0x370e, read) || (embedded ? 'application/vnd.ms-outlook' : 'application/octet-stream'),
      bytes: content?.length ?? 0,
    };
    attachments.push(piece);
    // Une image citée par le texte porte un identifiant de contenu ; Outlook en pose parfois un sur une vraie pièce : l'écran la montre donc aussi.
    collect.piece?.({ ...piece, content, outlook: embedded, inline: a.has(0x3712) && (piece.type.startsWith('image/') || /\.(png|jpe?g|gif|bmp)$/i.test(piece.name)) });
  }
  if (!plain && html) collect.html?.(html);
  return {
    from,
    to: text(props, 0x0e04, read),
    cc: text(props, 0x0e03, read),
    date: sentDate(root, read),
    subject: text(props, 0x0037, read),
    text: (plain || htmlText(html)).replace(/\r\n?/g, '\n'),
    fromHtml: !plain && !!html,
    attachments,
  };
}
