/**
 * Jugement d'un en-tête par ce poste (F1B) : la **seule** fonction qui rapproche la signature d'un fichier de la clé du coffre et de
 * la table des personnes reconnues. La liste, l'aperçu, la reprise et le doublon du dépôt l'appellent ; aucun autre endroit ne
 * recalcule l'état. Lecture seule : ne crée jamais de clé, ne déclenche jamais de déverrouillage.
 */
import type { ProjectFileHeader } from '../../../core/contracts/project-file';
import type { ProjectFileSignature, SignerJudgement } from '../../../core/contracts/project-signature';
import { displayText } from '../../../core/domain/project-file';
import { shortFingerprint, signerState } from '../../../core/domain/project-signature';
import type { SecretStore } from '../../app/secrets';
import type { WorkspaceSession } from '../../workspace/session';
import { readOwnSigner, verifyHeaderSignature } from './signature';
import { listSigners } from './signers';

export type HeaderJudge = (header: ProjectFileHeader) => SignerJudgement;

/**
 * Prend un instantané de la clé du coffre (lecture seule) et des personnes reconnues, puis juge chaque en-tête. `own` vaut `null`
 * si le coffre est verrouillé, inutilisable ou sans clé : ses propres fichiers sont alors `unknown`, sans invite.
 */
export function makeJudge(session: WorkspaceSession, secrets: SecretStore | undefined, domain?: string): HeaderJudge {
  const own = secrets ? readOwnSigner(secrets) : ({ state: 'unavailable' } as const);
  const ownFingerprint = own.state === 'ready' ? own.signer.fingerprint : null;
  const rows = listSigners(session);
  const recognized = rows.map((r) => ({ fingerprint: r.fingerprint, retired: r.retiredAt !== null }));
  return (header) => {
    const evidence = verifyHeaderSignature(header, domain);
    const state = signerState({ formatVersion: header.formatVersion, evidence, recognized, own: ownFingerprint });
    const fingerprint = evidence.kind === 'valid' ? evidence.fingerprint : null;
    const label = fingerprint === null ? null : (rows.find((r) => r.fingerprint === fingerprint)?.label ?? null);
    return { state, fingerprint: state === 'unsigned' || state === 'invalid' ? null : fingerprint, label };
  };
}

/** Ce que l'écran montre : le nom confirmé ici s'il y en a un, sinon le nom écrit dans le fichier (non vérifié). */
export function signatureView(judgement: SignerJudgement, header: Pick<ProjectFileHeader, 'createdBy'>): ProjectFileSignature {
  const confirmed = judgement.label !== null || judgement.state === 'mine';
  return {
    state: judgement.state,
    short: judgement.fingerprint === null ? null : shortFingerprint(judgement.fingerprint),
    fingerprint: judgement.fingerprint,
    name: judgement.label !== null ? displayText(judgement.label) : displayText(header.createdBy.name),
    nameConfirmed: confirmed,
  };
}
