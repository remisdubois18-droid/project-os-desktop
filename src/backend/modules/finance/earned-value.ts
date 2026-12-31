/**
 * BAO-24, étape 2a (UC-18 ; D-264, D-265, D-274) — `finance.earnedValue` : valeur acquise du projet à une date d'état, en
 * **agrégats seuls** (aucun identifiant, titre, nom, taux, ni coût par personne ou par élément). Niveau 3 : un total peut révéler
 * le taux d'une personne seule sur un projet (coût ÷ charge).
 *
 * Ordre :
 *   1. `finance.config` : budget ou charge non configurés → `not_configured`, avant la source S1 (qui rendrait `null`) ;
 *   2. lectures par `ctx.app.call` : `projects.get` (méthode du projet), `items.list`, `finance.budget`
 *      (lignes), `resources.project` (coût budgété par élément, terminés compris, annulés absents : aide de BAO-5, jamais recalculée),
 *      `timesheets.summary` (toujours permise ; seuls `itemId`, `actual`, `remaining`, `planned`, `remainingSource` sont lus, jamais
 *      `byPerson`) ; puis la source
 *      interne S1 du réalisé valorisé de BAO-4 (`TIMESHEETS_VALUED_SERVICE`, `until` = date d'état) et les jours de travail (`readCalendars`, même règle que `FinanceService.workDays`).
 * Toute lecture en échec, source S1 absente (`null`)
 * comprise → `unavailable`, phrase fixe : l'erreur n'est **ni rendue ni journalisée** (son texte peut porter un nom ou un taux).
 *
 * Calcul : `computeEarnedValue` (noyau, étape 1), une seule règle. Le coût budgété d'un élément est réparti par période par
 * `distributeLoad`, avec les dates de la charge (`workloadDateKeys`) et les jours de la personne de son champ « personne »
 * (`workloadDaysResolver`), sinon de l'équipe. Le réalisé valorisé d'un élément est **la somme des jours rendus par la source**,
 * jamais recalculé. Un élément rendu qui n'est pas une tâche comptée (annulé, sans charge, d'un type hors de la charge) garde son
 * réalisé valorisé daté au coût réel, comme élément écarté (D-264), et c'est dit. Tant que la tâche n'est pas terminée et que son
 * reste est seulement calculé, avancement au plus 90 %, et au plus prévu ÷ passé quand le passé atteint le prévu (D-274, réponses 18
 * et 19, relance 3) : `planned` et `remainingSource` passent au noyau.
 *
 * Prévu (D-865) : aux dates d'une référence du planning (la plus récente, celle demandée, ou aucune) ; un élément absent ou sans date dans la
 * référence compte à ses dates actuelles, et c'est dit.
 *
 * Limites écrites : à une date d'état passée, l'avancement est celui de ce jour-là (D-1053, `pastProgress`) ; la charge et les montants des lignes
 * du budget restent ceux d'**aujourd'hui** ; les taux sont ceux du jour du travail (D-1335) ; la date d'état par défaut est le jour du poste, heure locale (`session.today()`, RCD-12) ; une tâche à
 * plusieurs personnes est répartie avec les jours de la seule personne de son champ.
 *
 * Payé d'une ligne (D-1218) : chaque facture liée compte le jour de son paiement ; un payé saisi sur la ligne, à la date de la ligne, sinon à
 * celle de son paiement prévu.
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import type { FieldValues, Item } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { baselineFields } from '../../../core/domain/baselines';
import { isIsoDate } from '../../../core/domain/dates';
import { findType, stateCategory } from '../../../core/domain/method-model';
import {
  budgetLineDate,
  computeEarnedValue,
  distributeLoad,
  earnedValueHidden,
  earnedValueReferenceText,
  earnedValueShown,
  earnedValueUnratedText,
  enteredPlannedDate,
  usableDate,
  workloadDateKeys,
  workloadDaysResolver,
  type EarnedValueLineInput,
  type EarnedValueTaskInput,
  type WorkloadDaysParam,
} from '../../../core/finance';
import { NO_VALUED_SOURCE, TIMESHEET_REMAINING_EVENT_KIND, TIMESHEETS_VALUED_SERVICE, type TimesheetsValuedSource } from '../../../core/timesheets';
import type { BurndownEvent } from '../../../core/agile/burndown';
import { pastProgress, type PastProgress } from '../../../core/finance/earned-past';
import type { WorkCalendar } from '../../../core/domain/workdays';
import { liveEvent } from '../../workspace/aside-events';
import type { ModuleContext } from '../types';
import { readCalendars } from '../workcal/read';

const NO_PROGRESS: PastProgress = { done: null, spent: null, remaining: null, planned: null, remainingSource: null };

export async function earnedValue(ctx: ModuleContext, p: ApiParams<'finance.earnedValue'>): Promise<ApiResult<'finance.earnedValue'>> {
  const session = ctx.requireSession();
  // Date d'état : celle demandée, sinon le jour du poste, heure locale (RCD-12). Contrôle du seul paramètre, avant toute lecture.
  const asOf = p.asOf ?? session.today();
  if (!isIsoDate(asOf)) throw new PosError('VALIDATION', 'Date d’état invalide : une date du calendrier est attendue, au format AAAA-MM-JJ.');

  try {
    /* 1 — configuration, avant la source S1. */
    const config = (await ctx.app.call('finance.config', { projectId: p.projectId })).config;
    const workload = config?.workload;
    if (!config?.budget || !workload) return earnedValueHidden('not_configured', asOf);

    /* 2 — lectures. */
    const def = (await ctx.app.call('projects.get', { id: p.projectId })).method.definition;
    const items = await ctx.app.call('items.list', { projectId: p.projectId });
    const budget = await ctx.app.call('finance.budget', { projectId: p.projectId });
    const resources = await ctx.app.call('resources.project', { projectId: p.projectId });
    const cost = resources.cost;
    if (!cost || !cost.configured) return earnedValueHidden('unavailable', asOf);
    if (resources.ratesHidden) return earnedValueHidden('restricted', asOf);
    const times = await ctx.app.call('timesheets.summary', { projectId: p.projectId });
    const valued = session.service<TimesheetsValuedSource>(TIMESHEETS_VALUED_SERVICE, () => NO_VALUED_SOURCE).forProject(p.projectId, { until: asOf });
    // Source absente ou illisible : jamais un coût réel à 0 à sa place.
    if (!valued) return earnedValueHidden('unavailable', asOf);

    /* Jours de travail lus par le serveur (jours portés d'un projet tenu par un prêt, D-177) ; illisibles : jours du calendrier, et c'est dit. */
    let days: WorkloadDaysParam;
    try {
      days = { calendars: readCalendars(session.db, { projectId: p.projectId }), asOf: session.today() };
    } catch {
      days = null;
    }
    const daysOf = workloadDaysResolver(days);

    /* Référence du planning (D-865) : ses dates donnent le prévu, pour qu'une tâche repoussée garde son retard. La plus récente, sinon celle demandée. */
    const references = (await ctx.app.call('baselines.list', { projectId: p.projectId })).map(({ id, number, label, capturedAt }) => ({ id, number, label, capturedAt }));
    const reference = p.referenceId === null ? null : (references.find((r) => r.id === p.referenceId) ?? references[0] ?? null);
    const before = new Map(reference ? session.baselines.itemsAt(p.projectId, reference.id).map((b) => [b.id, { ...b, fields: baselineFields(def, b) }]) : []);
    let apart = 0;

    /* Date d'état passée (D-1053) : l'avancement de ce jour-là, relu dans le Journal. */
    const past = asOf < session.today();
    const eventsOf = (kind: string): BurndownEvent[] =>
      session.db
        .all<{ seq: number; at: string; entity_id: string; action: string; changes: string; data: string | null }>(
          `SELECT seq, at, entity_id, action, changes, data FROM events WHERE project_id = ? AND entity_kind = ? AND ${liveEvent(session.db, 'events')}`,
          p.projectId,
          kind,
        )
        .map((e) => ({ seq: e.seq, at: e.at, entityId: e.entity_id, action: e.action, changes: JSON.parse(e.changes) as BurndownEvent['changes'], data: e.data === null ? null : (JSON.parse(e.data) as unknown) }));
    const then = past ? pastProgress({ day: asOf, def, items, itemEvents: eventsOf('item'), remainingEvents: eventsOf(TIMESHEET_REMAINING_EVENT_KIND), spent: valued.spent }) : null;

    let undatedPast = 0;
    const thenOf = (it: Item, now: PastProgress): PastProgress => {
      if (!then) return now;
      const was = then(it, now);
      if (!was && (now.done || now.spent || now.remainingSource === 'reestimated')) undatedPast += 1;
      return was ?? now;
    };

    /* Tâches : les éléments du coût budgété (BAO-5), puis les autres éléments rendus — écartés, leur réalisé valorisé daté compté. */
    const kind = workload.period;
    const dateKeys = workloadDateKeys(def, workload);
    const byId = new Map(items.map((it) => [it.id, it]));
    const person = new Map(resources.items.map((r) => [r.itemId, r.person]));
    const quantities = new Map(times.rows.map((r) => [r.itemId, { spent: r.actual, remaining: r.remaining, planned: r.planned, remainingSource: r.remainingSource }]));
    const actualsOf = (itemId: string) => (valued.byItem.get(itemId) ?? []).map((a) => ({ date: a.date, amount: a.amount }));
    const tasks: EarnedValueTaskInput[] = [];
    const costed = new Set<string>();
    const sharesOf = (parts: readonly { start: string | null; end: string | null; cost: number }[], calendar: WorkCalendar | null) => {
      const out: Record<string, number> = {};
      for (const s of parts) for (const [key, amount] of distributeLoad(kind, s.cost, s.start, s.end, calendar)) out[key] = (out[key] ?? 0) + amount;
      return out;
    };
    for (const c of cost.items) {
      const it = byId.get(c.itemId);
      if (!it) continue; // élément supprimé entre les deux lectures
      costed.add(c.itemId);
      const keys = dateKeys.get(it.typeKey);
      const spanOf = (fields: FieldValues) => {
        const date = (key: string | undefined) => (key && isIsoDate(fields[key]) ? usableDate(fields[key]) : null);
        return { start: date(keys?.start), end: date(keys?.end) };
      };
      const was = before.get(c.itemId);
      const planned = was ? spanOf(was.fields) : null;
      const dated = planned !== null && (planned.start !== null || planned.end !== null);
      const current = spanOf(it.fields);
      const { start, end } = dated ? planned : current;
      // Un taux change pendant la tâche (D-1335) : le travail fait vaut le coût de ses tronçons. Le prévu aussi, sauf si la tâche a d'autres dates dans la référence.
      const spans = c.spans ?? null;
      const moved = start !== current.start || end !== current.end;
      if (reference && !dated && (start !== null || end !== null) && c.cost !== null && c.cost > 0) apart += 1;
      const calendar = days === null ? null : daysOf(person.get(c.itemId) ?? null).calendar;
      const q = quantities.get(c.itemId);
      const now = { done: c.done, spent: q?.spent ?? null, remaining: q?.remaining ?? null, planned: q?.planned ?? null, remainingSource: q?.remainingSource ?? null };
      tasks.push({
        cost: c.cost,
        shares: start !== null || end !== null ? sharesOf((moved ? null : spans) ?? [{ start, end, cost: c.cost }], calendar) : null,
        start,
        end,
        spans,
        moved,
        calendar,
        ...thenOf(it, now),
        actuals: actualsOf(c.itemId),
      });
    }
    for (const it of items) {
      if (costed.has(it.id) || it.deletedAt) continue;
      const cancelled = stateCategory(def, it.typeKey, it.state) === 'cancelled';
      const ofWorkload = dateKeys.has(it.typeKey);
      const actuals = actualsOf(it.id);
      // Tâche de la charge annulée ou sans charge : dite. Élément d'un autre type : seulement s'il porte du réalisé valorisé.
      if (!ofWorkload && actuals.length === 0) continue;
      tasks.push({ cost: null, shares: null, done: null, actuals, cancelled: ofWorkload && cancelled });
    }

    /* Lignes du budget (coûts directs) : seulement si le prévu est suivi — sinon leur payé entrerait au coût réel sans prévu en face. */
    const linesCounted = config.budget.types.some((t) => !!t.plannedField);
    const lines: EarnedValueLineInput[] = linesCounted
      ? budget.lines.map((l) => {
          const cancelled = l.excluded || l.category === 'cancelled';
          const was = before.get(l.id);
          const cfg = config.budget!.types.find((t) => t.typeKey === l.typeKey);
          const plannedDate = was && cfg ? (budgetLineDate(findType(def, l.typeKey), cfg, was.fields) ?? enteredPlannedDate(cfg, was.fields)) : null;
          // D-1218 : sans date à elle, la ligne prend celle de son paiement prévu.
          const date = l.date ?? l.plannedDate ?? null;
          if (reference && !cancelled && plannedDate === null && date && l.planned) apart += 1;
          // Factures liées : chaque paiement compte le jour où il a été fait, quelle que soit la date de la ligne.
          const payments = l.linked?.counted?.paid ? l.linked.sources.filter((x) => x.kind === 'invoice' && x.paidDate).map((x) => ({ date: x.paidDate!, amount: x.amount ?? 0 })) : null;
          const it = byId.get(l.id);
          const now = { ...NO_PROGRESS, done: l.category === 'done' };
          const done = (it ? thenOf(it, now) : now).done === true;
          return { planned: l.planned, actual: l.actual, ...(payments ? { payments } : {}), date, plannedDate, done, cancelled };
        })
      : [];
    /* Supprimés depuis : seulement ce qui comptait dans la référence, et jamais une fiche seulement illisible. */
    const amountKeys = new Map([...workload.types.map((t) => [t.typeKey, t.loadField] as const), ...(linesCounted ? config.budget.types.map((t) => [t.typeKey, t.plannedField] as const) : [])]);
    const gone = [...before.values()].filter((b) => {
      const key = amountKeys.get(b.typeKey);
      return !byId.has(b.id) && !!key && Number(b.fields[key]) > 0 && stateCategory(def, b.typeKey, b.state) !== 'cancelled';
    });
    const unreadable = new Set(gone.length > 0 ? (await ctx.app.call('items.unreadable', { projectId: p.projectId })).map((u) => u.id) : []);
    const removed = gone.filter((b) => !unreadable.has(b.id)).length;

    const result = computeEarnedValue({ asOf, periodKind: kind, calendar: days === null ? null : daysOf(null).calendar, tasks, lines });

    const ratedLoad = cost.total.load - cost.total.unratedLoad > 0 || valued.byItem.size > 0;
    const unratedLoad = cost.total.unratedLoad > 0 || valued.unratedQuantity > 0;
    const peopleReason = ratedLoad ? 'counted' : unratedLoad ? 'no_rate' : 'no_load';
    const unrated = earnedValueUnratedText({ unit: valued.unit, unratedQuantity: valued.unratedQuantity, otherUnitEntries: valued.otherUnitEntries, unratedLoad: cost.total.unratedLoad });
    const notes = [
      { key: 'note.reference', text: earnedValueReferenceText({ reference, hasReferences: references.length > 0, apart, removed }) },
      {
        key: 'note.progress',
        text: past
          ? 'À cette date passée, le statut et le reste à faire réestimé sont ceux de ce jour-là, relus dans le Journal, et le temps passé s’arrête à ce jour. La charge prévue et les montants des lignes du budget sont ceux d’aujourd’hui. Le taux compté est celui du jour de chaque travail.' + (undatedPast === 0 ? '' : undatedPast === 1 ? ' Un élément saisi dans l’application après cette date garde son avancement d’aujourd’hui.' : ` ${undatedPast} éléments saisis dans l’application après cette date gardent leur avancement d’aujourd’hui.`)
          : 'Le temps passé, le reste à faire et la charge sont ceux d’aujourd’hui. Le taux compté est celui du jour de chaque travail.',
      },
      ...(unrated !== null ? [{ key: 'note.unrated', text: unrated }] : []),
      {
        key: 'note.lines',
        text: linesCounted
          ? reference
            ? 'Le prévu d’une ligne du budget est compté à sa date dans la référence, sinon à celle de son paiement prévu. Une facture liée est comptée le jour où elle est payée ; un payé saisi sur la ligne, à sa date actuelle.'
            : 'Le prévu d’une ligne du budget est compté à sa date, sinon à celle de son paiement prévu. Une facture liée est comptée le jour où elle est payée ; un payé saisi sur la ligne, à la date de la ligne.'
          : 'Les lignes du budget n’entrent pas dans ces chiffres : la méthode ne suit pas leur montant prévu.',
      },
      // D-1463 : payé sans ligne, ou sur une facture annulée. Une ligne annulée, elle, garde ici ses paiements.
      ...(linesCounted ? budget.alerts.filter((a) => a.kind === 'unattached' || a.kind === 'paid_cancelled').map((a) => ({ key: `note.${a.kind}`, text: `${a.message.replace(/\.$/, '')}, ni dans ces chiffres.` })) : []),
    ];
    return earnedValueShown(result, { peopleReason, linesCounted, currency: linesCounted ? budget.currency : resources.currency, notes, reference, references });
  } catch {
    // Ni rendue ni journalisée : le texte d'une erreur de lecture peut porter un nom ou un taux.
    return earnedValueHidden('unavailable', asOf);
  }
}
