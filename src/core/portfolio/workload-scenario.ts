/**
 * Simulation d'un arbitrage de charge entre projets (mandat D-288, tranche l4-2 ; L4.9-b, L4.9-c, L4.9-d, L4.9-f, EXT-C-b ; UC-18, UC-21).
 * Noyau pur, sans base, sans horloge : il **n'écrit rien**. Les changements (report, réaffectation ou renfort, reprise du retard) sont appliqués
 * à une **copie en mémoire** des éléments, puis la charge partagée est recalculée par la règle existante (`computeSharedWorkload`, qui emploie la
 * règle de l'onglet « Charge » de chaque projet) : aucune règle de charge nouvelle, l'état actuel et chaque scénario sont comptés de la même façon.
 *
 * Règles reprises, jamais recopiées :
 * - **report** : règles du lissage (`levelExclusion` : ni terminé, ni annulé, ni jalon, ni sans début ou sans fin, ni parent, ni charge qui ne suit
 *   pas ses dates) ; décalage de `n` jours de travail de la personne responsable, sinon de l'équipe (`shifted`, comme le Gantt et le lissage) ;
 *   tâches qui suivent dans le même projet repoussées par le plan du Gantt (`planSuccessorShift`) ; un lien vers un autre projet n'est jamais suivi
 *   (élément dit « touché », non déplacé) ; un élément déjà commencé est simulé, mais la réponse 7 du propriétaire (D-274) est rappelée s'il pousse
 *   une autre tâche ou la fin du projet ;
 * - **réaffectation** : la part de la personne visée (champ personne et parts d'affectation BAO-5) passe à une autre personne, en entier ou en partie
 *   (renfort : une part d'affectation, comme l'onglet « Ressources » d'un projet) ; la charge est recomptée avec les jours de la nouvelle personne ;
 * - **reprise du retard** : seulement un élément dont le reste est **en retard** selon la règle de la charge (`late` de la charge partagée : la même
 *   règle que l'onglet « Charge » et que la liste « En retard, à replanifier ») ; son reste est replacé du jour du serveur à la fin de la période en
 *   cours, ou des suivantes (dernier jour de travail de la personne responsable).
 *
 * Accès : l'appelant ne donne que les éléments lus (même règle que la charge partagée) ; un élément non lu ou inconnu est refusé par la même phrase.
 *
 * Tranche l4-3 (L4.9-g, EXT-C-c) : chaque scénario dit aussi ce que son application écrirait (`writes`), **par différence** entre la copie et les
 * éléments lus — une écriture par élément changé (champs changés avec leur valeur lue, parts d'affectation avant et après), dans l'ordre de sa
 * première modification ; aucune pour un changement refusé ; les éléments donnés ne sont jamais modifiés. Le noyau n'écrit toujours rien : l'écran
 * applique ces écritures (`renderer/features/portfolio/scenario-writes.ts`) après une nouvelle simulation identique.
 *
 * Tranche l4-4b (S10-b) : changement `slip` — les éléments d'un glissement inter-projets sont placés aux dates **du plan du glissement**
 * (`simulateDependencySlip`, la seule règle du glissement ; jamais recalculées ici par le report), écrites dans la copie par `writeSpan` ; un élément
 * non lu ou d'une autre unité n'est ni compté ni nommé ; toutes les personnes qui portent une part des éléments déplacés entrent dans la
 * comparaison. Une option qui contient un glissement n'a **aucune écriture** (`writes` vide) : il n'existe aucun chemin d'application.
 */
import { codedRef, withProjectCode } from '../domain/qualified-ref';
import type { Item } from '../contracts/entities';
import type { WorkloadPeriodKind } from '../contracts/api/finance';
import type {
  SharedCapacity,
  SharedResource,
  SharedWorkload,
  WorkloadScenarioCandidate,
  WorkloadScenarioChange,
  WorkloadScenarioFigures,
  WorkloadScenarioMove,
  WorkloadScenarioOption,
  WorkloadScenarioPart,
  WorkloadScenarioPerson,
  WorkloadScenarioProject,
  WorkloadScenarioRequest,
  WorkloadScenarioResult,
  WorkloadScenarioWrite,
} from '../contracts/api/portfolio';
import { formatDateFr, isIsoDate } from '../domain/dates';
import { halvesChange, halvesOf, WHOLE_DAYS, type DayHalves } from '../domain/day-halves';
import { dayAfter, isMilestoneType, lastWorkdayAtOrBefore, shifted } from '../domain/link-timing';
import { findType } from '../domain/method-model';
import { shiftTree } from '../domain/parent-links';
import { planSuccessorShift, type ShiftLink } from '../domain/successor-shift';
import { plannedFinish } from '../domain/wbs-rollup';
import type { WorkCalendar } from '../domain/workdays';
import { pushTo } from '../domain/grouping';
import { formatAmount, periodOf, roundAmount, usableDate, workloadDateKeys, workloadDaysResolver, type WorkloadDaysParam } from '../finance';
import { levelExclusion, levelTasksOf, type LevelTask } from '../leveling/leveling';
import { EXCLUSION_WORDS } from '../leveling/messages';
import { personResolver, type PeopleDirectory } from '../people';
import { computeSharedWorkload, financeStateOf, type WorkloadProjectInput } from './workload';

