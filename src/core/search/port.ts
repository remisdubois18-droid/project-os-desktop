/**
 * Port du module `search` pour « Tout ce qui la concerne » (FDP-08, D-469) : le texte des pièces jointes se lit en tâche de fond, et une demande
 * d'accès ne peut pas se contenter de ce qui a déjà été lu. Service interne de la session, hors de l'API.
 */
import type { SearchHit } from '../contracts/api/search';

export const SEARCH_FILES_PORT = 'search.files';

export interface SearchFiles {
  /** Attend la lecture de toutes les pièces jointes de l'espace ; rend les noms de celles qui n'ont pas pu être lues. */
  readAll(): Promise<string[]>;
  /** Toutes les pièces jointes dont le nom ou le texte porte les mots cherchés ; `cut` : la recherche a atteint sa limite. */
  find(query: string): Promise<{ hits: SearchHit[]; cut: boolean }>;
  /** Texte de chaque pièce jointe déjà lue, son nom compris (D-1432) : un courriel ou un téléphone se cherche sous toutes ses écritures. */
  texts(): Iterable<{ id: string; itemId: string; fileName: string; text: string }>;
}
