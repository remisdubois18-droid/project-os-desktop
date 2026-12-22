/**
 * Lecture d'un fichier du projet reçu (F1A) : la source est une entrée hostile. Rien n'est écrit. Ordre du moins cher au plus
 * cher : type et taille avant toute lecture (lien refusé avant l'ouverture sur toutes les plates-formes, relevé recoupé
 * sur le descripteur), en-tête seul, **signature (F1B)**, longueur exacte du corps, code de contrôle, puis seulement
 * l'analyse du JSON. Un fichier qui change pendant la lecture est refusé.
 */
import { createHash } from 'node:crypto';
import type { Stats } from 'node:fs';
import type { FileHandle } from 'node:fs/promises';
import { PosError } from '../../../core/contracts/errors';
import { PROJECT_FILE_LIMITS, PROJECT_FILE_PHRASES, type ProjectFileHeader, type ProjectFileReason } from '../../../core/contracts/project-file';
import type { SignerJudgement } from '../../../core/contracts/project-signature';
import { canResume } from '../../../core/domain/project-signature';
import { parseProjectFileHeader } from '../../../core/domain/project-file';
import { openRegularFile, type OpenInternals } from '../../util/open-regular';

const BLOCK = 1024 * 1024;

/** Crochets des essais (jamais lus d'une variable d'environnement). */
export interface ReadInternals extends OpenInternals {
  /** Appelé après chaque bloc du corps lu. */
  afterBlock?: () => void;
}

/** Aperçu et lecture entière : tout refus de l'ouverture sûre est le même, `unreadable_source` (rien du système cité). */
const openSource = (path: string, internals: OpenInternals): Promise<{ handle: FileHandle; st: Stats }> => openRegularFile(path, internals, () => fileError('unreadable_source'));

export const fileError = (reason: ProjectFileReason, code: 'VALIDATION' | 'UNSUPPORTED' = 'VALIDATION'): PosError =>
  new PosError(reason === 'too_new' ? 'UNSUPPORTED' : code, PROJECT_FILE_PHRASES[reason], { reason });

/** Jugement de l'en-tête (F1B), fourni par les gestionnaires qui connaissent la clé du poste et les personnes reconnues. */
export type HeaderJudge = (header: ProjectFileHeader) => SignerJudgement;

const REFUSED_AS: Record<'unknown' | 'retired' | 'unsigned' | 'invalid', ProjectFileReason> = {
  unknown: 'signer_unknown',
  retired: 'signer_retired',
  unsigned: 'unsigned',
  invalid: 'signature_invalid',
};

/** Seuls un fichier de ce poste et un fichier d'une personne reconnue passent ; tout autre état est refusé, phrase fixe, rien du fichier cité. */
export function requireResumable(judgement: SignerJudgement): void {
  if (canResume(judgement.state)) return;
  throw fileError(REFUSED_AS[judgement.state as keyof typeof REFUSED_AS]);
}

export interface ReadFile {
  size: number;
  header: ProjectFileHeader;
  /** Jugement de la signature (`mine` ou `recognized` : sinon la lecture a été refusée avant le corps). */
  signer: SignerJudgement;
  /** Corps décodé du JSON, pas encore jugé. */
  bodyValue: unknown;
  bodySha256: string;
}

export interface ReadHeader {
  size: number;
  header: ProjectFileHeader;
  /** Octets de la ligne d'en-tête, saut de ligne exclu. */
  headerBytes: number;
}

/**
 * Lecture de l'**en-tête seul** (F1B) : type et taille avant toute lecture, 64 Kio + 1 au plus, jamais le corps (ni code de
 * contrôle, ni analyse du JSON). C'est ce que lit un fichier pas encore reconnu : la surface d'un corps hostile n'est exposée
 * qu'à un signataire reconnu.
 */
export async function readProjectFileHeader(
  path: string,
  limits: { fileBytes: number } = PROJECT_FILE_LIMITS,
  internals: OpenInternals = {},
): Promise<ReadHeader> {
  const { handle, st } = await openSource(path, internals);
  try {
    if (st.size > limits.fileBytes) throw fileError('too_big');
    const head = Buffer.alloc(Math.min(st.size, PROJECT_FILE_LIMITS.headerBytes + 1));
    const { bytesRead } = await handle.read(head, 0, head.length, 0);
    const parsed = parseProjectFileHeader(head.subarray(0, bytesRead));
    if (!parsed.ok) throw fileError(parsed.reason);
    return { size: st.size, header: parsed.header, headerBytes: parsed.headerBytes };
  } finally {
    await handle.close();
  }
}

/**
 * Lecture entière d'un fichier reçu, en deux temps : l'**en-tête** est lu et **jugé** (`judge`) ; si la signature n'est pas celle
 * d'un poste ou d'une personne reconnue, le fichier est refusé **sans que son corps soit lu** (ni longueur, ni code de contrôle,
 * ni analyse). Seul un signataire reconnu expose ce code à un corps.
 * @param judge jugement de l'en-tête (obligatoire : aucune lecture de corps sans lui)
 * @param limits bornes (injectées par les essais ; jamais lues d'une variable d'environnement)
 */
export async function readProjectFile(path: string, judge: HeaderJudge, limits: { fileBytes: number } = PROJECT_FILE_LIMITS, hooks: ReadInternals = {}): Promise<ReadFile> {
  // Type contrôlé sur le relevé (lien jamais suivi) puis sur le descripteur, recoupés (`openSource`).
  const { handle, st } = await openSource(path, hooks);
  try {
    if (st.size > limits.fileBytes) throw fileError('too_big');
    const head = Buffer.alloc(Math.min(st.size, PROJECT_FILE_LIMITS.headerBytes + 1));
    const { bytesRead } = await handle.read(head, 0, head.length, 0);
    const parsed = parseProjectFileHeader(head.subarray(0, bytesRead));
    if (!parsed.ok) throw fileError(parsed.reason);
    const header = parsed.header;
    const signer = judge(header);
    requireResumable(signer);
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
    return { size: st.size, header, signer, bodyValue, bodySha256 };
  } finally {
    await handle.close();
  }
}
