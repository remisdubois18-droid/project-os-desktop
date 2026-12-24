/** Relecture d'une copie posée dans un dossier : son en-tête seul, ou le fichier entier, déchiffré et recompté sans être gardé en mémoire. */
import { createHash } from 'node:crypto';
import { PosError } from '../../../core/contracts/errors';
import { PROJECT_COPY_LIMITS, PROJECT_SEALED_CHUNK_BYTES, PROJECT_SEALED_HEADER_MAX_BYTES, projectCopySignatureDomain, type ProjectSealedHeader } from '../../../core/contracts/project-copy';
import type { ProjectFileHeader } from '../../../core/contracts/project-file';
import { parseProjectFileHeader } from '../../../core/domain/project-file';
import { verifyHeaderSignature } from '../projectfile/signature';
import { copyError, TAG_BYTES } from './crypto';
import type { ProjectKeyring } from './key-file';
import { openSealed, readSealedHeader, sealedMaxBytes } from './sealed-file';
import { isWaiting, type AppDir } from './store';

const EOL = 0x0a;
/** De quoi lire l'en-tête signé d'une copie : sa ligne en clair, puis deux blocs. */
const START_BYTES = PROJECT_SEALED_HEADER_MAX_BYTES + 2 * (PROJECT_SEALED_CHUNK_BYTES + TAG_BYTES);

async function* onePart(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  yield bytes;
}

export interface Reread {
  sealed: ProjectSealedHeader;
  header: ProjectFileHeader;
  size: number;
}

/** Copie dont le contenu entier se déchiffre et a l'empreinte que dit son en-tête signé. `sha256` : empreinte du fichier chiffré. */
export interface WholeReread extends Reread {
  sha256: string;
}

function headerOf(line: Uint8Array, ring: ProjectKeyring): ProjectFileHeader {
  const parsed = parseProjectFileHeader(line, PROJECT_COPY_LIMITS);
  // Fermée avec la clé du projet, mais d'un format que cette version ne connaît pas : elle n'est pas abîmée.
  if (!parsed.ok && parsed.reason === 'too_new') throw copyError('tooNew');
  if (!parsed.ok || parsed.header.project.id !== ring.projectId || verifyHeaderSignature(parsed.header, projectCopySignatureDomain(ring.folderId)).kind !== 'valid') throw copyError('altered');
  return parsed.header;
}

/**
 * `null` : aucun fichier de ce nom. Toute autre raison de ne pas le croire (mauvaise clé, contenu changé, signature fausse) est une
 * erreur de `copyError` ; un ennui du disque est rendu tel quel. `whole: false` : s'arrête dès que l'en-tête est lu.
 */
export async function rereadCopy(dir: AppDir, name: string, ring: ProjectKeyring, whole: true, check?: () => void): Promise<WholeReread | null>;
export async function rereadCopy(dir: AppDir, name: string, ring: ProjectKeyring, whole: false, check?: () => void): Promise<Reread | null>;
export async function rereadCopy(dir: AppDir, name: string, ring: ProjectKeyring, whole: boolean, check: () => void = () => undefined): Promise<Reread | WholeReread | null> {
  const use = async (parts: AsyncIterable<Uint8Array>, size: number): Promise<Reread | WholeReread> => {
    const file = createHash('sha256');
    const counted = (async function* () {
      for await (const part of parts) {
        check();
        file.update(part);
        yield part;
      }
    })();
    const { header: sealed, content } = await openSealed(counted, size, ring, 'state', PROJECT_COPY_LIMITS.fileBytes);
    const body = createHash('sha256');
    let line: Buffer = Buffer.alloc(0);
    let header: ProjectFileHeader | null = null;
    let bytes = 0;
    try {
      for await (const part of content) {
        if (header !== null) {
          body.update(part);
          bytes += part.length;
          continue;
        }
        line = Buffer.concat([line, part]);
        const eol = line.indexOf(EOL);
        if (eol < 0) {
          if (line.length > PROJECT_COPY_LIMITS.headerBytes) throw copyError('altered');
          continue;
        }
        header = headerOf(line.subarray(0, eol + 1), ring);
        if (!whole) return { sealed, header, size };
        body.update(line.subarray(eol + 1));
        bytes += line.length - eol - 1;
      }
    } finally {
      await content.return(undefined).catch(() => undefined);
    }
    if (header === null || header.body.bytes !== bytes || header.body.sha256 !== body.digest('hex')) throw copyError('altered');
    return { sealed, header, size, sha256: file.digest('hex') };
  };
  if (whole) return dir.read(name, sealedMaxBytes(PROJECT_COPY_LIMITS.fileBytes), use);
  const start = await dir.start(name, START_BYTES);
  return start && use(onePart(start.bytes), start.size);
}

/** Le fichier a répondu, mais il n'est pas une copie que l'on puisse croire. Un dossier muet ou un Espace de travail fermé n'en dit rien. */
export const isUnbelievable = (e: unknown): boolean => PosError.is(e) && !['WORKSPACE_NOT_OPEN', 'WORKSPACE_LOCKED'].includes(e.code) && !isWaiting(e);

/** La copie vient d'une version plus récente de Project OS. */
export const isTooNew = (e: unknown): boolean => PosError.is(e) && e.code === 'UNSUPPORTED' && (e.details as { reason?: unknown } | undefined)?.reason === 'tooNew';

/** Première ligne, en clair, d'un fichier chiffré : à quel dossier et à quel projet il dit être. Sans clé, rien ne le prouve encore. */
export async function sealedHeaderOf(dir: AppDir, name: string): Promise<ProjectSealedHeader | null> {
  const start = await dir.start(name, PROJECT_SEALED_HEADER_MAX_BYTES);
  return start && readSealedHeader(start.bytes).header;
}
