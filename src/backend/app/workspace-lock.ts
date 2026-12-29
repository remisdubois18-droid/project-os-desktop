/**
 * Verrouillage de l'espace ouvert (audit du 21/12/2026, FDP-04, D-465) : mots échangés avec le processus principal, réglage et
 * erreur montrée sur l'écran de reprise. Le déroulé côté partie locale : `BackendApp.lockWorkspace`.
 */
import type { PosErrorData } from '../../core/contracts/errors';
import type { RecoverySheet } from '../../core/domain/recovery-key';
import type { WorkspaceInfo } from '../../core/contracts/entities';

/** Pourquoi l'espace se verrouille : session Windows verrouillée, mise en veille, inactivité, bouton « Verrouiller » (D-888). */
export type LockReason = 'session' | 'suspend' | 'idle' | 'manual';

/**
 * `none` : rien à verrouiller (aucun espace ouvert, ou espace rouvert sans mot de passe sur ce poste) ; `busy` : plus tard
 * (enregistrement, sauvegarde, ouverture ou geste en cours) ; `ready` : l'espace peut se fermer.
 */
export type LockReadiness = 'ready' | 'busy' | 'none';
export type LockOutcome = 'locked' | 'busy' | 'none';

/** Attente au plus de la fin des appels de l'écran en cours avant de rendre `busy`. */
export const LOCK_CALM_WAIT_MS = 5000;

/** Erreur gardée par `app.startup` après un verrouillage : l'accueil demande le mot de passe et dit pourquoi. */
export function lockedError(info: WorkspaceInfo, reason: LockReason, sheet: RecoverySheet | null = null): PosErrorData {
  return {
    code: 'WORKSPACE_KEY_NEEDED',
    message: `L’Espace de travail « ${info.name} » est verrouillé. Saisissez son mot de passe pour le rouvrir.`,
    details: { directory: info.directory, passwordSet: true, locked: { reason, name: info.name }, ...(sheet ? { recoverySheet: sheet } : {}) },
  };
}
