/**
 * Documents — fichier abîmé (D-880) : coupé en deux, vidé ou rempli de zéros par un enregistrement interrompu ou un dossier synchronisé.
 *
 * Trois réponses, jamais deux : « abîmé » n'est dit que sur une preuve lue dans le fichier. Un format que Project OS ne lit pas, un fichier
 * protégé par un mot de passe, une archive d'une forme non prise en charge ou un fichier tenu par un autre logiciel sont « inconnus », et
 * l'appelant fait alors comme avant.
 */
import { extname } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { openCfb } from '../../../core/documents/cfb';
import { DIAGRAM_FILE_EXTENSION, DIAGRAM_LIMITS } from '../../../core/diagrams';
import { openNoFollowSync, READ_NONBLOCK } from '../../util/bounded-file';
import { closeSync, fstatSync, readFileSync, readSync } from '../../util/fs';
import { ZipReader } from '../../util/zip';
import { PACKAGE_EXPANDED_MAX_BYTES, READ_TOOL_MAX_BYTES } from './package';

export type FileState = 'sound' | 'damaged' | 'unknown';

const OOXML = ['.docx', '.docm', '.dotx', '.dotm', '.xlsx', '.xlsm', '.xltx', '.xltm', '.xlsb', '.pptx', '.pptm', '.potx', '.ppsx', '.ppsm', '.vsdx', '.vsdm'];
const ODF = ['.odt', '.ott', '.ods', '.ots', '.odp', '.otp', '.odg'];
/** Partie sans laquelle le paquet ne s'ouvre pas. */
const MAIN_PART = new Map([...OOXML.map((e) => [e, '[Content_Types].xml'] as const), ...ODF.map((e) => [e, 'content.xml'] as const)]);
const COMPOUND = new Set(['.doc', '.dot', '.xls', '.xlt', '.ppt', '.pps', '.pot', '.msg', '.vsd', '.mpp']);
/** Textes simples : les vider est un choix possible de la personne. */
const PLAIN = new Set(['.txt', '.csv', '.tsv', '.md', '.log']);

const HEAD = 4096;
const TAIL = 2048;
const COMPOUND_MAGIC = 'd0cf11e0a1b11ae1';
/** Fin d'une archive au format ZIP64 : juste, mais non lue ici. */
const ZIP64_LOCATOR = Buffer.from([0x50, 0x4b, 0x06, 0x07]);

/** État d'un fichier, d'après ses octets. `name` : nom qui dit le format, quand `path` est une copie sous un nom temporaire. */
export function fileState(path: string, name = path): FileState {
  const ext = extname(name).toLowerCase();
  let ends: { size: number; head: Buffer; tail: Buffer };
  try {
    ends = endsOf(path);
  } catch {
    return 'unknown';
  }
  const { size, head, tail } = ends;
  if (PLAIN.has(ext)) return 'sound';
  // Un bloc-notes OneNote a son lecteur, qui refuse déjà ce qu'il ne lit pas.
  if (ext === '.one') return 'unknown';
  if (size === 0 || head.every((b) => b === 0)) return 'damaged';
  const compound = head.subarray(0, 8).toString('hex') === COMPOUND_MAGIC;
  const main = MAIN_PART.get(ext);
  if (main !== undefined) {
    // Un document Office protégé par un mot de passe est un fichier composé, sans rien d'abîmé.
    if (compound || tail.includes(ZIP64_LOCATOR)) return 'unknown';
    if (size < 4 || head.readUInt32BE(0) !== 0x504b0304) return 'damaged';
    return archiveState(path, main, size <= READ_TOOL_MAX_BYTES);
  }
  if (ext === '.pdf') return head.subarray(0, 1024).includes('%PDF-') && tail.includes('%%EOF') ? 'sound' : 'damaged';
  // Un texte enrichi se ferme par l'accolade qui répond à la première.
  if (ext === '.rtf') return head.subarray(0, 5).toString('latin1') !== '{\\rtf' ? 'unknown' : /\}[\s\0]*$/.test(tail.toString('latin1')) ? 'sound' : 'damaged';
  if (size > READ_TOOL_MAX_BYTES) return 'unknown';
  if (COMPOUND.has(ext) && compound) return readable(() => openCfb(readFileSync(path)));
  // Un schéma au-delà de sa borne n'est jamais analysé : son lecteur le refuse sur sa taille.
  if (ext === DIAGRAM_FILE_EXTENSION && size <= DIAGRAM_LIMITS.maxBytes) return readable(() => JSON.parse(readFileSync(path, 'utf8')));
  return 'unknown';
}

/** Début et fin du fichier, sans suivre de lien. */
function endsOf(path: string): { size: number; head: Buffer; tail: Buffer } {
  const fd = openNoFollowSync(path, READ_NONBLOCK);
  try {
    const { size } = fstatSync(fd);
    const read = (length: number, at: number) => {
      const buffer = Buffer.alloc(length);
      let done = 0;
      while (done < length) {
        const n = readSync(fd, buffer, done, length - done, at + done);
        if (n === 0) throw new Error('fichier raccourci pendant sa lecture');
        done += n;
      }
      return buffer;
    };
    const tail = Math.min(TAIL, size);
    return { size, head: read(Math.min(HEAD, size), 0), tail: read(tail, size - tail) };
  } finally {
    closeSync(fd);
  }
}

/** Archive : répertoire, partie principale, puis somme de contrôle de chaque partie quand le fichier est dans la capacité de lecture. */
function archiveState(path: string, main: string, whole: boolean): FileState {
  let zip: ZipReader | null = null;
  try {
    zip = ZipReader.open(path);
    // Mot de passe posé par LibreOffice sur le document entier : le contenu est une seule partie chiffrée.
    if (zip.find('encrypted-package') !== undefined) return 'unknown';
    if (zip.find(main) === undefined) return 'damaged';
    let left = PACKAGE_EXPANDED_MAX_BYTES;
    if (whole) {
      for (const entry of zip.entries) {
        left -= entry.size;
        if (left < 0) return 'unknown';
        zip.read(entry);
      }
    }
    return 'sound';
  } catch (e) {
    return PosError.is(e) && e.code === 'WORKSPACE_INVALID' && !/non prise? en charge/.test(JSON.stringify([e.message, e.details])) ? 'damaged' : 'unknown';
  } finally {
    zip?.close();
  }
}

/** Contenu lu d'un coup ; un refus du système (fichier tenu, partage coupé) ne dit rien du contenu. */
function readable(read: () => unknown): FileState {
  try {
    read();
    return 'sound';
  } catch (e) {
    return e instanceof SyntaxError || (PosError.is(e) && e.code === 'VALIDATION') ? 'damaged' : 'unknown';
  }
}
