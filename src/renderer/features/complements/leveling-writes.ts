/**
 * Écritures d'un lissage (BAO-26, étape 4) : pour chaque proposition cochée, l'élément proposé puis ses suivantes, chacun décalé de ses jours de
 * travail par `shiftPlan` du Gantt (clés réelles des rôles, élément le plus récent), exactement comme le repoussement des suivantes du Gantt
 * (`successorWrites`). Sans React, sans appel : la vue écrit par `writeShift` (`items.update` avec `rev`), une seule annulation.
 *
 * Prudence : un élément dont les dates ont changé depuis la proposition n'est pas écrit (rien n'est écrit, la phrase le dit) ; la date calculée par
 * `shiftPlan` doit être celle que la proposition a montrée.
 */
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { halvesChange, halvesOf, sameHalves } from '../../../core/domain/day-halves';
import type { LevelProposal } from '../../../core/leveling/leveling';
import { planningSpan } from '../../../core/domain/workday-spans';
import type { WorkCalendar } from '../../../core/domain/workdays';
import { planSpan } from '../projects/gantt/gantt-model';
import { shiftPlan, writtenSpan } from '../projects/gantt/gantt-shift';
import type { ShiftWrite } from '../projects/gantt/gantt-write';
import { changedSince, STALE } from './leveling-messages';

export type LevelingWrites = { ok: true; writes: (ShiftWrite & { ref: string })[] } | { ok: false; why: string };

export function levelingWrites(
  def: MethodDefinition,
  proposals: readonly LevelProposal[],
  checked: ReadonlySet<string>,
  currentItem: (id: string) => Item | undefined,
  calendarOf: (item: Item) => WorkCalendar,
): LevelingWrites {
  const writes: (ShiftWrite & { ref: string })[] = [];
  const seen = new Set<string>();
  for (const p of proposals) {
    if (!checked.has(p.id)) continue;
    for (const m of [p, ...p.followers]) {
      if (seen.has(m.id)) return { ok: false, why: STALE };
      seen.add(m.id);
      const item = currentItem(m.id);
      const now = item ? planningSpan(def, item) : null;
      if (!item || !now || now.start !== m.before.start || now.end !== m.before.end) return { ok: false, why: changedSince(m.ref) };
      if (!sameHalves(halvesOf(item), m.before.halves)) return { ok: false, why: changedSince(m.ref) };
      // Une suivante comptée en demi-journées va à sa place exacte ; les autres se décalent de leurs jours, comme au planning.
      const cal = calendarOf(item);
      const plan = m.after.halves ? planSpan(def, item, writtenSpan(def, item, cal, m.after)) : shiftPlan(def, item, cal, m.days);
      if (!plan.ok) return { ok: false, why: plan.why };
      if (plan.start !== m.after.start || plan.end !== m.after.end) return { ok: false, why: STALE };
      writes.push({ item, fields: plan.fields, before: plan.before, ...halvesChange(item, m.after.halves), ref: m.ref });
    }
  }
  return { ok: true, writes };
}
