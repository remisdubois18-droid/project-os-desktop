/**
 * Lexique de l'interface (NOV-04, audit du 21/12/2026) : le seul fichier du code qui dit ce que veulent dire les mots métier gardés à
 * l'écran, et quels mots n'y ont pas leur place. Le mot choisi pour chaque chose est celui de `docs/guide/LEXIQUE.md` (D-462) ; un essai
 * (`tests/unit-web/audit2112-mots-messages.test.ts`) vérifie que les deux disent la même chose et refuse les mots bannis.
 * Données et fonctions pures : l'infobulle qui les montre est `src/renderer/components/word-help.tsx`.
 */

export type BusinessWord = 'element' | 'jalon' | 'raid' | 'registre' | 'criticite' | 'publier' | 'changement-version';

/** Mots métier gardés à l'écran : libellé et explication en vingt mots au plus par phrase. */
export const BUSINESS_WORDS: Readonly<Record<BusinessWord, { label: string; meaning: string }>> = {
  element: { label: 'Élément', meaning: 'Ce que contient un projet : une action, une décision, une réunion, un document, un risque.' },
  jalon: { label: 'Jalon', meaning: 'Un moment clé du projet, à une date prévue, où l’on décide si l’on passe à l’étape suivante.' },
  raid: { label: 'RAID', meaning: 'Le suivi des risques, des hypothèses, des problèmes et des dépendances du projet, réunis au même endroit.' },
  registre: { label: 'Registre', meaning: 'La liste complète et datée d’une même sorte de choses, par exemple toutes les décisions.' },
  criticite: { label: 'Criticité', meaning: 'L’importance d’un risque ou d’un projet. Pour un risque, elle vient de sa probabilité et de son impact.' },
  publier: { label: 'Publier', meaning: 'Rendre une version utilisable et la figer. Pour la modifier ensuite, on crée une nouvelle version.' },
  'changement-version': { label: 'Changement de version', meaning: 'Faire passer un projet à une autre version de sa méthode. Rien ne change sans votre accord.' },
};

/** Explication d'un mot métier contenu dans le nom d'une rubrique (« RAID », « Étapes et jalons », « Registre des décisions »), ou rien. */
export function meaningInLabel(label: string): string | undefined {
  const words: [RegExp, BusinessWord][] = [[/\bRAID\b/u, 'raid'], [/\bjalons?\b/iu, 'jalon'], [/\bregistres?\b/iu, 'registre']];
  const found = words.find(([pattern]) => pattern.test(label));
  return found && `${BUSINESS_WORDS[found[1]].label} : ${BUSINESS_WORDS[found[1]].meaning}`;
}

/** Mots bannis des écrans : l'expression refusée et le mot à écrire à la place. */
export const BANNED_WORDS: readonly { word: string; pattern: RegExp; instead: string }[] = [
  { word: 'migration', pattern: banned('migrations?|migr(?:er|é|és|ée|ées)'), instead: 'changement de version' },
  { word: 'workflow', pattern: banned('workflows?'), instead: 'statuts' },
  { word: 'dérogation', pattern: banned('dérogations?'), instead: 'exception justifiée' },
  { word: 'clé technique', pattern: banned('clés? techniques?'), instead: 'nom court' },
  { word: 'pack', pattern: banned('packs?'), instead: 'éléments réutilisables, ou fichier de méthode' },
  { word: 'backup', pattern: banned('backups?'), instead: 'sauvegarde' },
  { word: 'template', pattern: banned('templates?'), instead: 'modèle' },
  { word: 'nœud', pattern: banned('nœuds?'), instead: 'poste' },
  // Mots finaux (audit du 21/12/2026) : « espace » seul ne dit pas de quoi l'on parle. Permis : le disque et les noms d'un fichier XML.
  { word: 'espace', pattern: banned('espaces?(?!\\s+(?:de travail|disque|de noms))'), instead: '« Espace de travail » en entier, ou « volet » pour une partie du menu d’un projet' },
  { word: 'dossier exporté', pattern: banned('dossiers? (?:exportés?|en clair|chiffrés?)|exporter le dossier (?:du|d[’\']un) projet'), instead: 'archive du projet' },
];

/** Mot entier, accents compris : `\b` de JavaScript prend « é » pour une coupure. */
function banned(form: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}_])(?:${form})(?![\\p{L}\\p{N}_])`, 'iu');
}

/** Mots bannis d'un texte montré à l'écran. */
export function bannedWordsIn(text: string): string[] {
  return BANNED_WORDS.filter((b) => b.pattern.test(text)).map((b) => b.word);
}

/** Longueur au-delà de laquelle une phrase affichée est refusée par l'essai (NOV-22). */
export const MAX_SENTENCE_WORDS = 25;

/** Nombre de mots d'un texte ; un signe seul (« : », « · », guillemet) n'est pas un mot. */
export function wordCount(text: string): number {
  return text.split(/\s+/u).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/** Phrases d'un texte : coupées après un point, un point d'interrogation ou d'exclamation suivi d'une majuscule ou d'un guillemet. */
export function sentencesOf(text: string): string[] {
  return text
    .replace(/\s+/gu, ' ')
    .trim()
    .split(/(?<=[.!?…])\s+(?=[\p{Lu}«])/u)
    .filter((s) => s !== '');
}

/** Suite de `whole` après sa première phrase, retours à la ligne gardés (`first` a ses espaces réduits : seuls les signes se comptent). */
function afterFirst(whole: string, first: string): string {
  let signs = first.replace(/\s/gu, '').length;
  let end = 0;
  for (; end < whole.length && signs > 0; end += 1) if (!/\s/u.test(whole[end]!)) signs -= 1;
  return whole.slice(end).trim();
}

/** Au plus 25 mots visibles d'une description (STU-21) ; `rest` : ce qui reste à lire sous « En savoir plus ». */
export function shortText(text: string, max: number = MAX_SENTENCE_WORDS): { head: string; rest: string } {
  const whole = text.trim();
  const first = sentencesOf(whole)[0] ?? '';
  if (wordCount(first) <= max) return { head: first, rest: afterFirst(whole, first) };
  // Première phrase trop longue : coupée à une ponctuation si elle en a une assez loin, sinon au dernier mot permis ; le texte entier suit.
  const words = first.split(' ');
  let end = 0;
  let clause = 0;
  for (let i = 0, count = 0; i < words.length; i += 1) {
    if (/[\p{L}\p{N}]/u.test(words[i]!)) count += 1;
    if (count > max) break;
    end = i + 1;
    if (count >= 8 && /[,;:]$/u.test(words[i]!)) clause = i + 1;
  }
  const head = words.slice(0, clause || end).join(' ').replace(/[\s,;:(«]+$/u, '');
  return { head: `${head}…`, rest: whole };
}
