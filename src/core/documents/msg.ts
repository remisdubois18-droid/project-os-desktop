/**
 * Lecture d'un message Outlook `.msg` (MS-OXMSG, fichier composé OLE lu par `cfb.ts`) pour l'import « comme pièce »
 * (mission 4 de L, FMT-6) : mêmes informations que pour un `.eml` (`MailSummary` de `mail.ts`) : expéditeur,
 * destinataires, date d'envoi, objet, texte (corps texte, sinon corps HTML réduit à son texte), pièces jointes (nom,
 * type, taille), jamais ouvertes. Logique pure, lecture seule.
 */
import { PosError } from '../contracts/errors';
import { openCfb, type CfbEntry } from './cfb';
import { htmlText, type MailAttachment, type MailSummary } from './mail';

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

function text(props: Map<number, { type: number; entry: CfbEntry }>, id: number): string {
  const p = props.get(id);
  if (!p || p.entry.type !== 'stream') return '';
  if (p.type === 0x001f) return utf16(p.entry.read());
  if (p.type === 0x001e) return ansi(p.entry.read());
  if (p.type === 0x0102) return ansi(p.entry.read());
  return '';
}

/** Date d'envoi (PR_CLIENT_SUBMIT_TIME, sinon PR_MESSAGE_DELIVERY_TIME) lue dans le flux des propriétés fixes. */
function sentDate(root: CfbEntry): string {
  const stream = root.children.find((c) => c.name === PROPERTIES);
  if (!stream) return '';
  const data = stream.read();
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

/** Lit un message `.msg` (octets). */
export function parseMsg(bytes: Uint8Array): MailSummary {
  let root: CfbEntry;
  try {
    root = openCfb(bytes);
  } catch (e) {
    const detail = PosError.is(e) ? (e.details as { detail?: string } | undefined)?.detail ?? e.message : String(e);
    throw new PosError('VALIDATION', `Ce fichier n’est pas un message Outlook (.msg) exploitable : ${detail}.`, { detail });
  }
  const props = streamProps(root);
  if (!props.size) throw new PosError('VALIDATION', 'Ce fichier n’est pas un message Outlook (.msg) exploitable : aucune propriété de message.', { detail: 'aucune propriété' });
  const senderName = text(props, 0x0c1a);
  const senderAddress = text(props, 0x5d01) || text(props, 0x0c1f);
  const from = senderName && senderAddress && senderName !== senderAddress ? `${senderName} <${senderAddress}>` : senderName || senderAddress;
  const plain = text(props, 0x1000);
  const html = plain ? '' : text(props, 0x1013);
  const attachments: MailAttachment[] = [];
  for (const c of root.children) {
    if (c.type !== 'storage' || !c.name.startsWith('__attach_version1.0_')) continue;
    const a = streamProps(c);
    const data = a.get(0x3701);
    const embedded = data?.type === 0x000d;
    attachments.push({
      name: text(a, 0x3707) || text(a, 0x3704) || (embedded ? 'message joint' : 'sans nom'),
      type: text(a, 0x370e) || (embedded ? 'application/vnd.ms-outlook' : 'application/octet-stream'),
      bytes: data && data.entry.type === 'stream' ? data.entry.read().length : 0,
    });
  }
  return {
    from,
    to: text(props, 0x0e04),
    cc: text(props, 0x0e03),
    date: sentDate(root),
    subject: text(props, 0x0037),
    text: (plain || htmlText(html)).replace(/\r\n?/g, '\n'),
    fromHtml: !plain && !!html,
    attachments,
  };
}
