/**
 * Charge partagée (UC-21) : charge par ressource et par période, sommée sur les projets. La charge de chaque
 * projet est calculée par la règle du module Finance (`computeWorkload`, configuration `modules.finance.workload`
 * de sa méthode) sur une période commune choisie dans le portefeuille ; aucune règle de calcul nouvelle.
 * Les charges d'unités différentes ne sont jamais additionnées (un groupe par unité). La capacité partagée d'une
 * ressource est une donnée du portefeuille (par unité et par période) ; les capacités saisies dans chaque projet
 * ne sont pas utilisées ici. Hypothèse réversible E-5 : une ressource est la valeur libre d'un champ personne.
 * Fonctions pures.
 */
import type { Item, Project } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import type { FinanceConfigState, WorkloadPeriod, WorkloadPeriodKind } from '../contracts/api/finance';
import type { SharedCapacity, SharedContribution, SharedCurrentPeriod, SharedNameWarning, SharedResource, SharedWorkload, SharedWorkloadGroup } from '../contracts/api/portfolio';
import { foldText, plural } from '../domain/text';
import { chooseCapacity, closeReasonText, groupedText, isDistinctPair, mergeProposals, personResolver, type PeopleDirectory } from '../people';
import { formatDateFr } from '../domain/dates';
import { computeWorkloadDetailed, formatAmount, isOverload, periodAvailable, periodOf, periodsBetween, resolveFinanceConfig, roundAmount, usableDate, WORKLOAD_CAPACITY_TEXT, WORKLOAD_DAYS_TEXT, workloadDaysResolver, workloadFallbackText, workloadUnusableDatesText, type WorkloadDaysParam, type WorkloadRemainingParam } from '../finance';

export interface WorkloadProjectInput {
  project: Project;
  def: MethodDefinition;
  items: Item[];
  /**
   * CAL-l (D-183 (3), D-184 QL-5) : jours d'un projet que ce poste tient par un prêt. Absent : les jours communs (`days`) ; `null` : copie illisible, ce projet seul est
   * réparti en jours du calendrier ; sinon les jours portés par le prêt, comme l'onglet « Charge » du projet. Ne sert qu'à la charge de ce projet : la capacité et les
   * jours dits sous chaque nom restent ceux de l'espace.
   */
  carried?: WorkloadDaysParam;
  /**
   * BAO-5 étape 2 (facultatif) : affectations des éléments de ce projet à plusieurs personnes (identifiant d'élément → parts en %), passées telles quelles à
   * la règle de l'onglet « Charge » (`computeWorkloadDetailed`, paramètre `assignments`). Absent, `null` ou élément sans part : inchangé. L'appelant ne
   * passe que les affectations des éléments qu'il donne (lecture partielle : les seuls éléments lus).
   */
  assignments?: ReadonlyMap<string, readonly { resource: string; percent: number }[]> | null;
  /**
   * BAO-5 étape 2 (demande D15 de BAO-4 ; facultatif) : restes à faire connus des éléments de ce projet (identifiant d'élément → reste, unité de la méthode),
   * comptés à la place de la charge saisie comme dans l'onglet « Charge » — seulement avec le jour du serveur (`asOf` de `computeSharedWorkload`), d'où part
   * le reste. Absent ou `null` : aucun reste connu. Même consigne en lecture partielle : les seuls éléments lus.
   */
  remaining?: ReadonlyMap<string, number> | null;
}

/**
 * `resolveFinanceConfig` est pure sur la définition ; les définitions publiées lues en base sont partagées et
 * immuables : une entrée par objet est exacte (EC-19 — évite de relire la config pour chaque projet de la même
 * méthode). Clés faibles : une définition abandonnée ne garde rien.
 */
const FINANCE_STATES = new WeakMap<MethodDefinition, FinanceConfigState>();

/** Configuration du module Finance d'une méthode, mémorisée par définition (exportée pour la simulation d'un arbitrage, mandat D-288, tranche l4-2). */
export function financeStateOf(def: MethodDefinition): FinanceConfigState {
  let state = FINANCE_STATES.get(def);
  if (!state) {
    state = resolveFinanceConfig(def);
    FINANCE_STATES.set(def, state);
  }
  return state;
}

