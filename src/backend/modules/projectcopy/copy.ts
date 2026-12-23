/**
 * Copie complète d'un projet, chiffrée, telle qu'elle sera déposée dans son dossier (D-485) : les octets d'un fichier `.posprojet`
 * (`docs/formats/POSPROJET.md`), signés par ce poste, puis fermés avec la clé du projet. Fabrication, lecture et signature sont celles du
 * module `projectfile` ; ce fichier n'y ajoute que les bornes, le domaine de signature et le chiffrement. Rien n'est écrit sur le disque.
 */
import type { Actor } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { PROJECT_COPY_LIMITS, projectCopySignatureDomain, type ProjectSealedHeader } from '../../../core/contracts/project-copy';
import { PROJECT_FILE_PHRASES, type ProjectFileHeader, type ProjectFileLimits } from '../../../core/contracts/project-file';
import type { SignerJudgement } from '../../../core/contracts/project-signature';
import type { SecretStore } from '../../app/secrets';
import type { WorkspaceSession } from '../../workspace/session';
import { flowProjectFile, type FlowedProjectFile } from '../projectfile/flow';
import { makeJudge } from '../projectfile/judge';
import { readProjectFileBytes, requireResumable, type ReadFile } from '../projectfile/read';
import { ensureOwnSigner, verifyHeaderSignature } from '../projectfile/signature';
import type { BackendModule } from '../types';
import { copyError } from './crypto';
import type { ProjectKeyring } from './key-file';
import type { ProjectKeys } from './keys';
import { openSealedFile, sealParts } from './sealed-file';

export interface ProjectCopy {
  sealed: ProjectSealedHeader;
  /** Octets du fichier chiffré, par morceaux, à écrire une seule fois. */
  parts: Iterable<Buffer>;
  /** En-tête du contenu, avant chiffrement : date, historique, nombres de lignes, empreinte du corps. */
  header: ProjectFileHeader;
  /** Taille du contenu avant chiffrement. */
  contentBytes: number;
}

export interface CopyInput {
  session: WorkspaceSession;
  modules: readonly BackendModule[];
  profile: Actor;
  secrets: SecretStore;
  keys: ProjectKeys;
  projectId: string;
  /** Clé d'un dossier que le projet n'a pas encore ici ; sinon celle de son dossier. */
  ring?: ProjectKeyring;
  /** Appelé entre deux tranches de travail ; lève pour abandonner. */
  check?: () => void;
}

/** Nouveaux essais quand le projet change pendant la fabrication ; au-delà, la copie attend un moment plus calme (`changed`). */
const ATTEMPTS = 3;

/**
 * Fabrique la copie d'un projet, par petites tranches : l'application répond pendant ce temps. Projet au-delà des bornes : refus `too_big`, rien n'est coupé. Coffre du poste verrouillé ou inutilisable :
 * l'erreur du coffre remonte, aucune copie sans signature.
 */
export async function buildProjectCopy(input: CopyInput, limits: ProjectFileLimits = PROJECT_COPY_LIMITS): Promise<ProjectCopy> {
  const { session, keys, projectId, secrets } = input;
  const ring = input.ring ?? keys.ring(projectId);
  if (!ring) throw new PosError('NOT_FOUND', 'Ce projet n’a pas de dossier à lui, ou son dossier n’a pas encore de clé. Aucune copie n’a été faite.');
  let own = '';
  const signer = () => {
    const signedBy = ensureOwnSigner(secrets, () => session.now());
    own = signedBy.fingerprint;
    return signedBy;
  };
  const signing = { kind: 'sign' as const, signer, domain: projectCopySignatureDomain(ring.folderId) };
  let made: FlowedProjectFile | null = null;
  for (let attempt = 1; made === null; attempt++) {
    // Une opération en plusieurs étapes peut encore être annulée : rien de ce qu'elle écrit ne se lit avant sa fin.
    for (; session.inBatch && !session.isClosed; input.check?.()) await new Promise((done) => setTimeout(done, 50));
    try {
      made = await flowProjectFile({ session, modules: input.modules, profile: input.profile, projectId, signing, ...(input.check ? { check: input.check } : {}) }, limits);
    } catch (e) {
      const reason = PosError.is(e) ? (e.details as { reason?: string } | undefined)?.reason : undefined;
      if (reason === 'too_big') throw new PosError('VALIDATION', 'Ce projet est trop gros pour qu’une copie en soit faite dans son dossier. Aucune copie n’a été faite. La dernière copie reste en place.', { reason: 'too_big', detail: (e as PosError).message });
      if (reason !== 'changed' || session.isClosed || attempt >= ATTEMPTS) throw e;
    }
  }
  // Notée avant que la copie ne sorte : sur un ordinateur neuf, elle restera reconnue comme faite ici.
  await keys.signedWith(own);
  const { parts, header: sealed } = sealParts(ring, 'state', made.packed, 'gzip');
  return { parts, sealed, header: made.header, contentBytes: made.contentBytes };
}

export type CopyJudge = (header: ProjectFileHeader) => SignerJudgement;

/** Qui a signé la copie, d'après cet Espace de travail : lui-même (n'importe lequel de ses postes), une personne reconnue, ou un inconnu. */
export function copyJudge(session: WorkspaceSession, secrets: SecretStore | undefined, keys: ProjectKeys, folderId: string): CopyJudge {
  const judge = makeJudge(session, secrets, projectCopySignatureDomain(folderId));
  const own = keys.ownSigners();
  return (header) => {
    const judged = judge(header);
    return judged.state === 'unknown' && judged.fingerprint !== null && own.has(judged.fingerprint) ? { ...judged, state: 'mine' } : judged;
  };
}

/** Sans aucune base (feuille de secours seule, PC neuf) : la signature est contrôlée, mais personne n'est encore reconnu. */
export const strangerJudge =
  (folderId: string): CopyJudge =>
  (header) => {
    const evidence = verifyHeaderSignature(header, projectCopySignatureDomain(folderId));
    if (evidence.kind === 'valid') return { state: 'unknown', fingerprint: evidence.fingerprint, label: null };
    return { state: evidence.kind === 'absent' ? 'unsigned' : 'invalid', fingerprint: null, label: null };
  };

/**
 * Ouvre une copie : déchiffrée, signature contrôlée, puis lue comme un fichier de projet. Le résultat va tel quel à `verifyProjectFile`.
 * Signataire inconnu : refus `signer_unknown`, avant de regarder le contenu, avec de quoi montrer à la personne qui a signé
 * (`details.signer`). Si elle l'accepte, le même appel est refait avec cette empreinte dans `accepted`. Une signature fausse ou absente, ou
 * une personne que l'on a cessé de reconnaître, est toujours refusée.
 */
export async function openProjectCopy(bytes: Uint8Array, ring: ProjectKeyring, judge: CopyJudge, accepted?: string): Promise<ReadFile> {
  const { content } = await openSealedFile(bytes, ring, 'state', PROJECT_COPY_LIMITS.fileBytes);
  return readProjectFileBytes(content, judge, PROJECT_COPY_LIMITS, (signer, header) => {
    if (header.project.id !== ring.projectId) throw copyError('otherFolder');
    if (signer.state !== 'unknown') return requireResumable(signer);
    if (accepted !== undefined && signer.fingerprint === accepted) return;
    const { fingerprint } = signer;
    throw new PosError('VALIDATION', PROJECT_FILE_PHRASES.signer_unknown, { reason: 'signer_unknown', signer: { fingerprint, name: header.createdBy.name, at: header.createdAt } });
  });
}
