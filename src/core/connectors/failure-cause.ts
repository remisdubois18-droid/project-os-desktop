/**
 * Classement de la cause d'un échec de synchronisation (S35-c, mandat D-288, tranche x-c-connecteurs). Fonction pure :
 * le texte de l'erreur tel que l'historique le garde (déjà sans secret) et, s'il est connu, son code (`FORBIDDEN` : refus de
 * la décision d'accès). Chaque règle reconnaît une erreur écrite par les connecteurs (`remote.ts`, `files.ts`,
 * `sources/rest.ts`, `rate-limit.ts`, `connectors/service.ts`), essayée une à une par `tests/unit/mandat-x-c-causes.test.ts`.
 * Une erreur qu'aucune règle ne reconnaît reste « cause non reconnue », ni temporaire ni durable : jamais devinée.
 */
import type { SyncFailureCause, SyncFailureKind } from '../contracts/api/connectors';

type Rule = [pattern: RegExp, kind: SyncFailureKind, transient: boolean | null];

/** Ordre significatif : la première règle qui reconnaît le texte l'emporte (les plus précises d'abord). */
const RULES: Rule[] = [
  // Limites (avant les règles de connexion : « espace insuffisant (507) » n'est pas une erreur passagère du serveur).
  [/espace insuffisant sur le serveur \(507\)/, 'limit', false],
  [/Quota de l’outil atteint/, 'limit', true],
  [/trop d’essais ou de demandes en peu de temps \(429\)/, 'limit', true],
  [/dépasse la taille maximale/, 'limit', false],
  [/Le classeur est trop volumineux une fois décompressé/, 'limit', false],
  [/La feuille est trop volumineuse pour un connecteur/, 'limit', false],
  [/est trop grande pour être réécrite/, 'limit', false],
  [/compte plus de .* enregistrements/, 'limit', false],
  // Modifications concurrentes : relancer l'analyse suffit.
  [/modifié sur le serveur depuis sa lecture \(412\)/, 'concurrent', true],
  [/distant a été modifié depuis sa lecture/, 'concurrent', true],
  [/a été modifié pendant l’opération/, 'concurrent', true],
  [/Le projet a changé pendant l’écriture/, 'concurrent', true],
  [/ou la connexion ont changé depuis l’analyse/, 'concurrent', true],
  [/L’agenda a changé pendant la synchronisation/, 'concurrent', true],
  [/a été modifié depuis l’aperçu confirmé/, 'concurrent', true],
  [/est déjà en cours : attendez sa fin/, 'concurrent', true],
  // Droits et identifiants.
  [/accès refusé par (le serveur|l’outil) \((401|403)\)/, 'rights', false],
  [/Aucun (jeton|mot de passe d’application)[^.]* enregistré dans le coffre du poste/, 'rights', false],
  [/enregistré dans le coffre du poste contient un retour à la ligne/, 'rights', false],
  [/ne peut pas être (lu|écrit) : il est verrouillé ou protégé en écriture/, 'rights', false],
  // Connexion à l'outil : passagère (délai, injoignable, erreur du serveur) ou à corriger (adresse).
  [/n’a pas répondu entièrement dans le délai/, 'connection', true],
  // Injoignable : nom inconnu (adresse mal saisie) = durable ; refus, coupure, délai réseau = temporaire ; sans code : non tranché.
  [/Serveur « [^»]* » injoignable \(ENOTFOUND\)/, 'connection', false],
  [/Serveur « [^»]* » injoignable \((ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|EPIPE)\)/, 'connection', true],
  [/Serveur « [^»]* » injoignable/, 'connection', null],
  [/Serveur « [^»]* » : certificat du serveur non reconnu/, 'connection', false],
  [/temps de lecture épuisé/, 'connection', true],
  [/serveur IMAP est momentanément indisponible/, 'connection', true],
  [/erreur (du serveur|de l’outil) \(5\d\d\)/, 'connection', true],
  [/répond par une redirection \(3\d\d\)/, 'connection', false],
  [/désigne une adresse refusée/, 'connection', false],
  [/le dossier du fichier n’existe pas sur le serveur \(409\)/, 'connection', false],
  [/Le dossier du fichier n’existe plus/, 'connection', false],
  [/ressource introuvable \(404\)/, 'connection', false],
  // Format ou contenu.
  [/réponse illisible \(JSON attendu\)/, 'format', false],
  [/ne ressemble pas à du texte ordinaire/, 'format', false],
  [/autre façon d’écrire le texte/, 'format', false],
  [/n’est pas un classeur XLSX lisible/, 'format', false],
  [/La feuille « [^»]* » n’existe pas dans ce classeur/, 'format', false],
  [/^« [^»]* » n’est pas un fichier\./, 'format', false],
  [/L’encodage du fichier réécrit diffère/, 'format', false],
  [/figurerait sur plusieurs lignes du fichier/, 'format', false],
  [/contien(t|nent) une formule/, 'format', false],
  [/Certaines valeurs sont invalides/, 'format', false],
];

const UNKNOWN: SyncFailureCause = { kind: 'unknown', transient: null };

/** Cause classée d'un échec ; `code` : code de l'erreur d'origine quand il est connu (un refus `FORBIDDEN` est un refus de droits). */
export function failureCause(message: string | null | undefined, code?: string | null): SyncFailureCause {
  if (code === 'FORBIDDEN') return { kind: 'rights', transient: false };
  if (!message) return UNKNOWN;
  for (const [pattern, kind, transient] of RULES) if (pattern.test(message)) return { kind, transient };
  return UNKNOWN;
}

/** Mots de chaque genre de cause, montrés dans l'historique des synchronisations. */
export const FAILURE_KIND_LABELS: Record<SyncFailureKind, string> = {
  connection: 'Connexion à l’outil impossible',
  rights: 'Accès refusé (droits, identifiants ou fichier protégé)',
  format: 'Format ou contenu non accepté',
  limit: 'Limite atteinte (taille, quota ou espace)',
  concurrent: 'Modification faite en même temps ailleurs',
  unknown: 'Cause non reconnue',
};

/** « Connexion à l’outil impossible — temporaire : réessayez plus tard » ; une cause inconnue n'est ni temporaire ni durable. */
export function failureCauseText(c: SyncFailureCause): string {
  const label = FAILURE_KIND_LABELS[c.kind];
  if (c.kind === 'unknown' || c.transient === null) return label;
  return `${label} — ${c.transient ? 'temporaire : réessayez plus tard' : 'durable : une action est nécessaire avant de réessayer'}`;
}