/** Ce que la simulation lit : les mêmes entrées que la charge partagée, plus les liens de dépendance entre éléments lus. */
export interface WorkloadScenarioBase {
  projects: WorkloadProjectInput[];
  period: WorkloadPeriodKind;
  capacities: SharedCapacity[];
  includeClosed: boolean;
  days?: WorkloadDaysParam;
  people?: PeopleDirectory | null;
  /** Jour du serveur (AAAA-MM-JJ) : règle du retard, reste à faire, période en cours ; `null` : ni retard ni reprise. */
  asOf: string | null;
  /** Liens de dépendance (pred → succ) entre éléments lus ; `external` : l'autre extrémité est dans un autre projet. */
  links?: readonly (ShiftLink & { projectIds?: readonly string[] })[];
}

/** Phrases de la simulation (une seule source pour l'écran, le guide et les essais). */
export const SCENARIO_NOTHING_WRITTEN = 'Simulation : rien n’est écrit. Projets, éléments, personnes et capacités restent inchangés tant que vous n’appliquez pas un scénario.';
export const SCENARIO_UNKNOWN_ITEM = 'élément introuvable';
export const SCENARIO_RULES: readonly string[] = [
  SCENARIO_NOTHING_WRITTEN,
  'Chaque scénario est recalculé par la règle de la charge partagée (celle de la rubrique « Charge » de chaque projet) : mêmes capacités, mêmes jours de travail, même règle du retard.',
  'Report : l’élément est repoussé d’un nombre de jours de travail de sa personne responsable (sinon de l’équipe), comme dans le Gantt et le lissage ; les tâches qui le suivent dans le même projet sont repoussées juste assez ; un lien vers un autre projet n’est jamais suivi et l’élément de l’autre projet est signalé.',
  'Réaffectation : la part que la personne porte sur l’élément passe à une autre personne, en entier ou en partie (renfort, part d’affectation) ; elle est comptée avec les jours de la nouvelle personne.',
  'Reprise du retard : le reste d’un élément en retard est replacé du jour du serveur à la fin de la période en cours (ou des suivantes) ; la surcharge qui en résulte tient compte des autres charges de la personne.',
];

/** Un élément commencé ne se repousse seul que sans toucher aux autres tâches ni à la fin du projet (D-274) : sinon, la personne confirme. */
const D274_STARTED =
  'Élément déjà commencé : ce report repousse d’autres tâches ou la fin du projet.';

type Assign = { resource: string; percent: number };

interface Working {
  input: WorkloadProjectInput;
  items: Item[];
  assignments: Map<string, Assign[]>;
  /** Éléments dont les dates ou la personne ont changé : avant (copie de l'élément d'origine). */
  touched: Set<string>;
}

const span = (s: { start: string | null; end: string | null }): string =>
  s.start && s.end && s.start !== s.end ? `du ${formatDateFr(s.start)} au ${formatDateFr(s.end)}` : s.end || s.start ? `le ${formatDateFr(s.end ?? s.start)}` : 'sans date';
/** Quantité (jours, heures) : pluriel à partir de deux, nombre écrit à la française — pas la règle des nombres entiers de `domain/text.ts`. */
const amount = (n: number, one: string, many: string) => `${formatAmount(n)} ${n >= 2 ? many : one}`;

/** Clé du champ personne de la charge d'un type (`resourceField`, sinon rôle « personne responsable »), comme la règle de l'onglet « Charge ». */
function resourceKeyOf(def: WorkloadProjectInput['def'], typeKey: string): string | undefined {
  const cfg = financeStateOf(def).config?.workload?.types.find((t) => t.typeKey === typeKey);
  if (!cfg) return undefined;
  return cfg.resourceField ?? findType(def, typeKey)?.roles?.assignee;
}

/**
 * Tranche l4-4b, relance 1 (C1) : personne nommée qui porte la charge d'un élément, lue par la même règle que la charge (champ `resourceField` de la
 * configuration, sinon rôle « personne responsable ») ; `null` sans charge configurée pour son type ou sans personne saisie. Valeur saisie, non
 * regroupée (le moteur regroupe la personne visée par la liste des personnes).
 */
export function workloadPersonOf(def: WorkloadProjectInput['def'], item: Item): string | null {
  const key = resourceKeyOf(def, item.typeKey);
  const raw = key ? item.fields[key] : null;
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
}

/**
 * Simule un ou deux scénarios pour la personne `request.resource` (unité `request.unit`) et les compare à l'état actuel. `before` : la charge
 * partagée actuelle déjà calculée sur la même base (sinon recalculée).
 */
