/** Libellés de la section « Extensions » (UC-38). */
import type {
  ContributionAction,
  ExtensionContributionKind,
  ExtensionFindingSeverity,
  ExtensionInstallMode,
  ExtensionRunOutcome,
  ExtensionSignatureInfo,
  ExtensionState,
} from '../../../core/contracts/api/extensions';
import { permissionName } from '../../../core/extensions/permissions';
import { formatFingerprint } from '../../../core/extensions/signature';
import { METHOD_STATUS_LABELS as COMMON_METHOD_STATUS_LABELS } from '../projects/method-choices';
import { plural } from '../../components/text';

export const STATE_LABELS: Record<ExtensionState, string> = { active: 'Active', disabled: 'Désactivée', uninstalled: 'Désinstallée' };
export const STATE_TONES: Record<ExtensionState, string> = { active: 'success', disabled: 'warning', uninstalled: 'neutral' };
export const KIND_LABELS: Record<ExtensionContributionKind, string> = { method: 'Méthode', template: 'Modèle de document', pack: 'Ensemble d’éléments réutilisables' };
export const ACTION_LABELS: Record<ContributionAction, string> = { add: 'Ajoutée', unchanged: 'Déjà présente', refused: 'Refusée' };
export const ACTION_TONES: Record<ContributionAction, string> = { add: 'success', unchanged: 'info', refused: 'warning' };
export const MODE_LABELS: Record<ExtensionInstallMode, string> = {
  new: 'Nouvelle extension',
  upgrade: 'Mise à jour',
  reinstall: 'Réinstallation de la même version',
  downgrade: 'Version plus ancienne que celle installée',
};
export const SEVERITY_LABELS: Record<ExtensionFindingSeverity, string> = { blocking: 'Bloquant', warning: 'Attention', info: 'Information' };
export const SEVERITY_BANNERS: Record<ExtensionFindingSeverity, string> = { blocking: 'banner-error', warning: 'banner-warning', info: 'banner-info' };
/** Statut d'une méthode apportée : libellés communs du statut d'une version (CH-29), plus « absente de l'espace ». */
export const METHOD_STATUS_LABELS: Record<string, string> = { ...COMMON_METHOD_STATUS_LABELS, missing: 'Absente de l’Espace de travail' };

export const FILE_FILTERS = [{ name: 'Extension Project OS', extensions: ['posext', 'zip'] }];

export function capabilitiesText(c: Record<ExtensionContributionKind, number>): string {
  const parts = [c.method ? plural(c.method, 'méthode', 'méthodes') : '', c.template ? plural(c.template, 'modèle', 'modèles') : '', c.pack ? plural(c.pack, 'ensemble d’éléments réutilisables', 'ensembles d’éléments réutilisables') : ''].filter(Boolean);
  return parts.join(', ') || 'aucune contribution';
}

/** Permissions demandées, par leur nom français. */
export const permissionNames = (ids: readonly string[]): string => ids.map(permissionName).join(', ') || 'aucune';

/** Extensions à code (lot X2). */
export const RUN_OUTCOME_LABELS: Record<ExtensionRunOutcome, string> = {
  running: 'En cours',
  completed: 'Terminée',
  failed: 'Échouée',
  stopped: 'Arrêtée',
  limit: 'Arrêtée à une limite',
  isolation_unavailable: 'Refusée : aucun environnement isolé vérifié',
};
export const RUN_OUTCOME_TONES: Record<ExtensionRunOutcome, string> = {
  running: 'info',
  completed: 'success',
  failed: 'warning',
  stopped: 'neutral',
  limit: 'warning',
  isolation_unavailable: 'warning',
};

/** Texte de la signature, pour l'inspection, la liste et le détail. */
export function signatureText(s: ExtensionSignatureInfo): string {
  // SEC-N16, D-378 : « éditeur vérifié » seulement pour une clé approuvée dans l'espace ; sinon le nom déclaré n'est pas prouvé.
  if (s.status === 'valid' && s.approvedName) return `Éditeur vérifié : « ${s.approvedName} » — clé approuvée ${formatFingerprint(s.fingerprint!)} (intégrité vérifiée)`;
  if (s.status === 'valid') return `Signée par la clé ${formatFingerprint(s.fingerprint!)} — éditeur non reconnu (nom déclaré par le paquet, non prouvé : « ${s.publisher} ») ; intégrité vérifiée`;
  if (s.status === 'invalid') return `Signature invalide : ${s.message}`;
  return 'Non signée — non vérifiée (éditeur et intégrité non attestés)';
}
