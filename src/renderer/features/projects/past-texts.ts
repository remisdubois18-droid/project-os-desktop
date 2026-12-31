/** « Reprendre ce texte » (D-1362) : les longs textes qu'une ligne de l'Historique a changés, avant et après. Fonctions pures. */
import type { HistoryEvent } from '../../../core/contracts/entities';
import type { ObjectTypeDef } from '../../../core/contracts/method';
import { isPurgedEventData } from '../../../core/trash';

export type TextPlace = { kind: 'field'; itemId: string; field: string } | { kind: 'notes'; meetingId: string } | { kind: 'briefing'; meetingId: string } | { kind: 'point'; meetingId: string; agendaId: string };
export interface PastText {
  place: TextPlace;
  /** Nom du texte, tel que l'écran le montre. */
  label: string;
  before: string;
  after: string;
}

const POINT_NOTES = /^agenda\.(.+)\.notes$/;
/** Textes d'une réunion : ils s'enregistrent seuls pendant la frappe, et plusieurs personnes peuvent y écrire. */
export const isMeetingText = (field: string): boolean => field === 'generalNotes' || field === 'briefing' || POINT_NOTES.test(field);

function placeOf(ev: HistoryEvent, field: string, type: ObjectTypeDef | undefined): { place: TextPlace; label: string } | null {
  if (ev.entityKind === 'meeting') {
    if (field === 'generalNotes') return { place: { kind: 'notes', meetingId: ev.entityId }, label: 'Notes générales' };
    if (field === 'briefing') return { place: { kind: 'briefing', meetingId: ev.entityId }, label: 'Page à lire avant la réunion' };
    const agendaId = POINT_NOTES.exec(field)?.[1];
    return agendaId === undefined ? null : { place: { kind: 'point', meetingId: ev.entityId, agendaId }, label: 'Notes d’un point' };
  }
  const def = ev.entityKind === 'item' ? type?.fields.find((f) => `fields.${f.key}` === field) : undefined;
  return def?.type === 'longtext' && !def.formula ? { place: { kind: 'field', itemId: ev.entityId, field: def.key }, label: def.label } : null;
}

const textOf = (v: unknown): string | null => (v === null || v === undefined ? '' : typeof v === 'string' ? v : null);

/** Textes à reprendre sur cette ligne ; vide pour toute autre ligne, et pour un contenu effacé. */
export function pastTexts(ev: HistoryEvent, type: ObjectTypeDef | undefined): PastText[] {
  if (isPurgedEventData(ev.data)) return [];
  return ev.changes.flatMap(({ field, before, after }) => {
    const at = placeOf(ev, field, type);
    const [was, is] = [textOf(before), textOf(after)];
    return at === null || was === null || is === null || was === is ? [] : [{ ...at, before: was, after: is }];
  });
}

/** Lequel montrer d'abord : celui d'après, sauf s'il est vide ou si c'est déjà le texte d'aujourd'hui. */
export const firstShown = ({ before, after }: Pick<PastText, 'before' | 'after'>, now: string): 'before' | 'after' => (before !== '' && before !== now && (after === '' || after === now) ? 'before' : 'after');
