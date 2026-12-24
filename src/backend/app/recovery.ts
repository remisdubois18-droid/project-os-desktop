/**
 * Clé de secours de l'espace ouvert (D-485, question 4) : la créer, la refaire, la retirer, dire son état. L'ouverture par la feuille et
 * le mot de passe choisi ensuite sont dans `BackendApp` (`openWorkspaceWithRecovery`, `setPasswordAfterRecovery`).
 *
 * Création en deux temps : `prepare` vérifie le mot de passe, tire les mots et les rend **une seule fois** ; rien n'est encore écrit.
 * `confirm`, une fois que la personne a recopié des mots de sa feuille, l'enregistre. Entre les deux, seules la partie publique et la
 * preuve sont tenues ici, en mémoire : les mots ne sont gardés nulle part dans la partie locale.
 */
import { PosError } from '../../core/contracts/errors';
import type { RecoverySheet, RecoveryStatus } from '../../core/domain/recovery-key';
import { readKeyFile, withRecovery, writeKeyFile, type StationKeyStore, type WorkspaceKeyFile } from '../workspace/keys';
import { recoveryReference, requireSameRecovery, sealRecoveryFor, storeRecoveryReference, type RecoveryReference } from '../workspace/recovery-file';
import { drawRecoveryKey, recoveryMark } from '../workspace/recovery-key';
import type { WorkspaceSession } from '../workspace/session';

export interface PreparedSheet extends RecoverySheet {
  words: string[];
  workspaceName: string;
}

export interface RecoveryHost {
  session(): WorkspaceSession;
  keys: Pick<StationKeyStore, 'get'>;
  /** Exige le mot de passe de l'espace (délai après des essais manqués compris). */
  provePassword(session: WorkspaceSession, file: WorkspaceKeyFile, password: string): void;
}

export class WorkspaceRecovery {
  /** Feuille montrée, pas encore confirmée : de quoi fermer une enveloppe pour elle, dans l'espace ouvert à ce moment-là. */
  private pending: { session: WorkspaceSession; reference: RecoveryReference } | null = null;

  constructor(private readonly host: RecoveryHost) {}

  /** Espace fermé ou verrouillé : une feuille pas encore confirmée ne vaut rien. */
  forget(): void {
    this.pending = null;
  }

  status(): RecoveryStatus {
    const session = this.host.session();
    const ref = recoveryReference(session.db);
    return {
      sheet: ref ? { mark: recoveryMark(ref.publicKey), createdAt: ref.createdAt } : null,
      openedWithSheet: session.openedWithRecovery !== null,
      usedMark: session.openedWithRecovery,
      restored: session.recoveryRestored,
    };
  }

  prepare(password: string): PreparedSheet {
    const { session } = this.proven(password);
    const drawn = drawRecoveryKey();
    const createdAt = session.now();
    this.pending = { session, reference: { publicKey: drawn.publicKey, proof: drawn.proof, createdAt } };
    return { words: drawn.words, mark: recoveryMark(drawn.publicKey), createdAt, workspaceName: session.info.name };
  }

  confirm(mark: string): RecoveryStatus {
    const session = this.host.session();
    const pending = this.pending;
    if (!pending || pending.session !== session || recoveryMark(pending.reference.publicKey) !== mark) {
      throw new PosError('CONFLICT', 'Cette clé de secours n’est plus en attente : recommencez, puis jetez la feuille déjà imprimée.');
    }
    const { file, key } = this.current(session);
    const replaced = recoveryReference(session.db) !== null;
    this.write(session, file, pending.reference, withRecovery(file, sealRecoveryFor(pending.reference, key, file.keyId, session.info.id)), {
      action: replaced ? 'recovery_key_replaced' : 'recovery_key_created',
      summary: `Clé de secours ${replaced ? 'refaite' : 'créée'} (feuille ${mark})`,
    });
    this.pending = null;
    return this.status();
  }

  remove(password: string): RecoveryStatus {
    const { session, file } = this.proven(password);
    const ref = recoveryReference(session.db);
    if (!ref) throw new PosError('NOT_FOUND', 'Cet Espace de travail n’a pas de clé de secours.');
    this.pending = null;
    this.write(session, file, null, withRecovery(file, null), { action: 'recovery_key_removed', summary: `Clé de secours retirée (feuille ${recoveryMark(ref.publicKey)})` });
    return this.status();
  }

  /** Exige le mot de passe de l'espace ouvert, s'il en a un : pour un geste qui donne ou retire un accès, hors de portée de qui passe devant l'écran. */
  prove(password: string | undefined): void {
    const session = this.host.session();
    const file = readKeyFile(session.info.directory);
    if (!file?.password) return;
    if (password === undefined) throw new PosError('VALIDATION', 'Donnez le mot de passe de l’Espace de travail.', { wrongPassword: true });
    this.host.provePassword(session, file, password);
  }

  private current(session: WorkspaceSession): { file: WorkspaceKeyFile; key: Uint8Array } {
    session.requireLockOwned();
    const file = readKeyFile(session.info.directory);
    const kept = file ? this.host.keys.get(file.keyId) : null;
    if (!file || !kept) throw new PosError('NOT_FOUND', 'La clé de cet Espace de travail n’est pas gardée sur ce poste.');
    requireSameRecovery(session.db, file, session.info.id);
    return { file, key: kept.key };
  }

  private proven(password: string): { session: WorkspaceSession; file: WorkspaceKeyFile } {
    const session = this.host.session();
    const { file } = this.current(session);
    if (!file.password) throw new PosError('VALIDATION', 'Choisissez d’abord un mot de passe pour cet Espace de travail.');
    this.host.provePassword(session, file, password);
    return { session, file };
  }

  /**
   * Base et fichier de clé changés ensemble : la base d'abord dans la transaction, le fichier juste avant sa validation. Un arrêt entre
   * les deux laisse la base d'avant, qui fait foi à la prochaine ouverture ; un échec de validation remet l'ancien fichier.
   */
  private write(session: WorkspaceSession, before: WorkspaceKeyFile, sheet: RecoveryReference | null, after: WorkspaceKeyFile, event: { action: string; summary: string }): void {
    const directory = session.info.directory;
    let written = false;
    try {
      session.tx(() => {
        storeRecoveryReference(session.db, sheet, after);
        session.record({ projectId: null, entityKind: 'workspace', entityId: session.info.id, action: event.action, data: { summary: event.summary } });
        session.requireLockOwned();
        writeKeyFile(directory, after);
        written = true;
      });
    } catch (e) {
      if (written && !session.lockLost) writeKeyFile(directory, before);
      throw e;
    }
  }
}