export function simulateWorkloadScenario(base: WorkloadScenarioBase, request: WorkloadScenarioRequest, before?: SharedWorkload): WorkloadScenarioResult {
  const compute = (projects: WorkloadProjectInput[]) =>
    computeSharedWorkload(projects, base.period, base.capacities, base.includeClosed, base.days, base.people ?? null, base.asOf);
  const current = before ?? compute(base.projects);
  const resolver = personResolver(base.people ?? null);
  const daysOf = workloadDaysResolver(base.days, resolver);
  const focus = resolver.canonical(request.resource.trim());
  const unit = request.unit.trim();
  const day = base.asOf ? usableDate(base.asOf) : null;
  const team = daysOf(null).calendar;

  /** Part (0 à 1) de la personne `who` sur un élément : champ personne (reste hors parts) et parts d'affectation, comme la règle de la charge. */
  const shareOf = (input: WorkloadProjectInput, item: Item, parts: readonly Assign[] | undefined, who: string): number => {
    const key = resourceKeyOf(input.def, item.typeKey);
    const raw = key ? item.fields[key] : null;
    const field = typeof raw === 'string' && raw.trim() ? resolver.canonical(raw.trim()) : null;
    const list = parts ?? [];
    const rest = Math.max(0, 100 - list.reduce((a, p) => a + p.percent, 0));
    let share = field === who ? rest : 0;
    for (const p of list) if (p.resource.trim() && resolver.canonical(p.resource.trim()) === who) share += p.percent;
    return share / 100;
  };

  const lateIds = new Set(current.groups.filter((g) => g.unit === unit).flatMap((g) => g.unscheduled.filter((x) => x.late).map((x) => x.itemId)));

  const unitOf = (input: WorkloadProjectInput): string | null => financeStateOf(input.def).config?.workload?.unit ?? null;
  const tasksOf = (input: WorkloadProjectInput, items: Item[]): LevelTask[] => {
    const config = financeStateOf(input.def).config?.workload;
    return levelTasksOf(
      input.def,
      items,
      config,
      (typeKey) => isMilestoneType(input.def, typeKey),
      (item) => calendarOfItem(input, item),
    );
  };
  /** Jours de la personne responsable de la charge de l'élément, sinon de l'équipe (comme la répartition de sa charge). */
  const calendarOfItem = (input: WorkloadProjectInput, item: Item): WorkCalendar | null => {
    const key = resourceKeyOf(input.def, item.typeKey);
    const raw = key ? item.fields[key] : null;
    const who = typeof raw === 'string' && raw.trim() ? resolver.canonical(raw.trim()) : null;
    return daysOf(who).calendar ?? team;
  };

  /* ------------------------------------------------------------------ Éléments proposés au choix (personne visée) */
  const candidates: WorkloadScenarioCandidate[] = [];
  for (const input of base.projects) {
    if (unitOf(input) !== unit) continue;
    const tasks = new Map(tasksOf(input, input.items).map((t) => [t.id, t]));
    const dateKeys = workloadDateKeys(input.def, financeStateOf(input.def).config!.workload!);
    for (const item of input.items) {
      if (item.deletedAt) continue;
      const share = shareOf(input, item, input.assignments?.get(item.id), focus);
      if (share <= 0) continue;
      const late = lateIds.has(item.id);
      // Charge comptée pour la personne : ses parts dans les cellules, ou son reste en retard (non planifié).
      const planned = roundAmount(
        current.groups
          .filter((g) => g.unit === unit)
          .flatMap((g) => g.resources.filter((r) => r.resource === focus).flatMap((r) => r.cells.flatMap((c) => c.contributions.filter((x) => x.itemId === item.id))))
          .reduce((a, x) => a + x.load, 0),
      );
      const unscheduled = roundAmount(
        current.groups
          .filter((g) => g.unit === unit)
          .flatMap((g) => g.unscheduled.filter((x) => x.itemId === item.id && x.projectId === input.project.id))
          .reduce((a, x) => a + x.load, 0) * share,
      );
      const load = roundAmount(planned + (late ? unscheduled : 0));
      if (!(load > 0)) continue;
      const keys = dateKeys.get(item.typeKey);
      const t = tasks.get(item.id);
      const why = t ? levelExclusion(t, isIsoDate(t.start) && isIsoDate(t.end)) : 'no_dates';
      candidates.push({
        itemId: item.id,
        projectId: input.project.id,
        projectName: input.project.name,
        ...withProjectCode(input.project),
        ref: item.ref,
        title: item.title,
        load,
        late,
        start: keys?.start ? usableDate(item.fields[keys.start]) : null,
        end: keys?.end ? usableDate(item.fields[keys.end]) : null,
        noPostpone: why ? EXCLUSION_WORDS[why] : null,
      });
    }
  }
  candidates.sort((a, b) => Number(b.late) - Number(a.late) || a.projectName.localeCompare(b.projectName, 'fr') || (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0));

  /* ------------------------------------------------------------------ Scénarios */
  const touchedPeople = new Set<string>([focus]);
  const results: { option: WorkloadScenarioOption; after: SharedWorkload }[] = request.options.map((opt) => {
    const work: Working[] = base.projects.map((input) => ({
      input,
      items: input.items.map((i) => ({ ...i, fields: { ...i.fields } })),
      assignments: new Map([...(input.assignments ?? new Map<string, readonly Assign[]>())].map(([k, v]) => [k, v.map((p) => ({ ...p }))])),
      touched: new Set<string>(),
    }));
    const applied: WorkloadScenarioOption['applied'] = [];
    const refused: WorkloadScenarioOption['refused'] = [];
    const moves = new Map<string, WorkloadScenarioMove[]>();
    const affected = new Map<string, WorkloadScenarioProject['affected']>();
    // Tranche l4-3 : ordre de la première modification de chaque élément (écritures dans cet ordre).
    const order: { w: Working; itemId: string }[] = [];
    const touch = (w: Working, itemId: string) => {
      if (!w.touched.has(itemId)) order.push({ w, itemId });
      w.touched.add(itemId);
    };
    const addMove = (projectId: string, m: WorkloadScenarioMove) => pushTo(moves, projectId, m);
    const addAffected = (projectId: string, a: WorkloadScenarioProject['affected'][number]) => {
      const list = affected.get(projectId) ?? [];
      if (!list.some((x) => x.itemId === a.itemId)) list.push(a);
      affected.set(projectId, list);
    };

    // Tranche l4-4b : une option qui contient un glissement n'a aucun chemin d'application (lecture seule) ; ses écritures sont vides.
    const hasSlip = opt.changes.some((c) => c.kind === 'slip');
    // Tranche l4-4b : éléments déplacés par un glissement (lus, de l'unité) ; leurs porteurs entrent dans la comparaison.
    const slipped = new Set<string>();
    opt.changes.forEach((change, index) => {
      const label = `Changement ${index + 1}`;
      // Tranche l4-4b (S10-b) : glissement inter-projets aux dates de son plan (`simulateDependencySlip`), traité avant la recherche d'un élément
      // unique ; jamais recalculé ici. Un élément non lu (absent des éléments donnés) ou d'une autre unité n'est ni compté ni nommé.
      if (change.kind === 'slip') {
        let count = 0;
        for (const m of change.moves) {
          const hit = findItem(work, m.itemId);
          if (!hit || unitOf(hit.w.input) !== unit || slipped.has(hit.item.id)) continue;
          const start = m.start ?? m.end;
          const end = m.end ?? m.start;
          if (start === null || end === null) continue;
          const before = itemSpan(hit.w.input, hit.item);
          writeSpan(hit.w.input, hit.item, start, end);
          touch(hit.w, hit.item.id);
          const after = itemSpan(hit.w.input, hit.item);
          const milestone = isMilestoneType(hit.w.input.def, hit.item.typeKey);
          addMove(hit.w.input.project.id, {
            itemId: hit.item.id,
            ref: hit.item.ref,
            title: hit.item.title,
            role: count === 0 && !milestone ? 'lead' : milestone ? 'milestone' : 'follower',
            before,
            after,
            text: `aux dates du plan du glissement, ${span(after)} (avant : ${span(before)})`,
          });
          count += 1;
          slipped.add(hit.item.id);
        }
        if (count === 0) refused.push({ index, text: `${label} non simulé : aucun élément déplacé de cette unité n’a été trouvé.` });
        else applied.push({ index, text: `Glissement simulé aux dates du plan : ${amount(count, 'élément déplacé', 'éléments déplacés')}.`, warning: null });
        return;
      }
      const found = findItem(work, change.itemId);
      if (!found || unitOf(found.w.input) !== unit) {
        refused.push({ index, text: `${label} non simulé : ${SCENARIO_UNKNOWN_ITEM}.` });
        return;
      }
      const { w, item } = found;
      const name = `${w.input.project.name} · ${codedRef(withProjectCode(w.input.project), item.ref)} ${item.title}`;
      const outcome = applyChange(w, item, change);
      if (typeof outcome === 'string') refused.push({ index, text: `${label} non simulé (${name}) : ${outcome}.` });
      else applied.push({ index, text: `${name} : ${outcome.text}`, warning: outcome.warning });
    });

    /** Applique un changement à la copie ; une phrase de refus, ou ce qui a été simulé. */
    function applyChange(w: Working, item: Item, change: WorkloadScenarioChange): string | { text: string; warning: string | null } {
      const input = w.input;
      const projectId = input.project.id;
      const config = financeStateOf(input.def).config!.workload!;
      if (change.kind === 'reassign') {
        const to = resolver.canonical(change.to.trim());
        if (to === focus) return `${to} est déjà la personne visée`;
        const parts = w.assignments.get(item.id) ?? [];
        const share = Math.round(shareOf(input, item, parts, focus) * 100);
        if (share <= 0) return `${focus} ne porte pas cet élément`;
        const percent = change.percent ?? 100;
        const key = resourceKeyOf(input.def, item.typeKey);
        const raw = key ? item.fields[key] : null;
        const field = typeof raw === 'string' && raw.trim() ? resolver.canonical(raw.trim()) : null;
        const before = field;
        if (percent >= 100 || percent >= share) {
          if (percent < 100 && percent > share) return `${focus} n’en porte que ${share} %`;
          // En entier : la part de la personne (champ personne et ses parts d'affectation) passe à `to`.
          if (field === focus && key) item.fields[key] = to;
          w.assignments.set(
            item.id,
            parts.map((p) => (p.resource.trim() && resolver.canonical(p.resource.trim()) === focus ? { ...p, resource: to } : p)),
          );
        } else {
          // Renfort : `percent` % pris sur la part de la personne (d'abord le reste hors parts si elle tient le champ, puis ses parts), donné à `to`.
          const next = parts.map((p) => ({ ...p }));
          const rest = Math.max(0, 100 - next.reduce((a, p) => a + p.percent, 0));
          let left = percent;
          if (field === focus) left -= Math.min(rest, left);
          for (const p of next) {
            if (left <= 0) break;
            if (!p.resource.trim() || resolver.canonical(p.resource.trim()) !== focus) continue;
            const take = Math.min(p.percent, left);
            p.percent -= take;
            left -= take;
          }
          const mine = next.find((p) => p.resource.trim() && resolver.canonical(p.resource.trim()) === to);
          if (mine) mine.percent += percent;
          else next.push({ resource: to, percent });
          w.assignments.set(item.id, next.filter((p) => p.percent > 0));
        }
        touch(w, item.id);
        touchedPeople.add(to);
        const whole = percent >= 100 || percent >= share;
        const text = whole ? `réaffecté de ${focus} à ${to} (sa part : ${share} %)` : `renfort de ${to} pour ${percent} % (pris sur la part de ${focus}, ${share} %)`;
        const dates = itemSpan(input, item);
        addMove(projectId, { itemId: item.id, ref: item.ref, title: item.title, role: 'lead', before: dates, after: dates, resourceBefore: before, resourceAfter: whole && field === focus ? to : before, text });
        return { text, warning: null };
      }

      if (change.kind === 'catchUp') {
        if (day === null) return 'jour du serveur inconnu : la règle du retard ne s’applique pas';
        if (!lateIds.has(item.id)) return 'son reste n’est pas en retard (fin passée) : rien à reprendre';
        const keys = workloadDateKeys(input.def, config).get(item.typeKey);
        if (!keys?.end && !keys?.start) return 'son type n’a pas de date de charge';
        let p = periodOf(base.period, day);
        for (let i = 1; i < change.periods; i += 1) p = periodOf(base.period, dayAfter(p.end) ?? p.end);
        const cal = calendarOfItem(input, item);
        const lastWork = cal ? lastWorkdayAtOrBefore(cal, p.end) : null;
        const end = lastWork !== null && lastWork >= day ? lastWork : p.end;
        const before = itemSpan(input, item);
        // Début : le jour du serveur ; fin : la fin de la reprise (un type sans fin de charge garde sa seule date, le jour du serveur).
        if (keys.start) item.fields[keys.start] = day;
        if (keys.end) item.fields[keys.end] = end;
        setHalves(item, WHOLE_DAYS);
        touch(w, item.id);
        const after = itemSpan(input, item);
        const what = change.periods === 1 ? (base.period === 'week' ? 'cette semaine' : 'ce mois-ci') : `${change.periods} ${base.period === 'week' ? 'semaines' : 'mois'} à partir de ${base.period === 'week' ? 'cette semaine' : 'ce mois-ci'}`;
        const text = `reste en retard repris ${what}, ${span(after)} (fin d’avant : ${span(before)})`;
        addMove(projectId, { itemId: item.id, ref: item.ref, title: item.title, role: 'lead', before, after, text });
        return { text, warning: null };
      }

      // Report de `workdays` jours de travail (règles du lissage).
      const tasks = tasksOf(input, w.items);
      const task = tasks.find((t) => t.id === item.id);
      if (!task) return SCENARIO_UNKNOWN_ITEM;
      const why = levelExclusion(task, isIsoDate(task.start) && isIsoDate(task.end));
      if (why) return `il ne peut pas être repoussé (${EXCLUSION_WORDS[why]})`;
      if (team === null) return 'jours de travail non lus : aucun report en jours de travail ne peut être simulé';
      const cal = task.calendar ?? team;
      const next = shifted(cal, { start: task.start!, end: task.end!, milestone: task.milestone, halves: task.halves }, change.workdays);
      if (next === null) return 'le report sortirait des années 2000 à 2999';
      const { start, end } = next;
      const ids = new Set(w.items.map((i) => i.id));
      const links: ShiftLink[] = (base.links ?? [])
        .filter((l) => ids.has(l.pred) || ids.has(l.succ))
        .map((l) => ({ pred: l.pred, succ: l.succ, ...(l.type ? { type: l.type } : {}), ...(l.lag ? { lag: l.lag } : {}), ...(!ids.has(l.pred) || !ids.has(l.succ) ? { external: true } : {}) }));
      // Un lien posé sur un parent vaut pour ses sous-éléments, comme dans le Gantt (D-1237).
      const tree = shiftTree(new Map(tasks.map((t) => [t.id, t.parentId ?? null])), links, new Set(tasks.filter((t) => t.category !== 'cancelled').map((t) => t.id)));
      const plan = planSuccessorShift({
        moved: { id: item.id, start, end, halves: next.halves },
        tasks: tasks.map((t) => ({ id: t.id, start: t.start, end: t.end, milestone: t.milestone, category: t.category, started: t.started ?? false, calendar: t.calendar, constraint: t.constraint ?? null, halves: t.halves })),
        links: tree.links,
        bars: tree.bars,
        calendar: team,
        projectItemIds: ids,
      });
      if (plan.status === 'cycle') return 'il est pris dans une boucle de dépendances';
      if (plan.status === 'too_many') return `plus de ${plan.max} tâches qui suivent seraient repoussées`;
      if (plan.status === 'no_calendar') return 'jours de travail de l’équipe non lus';
      const endBefore = projectEnd(input, w.items);
      const before = { start: task.start, end: task.end };
      writeSpan(input, item, start, end);
      touch(w, item.id);
      const text = `repoussé de ${amount(change.workdays, 'jour de travail', 'jours de travail')}, ${span({ start, end })} (avant : ${span(before)})`;
      addMove(projectId, { itemId: item.id, ref: item.ref, title: item.title, role: 'lead', before, after: { start, end }, text });
      for (const s of plan.shifts) {
        const follower = w.items.find((i) => i.id === s.id);
        const t = tasks.find((x) => x.id === s.id);
        if (!follower || !t) continue;
        writeSpan(input, follower, s.start, s.end);
        if (s.halves) setHalves(follower, s.halves);
        touch(w, follower.id);
        addMove(projectId, {
          itemId: follower.id,
          ref: follower.ref,
          title: follower.title,
          role: t.milestone ? 'milestone' : 'follower',
          before: { start: t.start, end: t.end },
          after: { start: s.start, end: s.end },
          text: `${t.milestone ? 'jalon repoussé' : 'tâche qui suit repoussée'} de ${amount(s.days, 'jour de travail', 'jours de travail')}, ${span({ start: s.start, end: s.end })} (avant : ${span({ start: t.start, end: t.end })})`,
        });
      }
      for (const k of plan.kept) {
        const other = findItem(work, k.id);
        if (!other) continue;
        const where = other.w.input.project.id;
        addAffected(where, {
          itemId: k.id,
          ref: other.item.ref,
          title: other.item.title,
          text:
            k.reason === 'other_project'
              ? `dépend de ${codedRef(withProjectCode(input.project), item.ref)} (${input.project.name}) : non repoussé (un lien vers un autre projet n’est jamais suivi), à vérifier`
              : `tâche qui suit non repoussée (${keptWords[k.reason] ?? k.reason}), à vérifier`,
        });
      }
      const endAfter = projectEnd(input, w.items);
      const started = task.category === 'active' || (day !== null && task.start! < day);
      const warning = started && (plan.shifts.length > 0 || (endBefore !== null && endAfter !== null && endAfter > endBefore)) ? D274_STARTED : null;
      return { text, warning };
    }

    const afterInputs: WorkloadProjectInput[] = work.map((w) => ({ ...w.input, items: w.items, assignments: w.assignments }));
    const after = compute(afterInputs);
    // Tranche l4-4b : toute personne qui porte une part d'un élément glissé, aujourd'hui ou après (champ personne et parts d'affectation, tels que
    // la règle de la charge les compte), entre dans la comparaison.
    if (slipped.size > 0) for (const who of carriersOf([current, after], unit, slipped)) touchedPeople.add(who);
    const projects: WorkloadScenarioProject[] = work
      .filter((w) => moves.has(w.input.project.id) || affected.has(w.input.project.id))
      .map((w) => ({
        projectId: w.input.project.id,
        projectName: w.input.project.name,
        endBefore: projectEnd(w.input, w.input.items),
        endAfter: projectEnd(w.input, w.items),
        moves: moves.get(w.input.project.id) ?? [],
        affected: affected.get(w.input.project.id) ?? [],
      }));
    const writes = hasSlip ? [] : scenarioWrites(order, (name) => resolver.canonical(name));
    return { option: { applied, refused, projects, alerts: after.alerts.filter((a) => a.unit === unit).length, writes }, after };
  });

  /* ------------------------------------------------------------------ Comparaison par personne */
  const states = [current, ...results.map((r) => r.after)];
  const others = [...touchedPeople].filter((p) => p !== focus).sort((a, b) => a.localeCompare(b, 'fr'));
  const persons: WorkloadScenarioPerson[] = [focus, ...others].map((who) => personRow(who, unit, states, base.capacities, base.period));

  return {
    resource: focus,
    unit,
    candidates,
    persons,
    alerts: current.alerts.filter((a) => a.unit === unit).length,
    options: results.map((r) => r.option),
    explanations: [...SCENARIO_RULES],
  };
}

