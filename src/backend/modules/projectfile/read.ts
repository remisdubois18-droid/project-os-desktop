/**
 * Lecture d'un fichier du projet reçu (F1A) : la source est une entrée hostile. Rien n'est écrit. Ordre du moins cher au plus
 * cher : type et taille avant toute lecture (même descripteur, lien refusé à l'ouverture), en-tête seul, longueur exacte du
 * corps, code de contrôle, puis seulement l'analyse du JSON. Un fichier qui change pendant la lecture est refusé.
 */
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { PosError } from '../../../core/contracts/errors';
import { PROJECT_FILE_LIMITS, PROJECT_FILE_PHRASES, type ProjectFileHeader, type ProjectFileReason } from '../../../core/contracts/project-file';
import { parseProjectFileHeader } from '../../../core/domain/project-file';
import { READ_NONBLOCK } from '../../util/bounded-file';

const BLOCK = 1024 * 1024;

export const fileError = (reason: ProjectFileReason, code: 'VALIDATION' | 'UNSUPPORTED' = 'VALIDATION'): PosError =>
  new PosError(reason === 'too_new' ? 'UNSUPPORTED' : code, PROJECT_FILE_PHRASES[reason], { reason });

export interface ReadFile {
  size: number;
  header: ProjectFileHeader;
  /** Corps décodé du JSON, pas encore jugé. */
  bodyValue: unknown;
  bodySha256: string;
}

/**
 * @param limits bornes (injectées par les essais ; jamais lues d'une variable d'environnement)
 */
export async function readProjectFile(path: string, limits: { fileBytes: number } = PROJECT_FILE_LIMITS, hooks: { afterBlock?: () => void } = {}): Promise<ReadFile> {
  let handle;
  try {
    // Ouverture non bloquante : un tube nommé sans écrivain ne gèle pas un fil du moteur (le type est contrôlé sur le descripteur).
    handle = await open(path, READ_NONBLOCK | (constants.O_NOFOLLOW ?? 0));
  } catch {
    throw fileError('unreadable_source');
  }
  try {
    const st = await handle.stat();
    if (!st.isFile()) throw fileError('unreadable_source');
    if (st.size > limits.fileBytes) throw fileError('too_big');
    const head = Buffer.alloc(Math.min(st.size, PROJECT_FILE_LIMITS.headerBytes + 1));
    const { bytesRead } = await handle.read(head, 0, head.length, 0);
    const parsed = parseProjectFileHeader(head.subarray(0, bytesRead));
    if (!parsed.ok) throw fileError(parsed.reason);
    const header = parsed.header;
    const bodyStart = parsed.headerBytes + 1;
    const present = st.size - bodyStart;
    if (header.body.bytes > limits.fileBytes) throw fileError('too_big');
    if (present < header.body.bytes) throw fileError('truncated');
    if (present > header.body.bytes) throw fileError('altered');
    const body = Buffer.alloc(header.body.bytes);
    const hash = createHash('sha256');
    for (let done = 0; done < body.length; ) {
      const r = await handle.read(body, done, Math.min(BLOCK, body.length - done), bodyStart + done);
      if (r.bytesRead === 0) throw fileError('truncated');
      hash.update(body.subarray(done, done + r.bytesRead));
      done += r.bytesRead;
      hooks.afterBlock?.();
    }
    const after = await handle.stat();
    if (after.size !== st.size || after.mtimeMs !== st.mtimeMs) throw fileError('unreadable_source');
    const bodySha256 = hash.digest('hex');
    if (bodySha256 !== header.body.sha256) throw fileError('altered');
    let bodyValue: unknown;
    try {
      bodyValue = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
    } catch {
      throw fileError('hostile');
    }
    return { size: st.size, header, bodyValue, bodySha256 };
  } finally {
    await handle.close();
  }
}
