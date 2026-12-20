/**
 * Audit du 2026-12-18, chantier C5 (GES-05, PAR-T06, MOT-07) : présentation des méthodes dans « Nouveau projet ».
 * Une phrase courte, en mots courants, par méthode ; la Méthode simple en premier avec l'étiquette « Conseillée » ;
 * aucun numéro de version. Les descriptions longues des méthodes fournies restent dans leurs fichiers figés (empreinte
 * vérifiée) : la fenêtre ne les montre plus, le détail se lit sous « Que contient-elle ? ».
 */

/** Méthode conseillée et proposée d'office pour un nouveau projet (R4). */
export const RECOMMENDED_METHOD_KEY = 'builtin.simple';

/** Étiquette posée sur la méthode conseillée. */
export const RECOMMENDED_TAG = 'Conseillée si vous débutez';

/** Titre du détail replié d'une méthode. */
export const METHOD_DETAILS_SUMMARY = 'Que contient-elle ?';

/** Phrases courtes des méthodes fournies, par clé. */
export const BUILTIN_PITCHES: Readonly<Record<string, string>> = {
  'builtin.simple': 'Pour démarrer vite : des tâches, des réunions et des risques, sans étapes imposées.',
  'builtin.phases': 'Le projet avance en trois étapes (cadrage, réalisation, clôture), avec une validation à la fin de chacune.',
  'builtin.board': 'Des cartes rangées dans des colonnes que vous créez, comme sur un tableau mural.',
  'builtin.blank': 'Le strict minimum : une liste d’actions et des documents, à compléter vous-même.',
};

/** Première phrase d'un texte (jusqu'au premier point suivi d'un blanc), sinon le texte entier. */
export function firstSentence(text: string): string {
  const t = text.trim();
  const m = /^.+?[.!?…](?=\s|$)/su.exec(t);
  return m ? m[0] : t;
}

type Pitched = { key: string; origin: string; description?: string | undefined };

/** Phrase courte d'une méthode : celle des méthodes fournies, sinon la première phrase de sa description. */
export function methodPitch(m: Pitched): string {
  const builtin = m.origin === 'builtin' ? BUILTIN_PITCHES[m.key] : undefined;
  return builtin ?? firstSentence(m.description ?? '');
}

/** La description complète apporte-t-elle plus que la phrase courte ? (méthodes de l'espace ou d'une extension) */
export function hasMoreDescription(m: Pitched): boolean {
  if (m.origin === 'builtin' && BUILTIN_PITCHES[m.key]) return false;
  const full = (m.description ?? '').trim();
  return full !== '' && full !== methodPitch(m);
}

/** Méthode conseillée en tête, les autres dans leur ordre d'origine. */
export function recommendedFirst<T extends { key: string; origin: string }>(choices: readonly T[]): T[] {
  const i = choices.findIndex((c) => c.origin === 'builtin' && c.key === RECOMMENDED_METHOD_KEY);
  return i <= 0 ? [...choices] : [choices[i]!, ...choices.slice(0, i), ...choices.slice(i + 1)];
}
