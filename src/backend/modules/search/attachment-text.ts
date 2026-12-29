/**
 * Texte des pièces jointes des cartes et des réunions pour la recherche plein texte (audit FUN-09, D-322, seconde tranche).
 *
 * Le texte d'une pièce jointe n'est gardé nulle part dans l'espace : il est lu **en mémoire** par la session, en tâche de fond, un
 * fichier à la fois, et retenu par empreinte (une même pièce jointe à deux cartes n'est lue qu'une fois). Tant qu'il n'est pas lu,
 * la pièce est trouvée par son nom seulement ; une fois lu, l'index relit les pièces de cette empreinte (`text-index.ts`).
 *
 * Lecture prudente : chemin **dérivé** de la ligne (jamais un chemin reçu tel quel), fichier ordinaire seulement (aucun lien suivi),
 * taille bornée, empreinte relue égale à celle de la ligne (un fichier remplacé n'est pas lu). Formats : PDF (processus séparé,
 * `util/pdf-text.ts`), formats lus par le module Documents (Word, Excel, PowerPoint, OpenDocument, RTF, courriels, Visio…), texte
 * brut (`.txt`, `.md`, `.csv`). Tout autre format, ou toute lecture qui échoue : nom seulement, jamais une erreur.
 */
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { UUID_PATTERN } from '../../../core/domain/ids';
import { readPdfText } from '../../util/pdf-text';
import { temporaryFolder } from '../../util/private-dir';
import { adapterFor } from '../documents/adapters';
import { readerFor } from '../documents/readers';
import { SHA256_HEX } from '../../../core/contracts/capture';
import type { KeptContents } from '../../workspace/kept-contents';
import { sha256 } from '../../util/hash';

/** Taille au-delà de laquelle une pièce jointe n'est pas lue (même capacité que les lecteurs de documents). */
export const ATTACHMENT_TEXT_MAX_BYTES = 50 * 1024 * 1024;
/** Texte gardé au plus par pièce (signes) : au-delà, seul le début est cherché. */
const TEXT_MAX = 1_000_000;
/** Texte gardé au plus pour toutes les pièces de la session (signes, ~400 Mio de chaînes au pire) : au-delà, le nom seul. */
const TOTAL_MAX = 200_000_000;
const PLAIN = new Set(['.txt', '.md', '.csv']);
const READ_NOFOLLOW = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);

/** Où lire les pièces : dossier de l'Espace de travail, et contenus gardés par l'application. */
export interface AttachmentSpace {
  directory: string;
  contents: KeptContents | null;
}

export interface AttachmentRef {
  kind: 'cardfile' | 'meetingfile';
  id: string;
  /** Carte ou réunion. */
  itemId: string;
  fileName: string;
  relativePath: string;
  sha256: string;
  /** Rangée dans le dossier de son projet (D-485). */
  inFolder?: boolean;
}

/** Chemin relatif attendu d'une pièce, ou `null` si la ligne n'a pas la forme de celles de l'application. */
export function derivedPath(ref: AttachmentRef): string | null {
  if (!UUID_PATTERN.test(ref.itemId) || !UUID_PATTERN.test(ref.id)) return null;
  if (ref.fileName === '' || /[\\/]|\.\./.test(ref.fileName)) return null;
  if (ref.kind === 'cardfile') {
    const expected = `files/cards/${ref.itemId}/${ref.id}-${ref.fileName}`;
    return ref.relativePath === expected ? expected : null;
  }
  // Même forme que celle qu'écrit le module des réunions (`files/meetings/<réunion>/<pièce>-<nom>`), comparée exactement.
  const expected = `files/meetings/${ref.itemId}/${ref.id}-${ref.fileName}`;
  return ref.relativePath === expected ? expected : null;
}

/**
 * Texte d'une pièce jointe de l'espace `directory` ; `null` si elle n'a pas pu être lue (absente, remplacée, hors forme : à
 * retenter plus tard), `''` si elle est lue mais sans texte (format inconnu, image). Les octets vérifiés (empreinte égale à la
 * ligne) sont copiés dans un dossier privé et c'est cette copie qui est lue : un fichier remplacé entre-temps n'est jamais lu.
 */
export async function readAttachmentText({ directory, contents }: AttachmentSpace, ref: AttachmentRef): Promise<string | null> {
  const own = derivedPath(ref);
  if (!own) return null;
  const bytes = readVerified({ directory, contents: ref.inFolder ? contents : null }, own, ref.sha256);
  if (bytes === null) return null;
  const ext = extname(ref.fileName).toLowerCase();
  if (PLAIN.has(ext)) return cut(bytes.toString('utf8'));
  if (ext !== '.pdf' && !readerFor(ref.fileName) && !hasAdapter(ref.fileName)) return '';
  const dir = temporaryFolder('project-os-recherche-');
  try {
    const copy = join(dir, `piece${ext}`);
    writeFileSync(copy, bytes, { mode: 0o600 });
    let text: string;
    if (ext === '.pdf') text = (await readPdfText(copy)).text;
    else {
      const reader = readerFor(copy);
      text = reader ? reader.paragraphs(copy).filter((t) => t.trim() !== '').join('\n') : adapterFor(copy).read(copy).text;
    }
    return cut(text);
  } catch {
    return '';
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      // copie encore tenue : le dossier temporaire du système la reprendra
    }
  }
}

