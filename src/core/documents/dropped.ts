/**
 * Fichier glissé dans l'application (D-930, D-931) : ce qu'on en lit avant que la personne choisisse quoi en faire. Contenu reçu de
 * l'extérieur (D-377) : un programme n'entre pas, un nom est nettoyé, rien n'est ouvert ni exécuté. Fonctions pures.
 */
import { receivedFileName, RECEIVED_FILES_MAX } from '../connectors/mail/received';
import { PosError } from '../contracts/errors';
import { receivedTitle, stripInvisibleChars } from '../domain/text';
import { HIDDEN_TEXT_NOTE, hidesText, parseMail, type MailPiece, type MailSummary } from './mail';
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
const OUTLOOK_INSIDE = 'Message Outlook joint à ce courriel : ouvrez-le dans Outlook, puis glissez-le à son tour.';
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
  /** Le texte a été coupé à `DROPPED_TEXT_MAX`. */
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

/** `only` : seule la pièce de ce rang est décodée (`droppedContent`). */
function readMail(kind: 'eml' | 'msg', bytes: Uint8Array, only?: number): { mail: DroppedMail; pieces: ReadPiece[] } {
  const all: MailPiece[] = [];
  let hidden = false;
  const collect = { piece: (p: MailPiece) => void all.push(p), html: (h: string) => void (hidden = hidesText(h)), only };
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
    cut: read.length > DROPPED_TEXT_MAX,
    pieces: pieces.map(({ content: _content, ...p }) => p),
    more: all.length - pieces.length,
  };
  return { mail, pieces };
}

const refusalOf = (name: string, fileName: string, size: number): string | null =>
  programRefusal(fileName, name) ?? (size === 0 ? DROPPED_EMPTY : size > DROPPED_FILE_MAX_BYTES ? DROPPED_TOO_BIG : null);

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
