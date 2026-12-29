/** « Annuler » et « Rétablir » d'un modèle de message (D-1162) : ce qui fait une étape, et où le curseur revient. */
import type { MessageTemplate } from '../../../core/contracts/api/communications';
import type { Tracked } from '../../components/undo/undo-history';

export type MessageText = Pick<MessageTemplate, 'title' | 'subject' | 'body'>;

/** Champ de la frappe ; une ligne de plus ou de moins ouvre une autre étape, sinon un long message partirait d'un coup. */
export const typedIn = (field: keyof MessageText, value: string): string => `${field}:${value.split('\n').length}`;

/** Le service retire les espaces autour du nom ; ce qui s'est tapé pendant l'envoi reste, ce qui s'annulait s'annule encore. */
export function savedTitle(t: Tracked<MessageText>, sent: string, kept: string): Tracked<MessageText> {
  if (sent === kept) return t;
  const written = (x: MessageText): MessageText => (x.title === sent ? { ...x, title: kept } : x);
  return { now: written(t.now), history: { ...t.history, past: t.history.past.map(written), future: t.history.future.map(written) } };
}

export const changedField = (before: MessageText, after: MessageText): keyof MessageText | null => (['body', 'subject', 'title'] as const).find((f) => before[f] !== after[f]) ?? null;

/** Fin de ce qui a changé dans `after`. */
export function changeEnd(before: string, after: string): number {
  const most = Math.min(before.length, after.length);
  let start = 0;
  while (start < most && before[start] === after[start]) start++;
  let tail = 0;
  while (tail < most - start && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  return after.length - tail;
}