/**
 * Octets d'un fichier de l'espace, égaux à son empreinte ; `null` s'il est absent, remplacé ou trop gros. Rangé dans le dossier de son projet
 * (D-485), son contenu d'origine est gardé par l'application (`contents`), sans dépendre d'un serveur.
 */
export function readVerified({ directory, contents }: AttachmentSpace, relative: string, sha: string): Buffer | null {
  try {
    const bytes = readKept(contents, sha) ?? readInWorkspace(directory, relative);
    return bytes !== null && sha256(bytes) === sha ? bytes : null;
  } catch {
    return null;
  }
}

function readKept(contents: KeptContents | null, sha: string): Buffer | null {
  const found = SHA256_HEX.test(sha) ? contents?.find(sha) : null;
  return found && found.size <= ATTACHMENT_TEXT_MAX_BYTES ? Buffer.concat([...contents!.blocks(sha)]) : null;
}

function readInWorkspace(directory: string, relative: string): Buffer | null {
  const path = join(directory, ...relative.split('/'));
  // Aucun lien suivi : ni le fichier, ni un dossier parent (le dossier réel doit rester sous celui de l'espace).
  const root = realpathSync.native(directory);
  const parent = realpathSync.native(dirname(path));
  if (parent !== join(root, ...dirname(relative).split('/'))) return null;
  // Ouvert d'abord, contrôlé ensuite : ce qui est lu est ce qui a été contrôlé. Sous Windows, où l'ouverture suit un lien, le chemin doit
  // encore mener au fichier ouvert.
  const fd = openSync(path, READ_NOFOLLOW);
  try {
    const opened = fstatSync(fd, { bigint: true });
    const named = lstatSync(path, { bigint: true });
    if (!opened.isFile() || named.isSymbolicLink() || named.ino !== opened.ino || named.dev !== opened.dev) return null;
    return opened.size <= ATTACHMENT_TEXT_MAX_BYTES ? readFileSync(fd) : null;
  } finally {
    closeSync(fd);
  }
}

const cut = (text: string): string => (text.length > TEXT_MAX ? text.slice(0, TEXT_MAX) : text);

function hasAdapter(fileName: string): boolean {
  try {
    adapterFor(fileName);
    return true;
  } catch {
    return false;
  }
}

/**
 * Textes lus des pièces jointes de la session, par empreinte, et file des lectures à faire (une à la fois, en tâche de fond).
 * `onRead` est appelé après chaque lecture (l'index relit alors les pièces de cette empreinte).
 */
export class AttachmentTexts {
  private readonly texts = new Map<string, string>();
  /** Lectures à faire, par empreinte ; plusieurs pièces de même empreinte : la première lisible donne le texte. */
  private readonly queue = new Map<string, AttachmentRef[]>();
  private running: Promise<void> | null = null;
  private total = 0;
  private readonly listeners = new Set<(sha256: string) => void>();

  /** `closed` : la session est fermée, plus rien n'est lu. */
  constructor(
    private readonly space: () => AttachmentSpace,
    private readonly closed: () => boolean = () => false,
  ) {}

  /** Appelé après chaque texte lu (l'index relit alors les pièces de cette empreinte). */
  onRead(listener: (sha256: string) => void): void {
    this.listeners.add(listener);
  }

  /** Texte lu de cette empreinte, ou `null` s'il ne l'est pas encore. */
  text(sha256: string): string | null {
    return this.texts.get(sha256) ?? null;
  }

  /** Demande la lecture d'une pièce (sans effet si son empreinte est lue ou déjà demandée). */
  request(ref: AttachmentRef): void {
    if (this.texts.has(ref.sha256) || this.closed()) return;
    const refs = this.queue.get(ref.sha256);
    if (refs) {
      if (!refs.some((r) => r.kind === ref.kind && r.id === ref.id)) refs.push(ref);
      return;
    }
    this.queue.set(ref.sha256, [ref]);
    this.running ??= this.drain();
  }

  /** Fin des lectures demandées jusqu'ici (essais, préparation). */
  async settled(): Promise<void> {
    while (this.running) await this.running;
  }

  /**
   * Une pièce à la fois, la main rendue entre deux (les lecteurs des formats Office sont synchrones : seul le PDF part dans un
   * autre processus). Une lecture qui échoue (fichier absent ou remplacé) n'est pas retenue : elle sera redemandée quand l'index
   * relira la pièce. Au-delà du budget de mémoire, plus aucun texte n'est gardé (nom seul).
   */
  private async drain(): Promise<void> {
    try {
      for (;;) {
        await new Promise<void>((resolve) => setImmediate(resolve));
        if (this.closed()) {
          this.queue.clear();
          return;
        }
        const next = this.queue.entries().next();
        if (next.done) return;
        const [sha, refs] = next.value;
        let text: string | null = null;
        for (const ref of refs) {
          try {
            text = await readAttachmentText(this.space(), ref);
          } catch {
            text = null;
          }
          if (text !== null) break;
        }
        this.queue.delete(sha);
        if (text === null) continue;
        if (this.total + text.length > TOTAL_MAX) text = '';
        this.total += text.length;
        this.texts.set(sha, text);
        for (const listener of this.listeners) {
          try {
            listener(sha);
          } catch {
            // l'index sera relu à la recherche suivante
          }
        }
      }
    } finally {
      this.running = null;
    }
  }
}
