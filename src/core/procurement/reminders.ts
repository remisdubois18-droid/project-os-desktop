/**
 * Préavis du marché dans le centre « Rappels » (BAO-10, étape 5 ; UC-15, UC-18) : aide pure du point d'extension « échéances des
 * modules » de BAO-11 (`ModuleDeadlineHelper`, `src/core/reminders/module-deadlines.ts`), inscrite dans la liste fermée
 * `MODULE_DEADLINES` de `src/core/reminders/compute.ts`.
 *
 * - Date limite de préavis : celle du calcul de l'onglet (`computeProcurement`, fin − préavis en jours du calendrier), jamais un
 *   second calcul.
 * - Marchés **ouverts** seulement (ni « terminé », ni « annulé ») ; une limite **passée** ou **proche** : aujourd'hui et les
 *   `SOON_DAYS` jours de travail suivants, comptés par `reminderWork` avec le calendrier des rappels (la personne responsable, sinon
 *   l'équipe), comme les revues de risques ; sans calendrier lu, les jours du calendrier.
 * - Le groupe, l'écart et le compte affichés sont posés par `computeReminders` (une seule règle) ; un marché déjà placé dans un groupe
 *   précédent (sa fin proche ou passée) n'y revient pas.
 * - Livraisons attendues, retenues de garantie à rendre (D-774 à D-776) et reste d'une facture augmentée après son paiement (D-1455) : mêmes règles,
 *   passées ou proches ; l'échéance d'une autre facture est déjà celle de son type (rôle « échéance »).
 * Import des seuls fichiers sans dépendance du centre (`work.ts`, `module-deadlines.ts`) : aucun cycle avec `compute.ts`.
 */
import type { FieldValues, Item, Link } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { dayNumber } from '../domain/dates';
import type { ModuleDeadline } from '../reminders/module-deadlines';
import { assigneeOf, reminderWork, SOON_DAYS, type CalendarOfPerson } from '../reminders/work';
import { resolveProcurementConfig } from './config';
import { computeProcurement } from './compute';
import { vatOf } from '../vat';

/** Titre de la ligne du centre « Rappels ». */
export const noticeReminderTitle = (title: string): string => `Préavis du marché : ${title}`;

export const deliveryReminderTitle = (title: string): string => `Livraison attendue : ${title}`;
export const retentionReminderTitle = (title: string): string => `Retenue de garantie à rendre : ${title}`;

export const restReminderTitle = (title: string): string => `Reste à payer : ${title}`;

export function procurementNoticeDeadlines(def: MethodDefinition, items: readonly Item[], today: string, calOf: CalendarOfPerson | null, _links?: readonly Link[], projectFields: FieldValues = {}): ModuleDeadline[] {
  const state = resolveProcurementConfig(def);
  if (!state.config) return [];
  const byId = new Map(items.map((i) => [i.id, i]));
  const s = computeProcurement(def, state, [...items], today, undefined, vatOf(projectFields));
  const near = (id: string, date: string | null, title: (t: string) => string): ModuleDeadline[] => {
    const it = byId.get(id);
    if (!it || date === null) return [];
    const left = dayNumber(date) - dayNumber(today);
    if (left >= 0) {
      const work = calOf ? reminderWork(calOf(assigneeOf(def, it)), today, date) : undefined;
      if ((work?.after ?? left) > SOON_DAYS) return [];
    }
    return [{ item: it, date, title: title(it.title) }];
  };
  const raised = new Set(s.pieces.filter((p) => p.raised).map((p) => p.id));
  const cancelled = new Set(s.pieces.filter((p) => p.excluded).map((p) => p.id));
  return [
    ...s.contracts.flatMap((c) => (c.open && c.noticeDaysLeft !== null ? near(c.id, c.noticeDeadline, noticeReminderTitle) : [])),
    ...s.orderLines.flatMap((l) => (!l.excluded && (l.status === 'waiting' || l.status === 'partial') ? near(l.id, l.expected, deliveryReminderTitle) : [])),
    ...s.invoices.flatMap((f) => (!cancelled.has(f.id) && f.retention > 0 && f.retentionReleased === null ? near(f.id, f.retentionDue, retentionReminderTitle) : [])),
    // Augmentée après son paiement (D-1455) : son statut la dit encore payée, son échéance ordinaire ne se rappelle donc plus.
    ...s.invoices.flatMap((f) => (!cancelled.has(f.id) && raised.has(f.id) && !f.paid ? near(f.id, f.due, restReminderTitle) : [])),
  ];
}
