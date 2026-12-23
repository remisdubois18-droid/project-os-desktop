/**
 * Règle du mot de passe de l'espace (constat SEC-N08 de l'audit du 2026-12-16, décision D-396), commune à l'écran et à la
 * partie locale : douze caractères au moins, et refus des mots de passe trop courants (petite liste écrite à la main,
 * embarquée, rien n'est envoyé sur le réseau). L'indicateur de robustesse est un simple conseil calculé sur le poste : il
 * ne bloque jamais un mot de passe que la règle accepte.
 *
 * La règle vaut à la création d'un espace, à la protection d'un espace antérieur et au changement de mot de passe ; un
 * mot de passe déjà choisi, plus court, ouvre toujours son espace.
 */

/** Longueur minimale du mot de passe de l'espace. */
export const WORKSPACE_PASSWORD_MIN = 12;

/** Conseil affiché sous le champ du mot de passe. */
export const PASSPHRASE_ADVICE =
  'Conseil : une phrase de quatre mots sans lien entre eux (par exemple « girafe cartable orage velours ») se retient facilement et se devine difficilement.';

/**
 * Mots et suites trop courants, une fois mis en minuscules, sans accents ni séparateurs, et sans les chiffres placés au
 * début ou à la fin : « Motdepasse2024! », « azerty-123456 » ou « P@ssw0rd1234 » sont donc refusés.
 */
const COMMON_WORDS: ReadonlySet<string> = new Set([
  'motdepasse',
  'monmotdepasse',
  'password',
  'passw',
  'pass',
  'passe',
  'passwort',
  'secret',
  'secrets',
  'azerty',
  'azertyuiop',
  'qwerty',
  'qwertyuiop',
  'qwertz',
  'abcdef',
  'abc',
  'bonjour',
  'bonsoir',
  'salut',
  'coucou',
  'soleil',
  'jetaime',
  'tamere',
  'doudou',
  'chouchou',
  'loulou',
  'chouette',
  'princesse',
  'nicolas',
  'julien',
  'thomas',
  'camille',
  'marseille',
  'paris',
  'france',
  'football',
  'admin',
  'administrateur',
  'administrator',
  'utilisateur',
  'user',
  'root',
  'test',
  'essai',
  'demo',
  'welcome',
  'bienvenue',
  'changeme',
  'changezmoi',
  'letmein',
  'iloveyou',
  'dragon',
  'monkey',
  'master',
  'sunshine',
  'starwars',
  'pokemon',
  'superman',
  'batman',
  'chocolat',
  'vacances',
  'entreprise',
  'projet',
  'projets',
  'projectos',
  'project',
  'espace',
  'travail',
  'bureau',
  'windows',
  'ordinateur',
  'informatique',
  'confidentiel',
]);

/** Suites du clavier et de l'alphabet : toute portion de 6 caractères ou plus, à l'endroit ou à l'envers, est refusée. */
const SEQUENCES = ['0123456789012345678901234567890', 'abcdefghijklmnopqrstuvwxyz', 'azertyuiopqsdfghjklmwxcvbn', 'qwertyuiopasdfghjklzxcvbnm', 'qwertzuiopasdfghjklyxcvbnm'];

/** Lettres remplacées par des chiffres ou des signes (« p@ssw0rd ») : ramenées à la lettre. */
const LOOKALIKES: Readonly<Record<string, string>> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' };