interface Acc {
  cells: Map<string, SharedContribution[]>;
  /** Charge de la cellule = somme des cellules telles que l'onglet « Charge » de chaque projet les affiche (arrondies). */
  loads: Map<string, number>;
  unscheduled: number;
  /** Mandat D-288, tranche l4-1 (EXT-C-a) : part de `unscheduled` en retard (somme des `late` de l'onglet « Charge » de chaque projet). */
  late: number;
  byProject: Map<string, { projectId: string; projectName: string; total: number }>;
}

/** Forme de comparaison d'un nom : sans accents, sans casse, espaces réduits (pour signaler, jamais pour additionner). */
export function nameKey(name: string): string {
  return foldText(name)
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Signalements sur les noms de ressources d'un tableau : homonymie possible, écritures voisines.
 * RES-PERS2 (`people`, facultatif) : une paire dite « deux personnes différentes » dans la liste des personnes (refus mémorisé) n'est plus
 * signalée comme « écritures voisines » — ni par la forme sans accents ni casse, ni par les propositions ; l'homonymie reste signalée.
 */
export function nameWarnings(group: SharedWorkloadGroup, people?: PeopleDirectory | null): SharedNameWarning[] {
  const out: SharedNameWarning[] = [];
  const named = group.resources.filter((r): r is SharedResource & { resource: string } => r.resource !== null);
  for (const r of named) {
    if (r.byProject.length < 2) continue;
    out.push({
      unit: group.unit,
      kind: 'several_projects',
      names: [r.resource],
      message: `« ${r.resource} » apparaît dans ${r.byProject.length} projets (${r.byProject.map((p) => p.projectName).join(', ')}) : les charges sont additionnées comme s’il s’agissait d’une seule personne. S’il s’agit d’homonymes, la somme et la surcharge sont fausses : distinguez les noms dans les projets.`,
    });
  }
  const byKey = new Map<string, string[]>();
  for (const r of named) byKey.set(nameKey(r.resource), [...(byKey.get(nameKey(r.resource)) ?? []), r.resource]);
  for (const names of byKey.values()) {
    if (names.length < 2) continue;
    // RES-PERS2 : tu seulement si **chaque** paire de ces écritures est refusée (sinon une paire reste à regarder, le texte est inchangé).
    if (names.every((a, i) => names.every((b, j) => j <= i || isDistinctPair(people, a, b)))) continue;
    out.push({
      unit: group.unit,
      kind: 'variants',
      names,
      message: `Écritures voisines comptées comme des ressources distinctes : ${names.map((n) => `« ${n} »`).join(', ')}. Si c’est la même personne, harmonisez le nom dans les projets : la charge et la capacité ne s’appliquent aujourd’hui qu’à l’écriture exacte.`,
    });
  }
  // RES-PERS : les autres écritures voisines (ponctuation, initiale à la place d'un prénom — `mergeProposals`, liste des personnes), par paires ; celles que le
  // signalement ci-dessus couvre déjà (même forme sans accents ni casse) ne sont pas redites. Proposer n'est jamais fusionner.
  for (const proposal of mergeProposals(named.map((r) => r.resource), people?.distinct ? { people: [], distinct: people.distinct } : null)) {
    if (nameKey(proposal.names[0]) === nameKey(proposal.names[1])) continue;
    out.push({
      unit: group.unit,
      kind: 'variants',
      names: [...proposal.names],
      message: `Écritures voisines comptées comme des ressources distinctes : ${proposal.names.map((n) => `« ${n} »`).join(', ')} (${closeReasonText(proposal.reason)}). Si c’est la même personne, fusionnez-les dans la liste des personnes : rien n’est fusionné sans votre confirmation.`,
    });
  }
  return out;
}

/** Phrases d'un projet emprunté (CAL-l) : jamais de date, jamais un motif ; apostrophe typographique (U+2019). */
const carriedText = (name: string): string =>
  `Projet emprunté « ${name} » : sa charge est répartie avec les jours de travail portés par le prêt, comme dans son onglet « Charge » ; les jours dits sous chaque nom sont ceux de votre espace : ils réduisent la capacité partagée de chaque période, pas la charge de ce projet.`;
const carriedUnreadableText = (name: string): string =>
  `Projet emprunté « ${name} » : les jours de travail portés par le prêt ne se lisent pas ; sa charge est répartie en jours du calendrier, jamais avec les jours de votre espace.`;

/**
 * `days` (CAL-g, D-170) : calendriers lus par le serveur — absent = jours de départ ; `null` = jours du calendrier. La charge de chaque projet et la capacité
 * partagée de la période se comptent avec les jours de la ressource (la personne, sinon l'équipe) : le même nom donne les mêmes jours dans tous les projets.
 */
export function computeSharedWorkload(
  projects: WorkloadProjectInput[],
  period: WorkloadPeriodKind,
  capacities: SharedCapacity[],
  includeClosed = false,
  days?: WorkloadDaysParam,
  people?: PeopleDirectory | null,
  /**
   * BAO-4 (relance 6, R5-D1 b ; facultatif) : jour du serveur (AAAA-MM-JJ). La règle du retard de l'onglet « Charge » s'applique alors à chaque
   * projet (`computeWorkloadDetailed`, paramètre `remaining`) : un objet ouvert dont la fin (ou la seule date) est avant ce jour est « non planifié ».
   * BAO-5 étape 2 (D15) : les restes à faire de chaque projet (`WorkloadProjectInput.remaining`) sont alors comptés, à partir de ce jour. Absent, `null`
   * ou illisible : ni règle du retard ni reste (inchangé).
   */
  asOf?: string | null,
): SharedWorkload {
  const day = asOf ? usableDate(asOf) : null;
  const NO_REMAINING: ReadonlyMap<string, number> = new Map();
  const remainingOf = (byItem: ReadonlyMap<string, number> | null | undefined): WorkloadRemainingParam => (day !== null ? { asOf: day, byItem: byItem ?? NO_REMAINING } : undefined);
  // RES-PERS (`people`, facultatif) : avec la liste des personnes, un alias est compté avec sa personne dans chaque projet (même règle que l'onglet « Charge »),
  // donc entre projets ; la capacité partagée saisie sous un alias vaut pour la personne (`chooseCapacity`, par unité et par période, jamais additionnée).
  const resolver = personResolver(people);
  const grouped = new Map<string, string>();
  const personNotes: string[] = [];
  if (resolver.hasAliases) {
    const byPerson = new Map<string, SharedCapacity[]>();
    for (const c of capacities) {
      const key = `${c.unit}\u0000${c.period}\u0000${resolver.canonical(c.resource)}`;
      byPerson.set(key, [...(byPerson.get(key) ?? []), c]);
    }
    const chosen: SharedCapacity[] = [];
    for (const entries of byPerson.values()) {
      const first = entries[0]!;
      const name = resolver.canonical(first.resource);
      if (entries.length === 1 && first.resource.trim() === name) {
        chosen.push(first);
        continue;
      }
      const choice = chooseCapacity(name, entries);
      const source = entries.find((e) => e.capacity === choice.capacity) ?? first;
      if (choice.capacity !== null) chosen.push({ ...source, resource: name, capacity: choice.capacity });
      if (first.period === period) {
        personNotes.push(...choice.notes);
        for (const e of entries) if (e.resource.trim() !== name) grouped.set(e.resource.trim(), name);
      }
    }
    capacities = chosen;
  }
  const daysOf = workloadDaysResolver(days, resolver);
  let calendarFallback = 0;
  let unusableDates = 0;
  let reduced = false;
  const status: SharedWorkload['projects'] = [];
  const groups = new Map<string, { periodKeys: Set<string>; resources: Map<string | null, Acc>; unscheduled: SharedContribution[] }>();

  const carriedNotes: string[] = [];
  for (const { project, def, items, carried, assignments, remaining } of projects) {
    const state = financeStateOf(def);
    const config = state.config?.workload;
    if (!config) {
      status.push({
        projectId: project.id,
        projectName: project.name,
        configured: false,
        unit: null,
        reason: state.issues.length ? 'Configuration du module Finance de la méthode invalide.' : 'La méthode du projet ne configure pas la charge.',
      });
      continue;
    }
    status.push({ projectId: project.id, projectName: project.name, configured: true, unit: config.unit, reason: null });
    // Même règle que l'onglet « Charge » du projet, sur la période commune du portefeuille ; BAO-5 étape 2 : avec ses affectations et ses restes à faire.
    const detailed = computeWorkloadDetailed(def, { ...state, config: { ...state.config, workload: { ...config, period } } }, items, {}, carried === undefined ? days : carried, people, assignments ?? undefined, remainingOf(remaining));
    for (const [alias, name] of detailed.grouped) grouped.set(alias, name);
    if (carried !== undefined) carriedNotes.push(carried === null ? carriedUnreadableText(project.name) : carriedText(project.name));
    const w = detailed.summary;
    calendarFallback += detailed.calendarFallback;
    unusableDates += detailed.unusableDates;
    const g = groups.get(config.unit) ?? { periodKeys: new Set<string>(), resources: new Map<string | null, Acc>(), unscheduled: [] as SharedContribution[] };
    groups.set(config.unit, g);
    for (const p of w.periods) g.periodKeys.add(p.key);
    for (const r of w.resources) {
      const acc = g.resources.get(r.resource) ?? { cells: new Map(), loads: new Map(), unscheduled: 0, late: 0, byProject: new Map() };
      g.resources.set(r.resource, acc);
      for (const c of r.cells) {
        if (c.contributions.length === 0) continue;
        const list = acc.cells.get(c.period) ?? [];
        list.push(...c.contributions.map((x) => ({ projectId: project.id, projectName: project.name, ...x })));
        acc.cells.set(c.period, list);
        acc.loads.set(c.period, roundAmount((acc.loads.get(c.period) ?? 0) + c.load));
      }
      acc.unscheduled = roundAmount(acc.unscheduled + r.unscheduled);
      acc.late = roundAmount(acc.late + (r.late ?? 0));
      if (r.total > 0) acc.byProject.set(project.id, { projectId: project.id, projectName: project.name, total: r.total });
    }
    // Mandat D-288, tranche l4-1 (EXT-C-a) : le reste en retard est marqué, pour être listé à part de la charge sans date.
    g.unscheduled.push(...w.unscheduled.map((x) => ({ projectId: project.id, projectName: project.name, ...x, ...(detailed.lateItems.has(x.itemId) ? { late: true as const } : {}) })));
  }

  const capacityOf = (unit: string, resource: string | null): number | null =>
    resource === null ? null : capacities.find((c) => c.unit === unit && c.period === period && c.resource === resource)?.capacity ?? null;

  const alerts: SharedWorkload['alerts'] = [];
  const out: SharedWorkloadGroup[] = [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'fr'))
    .map(([unit, g]) => {
      const keys = [...g.periodKeys].map((k) => (period === 'week' ? k : `${k}-01`)).sort();
      const periods = keys.length ? periodsBetween(period, keys[0]!, keys[keys.length - 1]!) : [];
      // Ressources ayant une capacité partagée dans cette unité et cette période, même sans charge.
      for (const c of capacities) if (c.unit === unit && c.period === period && !g.resources.has(c.resource)) g.resources.set(c.resource, { cells: new Map(), loads: new Map(), unscheduled: 0, late: 0, byProject: new Map() });
      const resources: SharedResource[] = [...g.resources.entries()]
        .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b, 'fr')))
        .map(([resource, acc]) => {
          const capacity = capacityOf(unit, resource);
          const resourceDays = daysOf(resource);
          // Capacité partagée de la période : la capacité saisie réduite des jours non travaillés de la ressource ; absente de la cellule tant que la période est pleine.
          // Une seule règle pour les cellules et pour la période du jour du serveur (mandat D-288, tranche l4-1).
          const capacityOfPeriod = (p: WorkloadPeriod): { judged: number | null; periodCapacity: number | null; isReduced: boolean } => {
            const periodCapacity = capacity === null || acc.byProject.size === 0 ? null : resourceDays.capacity(capacity, period, p);
            const isReduced = capacity !== null && periodCapacity !== null && periodCapacity < capacity - 1e-9;
            return { judged: isReduced ? periodCapacity! : capacity, periodCapacity, isReduced };
          };
          const cells = periods.map((p) => {
            const contributions = acc.cells.get(p.key) ?? [];
            const load = acc.loads.get(p.key) ?? 0;
            const { judged, periodCapacity, isReduced } = capacityOfPeriod(p);
            if (isReduced) reduced = true;
            const overload = isOverload(load, judged);
            if (overload) {
              const projectsCount = new Set(contributions.map((x) => x.projectId)).size;
              alerts.push({
                unit,
                resource: resource!,
                period: p.key,
                message: isReduced
                  ? `Surcharge : ${resource} — ${p.label} : ${formatAmount(load)} ${unit} sur ${plural(projectsCount, 'projet', 'projets')} pour une capacité partagée de la période de ${formatAmount(judged!)} ${unit} (${formatAmount(capacity!)} ${unit} saisis, réduits des jours non travaillés) (dépassement de ${formatAmount(load - judged!)} ${unit}).`
                  : `Surcharge : ${resource} — ${p.label} : ${formatAmount(load)} ${unit} sur ${plural(projectsCount, 'projet', 'projets')} pour une capacité partagée de ${formatAmount(judged!)} ${unit} (dépassement de ${formatAmount(load - judged!)} ${unit}).`,
              });
            }
            const available = periodAvailable(load, judged);
            return { period: p.key, load, overload, contributions, ...(isReduced ? { capacity: periodCapacity! } : {}), ...(available !== null ? { available } : {}) };
          });
          // Mandat D-288, tranche l4-1 (EXT-C-a, L4.9-e) : période du jour du serveur — même charge et même capacité de période que sa cellule,
          // calculées par la même règle quand la période n'a aucune charge (hors du tableau) ; jamais sans le jour du serveur.
          let current: SharedCurrentPeriod | null = null;
          if (day !== null) {
            const p = periodOf(period, day);
            const load = acc.loads.get(p.key) ?? 0;
            const { judged } = capacityOfPeriod(p);
            current = { label: p.label, load, capacity: judged, available: periodAvailable(load, judged) };
          }
          const byProject = [...acc.byProject.values()].sort((a, b) => a.projectName.localeCompare(b.projectName, 'fr'));
          return {
            resource,
            label: resource ?? 'Sans ressource',
            capacity,
            cells,
            total: roundAmount(byProject.reduce((a, x) => a + x.total, 0)),
            unscheduled: acc.unscheduled,
            ...(acc.late > 0 ? { late: acc.late } : {}),
            ...(current ? { current } : {}),
            overloadedPeriods: cells.filter((c) => c.overload).length,
            byProject,
            ...(acc.byProject.size > 0 ? { days: resourceDays.days } : {}),
          };
        });
      return { unit, periods, resources, unscheduled: g.unscheduled };
    });

  const periodWord = period === 'week' ? 'semaine' : 'mois';
  const configured = status.filter((s) => s.configured).length;
  const fallbackText = workloadFallbackText(calendarFallback);
  const unusableText = workloadUnusableDatesText(unusableDates);
  return {
    period,
    includeClosed,
    groups: out,
    projects: status,
    alerts,
    nameWarnings: out.flatMap((g) => nameWarnings(g, people)),
    explanations: [
      `Charge d’une ressource par ${periodWord} = somme, sur ${plural(configured, 'projet dont la méthode configure', 'projets dont la méthode configure')} la charge, de la charge calculée par la règle de l’onglet « Charge » de chaque projet (${days === null ? 'répartition au prorata des jours du calendrier (jours de travail non lus)' : 'répartition au prorata des jours de travail de la ressource'} entre début et fin ; une seule date : charge entière dans sa période ; aucune date : « non planifiée »).`,
      // Phrase de la capacité : seulement si une capacité s'applique au tableau rendu (même unité, même période ; D-174), comme le recalcul du filtre d'accès.
      ...(days === null ? [] : [WORKLOAD_DAYS_TEXT, ...(reduced || capacities.some((c) => c.period === period && groups.has(c.unit)) ? [WORKLOAD_CAPACITY_TEXT] : [])]),
      ...carriedNotes,
      ...(fallbackText ? [fallbackText] : []),
      ...(unusableText ? [unusableText] : []),
      ...[...grouped.entries()].sort(([a], [b]) => a.localeCompare(b, 'fr')).map(([alias, name]) => groupedText(alias, name)),
      ...personNotes,
      includeClosed ? 'Tous les projets sont retenus, y compris clôturés et archivés.' : 'Seuls les projets actifs sont retenus.',
      // R-a (D-265) : la règle de l'onglet « Charge » (`computeWorkloadDetailed`) exclut toujours les terminés ; `includeDone` n'y a plus d'effet.
      // BAO-4 (relance 6, R5-D1 b) : avec le jour du serveur, la règle du retard de l'onglet « Charge » ; BAO-5 étape 2 (D15) : et ses restes à faire.
      day !== null
        ? `Seuls les objets non terminés comptent : un objet qui a des temps passés ou un reste à faire réestimé (onglet « Temps ») compte pour son reste à faire, les autres pour leur charge saisie, en entier ; objets terminés et annulés exclus ; un objet non terminé dont la fin (ou la seule date) est avant le ${formatDateFr(day)} est compté « non planifié », comme dans l’onglet « Charge » du projet.`
        : 'Seule la charge saisie des objets non terminés compte, en entier (pas de « reste à faire » calculé) : objets terminés et annulés exclus.',
      // Mandat D-288, tranche l4-1 (EXT-C-a, L4.9-e) : disponible de la période et reste en retard, dits à part.
      ...(day !== null
        ? [
            `Disponible = capacité partagée de la période moins la charge prévue sur le plan (négatif : surcharge) ; « ${period === 'week' ? 'cette semaine' : 'ce mois-ci'} » est la période du ${formatDateFr(day)}. Le reste en retard (fin passée) n’y est pas compté : il est dit à part, « à replanifier », et attend un arbitrage dans l’onglet « Temps » de son projet, section « À replanifier ». La charge sans date reste « non planifiée ».`,
          ]
        : []),
      'Les charges d’unités différentes ne sont jamais additionnées : un tableau par unité.',
      `Surcharge = charge de la période supérieure à la capacité partagée ${days === null ? 'saisie ici pour la ressource' : 'de la période : la capacité saisie ici pour la ressource, réduite de ses jours non travaillés'} (dans l’unité du tableau, par ${periodWord}). Les capacités saisies dans l’onglet « Charge » de chaque projet ne sont pas reprises : elles ne valent que pour ce projet.`,
      'Charge d’une cellule = somme des cellules affichées dans l’onglet « Charge » de chaque projet (mêmes arrondis au centième).',
      'Ressource = valeur libre du champ, comparée à l’écriture exacte après suppression des espaces de bord, faute de comptes utilisateurs : un même nom dans plusieurs projets est additionné (homonymie possible) et des écritures voisines ne le sont pas ; les deux cas sont signalés.',
    ],
  };
}

