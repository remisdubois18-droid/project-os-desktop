/**
 * Validation des paramètres par les schémas du contrat `sync` (NOUVEAU-V7-02) : aucune règle recopiée ici, seul le
 * schéma décide ; ce fichier traduit les champs refusés en libellés lisibles. Les bornes affichées sont celles que le
 * schéma rend dans son refus (MC10-P-7), jamais des nombres recopiés.
 */
import { syncParams } from '../../../core/contracts/api/sync';

type SchemaKey = 'sync.configure' | 'sync.setToken' | 'sync.join' | 'sync.issueAccountToken' | 'sync.revokeAccountToken';

const FIELD_NAMES: Record<string, string> = {
  url: 'Adresse du point',
  profile: 'Profil d’hébergement',
  token: 'Jeton',
  bootstrapToken: 'Jeton d’amorçage du point',
  directory: 'Dossier où placer l’espace rejoint',
  accountId: 'Compte',
  certificateSha256: 'Empreinte du certificat du point',
};

const fr = (n: number | bigint) => Number(n).toLocaleString('fr-FR');

interface Issue {
  code: string;
  path: PropertyKey[];
  minimum?: number | bigint;
  maximum?: number | bigint;
}

function reason(issue: Issue): string {
  if (issue.code === 'too_small' && issue.minimum !== undefined) {
    return Number(issue.minimum) <= 1 ? 'obligatoire.' : `au moins ${fr(issue.minimum)} caractères, tel qu’il a été remis.`;
  }
  if (issue.code === 'too_big' && issue.maximum !== undefined) return `${fr(issue.maximum)} caractères au plus.`;
  if (issue.code === 'invalid_value' || issue.code === 'invalid_type') return 'choisissez une valeur de la liste.';
  return 'valeur refusée par le contrat.';
}

/** Rend les messages des champs refusés par le schéma du contrat, ou `null` si les paramètres sont valides. */
export function contractProblems(method: SchemaKey, params: unknown): string[] | null {
  const r = syncParams[method].safeParse(params);
  if (r.success) return null;
  const messages = (r.error.issues as Issue[]).map((i) => {
    const field = String(i.path[0] ?? '');
    return `${FIELD_NAMES[field] ?? 'Paramètre'} : ${reason(i)}`;
  });
  return [...new Set(messages)];
}
