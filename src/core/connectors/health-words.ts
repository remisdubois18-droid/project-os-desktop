import { plural } from '../domain/text';

/** Phrase d'un avis de changement (D-1023). `null` : un fichier ou un outil dit seulement qu'il a changé. */
export const changeText = (c: { count: number | null }): string => (c.count === null ? 'Le contenu a changé.' : `${plural(c.count, 'événement a changé', 'événements ont changé')}.`);