/** Minuscules, sans accents. */
function fold(password: string): string {
  return password.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Vrai si `s` n'est qu'un motif court répété (« aaaaaaaaaaaa », « abcabcabcabc », « azertyazerty »). */
function repeated(s: string): boolean {
  for (let size = 1; size <= s.length / 2; size++) {
    if (s.length % size !== 0) continue;
    if (s.slice(0, size).repeat(s.length / size) === s) return true;
  }
  return false;
}

/** Vrai si `s` (6 caractères au moins) est une portion d'une suite du clavier ou de l'alphabet. */
function sequence(s: string): boolean {
  if (s.length < 6) return false;
  return SEQUENCES.some((q) => q.includes(s) || [...q].reverse().join('').includes(s));
}

/** Vrai si le mot de passe est trop courant (liste, motif répété, suite du clavier), quelle que soit sa longueur. */
export function isCommonPassword(password: string): boolean {
  const compact = fold(password).replace(/[\s\-_.,;:'’"/\\|+*#~^()[\]{}<>?=&%]+/g, '');
  if (compact.length === 0) return true;
  if (repeated(compact) || sequence(compact)) return true;
  // Chiffres et signes en tête ou en fin retirés : « motdepasse2024 », « 2024motdepasse », « azerty123456 ».
  const core = compact.replace(/^[\d!?@$*]+/, '').replace(/[\d!?@$*]+$/, '');
  if (core.length <= 3) return true;
  const plain = [...core].map((c) => LOOKALIKES[c] ?? c).join('');
  for (const candidate of [core, plain]) {
    if (COMMON_WORDS.has(candidate) || repeated(candidate) || sequence(candidate)) return true;
    // Mot courant doublé, ou suivi d'une suite ou d'un motif répété : « motdepassemotdepasse », « azertyqwerty », « bonjourxxxxx ».
    for (const w of COMMON_WORDS) {
      if (w.length < 5 || !candidate.startsWith(w)) continue;
      const rest = candidate.slice(w.length);
      if (rest === w || sequence(rest) || repeated(rest)) return true;
    }
  }
  return false;
}

/**
 * Raison du refus d'un nouveau mot de passe de l'espace, en français simple ; `null` s'il est accepté. Sert à l'écran
 * (avant l'envoi) et à la partie locale (contrat et service), avec les mêmes phrases.
 */
export function workspacePasswordProblem(password: string): string | null {
  if (password.length < WORKSPACE_PASSWORD_MIN) {
    return `Le mot de passe de l’Espace de travail fait au moins ${WORKSPACE_PASSWORD_MIN} caractères. Une phrase de quatre mots convient bien.`;
  }
  if (isCommonPassword(password)) {
    return 'Ce mot de passe est trop courant ou trop simple (mot connu, suite du clavier, motif répété). Choisissez plutôt une phrase de quatre mots sans lien entre eux.';
  }
  return null;
}

/**
 * Ce que protège un nouveau mot de passe autre que celui de l'espace (audit du 21/12/2026, constats FDP-02, ERG-17,
 * SAP-05) : copie de sécurité et autres fichiers chiffrés qui quittent l'espace, coffre des secrets du poste, ou projet partagé par son
 * dossier (D-485) : l'espace et la feuille de secours l'ouvrent aussi.
 */
export type SecretPasswordUse = 'fichier' | 'coffre' | 'projet';

/**
 * Raison du refus d'un **nouveau** mot de passe de fichier chiffré (copie de sécurité, export, dossier d'un projet, export
 * du journal) ou du coffre des secrets ; `null` s'il est accepté. Même règle que l'espace (douze caractères au moins,
 * mots de passe courants refusés) : une copie de sécurité ou le coffre ouvrent autant que l'espace, ils ne doivent pas
 * être plus faciles à deviner. Un fichier ou un coffre déjà protégé par un mot de passe plus court s'ouvre toujours.
 */
export function secretPasswordProblem(password: string, use: SecretPasswordUse): string | null {
  if (password.length < WORKSPACE_PASSWORD_MIN) {
    if (use === 'projet') return `Le mot de passe du projet fait au moins ${WORKSPACE_PASSWORD_MIN} caractères, comme celui de l’Espace de travail. Une phrase de quatre mots convient bien.`;
    return use === 'coffre'
      ? `Le mot de passe du coffre fait au moins ${WORKSPACE_PASSWORD_MIN} caractères, comme celui de l’Espace de travail : il est la seule protection du coffre, aucune récupération n’est possible. Une phrase de quatre mots convient bien.`
      : `Le mot de passe fait au moins ${WORKSPACE_PASSWORD_MIN} caractères, comme celui de l’Espace de travail : sans lui le fichier est illisible, aucune récupération n’est possible. Une phrase de quatre mots convient bien.`;
  }
  if (isCommonPassword(password)) {
    return 'Ce mot de passe est trop courant ou trop simple (mot connu, suite du clavier, motif répété). Choisissez plutôt une phrase de quatre mots sans lien entre eux.';
  }
  return null;
}

/**
 * Pourquoi le bouton qui pose un nouveau mot de passe (fichier chiffré ou coffre) est grisé (ERG-17 : un bouton grisé dit
 * pourquoi), en français simple ; `null` quand le mot de passe est prêt. `mismatchShown` : l'écran dit déjà sous les champs
 * que les deux saisies diffèrent (pas de répétition).
 */
export function newPasswordBlocker(pw: string, pw2: string, use: SecretPasswordUse, mismatchShown = false): string | null {
  if (pw.length === 0) return 'Saisissez et confirmez le mot de passe pour activer ce bouton.';
  const problem = secretPasswordProblem(pw, use);
  if (problem) return problem;
  if (pw2.length === 0) return 'Confirmez le mot de passe pour activer ce bouton.';
  if (pw !== pw2) return mismatchShown ? null : 'Les deux mots de passe ne correspondent pas.';
  return null;
}

/** Robustesse estimée d'un mot de passe : `refuse` (la règle le refuse), `faible`, `moyen` ou `bon`. */
export type PasswordStrength = 'refuse' | 'faible' | 'moyen' | 'bon';

/**
 * Estimation simple, calculée sur le poste : une phrase de quatre mots ou plus, ou un mot de passe long et varié, est
 * « bon » ; un mot de passe accepté mais court et peu varié est « faible ». Ce n'est qu'un conseil.
 */
export function passwordStrength(password: string): PasswordStrength {
  if (workspacePasswordProblem(password) !== null) return 'refuse';
  const words = password.split(/[\s\-_.,;:/+]+/).filter((w) => /\p{L}{3,}/u.test(w));
  if (words.length >= 4) return 'bon';
  const classes = [/\p{Ll}/u, /\p{Lu}/u, /\d/, /[^\p{L}\d]/u].filter((r) => r.test(password)).length;
  if (password.length >= 20 || (password.length >= 16 && classes >= 2) || (words.length === 3 && password.length >= 16)) return 'bon';
  if (password.length >= 14 || classes >= 3) return 'moyen';
  return 'faible';
}
