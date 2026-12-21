/**
 * Nom proposé par défaut pour la personne (audit du 21/12/2026, NOV-10 et FDP-15) : à partir de l'identifiant du compte du
 * poste, un nom lisible quand l'identifiant en a la forme (« jean.dupont » → « Jean Dupont »), sinon rien. Le nom est
 * ensuite montré, modifiable, à la création de l'espace : il n'est jamais écrit en silence.
 *
 * Windows ne donne pas le nom complet du compte sans lancer un programme à part : seul l'identifiant est lu.
 */

/** Identifiants de compte techniques ou génériques : jamais proposés comme nom d'une personne. */
const GENERIC = new Set([
  'root',
  'admin',
  'administrateur',
  'administrator',
  'user',
  'utilisateur',
  'guest',
  'invite',
  'invité',
  'system',
  'systeme',
  'système',
  'test',
  'runner',
  'vagrant',
  'ubuntu',
  'pc',
  'poste',
]);

const capitalize = (part: string) => part.charAt(0).toLocaleUpperCase('fr-FR') + part.slice(1).toLocaleLowerCase('fr-FR');

/**
 * Nom lisible tiré d'un identifiant de compte, ou chaîne vide quand l'identifiant n'a pas la forme d'un nom (identifiant
 * technique, chiffres, domaine). Séparateurs « . », « _ », « - » et espace : chaque morceau prend une majuscule.
 */
export function displayNameFromAccount(account: string | null | undefined): string {
  // « DOMAINE\jdupont » : seule la partie après la barre compte.
  const raw = (account ?? '').split(/[\\/]/).pop()!.trim();
  if (!raw || raw.length > 60) return '';
  if (GENERIC.has(raw.toLocaleLowerCase('fr-FR'))) return '';
  // Chiffres ou signes autres que des séparateurs : identifiant technique (« u12345 », « svc$app »).
  if (!/^[\p{L}]+([ ._-][\p{L}]+)*$/u.test(raw)) return '';
  const parts = raw.split(/[ ._-]+/).filter(Boolean);
  return parts.map(capitalize).join(parts.length > 1 ? ' ' : '');
}
