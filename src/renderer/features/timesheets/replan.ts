/**
 * Section « À replanifier » de l'onglet « Temps » (BAO-4, relance D-264, étape R-d, UC-18) — lectures, droit d'appliquer, écriture, et
 * construction de la liste (pure). Les propositions sont **calculées par le produit, sans IA** (`core/timesheets/replan.ts`) ; une
 * personne les valide ou non.
 *
 * Droits (fiche BAO-4, R-d) : les éléments ne sont lus que par `callIfAllowed('items.list', …)` et la capacité par
 * `callIfAllowed('finance.workload', …)` — jamais un appel « pour voir » qui inscrirait un refus au Journal en équipe ; « Appliquer cette
 * date » n'est offert que si l'aperçu des droits rend `'yes'` pour `items.update` (`'partial'` : pas de bouton, prudent). L'écriture est la
 * modification ordinaire de l'élément (`items.update` : droits du compte, Journal et réplication d'un élément) ; un refus du service est
 * rendu tel quel et **rien n'est gardé**. Le jour de référence est celui du serveur (`summary.asOf`), jamais l'horloge de l'écran.
 */
import type { WorkloadSummary } from '../../../core/contracts/api/finance';
import type { TimesheetSummary } from '../../../core/contracts/api/timesheets';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { findType } from '../../../core/domain/method-model';
import type { WorkcalCalendars } from '../../../core/domain/workcal-resolve';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { workloadDateKeys, workloadDaysLabel, workloadDaysResolver } from '../../../core/finance/workload';
import { itemDates, lateItems, lateItemsText, proposeEnd, type DateProposal } from '../../../core/timesheets';
import { call, toApiError, type ApiError } from '../../api/client';
import { callIfAllowed, permissionFor } from '../../components/permissions';

export interface ReplanData {
  /** Éléments lus ; `null` : lecture non permise sans condition (aucun appel fait). */
  items: Item[] | null;
  /** Charge du projet (capacités, parts des affectés) ; `null` : non lue. */
  workload: WorkloadSummary | null;
  /** « Appliquer cette date » est offert (droit `items.update` sans condition dans ce projet). */
  canApply: boolean;
}

/** Lectures de la section, sans aucun appel refusé : rien n'est lu sans le droit des éléments. */
export async function loadReplan(projectId: string): Promise<ReplanData> {
  const items = await callIfAllowed('items.list', { projectId }, projectId);
  if (items === null) return { items: null, workload: null, canApply: false };
  const workload = await callIfAllowed('finance.workload', { projectId }, projectId).catch(() => null);
  const canApply = (await permissionFor('items.update', projectId)) === 'yes';
  return { items, workload, canApply };
}

/** Écrit la nouvelle fin par la modification ordinaire de l'élément ; rend le refus du service tel quel, sinon `null`. */
export async function applyEnd(item: Pick<Item, 'id' | 'rev'>, endKey: string, date: string): Promise<ApiError | null> {
  try {
    await call('items.update', { id: item.id, rev: item.rev, fields: { [endKey]: date } });
    return null;
  } catch (e) {
    return toApiError(e);
  }
}

export interface ReplanEntry {
  itemId: string;
  ref: string;
  title: string;
  /** Version de l'élément lue (jointe à l'écriture : une version périmée est refusée par le service). */
  rev: number;
  /** Champ de fin de la charge (`workloadDateKeys`) ; `undefined` : aucune date ne s'écrit (pas de bouton). */
  endKey: string | undefined;
  remaining: number;
  end: string | null;
  start: string | null;
  pace: DateProposal;
  capacity: DateProposal;
  note: string | null;
}

/** Liste « À replanifier » : éléments lus, ouverts, fin avant `summary.asOf`, reste positif ; et leurs propositions. */
export function buildReplan(input: { def: MethodDefinition; summary: TimesheetSummary; items: readonly Item[] | null; workload: WorkloadSummary | null; calendars: WorkcalCalendars | null }): {
  text: string | null;
  entries: ReplanEntry[];
} {
  const { def, summary, items, workload, calendars } = input;
  const cfg = resolveFinanceConfig(def).config?.workload;
  if (!cfg || items === null || !summary.configured) return { text: null, entries: [] };
  const byId = new Map(items.map((i) => [i.id, i]));
  const keys = workloadDateKeys(def, cfg);
  const candidates = summary.rows.flatMap((r) => {
    const it = byId.get(r.itemId);
    return it ? [{ ...r, ...itemDates(def, cfg, it), item: it }] : [];
  });
  const late = lateItems(candidates, summary.asOf);
  const daysOf = workloadDaysResolver(calendars === null ? null : { calendars });
  // Capacité : seulement celle de la même unité que le tableau (unité de la méthode), pour la période de la méthode.
  const sameUnit = workload !== null && workload.configured && workload.unit === summary.unit;
  const entries = late.map((r): ReplanEntry => {
    const t = cfg.types.find((x) => x.typeKey === r.item.typeKey);
    const resourceKey = t?.resourceField ?? findType(def, r.item.typeKey)?.roles?.assignee;
    const raw = resourceKey ? r.item.fields[resourceKey] : null;
    const owner = typeof raw === 'string' && raw.trim() ? raw.trim() : null;
    const days = daysOf(owner);
    const cap = sameUnit && owner !== null ? workload!.resources.find((x) => x.resource === owner)?.capacity ?? null : null;
    const shared = workload !== null && workload.unscheduled.filter((u) => u.itemId === r.itemId).length > 1;
    const proposals = proposeEnd({
      remaining: r.remaining!,
      planned: r.plannedCounted === false ? null : r.planned,
      start: r.start,
      end: r.end,
      asOf: summary.asOf,
      unit: summary.unit ?? '',
      calendar: days.calendar,
      daysLabel: workloadDaysLabel(days.days),
      owner,
      shared,
      capacity: cap !== null && workload!.period !== null ? { value: cap, period: workload!.period } : null,
    });
    return { itemId: r.itemId, ref: r.ref, title: r.title, rev: r.item.rev, endKey: keys.get(r.item.typeKey)?.end, remaining: r.remaining!, end: r.end, start: r.start, ...proposals };
  });
  return { text: lateItemsText(entries.length), entries };
}
