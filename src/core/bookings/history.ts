/** Phrases du journal commun des salles, du matériel et des réservations (D-1041). Un projet que l'on n'a pas n'y est pas nommé. */
import { changedWords, isOlder, namesText, textOf, type HistoryRow, type HistoryStep, type Teller } from '../team/history';
import type { Span } from './index';
import { datesText, spanText, thingText } from './words';

const THING_WORDS = { kind: 'Sorte', place: 'Lieu', count: 'Exemplaires', notes: 'Notes' } as const;
const SLOT_WORDS = { thing_id: 'Matériel ou salle', quantity: 'Exemplaires', label: 'Motif', project_id: 'Projet', item_id: 'Élément' } as const;

const spanOf = (row: HistoryRow | null): Span => ({ startAt: textOf(row, 'start_at'), endAt: textOf(row, 'end_at') });
const isSlot = (s: HistoryStep): boolean => s.write.table === 'bookings_slots';

export function bookingTeller(steps: readonly HistoryStep[]): Teller {
  const names = new Map(steps.filter((s) => s.write.table === 'bookings_things').map((s) => [s.write.id, textOf(s.after ?? s.before, 'name')]));
  const taken = (row: HistoryRow | null): string => thingText(names.get(textOf(row, 'thing_id')) || 'une salle ou un matériel', Number(row?.quantity ?? 1));
  const why = (row: HistoryRow | null): string => (textOf(row, 'label') ? ` (${textOf(row, 'label')})` : '');

  const tellThing: Teller = (step, gesture) => {
    const { before, after, changed } = step;
    const name = textOf(after ?? before, 'name');
    if (before === null) {
      const older = isOlder(step);
      const added = gesture.filter((s) => !isSlot(s) && s.before === null && isOlder(s) === older);
      if (added[0] !== step) return null;
      const said = older ? 'en commun avec l’équipe' : 'au matériel et aux salles';
      return `${namesText(added.map((s) => `« ${textOf(s.after, 'name')} »`))} : ${older ? 'mis' : 'ajouté'} ${said}`;
    }
    if (after === null) return `« ${name} » effacé`;
    if (changed.has('retired_at')) return `« ${name} » ${after.retired_at === null ? 'remis dans' : 'retiré de'} la liste`;
    const words = changedWords(changed, THING_WORDS);
    if (!changed.has('name')) return words.length > 0 ? `« ${name} » modifié (${words.join(', ')})` : null;
    return `« ${textOf(before, 'name')} » renommé « ${name} »${words.length > 0 ? `, et modifié (${words.join(', ')})` : ''}`;
  };

  const tellSlot: Teller = (step, gesture) => {
    const { before, after, changed } = step;
    const row = after ?? before;
    const isAlike = (s: HistoryStep): boolean => isSlot(s) && (s.before === null) === (before === null) && (s.after === null) === (after === null) && (s.after ?? s.before)!.thing_id === row!.thing_id;
    if (before === null || after === null) {
      // Une série faite, ou annulée, d'un seul geste : une seule ligne.
      const alike = gesture.filter((s) => isAlike(s) && (before !== null || isOlder(s) === isOlder(step)));
      if (alike[0] !== step) return null;
      const spans = alike.map((s) => spanOf(s.after ?? s.before)).sort((a, b) => (a.startAt < b.startAt ? -1 : 1));
      const older = before === null && isOlder(step);
      const s = alike.length > 1 ? 's' : '';
      return `${alike.length > 1 ? 'Réservations' : 'Réservation'} ${older ? `mise${s} en commun avec l’équipe` : before === null ? `faite${s}` : `annulée${s}`} : ${taken(row)}, ${datesText(spans)}${why(row)}`;
    }
    const what = `${taken(after)}, ${spanText(spanOf(after))}${why(after)}`;
    const words = changedWords(changed, SLOT_WORDS);
    if (changed.has('start_at') || changed.has('end_at')) return `Réservation déplacée : ${what} ; avant, ${spanText(spanOf(before))}${words.length > 0 ? ` ; modifiée aussi (${words.join(', ')})` : ''}`;
    return words.length > 0 ? `Réservation modifiée (${words.join(', ')}) : ${what}` : null;
  };
  return (step, gesture) => (isSlot(step) ? tellSlot : tellThing)(step, gesture);
}
