/**
 * Lit le texte d'un fichier que la personne donne à un assistant (D-1570). Les octets viennent de l'écran, comme un dépôt (D-930) : écrits
 * seuls dans un dossier privé le temps de la lecture, puis retirés. Le PDF passe par le lecteur isolé (SAP-06).
 */
import { extname, join } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { droppedContent, mailDescription, readDropped } from '../../../core/documents/dropped';
import * as T from '../../../core/documents/file-text';
import { decodeBytes } from '../../../core/imports/encoding';
import { removeWorkDirectory } from '../../util/files';
import { writeFileSync } from '../../util/fs';
import { PDF_TEXT_NOTES, readPdfText } from '../../util/pdf-text';
import { temporaryFolder } from '../../util/private-dir';
import { adapterFor } from '../documents/adapters';

const refuse = (message: string): never => {
  throw new PosError('VALIDATION', message);
};

/** En-tête des anciens fichiers Office ; un `.docx` qui le porte est protégé par un mot de passe. */
const isOle = (b: Uint8Array): boolean => b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;

function mailText(name: string, content: Uint8Array): { raw: string; notes: string[] } {
  const { mail, mailProblem } = readDropped(name, content);
  if (!mail) return refuse(mailProblem ?? T.FILE_TEXT_UNREADABLE);
  if (!mail.text) return refuse(T.FILE_TEXT_NONE);
  // La date d'envoi part avec le texte : « vendredi » se compte à partir d'elle.
  const raw = mailDescription({ ...mail, cut: false }, mail.sentAt ? formatDateFr(toIsoDate(new Date(mail.sentAt))) : null);
  return { raw, notes: [...(mail.cut ? [T.FILE_TEXT_MAIL_CUT] : []), ...(mail.pieces.some((p) => !p.inline) ? [T.FILE_TEXT_PIECES] : [])] };
}

async function pdfText(file: string): Promise<{ raw: string; notes: string[] }> {
  const { text, note } = await readPdfText(file);
  if (note === PDF_TEXT_NOTES.password) return refuse(T.FILE_TEXT_PASSWORD);
  if (note === PDF_TEXT_NOTES.noText) return refuse(T.FILE_TEXT_SCAN);
  if (!text) return refuse(T.FILE_TEXT_UNREADABLE);
  return { raw: T.joinWrappedLines(text), notes: note === PDF_TEXT_NOTES.cut ? [T.FILE_TEXT_CUT] : [] };
}

export async function readFileText(name: string, bytes: Uint8Array): Promise<T.FileText> {
  const { fileName, content } = droppedContent(name, bytes);
  const ext = extname(fileName).toLowerCase();
  if (ext === '.doc' || ext === '.dot') refuse(T.FILE_TEXT_OLD_WORD);
  if (!(T.FILE_TEXT_EXTENSIONS as readonly string[]).includes(ext)) refuse(T.FILE_TEXT_UNKNOWN);
  if (content.length > T.FILE_TEXT_MAX_BYTES) refuse(T.FILE_TEXT_TOO_BIG);
  if (ext !== '.msg' && isOle(content)) refuse(T.FILE_TEXT_PASSWORD);

  let read: { raw: string; notes: string[] };
  if (ext === '.eml' || ext === '.msg') read = mailText(fileName, content);
  else if (ext === '.txt' || ext === '.md') read = { raw: decodeBytes(content).text, notes: [] };
  else {
    const dir = temporaryFolder('pos-texte-');
    try {
      const file = join(dir, `texte${ext}`);
      writeFileSync(file, content, { flag: 'wx', mode: 0o600 });
      if (ext === '.pdf') read = await pdfText(file);
      else {
        const adapter = adapterFor(file);
        read = { raw: adapter.readingText?.(file) ?? adapter.read(file).text, notes: [] };
      }
    } catch (e) {
      if (PosError.is(e)) throw e;
      read = refuse(T.FILE_TEXT_UNREADABLE);
    } finally {
      await removeWorkDirectory(dir);
    }
  }
  const { text, cut } = T.tidyFileText(read.raw);
  if (!text) refuse(T.FILE_TEXT_NONE);
  return { fileName, text, notes: [...new Set([...(cut ? [T.FILE_TEXT_CUT] : []), ...read.notes])] };
}
