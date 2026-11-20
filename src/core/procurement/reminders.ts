/**
 * Préavis du marché dans le centre « Rappels » (BAO-10, étape 5 ; UC-15, UC-18) : aide pure du point d'extension « échéances des
 * modules » de BAO-11 (`ModuleDeadlineHelper`, `src/core/reminders/module-deadlines.ts`), inscrite dans la liste fermée
 * `MODULE_DEADLINES` de `src/core/reminders/compute.ts` sous le droit `procurement.summary`.
 *
 * - Date limite de préavis : celle du calcul de l'onglet (`computeProcurement`, fin − préavis en jours du calendrier), jamais un
 *   second calcul.
 * - Marchés **ouverts** seulement (ni « terminé », ni « annulé ») ; une limite **passée** ou **proche** : aujourd'hui et les
 *   `SOON_DAYS` jours de travail suivants, comptés par `reminderWork` avec le calendrier des rappels (la personne responsable, sinon
 *   l'équipe), comme les revues de risques ; sans calendrier lu, les jours du calendrier.
 * - Le groupe, l'écart et le compte affichés sont posés par `computeReminders` (une seule règle) ; un marché déjà placé dans un groupe
 *   précédent (sa fin proche ou passée) n'y revient pas.
 * Import des seuls fichiers sans dépendance du centre (`work.ts`, `module-deadlines.ts`) : aucun cycle avec `compute.ts`.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { dayNumber } from '../domain/dates';
import type { ModuleDeadline } from '../reminders/module-deadlines';
import { assigneeOf, reminderWork, SOON_DAYS, type CalendarOfPerson } from '../reminders/work';
import { resolveProcurementConfig } from './config';
import { computeProcurement } from './compute';

/** Titre de la ligne du centre « Rappels ». */
export const noticeReminderTitle = (title: string): string => `Préavis du marché : ${title}`;

export function procurementNoticeDeadlines(def: MethodDefinition, items: readonly Item[], today: string, calOf: CalendarOfPerson | null): ModuleDeadline[] {
  const state = resolveProcurementConfig(def);
  if (!state.config) return [];
  const byId = new Map(items.map((i) => [i.id, i]));
  return computeProcurement(def, state, [...items], today).contracts.flatMap((c): ModuleDeadline[] => {
    const it = byId.get(c.id);
    if (!it || !c.open || c.noticeDeadline === null || c.noticeDaysLeft === null) return [];
    if (c.noticeDaysLeft >= 0) {
      const work = calOf ? reminderWork(calOf(assigneeOf(def, it)), today, c.noticeDeadline) : undefined;
      if ((work?.after ?? dayNumber(c.noticeDeadline) - dayNumber(today)) > SOON_DAYS) return [];
    }
    return [{ item: it, date: c.noticeDeadline, title: noticeReminderTitle(it.title) }];
  });
}
