/** Mots utiles d'une demande écrite en français : même découpe pour « Rechercher ou demander » et pour la recherche dans le guide (D-813). */
import { searchFold } from '../domain/search-text';

/** Mots ignorés dans la saisie : on écrit une phrase, pas des mots clés. */
const STOP = new Set(['le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'd', 'l', 'a', 'au', 'aux', 'et', 'ou', 'en', 'dans', 'sur', 'pour', 'je', 'veux', 'voudrais', 'comment', 'mon', 'ma', 'mes', 'ce', 'cette', 'faire', 'vers', 'par', 'avec', 'qui', 'que', 'quoi', 'est', 'sont', 'son', 'sa', 'ses', 'notre', 'nos', 'il', 'on', 'y', 'faut', 'peut', 'peux', 'puis', 'dois', 'cet', 'ces', 's', 'n', 'qu']);

/** Mots vides qui disent quand même quelque chose quand la saisie n'a qu'eux (UX-05). */
const QUESTION = new Set(['qui', 'quoi']);

export const wordsOf = (text: string) => searchFold(text).split(/[^a-z0-9]+/).filter((w) => w.length > 0);

/** Singulier, et participe féminin ramené au masculin (« bloquées » : « bloque »). */
export const singular = (w: string) => {
  const one = w.length > 3 && (w.endsWith('s') || w.endsWith('x')) ? w.slice(0, -1) : w;
  return one.length > 4 && one.endsWith('ee') ? one.slice(0, -1) : one;
};

/** Mots utiles d'une saisie (pliés, sans mots vides, au singulier) ; rien que des mots vides (« qui fait quoi ») : ils comptent tous. */
export function queryWords(query: string): string[] {
  const all = wordsOf(query);
  const useful = all.filter((w) => !STOP.has(w));
  return (useful.length > 0 ? useful : all.filter((w) => QUESTION.has(w))).map(singular);
}
