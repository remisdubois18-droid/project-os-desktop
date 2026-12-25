/** Rythme de travail dans une ligne du Journal : écrit par la partie locale, relu par l'écran pour les événements d'avant (gardés en code). */
import type { WorkcalPart, WorkcalRhythm } from '../contracts/api/workcal';

export const PART_TEXT: Record<WorkcalPart, string> = { day: '', am: ' (matin)', pm: ' (après-midi)' };
const WEEKDAY_WORDS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
export function rhythmSummary(r: WorkcalRhythm): string {
  const week = (w: WorkcalRhythm['weeks'][number]) => (w.length === 0 ? 'aucun jour' : w.map((d) => `${WEEKDAY_WORDS[d.day - 1]!}${PART_TEXT[d.part]}`).join(', '));
  return r.weeks.length === 2 ? `semaine du ${r.anchor ?? ''} : ${week(r.weeks[0]!)} ; semaine suivante : ${week(r.weeks[1]!)}` : week(r.weeks[0]!);
}