const keptWords: Record<string, string> = {
  started: 'déjà commencée',
  done: 'terminée',
  cancelled: 'annulée',
  no_dates: 'sans dates',
  outside_view: 'hors des éléments lus',
  other_project: 'dans un autre projet',
  out_of_range: 'hors des années 2000 à 2999',
  constraint: 'tenue par sa contrainte de date',
};

const asText = (v: unknown): string | null => (v === null || v === undefined || v === '' ? null : typeof v === 'string' ? v : JSON.stringify(v));
/** Parts fusionnées par personne (nom canonique), dans l'ordre de la première part, parts nulles retirées. */
function mergedParts(list: readonly Assign[], canonical: (name: string) => string): WorkloadScenarioPart[] {
  const out: WorkloadScenarioPart[] = [];
  for (const p of list) {
    const name = p.resource.trim() ? canonical(p.resource.trim()) : '';
    if (!name || !(p.percent > 0)) continue;
    const same = out.find((x) => x.resource === name);
    if (same) same.percent = roundAmount(same.percent + p.percent);
    else out.push({ resource: name, percent: p.percent });
  }
  return out;
}
const partsKey = (list: readonly WorkloadScenarioPart[]): string => JSON.stringify(list.map((p) => `${p.resource}\u0000${p.percent}`).sort());

