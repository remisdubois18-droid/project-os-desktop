import type { ConnectionFamily } from '../contracts/api/connectors-sante';
import { plural } from '../domain/text';

/** Nouveaux messages comptés au plus par un relevé de messagerie (D-1399). */
export const MAIL_NEWS_MAX = 200;

/** Phrase d'un avis de changement (D-1023, D-1399). `null` : un fichier ou un outil dit seulement qu'il a changé. */
export function changeText(c: { family: ConnectionFamily; count: number | null }): string {
  if (c.count === null) return 'Le contenu a changé.';
  if (c.family !== 'mail') return `${plural(c.count, 'événement a changé', 'événements ont changé')}.`;
  return `${plural(c.count, 'nouveau message', 'nouveaux messages')}${c.count >= MAIL_NEWS_MAX ? ' ou plus' : ''}.`;
}
