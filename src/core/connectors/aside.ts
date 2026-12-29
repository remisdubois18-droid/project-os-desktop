/**
 * Ce qu'une lecture laisse de côté (D-1021) : un événement ou un enregistrement illisible n'arrête plus les autres. Il est nommé, et son
 * absence n'est jamais prise pour une disparition.
 */
import { formatDateFr } from '../domain/dates';
import { plural, receivedTitle } from '../domain/text';
import type { SourceUnread } from './descriptor';
import type { IcsAside } from './ics';

/** Nommés un par un ; au-delà, leur nombre. */
const NAMED = 5;
const short = (t: string) => receivedTitle(t).replace(/\s+/gu, ' ').slice(0, 80);
const more = (n: number) => (n > NAMED ? ` Et ${plural(n - NAMED, 'autre', 'autres')}.` : '');

export function asideEvents(list: readonly IcsAside[]): string {
  const named = list.slice(0, NAMED).map((x) => `« ${short(x.title) || '(sans objet)'} »${x.date ? ` du ${formatDateFr(x.date)}` : ''} : ${x.reason}`);
  return `${plural(list.length, 'événement laissé de côté', 'événements laissés de côté')}, les autres sont lus. ${named.join(' ')}${more(list.length)}`;
}

export function asideRecords(list: readonly SourceUnread[]): string {
  const named = [...new Set(list.map((x) => short(x.title)).filter(Boolean))];
  const names = named.length ? ` : ${named.slice(0, NAMED).map((t) => `« ${t} »`).join(', ')}.${more(named.length)}` : '.';
  return `${plural(list.length, 'enregistrement laissé de côté', 'enregistrements laissés de côté')}, sans identifiant lisible ; les autres sont lus${names}`;
}

/** `known` : l'événement relié est bien l'un de ceux laissés de côté ; sinon, c'est seulement possible. */
export function asideAbsence(ref: string, where: 'agenda' | 'source', known: boolean): string {
  const kept = 'L’objet est gardé tel quel.';
  if (where === 'agenda') return known ? `L’événement relié à ${ref} est toujours dans l’agenda, mais il ne se lit pas. ${kept}` : `L’événement relié à ${ref} n’a pas été retrouvé dans l’agenda, où des événements ne se lisent pas : il est peut-être l’un d’eux. ${kept}`;
  return `L’enregistrement relié à ${ref} n’a pas été retrouvé dans la source, où des enregistrements ne se lisent pas : il est peut-être l’un d’eux. ${kept}`;
}