/**
 * Tranche l4-3 (L4.9-g) : écritures d'un scénario, par différence entre la copie et l'élément lu, dans l'ordre de la première modification. Un élément
 * revenu à l'identique n'est pas écrit. Lecture pure : ni la copie ni les éléments donnés ne sont modifiés.
 */
function scenarioWrites(order: readonly { w: Working; itemId: string }[], canonical: (name: string) => string): WorkloadScenarioWrite[] {
  const writes: WorkloadScenarioWrite[] = [];
  for (const { w, itemId } of order) {
    const original = w.input.items.find((i) => i.id === itemId);
    const copy = w.items.find((i) => i.id === itemId);
    if (!original || !copy) continue;
    const fields: Record<string, string> = {};
    const before: Record<string, string | null> = {};
    for (const key of Object.keys(copy.fields)) {
      const now = copy.fields[key];
      if (JSON.stringify(original.fields[key] ?? null) === JSON.stringify(now ?? null)) continue;
      fields[key] = typeof now === 'string' ? now : JSON.stringify(now ?? null);
      before[key] = asText(original.fields[key]);
    }
    const partsBefore = (w.input.assignments?.get(itemId) ?? []).map((p) => ({ resource: p.resource, percent: p.percent }));
    const partsAfter = mergedParts(w.assignments.get(itemId) ?? [], canonical);
    const partsChanged = partsKey(mergedParts(partsBefore, canonical)) !== partsKey(partsAfter);
    const halved = halvesChange(original, halvesOf(copy) ?? WHOLE_DAYS);
    if (Object.keys(fields).length === 0 && !partsChanged && !halved.halves) continue;
    writes.push({
      projectId: w.input.project.id,
      projectName: w.input.project.name,
      ...withProjectCode(w.input.project),
      itemId,
      ref: original.ref,
      title: original.title,
      rev: original.rev,
      fields,
      before,
      ...halved,
      ...(partsChanged ? { parts: { before: partsBefore, after: partsAfter } } : {}),
    });
  }
  return writes;
}

