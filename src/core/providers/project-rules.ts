/**
 * Règles de l'IA d'un projet (D-1010 à D-1012), pures : mots toujours masqués, et ce que l'écran dit d'un projet interdit aux IA en ligne.
 */
import { plainText } from './reading/stable-mask';

export const RULE_WORDS_MAX = 60;
export const RULE_WORD_CHARS = 80;

export interface ProjectAiRules {
  /** Aucune donnée de ce projet ne part vers une IA hors de ce poste, Claude et ChatGPT compris. */
  onlineForbidden: boolean;
  /** L'aperçu de ce qui part se montre à chaque question, pas seulement à la première d'une conversation. */
  alwaysPreview: boolean;
  /** Mots, expressions ou codes masqués dans tout ce qui part, quel que soit le projet. */
  words: string[];
}
export const NO_AI_RULES: ProjectAiRules = { onlineForbidden: false, alwaysPreview: false, words: [] };

/** Une seule écriture par signe et une ligne par mot ; doublons (casse comprise) et lignes vides retirés. */
export function cleanRuleWords(words: readonly string[]): string[] {
  const out = new Map<string, string>();
  for (const raw of words) {
    const word = plainText(raw);
    if (word && !out.has(word.toLowerCase())) out.set(word.toLowerCase(), word);
  }
  return [...out.values()];
}

/** Pourquoi une liste ne peut pas être gardée ; `null` : elle convient. Trop court, un mot masquerait n'importe quoi. */
export function ruleWordsProblem(words: readonly string[]): string | null {
  if (words.length > RULE_WORDS_MAX) return `${RULE_WORDS_MAX} mots au plus pour un projet.`;
  const long = words.find((w) => w.length > RULE_WORD_CHARS);
  if (long) return `« ${long.slice(0, 30)}… » est trop long : ${RULE_WORD_CHARS} signes au plus.`;
  const short = words.find((w) => !maskable(w));
  return short ? `« ${short} » est trop court : deux lettres au moins, ou quatre chiffres.` : null;
}

function maskable(word: string): boolean {
  const signs = word.replace(/[^\p{L}\p{N}]/gu, '');
  return /\p{L}/u.test(signs) ? signs.length >= 2 : signs.length >= 4;
}
/** Mots assez longs pour être cherchés : le nom et le code d'un projet interdit suivent la même règle. */
export const maskableWords = (words: readonly string[]): string[] => cleanRuleWords(words).filter(maskable);

export const ONLINE_FORBIDDEN = 'Ce projet est interdit aux IA en ligne : rien n’a été envoyé. Une IA installée sur ce poste reste possible. La règle se change dans la Fiche projet, « Ce que l’IA peut recevoir ».';
export const READING_FORBIDDEN = 'Ce projet est interdit aux IA en ligne (Fiche projet, « Ce que l’IA peut recevoir »).';
export const RULES_CHANGED = 'Une règle « Ce que l’IA peut recevoir » a changé pendant la demande : l’envoi est arrêté. Recommencez.';
export const wordInStructure = (word: string): string =>
  `« ${word} », toujours masqué, figure dans le nom d’une méthode, d’un type ou d’un champ, qui partirait tel quel : rien n’a été envoyé. Utilisez une IA de ce poste, ou retirez ce mot de la liste dans la Fiche projet.`;
/** Nom donné au son envoyé à une transcription en ligne : celui du fichier peut porter un nom ou un mot toujours masqué. */
export const sentSoundName = (fileName: string): string => `enregistrement${/\.[a-z0-9]{1,5}$/i.exec(fileName)?.[0].toLowerCase() ?? ''}`;
export const EXCLUDED_NOTICE = (n: number): string => (n === 1 ? '1 projet interdit aux IA en ligne n’est pas envoyé.' : `${n} projets interdits aux IA en ligne ne sont pas envoyés.`);
export const EXCLUDED_ALL = 'Tous vos projets en cours sont interdits aux IA en ligne : rien n’a été envoyé.';
export const HISTORY_LEFT_NOTICE = (n: number): string =>
  n === 1 ? '1 échange précédent n’est pas rappelé à l’IA : il peut parler d’un projet interdit aux IA en ligne.' : `${n} échanges précédents ne sont pas rappelés à l’IA : ils peuvent parler d’un projet interdit aux IA en ligne.`;
