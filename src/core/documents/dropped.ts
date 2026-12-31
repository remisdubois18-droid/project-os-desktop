/**
 * Fichier glissé dans l'application (D-930, D-931) : ce qu'on en lit avant que la personne choisisse quoi en faire. Contenu reçu de
 * l'extérieur (D-377) : un programme n'entre pas, un nom est nettoyé, rien n'est ouvert ni exécuté. Fonctions pures.
 */
import { receivedFileName, RECEIVED_FILES_MAX } from '../connectors/mail/received';
import { PosError } from '../contracts/errors';
import { receivedTitle, stripInvisibleChars } from '../domain/text';
import { HIDDEN_TEXT_NOTE, hidesText, parseMail, type MailCollector, type MailPiece, type MailSummary } from './mail';
import { parseMsg } from './msg';
import { isProgramFile, PROGRAM_IMPORT_REFUSAL } from './program-files';

/** Fichier glissé au plus : la borne des pièces d'une réunion, la plus basse des trois endroits. */
export const DROPPED_FILE_MAX_BYTES = 100 * 1024 * 1024;
/** Fichiers glissés d'un coup au plus. */
export const DROPPED_FILES_MAX = 20;
/** Courriel dont les pièces sont lues ; au-delà, il se range entier. */
export const DROPPED_MAIL_MAX_BYTES = 50 * 1024 * 1024;
/** Texte du courriel repris dans la description d'une tâche ; le courriel entier peut être joint. */
export const DROPPED_TEXT_MAX = 20_000;

export const DROPPED_TOO_BIG = `Ce fichier dépasse ${DROPPED_FILE_MAX_BYTES / 1024 / 1024} Mo : ajoutez-le avec le bouton d’ajout de cette page.`;
export const DROPPED_EMPTY = 'Ce fichier est vide.';
const MAIL_TOO_BIG = `Ce courriel dépasse ${DROPPED_MAIL_MAX_BYTES / 1024 / 1024} Mo : son texte et ses pièces ne sont pas montrés ici. Il peut être ajouté tel quel.`;
const OUTLOOK_INSIDE = 'Message Outlook joint à ce courriel, qui ne se lit pas ici : ouvrez-le dans Outlook, puis glissez-le à son tour.';
const NO_CONTENT = 'Le courriel ne contient pas cette pièce, parfois remplacée par un lien : ouvrez-la dans votre messagerie.';
const UNKNOWN_TYPE = 'Type de fichier inconnu : cette pièce n’est pas reprise.';

export interface DroppedPiece {
  /** Rang de la pièce dans le message. */
  index: number;
  fileName: string;
  size: number;
  /** Image insérée dans le texte (logo de signature…). */
  inline: boolean;
  /** Raison qui empêche de la reprendre, ou `null`. */
  refusal: string | null;
}

export interface DroppedMail {
  subject: string;
  from: string;
  to: string;
  /** Date d'envoi (ISO), `null` si elle manque ou ne se lit pas. */
  sentAt: string | null;
  text: string;
  /** Le texte n'est pas complet : coupé à `DROPPED_TEXT_MAX`, ou suite non lue. */
  cut: boolean;
  pieces: DroppedPiece[];
  /** Pièces au-delà de `RECEIVED_FILES_MAX`, non montrées. */
  more: number;
}

export interface DroppedFile {
  /** Nom sûr, sous lequel le fichier entrera. */
  fileName: string;
  size: number;
  refusal: string | null;
  mail: DroppedMail | null;
  /** Courriel dont le contenu ne se lit pas : pourquoi. Il peut être rangé tel quel. */
  mailProblem: string | null;
}

const isMail = (fileName: string): 'eml' | 'msg' | null => (/\.eml$/i.test(fileName) ? 'eml' : /\.msg$/i.test(fileName) ? 'msg' : null);

const programRefusal = (...names: string[]): string | null => (names.some(isProgramFile) ? PROGRAM_IMPORT_REFUSAL : null);

interface ReadPiece extends DroppedPiece {
  content: Uint8Array | null;
}

function pieceOf(p: MailPiece, index: number): ReadPiece {
  const fileName = p.type === 'message/rfc822' ? receivedFileName(/\.eml$/i.test(p.name) ? p.name : '', `message-${index + 1}.eml`) : receivedFileName(p.name === 'sans nom' ? '' : p.name, p.type === 'text/plain' ? `texte-${index + 1}.txt` : `piece-${index + 1}`);
  const refusal =
    programRefusal(fileName, p.name) ??
    (p.content === null ? (p.outlook ? OUTLOOK_INSIDE : NO_CONTENT) : p.content.length === 0 ? DROPPED_EMPTY : !/\.[A-Za-z0-9]{1,10}$/.test(fileName) ? UNKNOWN_TYPE : null);
  return { index, fileName, size: p.bytes, inline: p.inline, refusal, content: p.content };
}

/** Nom d'un correspondant, sans les guillemets que le format met autour. */
const person = (raw: string): string => receivedTitle(raw).replace(/"([^"]*)"(?=\s*<)/g, '$1');