/** Tranche l4-4b : personnes (nom de la charge partagée) qui portent une part des éléments `ids` dans l'unité, dans l'un des états donnés. */
function carriersOf(states: readonly SharedWorkload[], unit: string, ids: ReadonlySet<string>): string[] {
  const out = new Set<string>();
  for (const s of states)
    for (const g of s.groups)
      if (g.unit === unit)
        for (const r of g.resources) if (r.resource !== null && r.cells.some((c) => c.contributions.some((x) => ids.has(x.itemId) && x.load > 0))) out.add(r.resource);
  return [...out];
}

function findItem(work: Working[], itemId: string): { w: Working; item: Item } | null {
  for (const w of work) {
    const item = w.items.find((i) => i.id === itemId && !i.deletedAt);
    if (item) return { w, item };
  }
  return null;
}

/** Dates de la charge d'un élément (champs du bloc de charge, sinon rôles), lisibles par la charge. */
function itemSpan(input: WorkloadProjectInput, item: Item): { start: string | null; end: string | null } {
  const config = financeStateOf(input.def).config?.workload;
  const keys = config ? workloadDateKeys(input.def, config).get(item.typeKey) : undefined;
  return { start: keys?.start ? usableDate(item.fields[keys.start]) : null, end: keys?.end ? usableDate(item.fields[keys.end]) : null };
}

