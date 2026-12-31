/**
 * Lectures IMAP ajoutées par D-588 : dossiers, pièces jointes d'un message, réponses d'invités. Toujours en lecture seule :
 * `EXAMINE` et `BODY.PEEK` ; rien n'est marqué lu, déplacé ni supprimé. Politique de liaison et bornes : `mail-wire.ts`.
 */
import type { ImapFlow, SearchObject } from 'imapflow';
import type { ReplyMail } from '../../../../core/connectors/mail/invited';
import { MAIL_NEWS_MAX } from '../../../../core/connectors/health-words';
import { receivedParts, RECEIVED_FILE_MAX_BYTES, tooBigReceived, type PartNode, type ReceivedPart } from '../../../../core/connectors/mail/received';
import { PosError } from '../../../../core/contracts/errors';
import { readReceived, type DroppedMail } from '../../../../core/documents/dropped';
import { checkReceived, decodeBytes, decodeTransfer, imapInputProblem, imapSession, MAIL_TIMEOUT_MS, receivedHeaders, type MailAuth, type MailServer } from '../mail-wire';

type Step = (what: string) => void;
const FOLDERS_MAX = 500;
/** Messages regardés au plus à la recherche de réponses, les plus récents d'abord. */
export const REPLIES_SCAN_MAX = 300;
const REPLY_MAX_BYTES = 64 * 1024;
const REPLIES_READ_MAX = 100;
const CHUNK = 512 * 1024;
/** Total reçu permis pour une pièce : base64 (4/3), fins de ligne et réponses du serveur. */
const PIECE_WIRE_MAX = Math.ceil(RECEIVED_FILE_MAX_BYTES * 1.4) + 1024 * 1024;
const PIECE_TIMEOUT_MS = 180_000;

const GONE = 'Message introuvable dans la boîte (retiré, ou boîte réinitialisée) : relisez la liste.';

export interface MailFolder {
  path: string;
  /** Faux : dossier qui ne contient que d'autres dossiers. */
  selectable: boolean;
}