/** `only` : seule la pièce de ce rang est décodée (`droppedContent`). `received` : lu dans une boîte, ses pièces ne sont pas proposées. */
function readMail(kind: 'eml' | 'msg', bytes: Uint8Array, only?: number, received?: { partial: boolean }): { mail: DroppedMail; pieces: ReadPiece[] } {
  const all: MailPiece[] = [];
  let hidden = false;
  let short = false;
  const collect: MailCollector = { piece: (p) => void all.push(p), html: (h) => void (hidden = hidesText(h)), only, ...(received ? { partial: received.partial, cut: () => void (short = true) } : {}) };
  const m: MailSummary = kind === 'eml' ? parseMail(bytes, collect) : parseMsg(bytes, collect);
  const pieces = all.slice(0, RECEIVED_FILES_MAX).map(pieceOf);
  const read = stripInvisibleChars(m.text, { tab: true, lineBreaks: true }).trim();
  const time = Date.parse(m.date);
  const mail: DroppedMail = {
    subject: receivedTitle(m.subject),
    from: person(m.from),
    to: person(m.to),
    sentAt: Number.isFinite(time) ? new Date(time).toISOString() : null,
    text: `${hidden ? `${HIDDEN_TEXT_NOTE}\n` : ''}${stripInvisibleChars(read.slice(0, DROPPED_TEXT_MAX), { tab: true, lineBreaks: true })}`,
    cut: short || read.length > DROPPED_TEXT_MAX,
    pieces: pieces.map(({ content: _content, ...p }) => p),
    more: all.length - pieces.length,
  };
  return { mail, pieces };
}

const refusalOf = (name: string, fileName: string, size: number): string | null =>
  programRefusal(fileName, name) ?? (size === 0 ? DROPPED_EMPTY : size > DROPPED_FILE_MAX_BYTES ? DROPPED_TOO_BIG : null);

/**
 * Message lu dans une boîte (D-1398), sans décoder ses pièces ; `partial` : seul son début a été téléchargé. `null` : son texte n'y
 * est pas, ou ne se lit pas.
 */
export function readReceived(bytes: Uint8Array, partial: boolean): DroppedMail | null {
  try {
    const { mail } = readMail('eml', bytes, -1, { partial });
    return mail.text || !partial ? mail : null;
  } catch (e) {
    if (PosError.is(e)) return null;
    throw e;
  }
}

export const MAIL_TEXT_CUT = '[Texte coupé ici : le courriel entier est plus long.]';
/** À la place du texte demandé, quand il n'a pas pu être lu. */
export const MAIL_TEXT_MISSING = '[Le texte de ce courriel n’a pas pu être repris : ouvrez-le dans votre messagerie.]';
/** Texte du courriel pour une description, dont les marques de lien sont défaites : une adresse écrite par un inconnu reste lisible, jamais cachée sous un autre texte. */
export function mailDescription(mail: DroppedMail, sent: string | null): string {
  const head = [`Courriel de ${mail.from || 'expéditeur inconnu'}${sent ? `, envoyé le ${sent}` : ''}`, ...(mail.subject ? [`Objet : ${mail.subject}`] : [])];
  return [...head, '', mail.text, ...(mail.cut ? ['', MAIL_TEXT_CUT] : [])].join('\n').replace(/\](?=\()/g, '] ').trim();
}

/** Pièce qui est elle-même un courriel : elle peut être ouverte à la place de celui qui la porte (D-1398). */
export const isMailPiece = (p: Pick<DroppedPiece, 'fileName' | 'refusal'>): boolean => p.refusal === null && isMail(p.fileName) !== null;

/** Ce qu'est ce fichier, et ce que contient un courriel. Un courriel illisible reste un fichier. */
export function readDropped(name: string, bytes: Uint8Array): DroppedFile {
  const fileName = receivedFileName(name, 'fichier');
  const out: DroppedFile = { fileName, size: bytes.length, refusal: refusalOf(name, fileName, bytes.length), mail: null, mailProblem: null };
  const kind = out.refusal ? null : isMail(fileName);
  if (!kind) return out;
  if (bytes.length > DROPPED_MAIL_MAX_BYTES) return { ...out, mailProblem: MAIL_TOO_BIG };
  try {
    return { ...out, mail: readMail(kind, bytes).mail };
  } catch (e) {
    return { ...out, mailProblem: PosError.is(e) ? e.message : 'Ce courriel n’a pas pu être lu. Il peut être ajouté tel quel.' };
  }
}

/** Le contenu à faire entrer : le fichier glissé, ou une pièce de ce courriel. Refusé avec la même raison que `readDropped`. */
export function droppedContent(name: string, bytes: Uint8Array, piece?: number): { fileName: string; content: Uint8Array } {
  const fileName = receivedFileName(name, 'fichier');
  const refusal = refusalOf(name, fileName, bytes.length);
  if (refusal) throw new PosError('VALIDATION', refusal);
  if (piece === undefined) return { fileName, content: bytes };
  const kind = isMail(fileName);
  if (!kind) throw new PosError('VALIDATION', 'Ce fichier n’est pas un courriel : il n’a pas de pièce jointe.');
  if (bytes.length > DROPPED_MAIL_MAX_BYTES) throw new PosError('VALIDATION', MAIL_TOO_BIG);
  const found = readMail(kind, bytes, piece).pieces[piece];
  if (!found) throw new PosError('NOT_FOUND', 'Cette pièce n’est pas dans le courriel.');
  if (found.refusal || !found.content) throw new PosError('VALIDATION', found.refusal ?? UNKNOWN_TYPE);
  return { fileName: found.fileName, content: found.content };
}