/** Écrit, dans la copie, une période du planning (rôles début, échéance, date unique), seulement dans les champs déjà datés. */
export function writeSpan(input: Pick<WorkloadProjectInput, 'def'>, item: Item, start: string, end: string): void {
  const roles = findType(input.def, item.typeKey)?.roles;
  if (!roles) return;
  if (roles.start && isIsoDate(item.fields[roles.start])) item.fields[roles.start] = start;
  if (roles.due && isIsoDate(item.fields[roles.due])) item.fields[roles.due] = end;
  if (roles.date && isIsoDate(item.fields[roles.date])) item.fields[roles.date] = end;
}

/** Pose, dans la copie, ces demi-journées (D-1368). */
function setHalves(item: Item, halves: DayHalves): void {
  delete item.startHalf;
  delete item.endHalf;
  if (halves.start) item.startHalf = true;
  if (halves.end) item.endHalf = true;
}

/** Fin d'un projet vue par la simulation : celle du Gantt (`plannedFinish`), un parent finit avec ses sous-éléments ; `null` sans élément daté. */
export const projectEnd = (input: Pick<WorkloadProjectInput, 'def'>, items: readonly Item[]): string | null => plannedFinish(input.def, items);

/** Chiffres d'une personne dans un état de la charge partagée (ressource absente : aucune charge). */
export function scenarioFigures(r: SharedResource | undefined, capacity: number | null): WorkloadScenarioFigures {
  if (!r) return { capacity, current: null, total: 0, unscheduled: 0, late: 0, overloadedPeriods: 0, overload: 0 };
  return {
    capacity: r.capacity,
    current: r.current ?? null,
    total: r.total,
    unscheduled: r.unscheduled,
    late: r.late ?? 0,
    overloadedPeriods: r.overloadedPeriods,
    overload: roundAmount(r.cells.filter((c) => c.overload).reduce((a, c) => a + (c.available !== undefined ? -c.available : 0), 0)),
  };
}

