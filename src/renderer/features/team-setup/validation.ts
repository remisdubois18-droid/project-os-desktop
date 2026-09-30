/**
 * Validation des paramètres par les schémas du contrat `sync` (NOUVEAU-V7-02) : aucune règle recopiée ici, seul le
 * schéma décide ; ce fichier traduit les champs refusés en libellés lisibles.
 */
import { syncParams } from '../../../core/contracts/api/sync';

type SchemaKey = 'sync.configure' | 'sync.setToken' | 'sync.join' | 'sync.issueAccountToken' | 'sync.revokeAccountToken';

const FIELD_LABELS: Record<string, string> = {
  url: 'Adresse du point : obligatoire, 500 caractères au plus.',
  profile: 'Profil d’hébergement : choisissez un profil de la liste.',
  token: 'Jeton : de 24 à 4 096 caractères, tel qu’il a été remis.',
  bootstrapToken: 'Jeton d’amorçage du point : de 24 à 4 096 caractères, tel qu’il a été remis.',
  directory: 'Dossier de l’espace : obligatoire, 1 024 caractères au plus.',
  accountId: 'Compte : choisissez un compte de la liste.',
};

/** Rend les messages des champs refusés par le schéma du contrat, ou `null` si les paramètres sont valides. */
export function contractProblems(method: SchemaKey, params: unknown): string[] | null {
  const r = syncParams[method].safeParse(params);
  if (r.success) return null;
  const fields = [...new Set(r.error.issues.map((i) => String(i.path[0] ?? '')))];
  return fields.map((f) => FIELD_LABELS[f] ?? 'Paramètres refusés par le contrat.');
}
