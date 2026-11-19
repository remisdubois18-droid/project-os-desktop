/**
 * Saisie d'une mention « @Nom » (BAO-21, étape 1) : fonctions pures de la zone de saisie (requête au curseur, personnes proposées,
 * insertion du nom choisi, phrases annoncées). Seuls les **noms** des personnes de l'écran sont proposés, jamais leurs alias (un alias
 * est reconnu à la lecture, pas proposé : `people-context.tsx`). Le filtre de la liste ne sert qu'à proposer : la reconnaissance
 * reste l'égalité exacte (`core/mentions`).
 */
import type { PersonChoice } from '../people-context';

/** Nombre maximal de personnes proposées à la fois (la liste se resserre en tapant). */
export const MENTION_PROPOSALS_MAX = 8;
/** Longueur maximale de la saisie qui suit « @ » pour laquelle la liste reste ouverte. */
const QUERY_MAX = 60;
const WORD_BEFORE = /[\p{L}\p{N}_.+-]/u;

/** « @ » ouvert avant le curseur : sa position et ce qui est tapé depuis ; `null` si aucune mention n'est en cours. */
export function mentionQuery(value: string, caret: number): { start: number; query: string } | null {
  const before = value.slice(0, caret);
  const start = before.lastIndexOf('@');
  if (start < 0) return null;
  if (start > 0 && WORD_BEFORE.test(before[start - 1]!)) return null;
  const query = before.slice(start + 1);
  if (query.length > QUERY_MAX || /[\n\r@]/.test(query) || /^\s/.test(query)) return null;
  return { start, query };
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr');

/** Personnes proposées pour la requête : noms qui commencent par elle (sans casse ni accent, pour proposer seulement). */
export function mentionProposals(people: readonly PersonChoice[], query: string): PersonChoice[] {
  const q = fold(query);
  const seen = new Set<string>();
  const out: PersonChoice[] = [];
  for (const p of people) {
    const name = p.name.trim();
    if (name === '' || seen.has(name) || !fold(name).startsWith(q)) continue;
    seen.add(name);
    out.push(p);
    if (out.length >= MENTION_PROPOSALS_MAX) break;
  }
  return out;
}

/** Texte après le choix : « @Nom » suivi d'une espace remplace la requête ; le curseur se place après l'espace. */
export function insertMention(value: string, start: number, caret: number, name: string): { value: string; caret: number } {
  const written = `@${name.trim()} `;
  const after = value.slice(caret).replace(/^ /, '');
  return { value: value.slice(0, start) + written + after, caret: start + written.length };
}

export const MENTION_LIST_LABEL = 'Personnes à mentionner';
export function mentionAnnounce(count: number): string {
  if (count === 0) return 'Aucune personne ne correspond.';
  return `${count === 1 ? '1 personne proposée' : `${count} personnes proposées`} : flèches pour choisir, Entrée pour écrire le nom, Échap pour fermer.`;
}
export const mentionChosen = (name: string) => `${name} mentionné.`;