/**
 * Mandat D-288, tranche l4-1 (EXT-C-a, L4.9-e) : phrase de la période du jour du serveur pour une ressource — disponible sur le plan (capacité
 * partagée de la période moins la charge prévue), surcharge, ou disponible non calculé faute de capacité. Les nombres viennent du calcul.
 */
export function currentPeriodText(current: SharedCurrentPeriod, unit: string, kind: WorkloadPeriodKind): string {
  const when = kind === 'week' ? 'Cette semaine' : 'Ce mois-ci';
  const load = `${formatAmount(current.load)} ${unit}`;
  if (current.capacity === null || current.available === null) return `${when} : charge prévue ${load} ; disponible non calculé, faute de capacité partagée saisie.`;
  const detail = `(capacité partagée ${formatAmount(current.capacity)} ${unit}, charge prévue ${load})`;
  return current.available >= 0
    ? `${when} : ${formatAmount(current.available)} ${unit} disponible sur le plan ${detail}.`
    : `${when} : aucun disponible sur le plan, surcharge de ${formatAmount(-current.available)} ${unit} ${detail}.`;
}

/** Mandat D-288, tranche l4-1 (EXT-C-a) : phrase du reste en retard d'une ressource (part de la charge non planifiée), `null` si aucun. */
export function lateRemainingText(late: number | undefined, unit: string): string | null {
  if (!late || late <= 0) return null;
  return `${formatAmount(late)} ${unit} à replanifier : reste en retard (fin passée), compté « non planifié », non inclus dans le disponible.`;
}
