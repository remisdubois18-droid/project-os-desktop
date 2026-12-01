/**
 * BAO-24, étape 2a (UC-18 ; D-264, D-265, D-274) — `finance.earnedValue` : valeur acquise du projet à une date d'état, en
 * **agrégats seuls** (aucun identifiant, titre, nom, taux, ni coût par personne ou par élément). Niveau 3 : un total peut révéler
 * le taux d'une personne seule sur un projet (coût ÷ charge) ; rien ne sort sans le droit des taux (règle des fuites D-267).
 *
 * Ordre, **avant toute autre lecture** (corrections de la relecture du moment A, n° 3) :
 *   1. `access.myPermissions({ projectId })` (toujours permise, aucune trace de refus) : le compte ne lit pas tout le projet
 *      (`items.list` ni `always` ni `granted` ; relance 1, R1 : de même `finance.config`, `finance.budget` ou `projects.get`,
 *      lectures de l'étape 5 décidées ici par `earnedValueReadsDecided`, aucune n'est tentée pour être refusée) → `partial_read`,
 *      aucun autre appel ;
 *   2. `resourcesReadable` de cette même réponse, puis `ratesReadable(access.myPermissions())` **sans projet** (le droit des taux
 *      se lit sur l'espace) → sinon `no_right` : aucun chiffre, ni `resources.project`, ni `timesheets.summary`, ni la source S1 ;
 *   3. aperçu illisible (appel qui lève) → `unavailable`, aucun autre appel ;
 *   4. `finance.config` : budget ou charge non configurés → `not_configured`, avant la source S1 (qui rendrait `null`) ;
 *   5. lectures, **sous les droits du compte** (`ctx.app.call`) : `projects.get` (méthode du projet), `items.list`, `finance.budget`
 *      (lignes), `resources.project` (coût budgété par élément, terminés compris, annulés absents : aide de BAO-5, jamais recalculée),
 *      `timesheets.summary` (toujours permise ; seuls `itemId`, `actual`, `remaining`, `planned`, `remainingSource` sont lus, jamais
 *      `byPerson`) ; puis la source
 *      interne S1 du réalisé valorisé de BAO-4 (`TIMESHEETS_VALUED_SERVICE`, `until` = date d'état, `reads` = éléments rendus par
 *      `items.list`) et les jours de travail (`readCalendars`, même règle que `FinanceService.workDays`).
 * `resources.project` qui rend `rateAccess: false` malgré l'aperçu → `no_right`. Toute lecture en échec, source S1 absente (`null`)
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
 * Limites écrites : l'avancement (temps passé, reste à faire) et le coût budgété (charge, taux) sont ceux d'**aujourd'hui**, pas
 * ceux de la date d'état ; la date d'état par défaut est le jour UTC du serveur (convention de `finance/service.ts`) ; une tâche à
 * plusieurs personnes est répartie avec les jours de la seule personne de son champ ; une ligne du budget n'a qu'une date.
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { isIsoDate } from '../../../core/domain/dates';
import { stateCategory } from '../../../core/domain/method-model';
import {
  computeEarnedValue,
  distributeLoad,
  earnedValueHidden,
  earnedValueReadsDecided,
  earnedValueShown,
  earnedValueUnratedText,
  ratesReadable,
  resourcesReadable,
  usableDate,
  wholeProjectReadable,
  workloadDateKeys,
  workloadDaysResolver,
  type EarnedValueLineInput,
  type EarnedValueTaskInput,
  type WorkloadDaysParam,
} from '../../../core/finance';
import { NO_VALUED_SOURCE, TIMESHEETS_VALUED_SERVICE, type TimesheetsValuedSource } from '../../../core/timesheets';
import type { ModuleContext } from '../types';
import { readCalendars } from '../workcal/read';

export async function earnedValue(ctx: ModuleContext, p: ApiParams<'finance.earnedValue'>): Promise<ApiResult<'finance.earnedValue'>> {
  const session = ctx.requireSession();
  // Date d'état : celle demandée, sinon le jour (UTC) lu par le serveur. Contrôle du seul paramètre, avant toute lecture.
  const asOf = p.asOf ?? session.now().slice(0, 10);
  if (!isIsoDate(asOf)) throw new PosError('VALIDATION', 'Date d’état invalide : une date du calendrier est attendue, au format AAAA-MM-JJ.');

  /* 1 à 3 — droits, lus dans l'aperçu des permissions du compte : aucun refus inscrit, aucune donnée du projet lue. */
  try {
    const mine = await ctx.app.call('access.myPermissions', { projectId: p.projectId });
    if (!wholeProjectReadable(mine) || !earnedValueReadsDecided(mine)) return earnedValueHidden('partial_read', asOf);
    if (!resourcesReadable(mine)) return earnedValueHidden('no_right', asOf);
    if (!ratesReadable(await ctx.app.call('access.myPermissions'))) return earnedValueHidden('no_right', asOf);
  } catch {
    return earnedValueHidden('unavailable', asOf);
  }

  try {
    /* 4 — configuration, avant la source S1. */
    const config = (await ctx.app.call('finance.config', { projectId: p.projectId })).config;
    const workload = config?.workload;
    if (!config?.budget || !workload) return earnedValueHidden('not_configured', asOf);

    /* 5 — lectures sous les droits du compte. */
    const def = (await ctx.app.call('projects.get', { id: p.projectId })).method.definition;
    const items = await ctx.app.call('items.list', { projectId: p.projectId });
    const budget = await ctx.app.call('finance.budget', { projectId: p.projectId });
    const resources = await ctx.app.call('resources.project', { projectId: p.projectId });
    if (!resources.rateAccess) return earnedValueHidden('no_right', asOf);
    const cost = resources.cost;
    if (!cost || !cost.configured) return earnedValueHidden('unavailable', asOf);
    const times = await ctx.app.call('timesheets.summary', { projectId: p.projectId });
    const read = new Set(items.map((it) => it.id));
    const valued = session.service<TimesheetsValuedSource>(TIMESHEETS_VALUED_SERVICE, () => NO_VALUED_SOURCE).forProject(p.projectId, { until: asOf, reads: (id) => read.has(id) });
    // Source absente ou illisible : jamais un coût réel à 0 à sa place.
    if (!valued) return earnedValueHidden('unavailable', asOf);

    /* Jours de travail lus par le serveur (jours portés d'un projet tenu par un prêt, D-177) ; illisibles : jours du calendrier, et c'est dit. */
    let days: WorkloadDaysParam;
    try {
      days = { calendars: readCalendars(session.db, { projectId: p.projectId }), asOf: session.now().slice(0, 10) };
    } catch {
      days = null;
    }
    const daysOf = workloadDaysResolver(days);

    /* Tâches : les éléments du coût budgété (BAO-5), puis les autres éléments rendus — écartés, leur réalisé valorisé daté compté. */
    const kind = workload.period;
    const dateKeys = workloadDateKeys(def, workload);
    const byId = new Map(items.map((it) => [it.id, it]));
    const person = new Map(resources.items.map((r) => [r.itemId, r.person]));
    const quantities = new Map(times.rows.map((r) => [r.itemId, { spent: r.actual, remaining: r.remaining, planned: r.planned, remainingSource: r.remainingSource }]));
    const actualsOf = (itemId: string) => (valued.byItem.get(itemId) ?? []).map((a) => ({ date: a.date, amount: a.amount }));
    const tasks: EarnedValueTaskInput[] = [];
    const costed = new Set<string>();
    for (const c of cost.items) {
      const it = byId.get(c.itemId);
      if (!it) continue; // hors des éléments rendus par `items.list` : ni compté ni révélé
      costed.add(c.itemId);
      const keys = dateKeys.get(it.typeKey);
      const date = (key: string | undefined) => (key && isIsoDate(it.fields[key]) ? usableDate(it.fields[key]) : null);
      const start = date(keys?.start);
      const end = date(keys?.end);
      const calendar = days === null ? null : daysOf(person.get(c.itemId) ?? null).calendar;
      const q = quantities.get(c.itemId);
      tasks.push({
        cost: c.cost,
        shares: start !== null || end !== null ? Object.fromEntries(distributeLoad(kind, c.cost, start, end, calendar)) : null,
        start,
        end,
        calendar,
        done: c.done,
        spent: q?.spent ?? null,
        remaining: q?.remaining ?? null,
        planned: q?.planned ?? null,
        remainingSource: q?.remainingSource ?? null,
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
      ? budget.lines.map((l) => ({ planned: l.planned, actual: l.actual, date: l.date ?? null, done: l.category === 'done', cancelled: l.excluded || l.category === 'cancelled' }))
      : [];

    const result = computeEarnedValue({ asOf, periodKind: kind, calendar: days === null ? null : daysOf(null).calendar, tasks, lines });

    const ratedLoad = cost.total.load - cost.total.unratedLoad > 0 || valued.byItem.size > 0;
    const unratedLoad = cost.total.unratedLoad > 0 || valued.unratedQuantity > 0;
    const peopleReason = ratedLoad ? 'counted' : unratedLoad ? 'no_rate' : 'no_load';
    const unrated = earnedValueUnratedText({ unit: valued.unit, unratedQuantity: valued.unratedQuantity, otherUnitEntries: valued.otherUnitEntries, unratedLoad: cost.total.unratedLoad });
    const notes = [
      {
        key: 'note.progress',
        text: 'Le temps passé, le reste à faire, la charge et les taux sont ceux d’aujourd’hui, même pour une date d’état passée : seuls le prévu par période et le coût réel suivent la date d’état.',
      },
      ...(unrated !== null ? [{ key: 'note.unrated', text: unrated }] : []),
      {
        key: 'note.lines',
        text: linesCounted
          ? 'Une ligne du budget n’a qu’une date : son prévu et son payé sont comptés à cette date.'
          : 'Les lignes du budget n’entrent pas dans ces chiffres : la méthode ne suit pas leur montant prévu.',
      },
    ];
    return earnedValueShown(result, { peopleReason, linesCounted, currency: resources.currency, notes });
  } catch {
    // Ni rendue ni journalisée : le texte d'une erreur de lecture peut porter un nom ou un taux.
    return earnedValueHidden('unavailable', asOf);
  }
}
