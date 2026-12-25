/**
 * Lecture à l'écran de l'extrait d'une proposition de « Réunion — actions » (UC-41). Le texte enregistré garde toute la trace (partie du
 * texte envoyé, place de la citation, empreinte) ; l'écran montre d'abord le passage cité, le reste va sous « Détails ». Fonction pure.
 */
const PASSAGE = /^.* — Passage retrouvé dans la partie \d+ envoyée \(caractères \d+ à \d+, SHA-256 [0-9a-f]{64}\), à interpréter : « (.+) »$/s;

/** Passage cité par l'assistant et retrouvé dans le texte envoyé ; `null` : ce texte n'est pas une telle trace, il se montre tel quel. */
export function citedPassage(excerpt: string | null | undefined): string | null {
  return (excerpt ? PASSAGE.exec(excerpt)?.[1]?.trim() : undefined) || null;
}