export async function imapFolders(s: MailServer, auth: MailAuth): Promise<MailFolder[]> {
  imapInputProblem(s, auth, null);
  return imapSession(s, auth, async (c, step) => {
    step('Liste des dossiers');
    const list = await c.list();
    return list
      .slice(0, FOLDERS_MAX)
      // Un nom qui porterait un retour à la ligne ou un guillemet ne pourrait pas être gardé : non proposé.
      .filter((f) => f.path.length <= 200 && !/[\r\n\0"]/.test(f.path))
      .map((f) => ({ path: f.path, selectable: !f.flags.has('\\Noselect') }));
  });
}

async function openAt(c: ImapFlow, step: Step, mailbox: string, uidValidity: string): Promise<void> {
  step(`Ouverture de la boîte « ${mailbox} »`);
  const box = await c.mailboxOpen(mailbox, { readOnly: true });
  if (String(box.uidValidity ?? '0') !== uidValidity) throw new PosError('NOT_FOUND', GONE);
}

export interface MessageRef {
  mailbox: string;
  uidValidity: string;
  uid: number;
}

async function partsOf(c: ImapFlow, step: Step, ref: MessageRef): Promise<ReceivedPart[]> {
  await openAt(c, step, ref.mailbox, ref.uidValidity);
  step('Lecture de la structure du message');
  const m = await c.fetchOne(String(ref.uid), { uid: true, bodyStructure: true }, { uid: true });
  if (!m) throw new PosError('NOT_FOUND', GONE);
  return receivedParts(m.bodyStructure as PartNode | undefined);
}

/** Messages non lus arrivés après `after`, et le dernier numéro donné par la boîte. */
export interface MailNews {
  uidValidity: string;
  last: number;
  /** Du plus ancien au plus récent, `MAIL_NEWS_MAX` au plus. */
  uids: number[];
}

/**
 * Nouveaux messages d'une boîte surveillée (D-1399) : `EXAMINE` et `UID SEARCH` seulement, aucun message n'est lu. `known` dit d'après
 * l'identité de la boîte (`UIDVALIDITY`) le dernier numéro déjà vu ; `null` : rien à chercher, ce relevé sert de départ.
 */
export async function imapNews(s: MailServer, auth: MailAuth, mailbox: string, known: (uidValidity: string) => number | null): Promise<MailNews> {
  imapInputProblem(s, auth, mailbox);
  return imapSession(s, auth, async (c, step) => {
    step(`Ouverture de la boîte « ${mailbox} »`);
    const box = await c.mailboxOpen(mailbox, { readOnly: true });
    step('Recherche des nouveaux messages');
    const search = async (query: SearchObject) => ((await c.search(query, { uid: true })) || []).filter((n) => Number.isInteger(n) && n > 0).sort((a, b) => a - b);
    // Annoncé par tout serveur récent ; sinon, le plus grand numéro présent.
    const last = Number.isSafeInteger(box.uidNext) && box.uidNext > 0 ? box.uidNext - 1 : ((await search({ all: true })).at(-1) ?? 0);
    const uidValidity = String(box.uidValidity ?? '0');
    const after = known(uidValidity);
    if (after === null || after >= last) return { uidValidity, last, uids: [] };
    // `N:*` rend toujours le dernier message, même plus ancien que N.
    const uids = (await search({ uid: `${after + 1}:*`, seen: false, deleted: false })).filter((n) => n > after);
    return { uidValidity, last, uids: uids.slice(-MAIL_NEWS_MAX) };
  });
}

/** Pièces d'un message, d'après sa structure : aucun contenu n'est téléchargé. */
export async function imapParts(s: MailServer, auth: MailAuth, ref: MessageRef): Promise<ReceivedPart[]> {
  imapInputProblem(s, auth, ref.mailbox);
  return imapSession(s, auth, (c, step) => partsOf(c, step, ref));
}

/** Début du message téléchargé pour son texte (D-1398) : il y précède presque toujours les pièces. */
const TEXT_MAX_BYTES = 512 * 1024;

/** Texte d'un message, avec son expéditeur, sa date et son objet ; `null` : ce texte n'est pas dans le début lu, ou ne se lit pas. */
export async function imapText(s: MailServer, auth: MailAuth, ref: MessageRef): Promise<DroppedMail | null> {
  imapInputProblem(s, auth, ref.mailbox);
  return imapSession(s, auth, async (c, step) => {
    await openAt(c, step, ref.mailbox, ref.uidValidity);
    step('Lecture du texte du message');
    const m = await c.fetchOne(String(ref.uid), { uid: true, source: { start: 0, maxLength: TEXT_MAX_BYTES } }, { uid: true });
    if (!m) throw new PosError('NOT_FOUND', GONE);
    return m.source ? readReceived(m.source, m.source.length >= TEXT_MAX_BYTES) : null;
  });
}

/** Octets d'une pièce, lus par morceaux et bornés. La structure est relue : le nom et le type ne viennent jamais de l'écran. */
export async function imapPart(s: MailServer, auth: MailAuth, ref: MessageRef, part: string): Promise<{ part: ReceivedPart; content: Buffer }> {
  imapInputProblem(s, auth, ref.mailbox);
  return imapSession(
    s,
    auth,
    async (c, step) => {
      const found = (await partsOf(c, step, ref)).find((x) => x.part === part);
      if (!found) throw new PosError('NOT_FOUND', 'Cette pièce n’est plus dans le message : relisez la liste.');
      if (found.refusal) throw new PosError('VALIDATION', `${found.refusal} Rien n’a été ajouté.`);
      step('Téléchargement de la pièce');
      const chunks: Buffer[] = [];
      let start = 0;
      for (;;) {
        const m = await c.fetchOne(String(ref.uid), { uid: true, bodyParts: [{ key: part, start, maxLength: CHUNK }] }, { uid: true });
        const b = m ? m.bodyParts?.get(part.toLowerCase()) : undefined;
        if (!b) {
          if (start === 0) throw new PosError('CONFLICT', 'Le serveur n’a pas rendu cette pièce. Rien n’a été ajouté.');
          break;
        }
        chunks.push(b);
        start += b.length;
        checkReceived(c, PIECE_WIRE_MAX);
        if (b.length < CHUNK) break;
      }
      const content = decodeBytes(Buffer.concat(chunks), found.encoding);
      if (content.length > RECEIVED_FILE_MAX_BYTES) throw new PosError('VALIDATION', `${tooBigReceived} Rien n’a été ajouté.`);
      return { part: found, content };
    },
    PIECE_TIMEOUT_MS,
    PIECE_WIRE_MAX,
  );
}

const replyPart = (n: PartNode | undefined, depth = 0): PartNode | null => {
  if (!n || depth > 20) return null;
  if (n.type === 'text/calendar' && (n.parameters?.method ?? '').toUpperCase() === 'REPLY') return (n.size ?? 0) <= REPLY_MAX_BYTES ? n : null;
  for (const c of n.type === 'message/rfc822' ? [] : (n.childNodes ?? [])) {
    const f = replyPart(c, depth + 1);
    if (f) return f;
  }
  return null;
};

/** Courriels de réponse (`text/calendar; method=REPLY`) reçus depuis `since`, du plus ancien au plus récent. */
export async function imapReplies(s: MailServer, auth: MailAuth, mailbox: string, since: Date): Promise<{ mails: ReplyMail[]; scanned: number; truncated: boolean }> {
  imapInputProblem(s, auth, mailbox);
  return imapSession(
    s,
    auth,
    async (c, step) => {
      step(`Ouverture de la boîte « ${mailbox} »`);
      await c.mailboxOpen(mailbox, { readOnly: true });
      step('Recherche des réponses');
      const all = ((await c.search({ since }, { uid: true })) || []).filter((n) => Number.isInteger(n) && n > 0).sort((a, b) => a - b);
      const uids = all.slice(-REPLIES_SCAN_MAX);
      const found: { uid: number; from: string; node: PartNode }[] = [];
      if (uids.length) {
        step('Lecture des réponses');
        for await (const m of c.fetch(uids.join(','), { uid: true, bodyStructure: true, headers: ['from'] }, { uid: true })) {
          const node = replyPart(m.bodyStructure as PartNode | undefined);
          const from = receivedHeaders(m.headers).get('from') ?? '';
          if (node) found.push({ uid: m.uid, node, from: (/<([^<>\s]+)>\s*$/.exec(from)?.[1] ?? from).trim() });
        }
      }
      const kept = found.sort((a, b) => a.uid - b.uid).slice(-REPLIES_READ_MAX);
      const mails: ReplyMail[] = [];
      for (const f of kept) {
        const part = f.node.part ?? '1';
        const m = await c.fetchOne(String(f.uid), { uid: true, bodyParts: [{ key: part, start: 0, maxLength: REPLY_MAX_BYTES }] }, { uid: true });
        const body = m ? m.bodyParts?.get(part.toLowerCase()) : undefined;
        if (body) mails.push({ from: f.from, ics: decodeTransfer(body, f.node.encoding, f.node.parameters?.charset) });
      }
      return { mails, scanned: uids.length, truncated: all.length > uids.length || found.length > kept.length };
    },
    MAIL_TIMEOUT_MS * 2,
  );
}
