/**
 * Pièces jointes d'un message reçu (D-588) : liste tirée de la structure du message (rien n'est téléchargé), nom sûr, bornes et
 * refus. Un fichier reçu suit les règles de D-377 : un programme n'entre pas dans l'espace, le reste y entre marqué « venu
 * d'Internet ». Fonctions pures.
 */
import { trimEndOf } from '../../domain/linear-text';
import { isProgramFile, PROGRAM_IMPORT_REFUSAL } from '../../documents/program-files';

/** Pièce reprise au plus (octets décodés). */
export const RECEIVED_FILE_MAX_BYTES = 15 * 1024 * 1024;
/** Pièces montrées au plus pour un message. */
export const RECEIVED_FILES_MAX = 50;

/** Nœud de structure, tel que le client IMAP le rend. */
export interface PartNode {
  part?: string | undefined;
  type: string;
  parameters?: Record<string, string> | undefined;
  encoding?: string | undefined;
  size?: number | undefined;
  disposition?: string | undefined;
  dispositionParameters?: Record<string, string> | undefined;
  childNodes?: PartNode[] | undefined;
}

export interface ReceivedPart {
  part: string;
  fileName: string;
  contentType: string;
  encoding: string;
  /** Taille annoncée par le serveur, ramenée aux octets décodés (approchée). */
  size: number;
  /** Raison qui empêche de la reprendre, ou `null`. */
  refusal: string | null;
}

/** Nom de fichier sûr : dernier segment, sans caractère de contrôle ni marque de sens de lecture, ni nom réservé de Windows. */
export function receivedFileName(raw: string, fallback: string): string {
  const named = (raw.split(/[\\/]/).pop() ?? '')
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[<>:"|?*]/g, '_')
    .trim()
    .replace(/^\.+/, '');
  const base = trimEndOf(named, '. ');
  if (!base) return fallback;
  const safe = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(base) ? `_${base}` : base;
  if (safe.length <= 120) return safe;
  const dot = safe.lastIndexOf('.');
  const ext = dot > 0 && safe.length - dot <= 12 ? safe.slice(dot) : '';
  return `${safe.slice(0, 120 - ext.length)}${ext}`;
}

export const tooBigReceived = `Pièce trop grosse : ${RECEIVED_FILE_MAX_BYTES / 1024 / 1024} Mo au plus. Enregistrez-la depuis votre messagerie, puis importez-la.`;

/** Pièces d'un message ; les images insérées dans le texte (logos de signature) et l'invitation elle-même n'en sont pas. */
export function receivedParts(root: PartNode | undefined): ReceivedPart[] {
  const out: ReceivedPart[] = [];
  const visit = (n: PartNode, depth: number): void => {
    if (out.length >= RECEIVED_FILES_MAX || depth > 20) return;
    const embedded = n.type === 'message/rfc822';
    if (n.childNodes?.length && !embedded) {
      for (const c of n.childNodes) visit(c, depth + 1);
      return;
    }
    const attached = n.disposition?.toLowerCase() === 'attachment';
    const name = n.dispositionParameters?.filename || n.parameters?.name || '';
    if (!attached && (!name || (n.disposition?.toLowerCase() === 'inline' && n.type.startsWith('image/')) || n.type === 'text/calendar')) return;
    const number = out.length + 1;
    const fileName = receivedFileName(name, embedded ? `message-${number}.eml` : `piece-${number}`);
    const encoding = (n.encoding ?? '').toLowerCase();
    const size = encoding === 'base64' ? Math.floor(((n.size ?? 0) * 3) / 4 / 1.027) : (n.size ?? 0);
    const refusal = isProgramFile(fileName) || isProgramFile(name) ? PROGRAM_IMPORT_REFUSAL : !/\.[A-Za-z0-9]{1,10}$/.test(fileName) ? 'Type de fichier inconnu : cette pièce n’est pas reprise.' : size > RECEIVED_FILE_MAX_BYTES ? tooBigReceived : null;
    out.push({ part: n.part ?? '1', fileName, contentType: n.type, encoding, size, refusal });
  };
  if (root) visit(root, 0);
  return out;
}
