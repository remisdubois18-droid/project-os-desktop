/**
 * Contrat d'erreur partagé entre noyau, backend, processus principal et interface.
 * Les codes sont stables : l'interface s'appuie dessus pour choisir un message ou une action.
 * Ajouter un code = modification de contrat (voir docs/CONTRACTS.md).
 */
export const ERROR_CODES = [
  'VALIDATION', // paramètres ou valeurs de champs invalides
  'NOT_FOUND', // entité absente
  'CONFLICT', // révision obsolète (modification concurrente) ou unicité violée
  'TRANSITION_BLOCKED', // transition de workflow interdite ou conditions non remplies
  'IMMUTABLE', // tentative de modifier une donnée figée (version publiée, historique)
  'WORKSPACE_NOT_OPEN',
  'WORKSPACE_INVALID', // dossier qui n'est pas un espace valide ou fichier corrompu
  'WORKSPACE_EXISTS', // création dans un dossier déjà occupé
  'WORKSPACE_LOCKED', // espace ouvert par une autre instance
  'WORKSPACE_TOO_NEW', // espace créé par une version plus récente du logiciel
  'WORKSPACE_KEY_NEEDED', // espace chiffré dont la clé n'est pas sur ce poste : mot de passe de l'espace à saisir (D-315)
  'WORKSPACE_NOT_PROTECTED', // espace antérieur au chiffrement : mot de passe à choisir pour le protéger avant ouverture (SEC-N02)
  'FORBIDDEN', // opération refusée par le contrôle des droits
  'UNSUPPORTED', // opération non disponible dans ce contexte (ex. sans shell desktop)
  'CANCELLED', // opération longue annulée à la demande de la personne (aucun résultat partiel conservé)
  'STORAGE', // le disque a refusé l'écriture (plein, en lecture seule, défaillant) : rien n'a été enregistré, réessayer après correction (DATA-N06)
  'INTERNAL',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** Forme sérialisable d'une erreur, transportée par l'API interne. */
export interface PosErrorData {
  code: ErrorCode;
  message: string;
  details?: unknown;
}

/** Détail d'un blocage de transition ou d'une validation : un message lisible par un humain. */
export interface Issue {
  /** Chemin de la valeur concernée, ex. `fields.echeance` ou `objectTypes[0].fields[2].key`. */
  path?: string;
  message: string;
}

export class PosError extends Error {
  readonly code: ErrorCode;
  readonly details?: unknown;

  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'PosError';
    this.code = code;
    this.details = details;
  }

  toData(): PosErrorData {
    return this.details === undefined
      ? { code: this.code, message: this.message }
      : { code: this.code, message: this.message, details: this.details };
  }

  static is(value: unknown): value is PosError {
    return value instanceof PosError;
  }
}

export function isPosErrorData(value: unknown): value is PosErrorData {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as PosErrorData).code === 'string' &&
    (ERROR_CODES as readonly string[]).includes((value as PosErrorData).code) &&
    typeof (value as PosErrorData).message === 'string'
  );
}

/**
 * Messages lisibles d'une erreur (CH-29 : règle unique de l'import et des connecteurs) : détails `Issue[]` d'une
 * validation, raisons d'un blocage (`details.reasons`), sinon le message ; une erreur quelconque donne son message.
 */
export function errorMessages(e: unknown): string[] {
  if (PosError.is(e)) {
    const details = e.details as { reasons?: unknown } | Issue[] | undefined;
    if (Array.isArray(details) && details.length) return details.map((i) => (i as Issue).message);
    if (details && !Array.isArray(details) && Array.isArray(details.reasons) && details.reasons.length) return details.reasons.map(String);
    return [e.message];
  }
  if (isPosErrorData(e)) return [e.message];
  return [e instanceof Error ? e.message : String(e)];
}