function personRow(who: string, unit: string, states: SharedWorkload[], capacities: readonly SharedCapacity[], period: WorkloadPeriodKind): WorkloadScenarioPerson {
  const rows = states.map((s) => s.groups.find((g) => g.unit === unit)?.resources.find((r) => r.resource === who));
  const entered = capacities.find((c) => c.unit === unit && c.period === period && c.resource === who)?.capacity ?? null;
  const labels = new Map<string, string>();
  for (const s of states) for (const g of s.groups) if (g.unit === unit) for (const p of g.periods) labels.set(p.key, p.label);
  const keys = [...new Set(rows.flatMap((r) => (r ? r.cells.filter((c) => c.load > 0).map((c) => c.period) : [])))].sort();
  const periods = keys.map((key) => {
    const cells = rows.map((r) => r?.cells.find((c) => c.period === key));
    const withCapacity = cells.find((c) => c !== undefined);
    const firstRow = rows.find((r) => r !== undefined);
    const capacity = withCapacity?.capacity ?? firstRow?.capacity ?? entered;
    return { period: key, label: labels.get(key) ?? key, loads: cells.map((c) => c?.load ?? 0), overloads: cells.map((c) => c?.overload ?? false), capacity };
  });
  return { resource: who, figures: rows.map((r) => scenarioFigures(r, entered)), periods };
}

/** Phrase d'une personne dans un état : charge de la période en cours, disponible ou surcharge, retard, périodes en surcharge. */
export function scenarioFiguresText(f: WorkloadScenarioFigures, unit: string, kind: WorkloadPeriodKind): string {
  const when = kind === 'week' ? 'cette semaine' : 'ce mois-ci';
  const cur = f.current;
  const now =
    cur === null
      ? ''
      : cur.available === null
        ? `${when} : ${formatAmount(cur.load)} ${unit} prévus ; `
        : cur.available >= 0
          ? `${when} : ${formatAmount(cur.load)} ${unit} prévus, ${formatAmount(cur.available)} ${unit} disponible ; `
          : `${when} : ${formatAmount(cur.load)} ${unit} prévus, surcharge de ${formatAmount(-cur.available)} ${unit} ; `;
  const late = f.late > 0 ? `${formatAmount(f.late)} ${unit} en retard ; ` : '';
  const over = f.overloadedPeriods > 0 ? `${f.overloadedPeriods} période${f.overloadedPeriods > 1 ? 's' : ''} en surcharge (${formatAmount(f.overload)} ${unit} de dépassement)` : 'aucune surcharge';
  return `${now}${late}${over}.`;
}
