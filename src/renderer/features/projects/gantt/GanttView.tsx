/**
 * Vue Gantt d'un Planning (BAO-3, UC-16 ; UC-20 en lecture pour les jalons de phase). Le dessin est celui de SVAR React Gantt (édition gratuite, MIT,
 * `docs/DEPENDENCIES.md`) ; tout le reste vient du produit :
 * - période d'un élément : `planningSpan`, la même règle que la frise ; filtre commun des vues : `useViewFilter` ;
 * - dépendances : liens `depends_on` lus par `links.list`, écrits par `links.create` / `links.update` / `links.delete` ; quatre types et un décalage
 *   (GANTT-LIENS, D-258), à la souris (les quatre bouts de SVAR, table `SVAR_TO_TYPE`) et au clavier (formulaire, « Changer… ») ;
 * - chemin critique et marges : `criticalPath` du noyau, chaque élément sur les jours de la personne en charge (`loadDueDays`, relance 1, D-256), sinon
 *   sur ceux de l'équipe (`loadTeamCalendar`, aussi pour les hachures) ; l'origine des jours est dite sur chaque ligne ; aucune fonction PRO de SVAR ;
 * - dates : `items.update` avec `rev`, puis « Annuler » (`gantt-write.ts`) ; un geste qui bouge un élément (ou un lien ajouté ou changé ici) repousse
 *   juste assez ses successeurs non commencés, non terminés et non annulés (`successor-shift.ts` du noyau, `gantt-shift.ts`), jamais avancés (D-258), en un seul
 *   « Annuler » ;
 * - gestes : selon `projectWritable` et `isCopy` ; sinon lecture seule, dite par une phrase.
 * Accessibilité : une liste lisible au lecteur d'écran donne chaque ligne (début, fin, durée, marges, critique, prédécesseurs) ; Alt + flèches y déplacent
 * et allongent d'un jour de travail ; chaque changement est annoncé dans une zone `aria-live` ; « Annuler » est un bouton atteignable au clavier.
 * Arbre (FINITIONS-D280 F2) : sous-éléments en retrait, barre d'un parent calculée (`gantt-model.ts`), jamais déplacée (souris et clavier refusés, dit
 * par une phrase) ; plier et déplier par un bouton (`GanttFold`), état de l'écran seulement ; aucun raccourci nouveau.
 */
import { Sign } from '../../../components/icons';
import { MenuButton, type MenuEntry } from '../../../components/Menu';
import { MoreHelp } from '../../../components/MoreHelp';
import { useFocusBack } from '../../../components/focus-back';
import { afterLeaveGuards } from '../../../components/leave-guard';
import { blockedWords, overdueIds } from '../../../components/overdue';
import { ReadFailed } from '../../../components/query-state';
import { Gantt, type IApi, type ITask } from '@svar-ui/react-gantt';
import './gantt-recalc.css';
import './gantt-plan.css';
import './gantt-actual.css';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { DEPENDENCY_TYPES, effectiveTiming, type DependencyType } from '../../../../core/domain/link-timing';
import type { ChangeNotice, Item } from '../../../../core/contracts/entities';
import type { ViewDef } from '../../../../core/contracts/method';
import { criticalPath, type ScheduledTask } from '../../../../core/domain/critical-path';
import { formatDateFr, toIsoDate } from '../../../../core/domain/dates';
import { pausesText } from '../../../../core/domain/task-pauses';
import { halvesOf, type DayHalves } from '../../../../core/domain/day-halves';
import { decimalText } from '../../../../core/domain/text';
import { itemNames } from '../../../../core/domain/fields';
import { planningSpan } from '../../../../core/domain/workday-spans';
import { shownSpans } from '../../../../core/domain/wbs-rollup';
import { findType } from '../../../../core/domain/method-model';
import { everyTypeWritable, hasItemRight, hasTeamRight, itemRightNote, typesWritable } from '../../../../core/domain/project-writable';
import { workParts, type WorkCalendar } from '../../../../core/domain/workdays';
import { call, withBatch } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import type { PlanDesk } from '../views/variant-calls';
import { useThemeName } from '../../../shell/use-theme-name';
import type { ProjectContext } from '../../types';
import { hasChangeType } from '../BaselinesTab';
import { isCopy } from '../copy-text';
import { CHANGED_SINCE } from '../tasks/task-gestures';
import { skippedLine } from '../tasks/use-task-gestures';
import { ArchiveMention } from '../views/KanbanArchivePanel';
import { KanbanFilterBar } from '../views/KanbanFilterBar';
import { loadDueDays } from '../views/use-automations';
import { planRefresh } from '../views/plan-refresh';
import { loadTeamCalendar } from '../views/use-plan-days';
import { useViewFilter } from '../views/use-shared-filter';
import { FilterHidesAll, ViewHidesAll, filterEmptiesPlanning } from '../views/FilterHidesAll';
import { viewStartFields } from '../views/use-view-condition';
import { FILTER_EMPTY_PLANNING, VIEW_EMPTY_DATED } from '../views/kanban-filter-messages';
import { pausedDays, rowDaysOf, type RowDays } from './gantt-row-days';
import { dropDay, isoOf, localDate, stepper, svarEnd } from './gantt-dates';
import * as M from './gantt-messages';
import { columnHoldsToday, ganttScaleAvailable, ganttScalePlan, registerMondayWeek, shownRange, spanDays } from './gantt-scale';
import { GANTT_DEFAULT, useDisplay, type GanttDisplay } from '../views/view-display-memory';
import type { TimelineScale } from '../../../../core/domain/timeline-scale';
import { SCALE_LABELS } from '../views/timeline-messages';
import { daysBetween, pickRows, planGroup, withDescendants, type PickHow } from './gantt-group';
import { GanttFold } from './GanttFold';
import { GanttNotes } from './GanttNotes';
import { GanttReferenceForm } from './GanttReferenceForm';
import { GanttScaleSelect } from './GanttScaleSelect';
import { buildGanttModel, isPhaseRow, planResizeEnd, planResizeStart, type DatePlan, type GanttLinkView, type GanttRow } from './gantt-model';
import { createItem, createLink, deleteLink, revertGesture, updateLink, writeDates, writeProgress, writeShift, type Atomic, type GanttCall, type GanttUndo, type Outcome, type ShiftUndo, type ShiftWrite, type Timing } from './gantt-write';
import { proposeReschedule, sameProposal, type RescheduleMode } from './gantt-reschedule';
import { GanttRecalcPanel, type GanttRecalc } from './GanttRecalcPanel';
import { GanttBarText, PickedRows } from './GanttBar';
import { dropPlan, dueDaysRefresh, gestureBlocked, mouseSpan, parseLag, shiftPlan, shiftText, successorWrites, TYPE_TO_SVAR, typeOfSvar, withLink, workspaceChanged, type ShiftContext } from './gantt-shift';
import { followDrag, onceMeasured, scrollToToday } from './gantt-chart';
import { ganttTasks } from './gantt-tasks';
import { endGap } from './gantt-reference';
import { completeDraft, draftOf, endForGap, progressByItem, readDraft } from './gantt-progress';
import { GanttProgressForm } from './GanttProgressForm';
import { progressOf } from '../../../../core/domain/actual-progress';
import { capturePlanReference, loadPlanReferences, loadReferencePlan } from '../views/use-plan-reference';
import { exportPlanToMsProject } from '../views/plan-ms-project';
import { constraintBreach, schedulingOf } from '../../../../core/domain/task-constraint';
import { constraintText, limitWarnings } from '../scheduling-text';
import { DEADLINE_MISSED, PlanQuickAdd, PlanTable, TABLE_DEFAULT, TABLE_MAX, type PlanTableRow } from '../views/PlanTable';
import { PlanColumnsDialog, PLAN_COLUMNS_OPEN } from '../views/PlanColumnsDialog';
import { chosenPlanColumns, columnsFor, EDIT_COLUMNS, fieldColumns, READ_COLUMNS, widthOf } from '../views/plan-columns';
import { planPreds, pushedBy, predsCell, writePreds, type PlanPredsInput } from '../views/plan-preds-write';
import type { PredsAnswer } from '../views/PlanPredsCell';
import { planTexts } from '../views/plan-texts';
import { usePlanColumns } from '../views/use-plan-columns';
import { PlanPicked } from '../views/PlanPicked';
import { usePlanRows } from '../views/use-plan-rows';
import { GANTT_PRINT_OPEN } from '../views/GanttPrintDialog';
import { pausesSaid } from '../views/pause-plan';
import { PauseTask } from '../views/PauseTask';
import { agreesBigMove, askBigMove, isBigMove } from '../views/plan-big-move';
import { PlanLinkForm } from '../views/PlanLinkForm';
import { PlanLoad } from '../views/PlanLoad';
import { bySuccessor } from '../views/plan-row-links';
import { VARIANT_READONLY } from '../views/variant-calls';
import { PlanTools, type PlanTool } from '../views/PlanTools';
import type { PlanStep } from '../views/plan-undo-stack';
import { usePlanUndo, useUndoKeys, type UndoWay } from '../views/use-plan-undo';
import { firstDates, planDuration, planEndAt, planStartAt } from '../views/plan-table-edit';
import { MoreItem, MoreRow, useSliced } from '../../../components/slice-row';
import { Spinner } from '../../../components/ui';
import { canKeepNetwork } from '../network/can-keep';
import * as N from '../network/network-messages';
import type { NetworkInput } from '../network/network-model';
import './gantt.css';
import './gantt-stage.css';

// Unité « semaine » au lundi, déclarée une fois avant tout diagramme (UX-N10).
registerMondayWeek();

const PlanNetwork = lazy(() => import('../network/PlanNetwork'));

/** `load`, `analysis` (D-1290) : ce que « Analyser » demande. `desk` (D-1050) : les gestes vont dans une variante, pas dans le projet. `drawing` : les barres, ou le réseau des tâches (D-744) à leur place ; outils, calcul, écritures et liste sont les mêmes. */
export function GanttView({ view, ctx, drawing = 'bars', desk, load = false, analysis = null, onAnalysed, onProjectDays }: { view: ViewDef; ctx: ProjectContext; drawing?: 'bars' | 'network'; desk?: PlanDesk | undefined; load?: boolean; analysis?: 'check' | 'chance' | null; onAnalysed?: () => void; onProjectDays?: (() => void) | undefined }) {
  const isNetwork = drawing === 'network';
  const def = ctx.method.definition;
  const projectId = ctx.project.id;
  const copy = isCopy(ctx.project);
  const writableProject = desk?.writable !== false && typesWritable(ctx.project, ctx.method.definition, view.typeKeys);
  const viewItems = useMemo(() => ctx.items.filter((i) => view.typeKeys.includes(i.typeKey)), [ctx.items, view.typeKeys]);
  const filter = useViewFilter(ctx, view, viewItems);

  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId) || workspaceChanged(n);
  const links = useQuery(() => (desk ? desk.links() : call('links.list', { projectId, kind: 'depends_on', includeIncoming: true })), [projectId, desk?.epoch], concerns);
  const hasPhases = def.phases.length > 0;
  const phases = useQuery(
    () => (hasPhases && !copy ? call('phases.overview', { projectId }) : Promise.resolve(null)),
    [projectId, hasPhases, copy],
    concerns,
  );
  const team = useQuery(() => loadTeamCalendar(projectId), [projectId], planRefresh(projectId));
  const calendar = team.data?.calendar ?? null;
  // Jours de chaque personne en charge (relance 1) : même lecture que les échéances en jours de travail (`loadDueDays`), aucune méthode nouvelle.
  // Enveloppé : une fonction rendue telle quelle serait prise par React pour une fonction de mise à jour de l'état.
  const dueDays = useQuery(async () => ({ of: await loadDueDays(toIsoDate(new Date()), projectId) }), [projectId], dueDaysRefresh(projectId));
  const canEdit = !copy && writableProject;
  const readOnlySentence = desk?.writable === false ? VARIANT_READONLY : M.readOnlySentence(copy);
  /** Dans un projet partagé, une ligne se modifie selon le type de son élément (D-535) : une tâche, mais pas un jalon. */
  const itemById = useMemo(() => new Map<string, Item>(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  const rightNote = (id: string, right: 'edit' | 'delete' = 'edit'): string | null => {
    const item = itemById.get(id);
    return item ? itemRightNote(ctx.project, def, item.typeKey, right) : null;
  };
  const canEditRow = (id: string): boolean => canEdit && rightNote(id) === null;

  // Parents pliés (arbre) : état de l'écran, rien d'enregistré.
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const toggleFold = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  // Bouts des liens absents du projet (supprimés, autre projet) : lus seulement s'il y en a, pour les nommer. Relus à toute écriture : un autre projet compte.
  const absent = [...new Set((links.data ?? []).flatMap((l) => (l.toEnd ? [] : [l.fromId, l.toId])))].filter((id) => !itemById.has(id)).join(',');
  const dependencies = useQuery(() => (absent === '' ? Promise.resolve(null) : call('portfolio.dependencies', { today: toIsoDate(new Date()), projectId })), [projectId, absent]);
  const ends = useMemo(() => dependencies.data && new Map(dependencies.data.edges.flatMap((e) => [e.downstream, e.upstream]).map((x) => [x.itemId, x])), [dependencies.data]);
  // Archivés du tableau : sans ligne ici, comme dans les autres vues, mais comptés dans le calcul (l'archive est un repère, D-66).
  const present = new Set(filter.unarchived);
  const archivedKey = viewItems.flatMap((i) => (present.has(i) ? [] : [i.id])).join(',');
  const archived = useMemo(() => new Set(archivedKey.split(',')), [archivedKey]);
  const keptSignature = filter.kept.map((i) => `${i.id}:${i.rev}`).join(',');
  const model = useMemo(
    () => buildGanttModel({ def, viewItems, kept: filter.kept, projectItems: ctx.items, links: links.data ?? null, ends, archived, phases: phases.data?.phases ?? null, collapsed }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [def, viewItems, keptSignature, ctx.items, links.data, ends, archived, phases.data, collapsed],
  );
  const isTree = model.rows.some((r) => r.hasChildren === true || (r.level ?? 1) > 1);
  // Jours de chaque ligne : la personne en charge, sinon l'équipe (avec une mention si ses jours ne se lisent pas). Tant que la lecture des jours des
  // personnes n'est pas revenue, l'équipe sans mention.
  const rowDays = useMemo(() => {
    const t = team.data ? { calendar: team.data.calendar, origin: team.data.origin } : null;
    const read = dueDays.data?.of;
    return new Map<string, RowDays>(model.cpmTasks.map((x) => [x.id, pausedDays(read === undefined ? rowDaysOf(null, null, t) : rowDaysOf(x.assignee, read, t), x.pauses)]));
  }, [model, team.data, dueDays.data]);
  const typeOf = (id: string) => findType(def, itemById.get(id)?.typeKey ?? '');
  const calOf = (id: string): WorkCalendar | null => rowDays.get(id)?.calendar ?? calendar;
  const cpm = useMemo(
    () => criticalPath({ tasks: model.cpmTasks.map((x) => ({ ...x, calendar: rowDays.get(x.id)?.calendar ?? null })), links: model.cpmTreeLinks, calendar }),
    [model, rowDays, calendar],
  );
  const scheduled = useMemo(() => new Map<string, ScheduledTask>(cpm.tasks.map((t) => [t.id, t])), [cpm]);
  // Avancement réel (D-333) : saisi pour une feuille, calculé pour un parent (durées en jours de travail de la personne en charge).
  const progress = useMemo(
    () => progressByItem(def, viewItems, model.parentIds, (id) => rowDays.get(id)?.calendar ?? calendar),
    [def, viewItems, model.parentIds, rowDays, calendar],
  );
  const [progressEdit, setProgressEdit] = useState<string | null>(null);
  // « Chemin critique » (D-329) : état de l'écran, rien d'enregistré ; le calcul reste fait sur tout le planning.
  const [criticalOnly, setCriticalOnly] = useState(false);
  const shownRows = useMemo(() => (criticalOnly ? model.rows.filter((r) => scheduled.get(r.id)?.critical === true) : model.rows), [criticalOnly, model.rows, scheduled]);
  const shownIds = useMemo(() => new Set(shownRows.map((r) => r.id)), [shownRows]);
  // V-21 : planning vidé par le filtre, dit une seule fois (pas de second message sur le chemin critique).
  const isPlanned = (i: Item) => planningSpan(def, i) !== null;
  const viewEmptied = model.rows.length === 0 && filter.viewEmpties(isPlanned);
  const filterEmptied =
    !viewEmptied &&
    model.rows.length === 0 && filterEmptiesPlanning({ active: filter.active, total: filter.allowed.length, kept: filter.kept.length, hasDated: filter.allowed.some(isPlanned) });
  // Planning de référence (D-329, UC-19) : la plus récente par défaut, ou celle choisie (`null` : aucune) ; jamais lue sur une copie partielle.
  const references = useQuery(() => (copy ? Promise.resolve(null) : loadPlanReferences(projectId)), [projectId, copy], concerns);
  const [refChoice, setRefChoice] = useState<string | null | undefined>(undefined);
  const refId = refChoice === undefined ? (references.data?.[0]?.id ?? null) : refChoice;
  const refShown = references.data?.find((x) => x.id === refId) ?? null;
  const refPlan = useQuery(() => (refShown ? loadReferencePlan(projectId, refShown.id, view.typeKeys, ctx.items) : Promise.resolve(null)), [refShown?.id, view.typeKeys, projectId, ctx.items], concerns);
  // Pendant une lecture, la réponse précédente (autre référence) n'est jamais montrée (relecture D-329).
  const refRead = refShown && !refPlan.loading ? (refPlan.data ?? null) : null;
  const refMap = refRead?.spans ?? null;
  const [capture, setCapture] = useState<string | null>(null);
  const planFinish = cpm.finish;
  const refFinish = refRead?.finish ?? null;
  const refFinishGap = refFinish && planFinish && calendar ? endGap(calendar, { end: planFinish }, { start: refFinish, end: refFinish }) : null;
  const refOf = (id: string): string => itemById.get(id)?.ref ?? model.otherRefs.get(id) ?? M.ABSENT_END;
  const critical = cpm.tasks.filter((t) => t.critical && !model.parentIds.has(t.id));
  // Un parent ne compte pas (ses sous-éléments comptent déjà), mais sa ligne dit « oui » : la phrase le dit (plannv-4).
  const criticalParents = cpm.tasks.filter((t) => t.critical && model.parentIds.has(t.id) && !archived.has(t.id));

  const [message, setMessage] = useState<{ text: string; quiet?: boolean }>({ text: '' });
  // Gestes à annuler et à rétablir (D-940), tant que ce planning reste ouvert.
  const history = usePlanUndo(`${projectId}/${view.key}`);
  const { record, saved: noteSaved, settle } = history;
  const { undo: lastDone, redo: lastUndone } = history.last;
  /** Annuler un ajout met à la corbeille : la Suppression est demandée (D-535). */
  const undoNoteOf = (step: PlanStep | null) => (step?.undo.kind === 'created' ? rightNote(step.undo.itemId, 'delete') : null);
  const undoNote = undoNoteOf(lastDone);
  /** Une phrase qui n'est pas un changement réussi (refus, échec) : l'annulation précédente reste offerte (I1, relance 1). */
  const say = useCallback((text: string) => setMessage({ text }), []);
  // Une phrase sans geste s'efface de l'écran après quelques secondes ; elle reste dans la page pour les lecteurs d'écran.
  const [faded, setFaded] = useState(false);
  useEffect(() => {
    setFaded(message.quiet === true);
    if (!message.text || message.quiet) return undefined;
    const timer = setTimeout(() => setFaded(true), 6000);
    return () => clearTimeout(timer);
  }, [message]);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  /** Ajouts qui attendent la fin de l'écriture en cours (coupures-13) ; ils reprennent même si la vue n'est plus montrée. */
  const waiting = useRef<(() => void)[]>([]);
  const release = useCallback(() => {
    busyRef.current = false;
    setBusy(false);
    for (const go of waiting.current.splice(0)) go();
  }, []);
  // Éléments rendus par `items.update` : un second geste rapide part de leur `rev`, même si la liste du projet n'est pas encore relue (I1, relance 1).
  const saved = useRef(new Map<string, Item>());
  const keep = useCallback((item: Item) => {
    const known = saved.current.get(item.id);
    if (!known || item.rev > known.rev) saved.current.set(item.id, item);
    noteSaved(item);
  }, [noteSaved]);
  const currentItem = (id: string): Item | undefined => {
    const listed = itemById.get(id);
    const kept = saved.current.get(id);
    return !kept ? listed : !listed || kept.rev > listed.rev ? kept : listed;
  };

  const run = useCallback(
    async <T,>(work: () => Promise<Outcome<T>>, done: (value: T) => { text: string; undo: GanttUndo | null }) => {
      if (busyRef.current) return say(M.BUSY);
      busyRef.current = true;
      setBusy(true);
      try {
        const r = await work();
        if (r.ok) {
          const { text, undo } = done(r.value);
          setMessage({ text });
          if (undo) record(undo, text);
        } else say(M.announceFailed(r.why));
      } finally {
        release();
      }
    },
    [say, release, record],
  );
  const gcall = desk?.call ?? (call as unknown as GanttCall);
  const atomic = desk?.atomic ?? (withBatch as unknown as Atomic<GanttCall>);

  // Repoussement des successeurs (GANTT-LIENS) : entrée du plan, lue au moment du geste.
  const projectItemIds = useMemo(() => new Set(ctx.items.map((i) => i.id)), [ctx.items]);
  const shiftCtx = (): ShiftContext => ({ def, model, rowDays, team: calendar, projectItemIds, currentItem, refOf });

  /**
   * Écrit un geste composé : d'abord `first` (dates de la tâche du geste, ou rien pour un lien), puis les successeurs repoussés ; un seul « Annuler ».
   * Un arrêt en cours dit ce qui n'est pas écrit et garde l'annulation de la partie écrite.
   */
  const writeComposite = async (
    first: (ShiftWrite & { item: Item }) | null,
    w: Extract<ReturnType<typeof successorWrites>, { ok: true }>,
  ): Promise<{ undo: ShiftUndo; written: { ref: string; days: number }[]; stopped: string | null; failedWhy: string | null }> => {
    const writes = [...(first ? [first] : []), ...w.writes];
    const r = await writeShift(gcall, writes, keep, atomic);
    const offset = first ? 1 : 0;
    const written = w.writes.slice(0, Math.max(0, r.steps.length - offset)).map((x) => ({ ref: x.ref, days: x.days }));
    let stopped: string | null = null;
    // Sans tâche du geste (lien ajouté ou changé), le lien est déjà écrit avant le lot : la phrase le dit.
    if (r.failed && r.rolledBack) stopped = M.shiftRefused(refOf(r.failed.itemId), r.failed.why, first === null);
    else if (r.failed) {
      const failedAt = writes.findIndex((x) => x.item.id === r.failed!.itemId);
      const notWritten = writes.slice(failedAt).map((x) => refOf(x.item.id));
      stopped = M.shiftStopped(refOf(r.failed.itemId), r.failed.why, notWritten);
    }
    return { undo: { kind: 'shift', steps: r.steps }, written, stopped, failedWhy: r.failed?.why ?? null };
  };

  /** Applique un plan de dates (souris ou clavier), puis repousse les successeurs. */
  const applyPlan = (row: GanttRow, plan: DatePlan, kind: 'move' | 'resize', asked?: { rev: number }) => {
    if (!plan.ok) return say(plan.why);
    const item = currentItem(row.id);
    const blocked = gestureBlocked(busyRef.current, !!item);
    if (blocked || !item) return say(blocked ?? M.ITEM_GONE);
    // Le plan date d'avant la question : l'élément a changé pendant ce temps, ses nouvelles valeurs ne sont pas écrasées.
    if (asked && asked.rev !== item.rev) return say(M.announceFailed(M.CHANGED_SINCE));
    const w = successorWrites(shiftCtx(), { id: row.id, start: plan.start, end: plan.end, halves: plan.halves?.after });
    if (!w.ok) return say(w.why);
    if (isBigMove(1 + w.writes.length) && !asked) return askBigMove(1 + w.writes.length, say, () => live.current.applyPlan(row, plan, kind, { rev: item.rev }));
    const halves = plan.halves?.after ?? halvesOf(item);
    const moved = plan.pauses ? pausesSaid(row.ref, plan.pauses.after, plan) : (row.milestone ? M.announceMilestone(row.ref, plan.end) : kind === 'move' ? M.announceMoved(row.ref, plan.start, plan.end, halves) : M.announceResized(row.ref, plan.start, plan.end, halves));
    const base = [moved, ...limitWarnings(row.ref, schedulingOf(item), { start: plan.start, end: plan.end }, calOf(row.id))].join(' ');
    void run(
      async () => {
        const r = await writeComposite({ item, fields: plan.fields, before: plan.before, ...(plan.halves ? { halves: plan.halves } : {}), ...(plan.pauses ? { pauses: plan.pauses } : {}) }, w);
        // Rien d'écrit (la tâche du geste refusée) : échec, l'annulation précédente reste offerte.
        if (r.undo.steps.length === 0) return { ok: false as const, why: r.failedWhy ?? '' };
        return { ok: true as const, value: r };
      },
      (r) => ({
        text: r.stopped ? `${base} ${r.stopped}` : shiftText(base, w, r.written),
        // Aucun successeur : l'annulation d'avant (les dates d'un élément), inchangée.
        undo: r.undo.steps.length === 1 && w.writes.length === 0 ? r.undo.steps[0]! : r.undo,
      }),
    );
  };
  // Plusieurs barres (D-942) : choix de l'écran, rien d'enregistré. Ne comptent que les lignes montrées, et les sous-éléments d'un parent montré.
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());
  const pickAnchor = useRef<string | null>(null);
  const pick = (id: string, how: PickHow) => {
    const from = pickAnchor.current;
    setPicked((prev) => pickRows(shownRows, ctx.items, prev, id, how, from));
    pickAnchor.current = id;
  };
  const clearPicked = useCallback(() => {
    pickAnchor.current = null;
    setPicked((prev) => (prev.size === 0 ? prev : new Set()));
  }, []);
  const targets = useMemo(() => {
    if (picked.size === 0) return [];
    const within = withDescendants(viewItems, shownRows.map((r) => r.id));
    return viewItems.filter((i) => picked.has(i.id) && within.has(i.id) && !model.parentIds.has(i.id)).map((i) => i.id);
  }, [picked, viewItems, shownRows, model.parentIds]);
  const moveGroup = (n: number, agreed = false) => {
    if (busyRef.current) return say(M.BUSY);
    if (n === 0) return say(M.GROUP_NOTHING);
    const plan = planGroup({ ...shiftCtx(), parentIds: model.parentIds }, targets, n, rightNote);
    if (!plan.ok) return say(plan.why);
    const { after } = plan;
    const total = plan.writes.length + after.writes.length;
    if (isBigMove(total) && !agreed) return askBigMove(total, say, () => live.current.moveGroup(n, true));
    const text = shiftText([M.announceGroup(plan.moved, n, calendar !== null), ...plan.warnings].join(' '), { ...after, kept: [...plan.left, ...after.kept] }, after.writes);
    void run(
      async () => {
        const r = await writeShift(gcall, [...plan.writes, ...after.writes], keep, atomic);
        return r.failed ? { ok: false as const, why: `${refOf(r.failed.itemId)} : ${r.failed.why}. Rien n’a été écrit.` } : { ok: true as const, value: r.steps };
      },
      (steps) => ({ text, undo: { kind: 'shift', steps } }),
    );
  };
  /** Une ligne choisie emmène les autres ; seule, elle garde ses gestes habituels. */
  const inGroup = (id: string): boolean => picked.has(id) && targets.length > 1;
  const refusal = (row: GanttRow): string | null => (row.phase ? M.PHASE_READONLY : !canEdit ? readOnlySentence : rightNote(row.id));
  // Ranger les lignes (D-945) : même suite « Annuler », même attente d'une écriture en cours.
  const lines = usePlanRows({
    ...{ viewItems, picked, refOf, say, rows: shownRows, projectItems: ctx.items },
    refusal: (id) => (canEdit ? rightNote(id) : readOnlySentence),
    write: (work, text) => void run(() => work(gcall, atomic), (undo) => ({ text, undo })),
  });

  const keyMove = (row: GanttRow, n: number, resize: boolean) => {
    // Suite de BAO-3 : un geste ignoré le dit (écriture en cours, élément introuvable).
    if (busyRef.current) return say(M.BUSY);
    const refused = refusal(row);
    if (refused) return say(refused);
    if (inGroup(row.id) && !resize) return moveGroup(n);
    // Arbre : la barre d'un parent suit ses sous-éléments (jamais déplacée ni allongée).
    if (row.hasChildren) return say(M.PARENT_FIXED);
    const item = currentItem(row.id);
    if (!item) return say(M.ITEM_GONE);
    // Un jour de travail de la personne en charge (sinon de l'équipe) ; la fin montrée est relue sur l'élément le plus récent.
    const cal = calOf(row.id);
    const end = planningSpan(def, item)?.end ?? row.end;
    if (resize && !row.milestone) applyPlan(row, planResizeEnd(def, item, end, (d) => stepper(cal)(d, n)), 'resize');
    else applyPlan(row, shiftPlan(def, item, cal, n), 'move');
  };
  const onRowKey = (row: GanttRow) => (e: KeyboardEvent<HTMLElement>) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || !e.key.startsWith('Arrow')) return;
    e.preventDefault();
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') return row.phase ? say(M.PHASE_READONLY) : lines.move(e.key === 'ArrowUp' ? 'up' : 'down', row.id);
    keyMove(row, e.key === 'ArrowRight' ? 1 : -1, e.shiftKey);
  };

  /** Période d'un élément relue sur l'élément le plus récent (relance 1 : jamais la ligne du modèle, peut-être périmée). */
  const freshSpan = (id: string): { start: string; end: string; halves: DayHalves | undefined } | null => {
    const it = currentItem(id);
    // Un parent va du premier au dernier jour de ses sous-éléments, comme sa barre, demi-journées comprises.
    const shown = it && shownSpans(def, ctx.items.map((i) => currentItem(i.id) ?? i), view.typeKeys);
    const span = shown?.of(it!);
    return span ? { ...span, halves: shown!.halves(it!) } : null;
  };
  /** Successeurs à repousser après un lien ajouté ou changé : seul ce lien est suivi depuis le prédécesseur, à ses dates actuelles. */
  const linkShift = (pred: string, succ: string, timing: Timing): ReturnType<typeof successorWrites> => {
    const p = freshSpan(pred);
    if (!p) return { ok: true, writes: [], kept: [], note: null };
    return successorWrites(shiftCtx(), { id: pred, ...p }, withLink(model.cpmLinks, pred, succ, timing), { pred, succ });
  };

  // Recalcul du planning (D-323) : proposé d'abord, écrit en un seul lot sur « Appliquer », un seul « Annuler ».
  const [recalc, setRecalc] = useState<GanttRecalc | null>(null);
  const recalcTitle = useRef<HTMLHeadingElement>(null);
  const recalcOpen = useRef<HTMLButtonElement>(null);
  /** F1 (UX-R01) : aide du planning repliée par défaut. */
  const [helpOpen, setHelpOpen] = useState(false);
  // D-440 : échelle choisie à la main (comme la Frise), gardée pour ce projet le temps de la session, jamais écrite.
  const [display, setDisplay] = useDisplay<GanttDisplay>('gantt', projectId, view.key, GANTT_DEFAULT);
  const recalcWasOpen = useRef(false);
  // DSA-10 (audit du 21/12/2026) : la zone des dates, que le composant rend focalisable pour la faire défiler, reçoit un nom et un
  // rôle ; un lien d'évitement mène à la liste, seul endroit où les éléments se déplacent au clavier.
  const chartRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLTableElement>(null);
  useEffect(() => {
    const area = chartRef.current?.querySelector('.wx-layout[tabindex="0"]');
    area?.setAttribute('role', 'group');
    area?.setAttribute('aria-label', M.GANTT_SCROLL_AREA);
  });
  // Accessibilité : le focus va au titre du panneau à l'ouverture, et revient au bouton à la fermeture.
  useEffect(() => {
    if (recalc !== null && !recalcWasOpen.current) recalcTitle.current?.focus();
    if (recalc === null && recalcWasOpen.current) recalcOpen.current?.focus();
    recalcWasOpen.current = recalc !== null;
  }, [recalc]);
  // D-337 : « travail en retard » reporté après le jour du poste, au choix de la personne (décoché par défaut, comme Microsoft Project).
  const proposeNow = (mode: RescheduleMode, late: boolean) => proposeReschedule({ ...shiftCtx(), parentIds: model.parentIds }, mode, late ? { today: toIsoDate(new Date()) } : null);
  const openRecalc = (mode: RescheduleMode, late = recalc?.late ?? false) => setRecalc({ mode, late, proposal: proposeNow(mode, late) });
  /** Première tâche de la proposition que la personne ne peut pas modifier : tout ou rien, donc « Appliquer » est grisé. */
  const recalcNote = recalc?.proposal.ok ? (recalc.proposal.writes.map((w) => rightNote(w.item.id)).find((n) => n !== null) ?? null) : null;
  const applyRecalc = () => {
    if (!recalc) return;
    // Relue au moment d'appliquer : si elle diffère de ce qui est montré, elle est remontrée et rien n'est écrit.
    const p = proposeNow(recalc.mode, recalc.late);
    if (!sameProposal(p, recalc.proposal)) return setRecalc({ mode: recalc.mode, late: recalc.late, proposal: p, changed: true });
    if (!p.ok) return say(p.why);
    setRecalc(null);
    if (p.writes.length === 0) return say(M.RESCHEDULE_NOTHING);
    void run(
      async () => {
        const r = await writeShift(gcall, p.writes, keep, atomic);
        if (r.failed) return { ok: false as const, why: `${refOf(r.failed.itemId)} : ${r.failed.why}. Rien n’a été écrit.` };
        return { ok: true as const, value: r.steps };
      },
      (steps) => ({ text: M.rescheduleDone(steps.length, M.rescheduleFinish(p.finishBefore, p.finishAfter)), undo: { kind: 'shift', steps } as ShiftUndo }),
    );
  };

  /** Tous les liens écrits, même ceux qui n'ont pas de flèche ici : un lien déjà là n'est jamais « ajouté », donc jamais retiré par « Annuler ». */
  const writtenLinks = useMemo<GanttLinkView[]>(
    () =>
      (links.data ?? [])
        .filter((l) => l.kind === 'depends_on')
        .map((l) => ({ id: l.id, pred: l.toId, succ: l.fromId, ...(l.dependencyType ? { type: l.dependencyType } : {}), ...(l.lagDays ? { lag: l.lagDays } : {}) })),
    [links.data],
  );
  /** Liens de chaque ligne : écrits, montrés, sans ligne ici, vers un autre projet. */
  const [writtenOf, shownOf, unseenOf, externalOf] = useMemo(
    () => [bySuccessor(writtenLinks, (l) => l.succ), bySuccessor(model.links, (l) => l.succ), bySuccessor(model.unseen, (l) => l.succ), bySuccessor(model.external, (x) => x.itemId)] as const,
    [writtenLinks, model],
  );
  /** Prédécesseurs tapés dans le tableau (D-1392) : lus, vérifiés et écrits d'un bloc par `views/plan-preds-write.ts`. */
  const predsInput: PlanPredsInput = { projectId, items: ctx.items, typeKeys: view.typeKeys, shown: shownIds, links: writtenLinks, writtenOf, unseenOf, externalOf, refOf, canEditRow, rightNote, freshSpan, shiftCtx };
  const typePreds = (id: string, text: string, agreed?: { from: string }): PredsAnswer => {
    const from = predsCell(predsInput, id).text;
    // Des liens changés pendant la question ne sont pas retirés par une saisie d'avant.
    if (agreed && agreed.from !== from) {
      say(M.announceFailed(M.LINKS_CHANGED_SINCE));
      return M.announceFailed(M.LINKS_CHANGED_SINCE);
    }
    const gesture = busyRef.current ? M.BUSY : planPreds(predsInput, id, text);
    if (typeof gesture === 'string') say(gesture);
    if (gesture === null || typeof gesture === 'string') return gesture;
    const pushed = agreed ? 0 : pushedBy(gesture);
    if (isBigMove(pushed)) return agreesBigMove(pushed, say).then((yes) => (yes ? live.current.typePreds(id, text, { from }) : M.BIG_MOVE_LEFT));
    let refused: string | null = null;
    const write = async () => {
      const r = await writePreds(atomic, { projectId, succ: id, gesture, onSaved: keep });
      if (!r.ok) refused = M.announceFailed(r.why);
      return r;
    };
    return run(write, (v) => v).then(() => refused);
  };
  /** Un lien qui repousserait un grand nombre de tâches se confirme avant d'être écrit (D-1366). */
  const bigLink = (pred: string, succ: string, timing: Timing): number => {
    const w = linkShift(pred, succ, timing);
    return w.ok ? w.writes.length : 0;
  };
  const addLink = (pred: string, succ: string, timing: Timing = { type: 'fs', lag: 0 }, agreed = false) => {
    const denied = rightNote(pred) ?? rightNote(succ);
    if (denied) return say(denied);
    const pushed = agreed ? 0 : bigLink(pred, succ, timing);
    if (isBigMove(pushed)) return askBigMove(pushed, say, () => live.current.addLink(pred, succ, timing, true));
    void run(
      async () => {
        const c = await createLink(gcall, { projectId, pred, succ, existing: writtenLinks, timing });
        if (!c.ok) return c;
        const base = M.announceLinkedTimed(refOf(succ), refOf(pred), timing.type, timing.lag);
        const w = linkShift(pred, succ, timing);
        if (!w.ok) return { ok: true as const, value: { text: `${base} ${w.why}`, undo: { kind: 'link-created', linkId: c.value.linkId, pair: c.value.pair } as GanttUndo } };
        if (w.writes.length === 0) return { ok: true as const, value: { text: shiftText(base, w, []), undo: { kind: 'link-created', linkId: c.value.linkId, pair: c.value.pair } as GanttUndo } };
        const r = await writeComposite(null, w);
        return { ok: true as const, value: { text: r.stopped ? `${base} ${r.stopped}` : shiftText(base, w, r.written), undo: { ...r.undo, link: { kind: 'link-created', linkId: c.value.linkId, pair: c.value.pair } } as GanttUndo } };
      },
      (v) => v,
    );
  };
  const changeLink = (linkId: string, pred: string, succ: string, before: Timing, after: Timing, agreed = false) => {
    const pushed = agreed ? 0 : bigLink(pred, succ, after);
    if (isBigMove(pushed)) return askBigMove(pushed, say, () => live.current.changeLink(linkId, pred, succ, before, after, true));
    void run(
      async () => {
        const u = await updateLink(gcall, { projectId, linkId, before, after });
        if (!u.ok) return u;
        const undoLink = { kind: 'link-updated', projectId, linkId, before, after } as const;
        const base = M.announceLinkChanged(refOf(succ), refOf(pred), after.type, after.lag);
        const w = linkShift(pred, succ, after);
        if (!w.ok) return { ok: true as const, value: { text: `${base} ${w.why}`, undo: undoLink as GanttUndo } };
        if (w.writes.length === 0) return { ok: true as const, value: { text: shiftText(base, w, []), undo: undoLink as GanttUndo } };
        const r = await writeComposite(null, w);
        return { ok: true as const, value: { text: r.stopped ? `${base} ${r.stopped}` : shiftText(base, w, r.written), undo: { ...r.undo, link: undoLink } as GanttUndo } };
      },
      (v) => v,
    );
  };
  // Avancement réel (D-333) : écrit seul, un « Annuler » qui ne remet l'avant que si rien n'a changé depuis.
  const saveProgress = (id: string, value: { percentComplete: number; actualStart: string | null; actualEnd: string | null }) => {
    const item = currentItem(id);
    if (!item) return say(M.ITEM_GONE);
    void run(
      () => writeProgress(gcall, item, value),
      (undo) => {
        setProgressEdit(null);
        return { text: M.progressSaved(item.ref, value), undo };
      },
    );
  };
  /** Saisie d'une date ou d'une durée dans le tableau (D-555) : même écriture et mêmes suivantes repoussées qu'un geste du diagramme. */
  const typeDates = (id: string, kind: 'move' | 'resize', planOf: (item: Item, span: { start: string; end: string }, cal: WorkCalendar | null, row: GanttRow) => DatePlan) => {
    const row = model.rows.find((r) => r.id === id);
    const item = currentItem(id);
    if (!row || !item) return say(M.ITEM_GONE);
    const refused = refusal(row) ?? (row.hasChildren ? M.PARENT_FIXED : null);
    if (refused) return say(refused);
    applyPlan(row, planOf(item, mouseSpan(def, item, row.milestone) ?? { start: row.start, end: row.end }, calOf(id), row), kind);
  };
  const typePercent = (id: string, text: string) => {
    const item = currentItem(id);
    const row = model.rows.find((r) => r.id === id);
    if (!item || !row) return say(M.ITEM_GONE);
    // Baisser sous 100 % retire la fin réelle d'avant : la règle du noyau n'en admet pas.
    const draft = { ...draftOf(progressOf(item)), percent: text, ...(text.replace(/\s*%$/, '') === '100' ? {} : { actualEnd: '' }), ...(/^0\s*%?$/.test(text) ? { actualStart: '' } : {}) };
    const read = readDraft(completeDraft(draft, { start: row.start, end: row.end }, today), today);
    if (!read.ok) return say(read.message);
    saveProgress(id, read.value);
  };
  const writeFields = (item: Item, fields: Record<string, string | null>, text: string) => {
    const before = Object.fromEntries(Object.keys(fields).map((k) => [k, typeof item.fields[k] === 'string' ? (item.fields[k] as string) : null]));
    void run(
      () => writeDates(gcall, item, fields, before, keep),
      (undo) => ({ text, undo }),
    );
  };
  const typePerson = (id: string, name: string | null) => {
    const item = currentItem(id);
    const key = typeOf(id)?.roles?.assignee;
    if (!item || !key) return say(M.ITEM_GONE);
    writeFields(item, { [key]: name }, M.announcePerson(item.ref, name));
  };
  const planUndated = (id: string) => {
    const item = currentItem(id);
    const fields = item && firstDates(def, item.typeKey, toIsoDate(new Date()), calOf(id));
    if (!item || !fields) return say(M.ITEM_GONE);
    writeFields(item, fields, M.announcePlanned(item.ref, Object.values(fields)[0]!));
  };
  /** Type créé par la ligne d'ajout : le premier du planning qui a un début, sinon le premier qui a une date. */
  const addable = view.typeKeys.map((k) => findType(def, k)).filter((t) => t !== undefined && hasItemRight(ctx.project, def, t.key) && firstDates(def, t.key, '2027-01-04', null) !== null);
  const addType = desk ? undefined : (addable.find((t) => t!.roles?.start) ?? addable[0]);
  const addItem = async (title: string): Promise<boolean> => {
    if (!addType) return false;
    while (busyRef.current) await new Promise<void>((go) => waiting.current.push(go));
    let added = false;
    await run(
      async () => {
        const r = await createItem(gcall, { projectId, typeKey: addType.key, title, fields: { ...viewStartFields(ctx, view, addType.key), ...firstDates(def, addType.key, toIsoDate(new Date()), calendar)! } });
        added = r.ok;
        return r;
      },
      ({ item, undo }) => ({ text: M.announceAdded(item.ref, item.title), undo }),
    );
    return added;
  };
  const removeLink = (linkId: string, pred: string, succ: string, timing?: Timing) => {
    const denied = rightNote(pred) ?? rightNote(succ);
    if (denied) return say(denied);
    void run(() => deleteLink(gcall, { projectId, linkId, pred, succ, ...(timing ? { timing } : {}) }), (undo) => ({ text: M.announceUnlinked(refOf(succ), refOf(pred)), undo: { ...undo, linkId } }));
  };

  // Gestes de SVAR interceptés : la vue écrit elle-même, puis les données relues redessinent le diagramme (rien n'est appliqué par SVAR).
  const busy0 = () => busyRef.current;
  const handles = { model, canEdit, readOnlySentence, currentItem, calOf, applyPlan, say, refusal, addLink, changeLink, typePreds, removeLink, ctx, busy: busy0, inGroup, targets, moveGroup, pick, clearPicked };
  const live = useRef(handles);
  live.current = handles;
  // SVAR dessine le quadrillage d'après la couleur de bordure lue au montage : le remonter quand le thème change.
  const themeName = useThemeName();
  const levelRef = useRef<string | null>(null);
  const ganttApi = useRef<IApi | null>(null);
  const dragFrom = useRef<{ id: string; left: number; width: number } | null>(null);
  const init = useCallback((api: IApi) => {
    api.intercept('update-task', (ev: { id: string | number; task: Partial<ITask>; diff?: number; inProgress?: boolean }) => {
      if (ev.inProgress) return false;
      const L = live.current;
      const row = L.model.rows.find((r) => r.id === String(ev.id));
      if (!row || !ev.diff) return false;
      const refused = L.refusal(row);
      if (refused) {
        L.say(refused);
        return false;
      }
      if (L.inGroup(row.id) && (ev.task.start !== undefined) === (ev.task.end !== undefined)) {
        // La barre tirée dit de combien de jours de travail tout le groupe se déplace ; celle d'un parent aussi.
        const grabbed = L.calOf(row.id);
        const to = dropDay(grabbed, row.start, ev.diff);
        if (to === null) L.say(M.GROUP_NOTHING);
        else L.moveGroup(daysBetween(grabbed, row.start, to));
        return false;
      }
      if (row.hasChildren) {
        L.say(M.PARENT_FIXED);
        return false;
      }
      const item = L.currentItem(row.id);
      const blocked = gestureBlocked(L.busy(), !!item);
      if (blocked || !item) {
        L.say(blocked ?? M.ITEM_GONE);
        return false;
      }
      const def = L.ctx.method.definition;
      const diff = ev.diff;
      // La dépose s'aligne sur les jours de travail de la personne en charge (question 5 de la fiche, relance 1). Suite de BAO-3 : la période part de
      // l'élément le plus récent (comme le clavier), jamais de la ligne du modèle, peut-être périmée après un geste rapide.
      const cal = L.calOf(row.id);
      const span = mouseSpan(def, item, row.milestone) ?? { start: row.start, end: row.end };
      const hasStart = ev.task.start !== undefined;
      const hasEnd = ev.task.end !== undefined;
      if ((hasStart && hasEnd) || row.milestone) L.applyPlan(row, dropPlan(def, item, cal, diff), 'move');
      else if (hasEnd) L.applyPlan(row, planResizeEnd(def, item, span.end, (d) => dropDay(cal, d, diff)), 'resize');
      else if (hasStart) L.applyPlan(row, planResizeStart(def, item, span.start, span.end, (d) => dropDay(cal, d, diff)), 'resize');
      return false;
    });
    // D-942 : pendant un glisser, les autres barres choisies suivent (dessin seulement, remis en place une fois le geste écrit ou refusé).
    api.intercept('drag-task', (ev: { id: string | number; left?: number; width?: number; inProgress?: boolean }) => {
      const L = live.current;
      const id = String(ev.id);
      if (!L.inGroup(id) || ev.left === undefined || !chartRef.current) return true;
      const task = api.getTask(ev.id) as { $x?: number; $w?: number };
      if (dragFrom.current?.id !== id) dragFrom.current = { id, left: task.$x ?? ev.left, width: task.$w ?? ev.width ?? 0 };
      const { left, width } = dragFrom.current;
      const moves = ev.inProgress === true && ev.width === width;
      followDrag(chartRef.current, L.targets.filter((x) => x !== id), moves ? ev.left - left : 0);
      return true;
    });
    api.intercept('select-task', (ev: { id: string | number; toggle?: boolean; range?: boolean }) => {
      const L = live.current;
      if (!L.canEdit || !(ev.toggle || ev.range)) {
        L.clearPicked();
        return true;
      }
      L.pick(String(ev.id), ev.range ? 'range' : 'toggle');
      return false;
    });
    api.intercept('add-link', (ev: { link: { source?: string | number; target?: string | number; type?: string } }) => {
      const L = live.current;
      const pred = String(ev.link.source);
      const succ = String(ev.link.target);
      // Les quatre types de SVAR sont acceptés (GANTT-LIENS) et convertis par une table unique (`SVAR_TO_TYPE`).
      const type = typeOfSvar(ev.link.type);
      if (!L.canEdit) L.say(L.readOnlySentence);
      else if (type === null) L.say(M.LINK_TYPE_REFUSED);
      else if (isPhaseRow(pred) || isPhaseRow(succ)) L.say(M.PHASE_READONLY);
      else L.addLink(pred, succ, { type, lag: 0 });
      return false;
    });
    api.intercept('delete-link', (ev: { id: string | number }) => {
      const L = live.current;
      const link = L.model.links.find((l) => l.id === String(ev.id));
      if (!link) return false;
      if (!L.canEdit) L.say(L.readOnlySentence);
      else L.removeLink(link.id, link.pred, link.succ, effectiveTiming(link));
      return false;
    });
    // Ni éditeur, ni ajout, ni suppression, ni réordonnancement de SVAR : la fiche de l'élément s'ouvre à la place de l'éditeur.
    api.intercept('show-editor', (ev: { id: string | number | null }) => {
      if (ev.id !== null && ev.id !== undefined && !isPhaseRow(String(ev.id))) live.current.ctx.openItem(String(ev.id));
      return false;
    });
    for (const action of ['add-task', 'delete-task', 'copy-task', 'move-task', 'indent-task', 'paste-task', 'cut-task', 'split-task']) api.intercept(action, () => false);
    // UX-N10 (C5) : le diagramme s'ouvre sur aujourd'hui, une semaine de marge à gauche (SVAR borne le défilement au planning).
    ganttApi.current = api;
    onceMeasured(api, () => scrollToToday(api, levelRef.current));
  }, []);

  const goBack = async (way: UndoWay) => {
    const step = history.now(way);
    if (busyRef.current) return say(M.BUSY);
    if (!step) return say(way === 'undo' ? M.NOTHING_TO_UNDO : M.NOTHING_TO_REDO);
    const denied = undoNoteOf(step);
    if (denied) return say(denied);
    busyRef.current = true;
    setBusy(true);
    try {
      const r = await revertGesture(gcall, step.undo, { onSaved: keep, onPlaced: lines.placed, atomic, redo: way === 'redo' });
      settle(way, r);
      const report = r.ok ? r.report : null;
      const told = report ? M.undoReport(report.restored, report.kept.map((k) => ({ ref: refOf(k.itemId), why: k.why })), report.linkWhy, report.linkNote) : M.announceUndone;
      setMessage({ text: !r.ok ? (way === 'undo' ? M.undoRefused(r.why) : M.redoRefused(r.why)) : way === 'undo' ? told : told.replace(M.announceUndone, M.announceRedone) });
    } finally {
      release();
    }
  };
  const undo = () => goBack('undo');
  /** Au clavier, plusieurs appuis de suite se suivent : chacun attend la fin de l'écriture d'avant. */
  const keyBack = (way: UndoWay): void => {
    if (busyRef.current) waiting.current.push(() => keyBack(way));
    else void goBack(way);
  };
  useUndoKeys(canEdit, keyBack);
  const undoLabel = busy ? M.WORKING : M.UNDO;

  // Données passées à SVAR (mémorisées : un changement d'identité réinitialise son magasin).
  // Bloqué, en retard, date limite (D-555) : mêmes règles que la Frise et le Kanban (noyau).
  const today = toIsoDate(new Date());
  const blocked = useMemo(() => blockedWords(def, viewItems, today), [def, viewItems, today]);
  const late = useMemo(() => overdueIds(def, viewItems, today), [def, viewItems, today]);
  const limits = useMemo(() => new Map(viewItems.flatMap((i) => (i.deadline ? [[i.id, i.deadline] as const] : []))), [viewItems]);
  // UX-N10 : jours, semaines (au lundi) ou mois selon la durée du planning montré, comme « Automatique » de la Frise.
  const shownDates = shownRows.map((r) => ({ start: localDate(r.start), end: svarEnd(r.end) }));
  const days = spanDays(shownDates);
  const shown = shownRange(shownDates);
  const [from, to] = [shown?.start.getTime() ?? 0, shown?.end.getTime() ?? 0];
  // D-440 : choix de la personne, « Automatique » si le niveau choisi est trop fin pour la durée montrée.
  const scaleChoice: TimelineScale = ganttScaleAvailable(display.scale, days) ? display.scale : 'auto';
  const scalePlan = useMemo(() => ganttScalePlan(days, scaleChoice, to > from ? { start: new Date(from), end: new Date(to) } : null), [days, scaleChoice, from, to]);
  // Autre échelle : le diagramme revient sur aujourd'hui, sinon le défilement gardé en points montre une autre période (D-555).
  useEffect(() => {
    const before = levelRef.current;
    levelRef.current = scalePlan.level;
    if (before === null || before === scalePlan.level) return;
    // SVAR change de largeur puis de défilement en plusieurs images : un défilement demandé avant la fin serait perdu.
    let frame = 0;
    let seen = '';
    let still = 0;
    const wait = (): void => {
      const chart = chartRef.current?.querySelector('.wx-chart');
      const now = `${chart?.scrollWidth}/${chart?.scrollLeft}`;
      still = now === seen ? still + 1 : 0;
      seen = now;
      if (still < 4) frame = requestAnimationFrame(wait);
      else if (ganttApi.current) scrollToToday(ganttApi.current, scalePlan.level);
    };
    frame = requestAnimationFrame(wait);
    return () => cancelAnimationFrame(frame);
  }, [scalePlan.level]);
  const tasks = useMemo<ITask[]>(
    () => ganttTasks({ rows: shownRows, cancelled: model.cancelled }, scheduled, refMap, progress, { dayPx: scalePlan.dayWidth, today, blocked, late, limits, colors: filter.colors.byId }),
    [shownRows, model.cancelled, scheduled, refMap, progress, scalePlan.dayWidth, today, blocked, late, limits, filter.colors.byId],
  );
  // Geste fini (écrit et relu, ou refusé) : chaque barre qui suivait est rendue à sa place.
  useEffect(() => {
    if (busy) return;
    dragFrom.current = null;
    if (chartRef.current) followDrag(chartRef.current, [], 0);
  }, [busy, tasks, message]);
  const refCell = (r: GanttRow, side: 'start' | 'end'): string => {
    const x = refMap?.get(r.id);
    return r.phase || x === undefined ? '—' : x === 'absent' ? M.REF_ADDED : x === null ? '—' : formatDateFr(x[side]);
  };
  // Colonnes au choix (D-941) : le texte de celles qui se lisent n'est écrit que si elles sont montrées.
  const [columns, setColumns] = usePlanColumns(projectId, view.key, say);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [printing, setPrinting] = useState(false);
  // Ouverte depuis la Frise, la fenêtre attend les jours et les liens : sans eux, elle dirait que rien ne se calcule.
  const readyToAnalyse = (team.data !== undefined || team.failed) && (links.data !== undefined || links.failed) && (dueDays.data !== undefined || dueDays.failed);
  const tool: PlanTool | null = printing ? 'print' : readyToAnalyse ? analysis : null;
  const ownFields = useMemo(() => fieldColumns(def, view), [def, view]);
  const allColumns = [...EDIT_COLUMNS, ...READ_COLUMNS, ...ownFields];
  const names = useMemo(() => itemNames(ctx.items), [ctx.items]);
  const readTexts = (r: GanttRow, item: Item | undefined): Record<string, string> => {
    const own = progress.get(r.id);
    const ref = refMap && !r.phase && !model.cancelled.has(r.id) ? endGap(calOf(r.id), endForGap(r, own), refMap.get(r.id)) : undefined;
    return planTexts(columns ?? [], {
      def,
      item,
      phase: r.phase,
      names,
      scheduled: scheduled.get(r.id),
      actual: own,
      reference: refMap ? { start: refCell(r, 'start'), end: refCell(r, 'end'), gap: ref === undefined ? '' : M.refGapText(ref) } : null,
    });
  };
  const chooseColumns = (next: string[] | null) => {
    setColumns(next);
    // Le tableau prend la largeur de ses colonnes, sans dépasser sa plus grande ; il se redimensionne toujours à la main.
    setDisplay({ ...display, table: next ? Math.min(TABLE_MAX, Math.max(TABLE_DEFAULT, widthOf(chosenPlanColumns(allColumns, next)))) : TABLE_DEFAULT });
  };
  const tableRows: PlanTableRow[] = shownRows.map((r) => {
    const item = itemById.get(r.id);
    const { constraint, deadline } = schedulingOf(item ?? {});
    const gone = model.cancelled.has(r.id);
    const open = r.category !== 'done' && !gone;
    const alert = !open ? null : deadline !== null && r.end > deadline ? DEADLINE_MISSED : constraint && !r.hasChildren && constraintBreach(constraint, r, calOf(r.id)) !== null ? M.brokenBy(r.ref, constraintText(constraint)) : null;
    return {
      id: r.id,
      ref: r.ref,
      title: r.title,
      level: r.level ?? 1,
      expanded: r.expanded,
      fixed: !canEditRow(r.id) || r.phase || r.hasChildren === true,
      phase: r.phase,
      parent: r.hasChildren === true,
      milestone: r.milestone,
      cancelled: gone,
      done: r.category === 'done',
      start: r.start,
      end: r.end,
      halves: r.halves,
      days: scheduled.get(r.id)?.duration ?? null,
      percent: progress.get(r.id)?.percent ?? null,
      person: r.assignee,
      personEditable: canEditRow(r.id) && !!typeOf(r.id)?.roles?.assignee,
      blocked: blocked.get(r.id) ?? null,
      late: late.has(r.id),
      alert,
      ...(columns ? { texts: readTexts(r, item) } : {}),
      ...(columns?.includes('preds') && !r.phase ? { preds: predsCell(predsInput, r.id) } : {}),
    };
  });
  // Chaque flèche prend son vrai type (GANTT-LIENS) ; SVAR ne dessine pas le décalage : la liste et la phrase de l'annonce le disent en texte.
  const svarLinks = useMemo(() => {
    const shown = new Set(shownRows.map((r) => r.id));
    return model.links.filter((l) => shown.has(l.pred) && shown.has(l.succ)).map((l) => ({ id: l.id, source: l.pred, target: l.succ, type: TYPE_TO_SVAR[l.type ?? 'fs'] }));
  }, [model, shownRows]);
  const highlightTime = useCallback(
    (date: Date, unit: string): string => {
      // Seule la ligne du bas (jours, semaines ou mois) marque aujourd'hui ; la ligne du haut de l'échelle reste neutre.
      if (unit !== 'day') return unit === scalePlan.scales[scalePlan.scales.length - 1]?.unit && columnHoldsToday(date, unit, new Date()) ? 'pos-gantt-today' : '';
      const iso = isoOf(date);
      if (!iso) return '';
      // UX-N10 (C5) : la colonne du jour porte un trait « aujourd'hui ».
      const today = iso === toIsoDate(new Date()) ? ' pos-gantt-today' : '';
      if (!calendar) return today.trim();
      try {
        const { am, pm } = workParts(calendar, iso);
        return (!am && !pm ? 'wx-weekend pos-gantt-off' : !am || !pm ? 'wx-weekend pos-gantt-off-half' : '') + today;
      } catch {
        return today.trim();
      }
    },
    [calendar, scalePlan],
  );

  const isGone = (id: string): boolean => ends?.get(id)?.deleted === true;
  const spans = useMemo(() => new Map(model.rows.map((r) => [r.id, { start: r.start, end: r.end }])), [model]);
  const network: NetworkInput = { def, kept: filter.kept, items: itemById, links: links.data ?? null, parentIds: model.parentIds, cancelled: model.cancelled, spans, scheduled, progress, blocked, late, criticalOnly, refOf, isGone };
  // Sous le dessin, la liste s'écrit par tranches (D-1241) : 3 000 lignes d'un coup figeaient l'écran plusieurs secondes.
  const cut = useSliced();
  const lineSlice = cut(shownRows, 'lignes');
  const undatedSlice = cut(model.unplanned, 'sans date');
  const hasDrawing = isNetwork ? filter.kept.length > 0 && (!criticalOnly || shownRows.length > 0) : shownRows.length > 0;
  const keepAsDiagram = async () => {
    if (busyRef.current) return say(M.BUSY);
    busyRef.current = true;
    setBusy(true);
    try {
      const refused = await (await import('../network/keep-network')).keepNetwork(ctx, network, today);
      if (refused) say(refused);
    } catch (e) {
      say(M.announceFailed(e instanceof Error ? e.message : String(e)));
    } finally {
      release();
    }
  };

  // Le réseau montre aussi les éléments sans date : leurs enchaînements se règlent donc au clavier dans la liste, comme les autres.
  const linkable: readonly { id: string; ref: string; title: string }[] = [...model.rows.filter((r) => !r.phase), ...(isNetwork ? model.unplanned : [])].filter((r) => canEditRow(r.id));
  /**
   * Boutons pendant une écriture : `aria-disabled`, jamais `disabled`, car le navigateur retirerait le focus à celui qui l'a (planning-17). Un appui dit
   * alors qu'un changement est en cours ; les gestes qui écrivent le disent d'eux-mêmes (`run`), les autres passent par `whenFree`.
   */
  const paused = { 'aria-disabled': busy || undefined } as const;
  const whenFree = (go: () => void) => () => (busyRef.current ? say(M.BUSY) : go());
  // « Changer… » d'un prédécesseur : le lien ouvert, ce qu'il était alors, et ses deux champs.
  const [editing, setEditing] = useState<{ linkId: string; from: Timing; type: DependencyType; lag: string } | null>(null);
  const submitAdd = (pred: string, succ: string, type: DependencyType, lagText: string) => {
    const lag = parseLag(lagText);
    if (lag === null) return say(M.LAG_INVALID);
    addLink(pred, succ, { type, lag });
  };
  const submitChange = (l: { id: string; pred: string; succ: string; type?: DependencyType; lag?: number }) => {
    if (!editing) return;
    if (busyRef.current) return say(M.BUSY);
    const lag = parseLag(editing.lag);
    if (lag === null) return say(M.LAG_INVALID);
    const before = effectiveTiming(l);
    const after = { type: editing.type, lag };
    const same = (a: Timing, b: Timing) => a.type === b.type && a.lag === b.lag;
    setEditing(null);
    if (same(after, editing.from) || same(after, before)) return;
    // Même règle que les cases du tableau (coupures-14) : ce qu'un autre a changé pendant la saisie n'est pas remplacé.
    if (!same(before, editing.from)) return say(M.announceFailed(M.LINK_CHANGED_SINCE));
    changeLink(l.id, l.pred, l.succ, before, after);
  };
  // D-337 : export vers Microsoft Project (données relues par le serveur ; la référence montrée, s'il y en a une, est écrite en référence n° 0).
  const exportMsp = async () => {
    if (busyRef.current) return say(M.BUSY);
    busyRef.current = true;
    setBusy(true);
    try {
      const r = await exportPlanToMsProject({ projectId, projectName: ctx.project.name, viewKey: view.key, referenceId: refShown?.id ?? null, title: M.EXPORT_MSP_TITLE });
      if (r) say(M.exportMspDone(r, refShown?.number ?? null));
    } catch (e) {
      say(M.announceFailed(e instanceof Error ? e.message : String(e)));
    } finally {
      release();
    }
  };
  const submitCapture = async () => {
    const name = (capture ?? '').trim();
    if (busyRef.current) return say(M.BUSY);
    if (!name) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const b = await capturePlanReference(projectId, name.slice(0, 200));
      setCapture(null);
      setRefChoice(b.id);
      references.reload();
      say(M.refCaptured(b.number, b.label));
    } catch (e) {
      say(M.refCaptureFailed(e instanceof Error ? e.message : String(e)));
    } finally {
      release();
    }
  };

  const marginOf = (r: GanttRow, s: ScheduledTask | undefined, key: 'totalFloat' | 'freeFloat'): string =>
    r.phase ? '—' : model.cancelled.has(r.id) ? 'hors du calcul (annulé)' : calendar === null ? M.NOT_COMPUTED : s ? M.floatText(s[key]) : 'hors du calcul';

  /** Une tâche attendue, avec « Changer… » et le retrait. */
  const predLine = (l: GanttLinkView) => (
    <li key={l.id} data-testid="gantt-pred">
      <span data-testid="gantt-pred-text">{M.predText(refOf(l.pred), l.type ?? 'fs', l.lag ?? 0)}</span>
      {canEditRow(l.pred) && canEditRow(l.succ) && (
        <button
          type="button"
          className="btn btn-link btn-sm"
          onClick={whenFree(() => setEditing(editing?.linkId === l.id ? null : { linkId: l.id, from: effectiveTiming(l), type: l.type ?? 'fs', lag: String(l.lag ?? 0) }))}
          {...paused}
          aria-expanded={editing?.linkId === l.id}
          aria-label={M.CHANGE_LINK(refOf(l.pred))}
        >
          {M.CHANGE_LINK_TEXT}
        </button>
      )}
      {canEditRow(l.pred) && canEditRow(l.succ) && (
        <FocusBack>
          <button type="button" className="btn btn-link btn-sm" onClick={() => removeLink(l.id, l.pred, l.succ, effectiveTiming(l))} {...paused} aria-label={M.REMOVE_LINK(refOf(l.pred))}>
            <Sign kind="no" />
          </button>
        </FocusBack>
      )}
      {editing?.linkId === l.id && (
        <FocusBack>
          <form
            className="gantt-change-link"
            aria-label={M.CHANGE_LINK_TITLE(refOf(l.succ), refOf(l.pred))}
            onSubmit={(e) => {
              e.preventDefault();
              submitChange(l);
            }}
          >
            <label>
              {M.ADD_LINK_TYPE}{' '}
              <select value={editing.type} onChange={(e) => setEditing({ ...editing, type: e.target.value as DependencyType })} data-testid="gantt-change-type">
                {DEPENDENCY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {M.typeLabel(t)}
                  </option>
                ))}
              </select>
            </label>{' '}
            <label>
              {M.ADD_LINK_LAG}{' '}
              <input
                type="text"
                inputMode="numeric"
                size={5}
                value={editing.lag}
                onChange={(e) => setEditing({ ...editing, lag: e.target.value })}
                aria-describedby={`gantt-lag-hint-${view.key}`}
                data-testid="gantt-change-lag"
              />
            </label>{' '}
            <button type="submit" className="btn btn-secondary btn-sm" {...paused}>
              {M.CHANGE_SUBMIT}
            </button>{' '}
            <button type="button" className="btn btn-link btn-sm" onClick={() => setEditing(null)}>
              {M.CHANGE_CLOSE}
            </button>
          </form>
        </FocusBack>
      )}
    </li>
  );

  // D-440 : choix de l'échelle, dans l'en-tête du tableau avec « Aujourd'hui » (D-1290) ; sans aucune barre, au bout des outils.
  const scaleSelect = (
    <GanttScaleSelect
      value={scaleChoice}
      days={days}
      onChange={(next) => {
        setDisplay({ ...display, scale: next });
        // Le changement se voit sur le diagramme : dit aux lecteurs d'écran seulement.
        setMessage({ text: M.announceScale(SCALE_LABELS[next]), quiet: true });
      }}
    />
  );
  // D-648 : les gestes rares derrière « … ».
  const rare: MenuEntry[] = [
    ...(!desk && canEdit && hasTeamRight(ctx.project, 'pilotage') && references.data !== null && capture === null
      ? [{ key: 'reference', label: M.REF_CAPTURE, testId: 'gantt-ref-capture', onSelect: whenFree(() => setCapture(M.refDefaultName(toIsoDate(new Date())))) }]
      : []),
    ...(!desk && isNetwork && links.data && canKeepNetwork(ctx) ? [{ key: 'keep', label: <span title={N.KEEP_HINT}>{N.KEEP}</span>, testId: 'network-keep', onSelect: whenFree(() => void keepAsDiagram()) }] : []),
    ...(!isNetwork && !copy && shownRows.length > 0 ? [{ key: 'print', label: GANTT_PRINT_OPEN, testId: 'gantt-print', onSelect: () => setPrinting(true) }] : []),
    ...(desk ? [] : [{ key: 'msp', label: <span title={M.EXPORT_MSP_HINT}>{M.EXPORT_MSP}</span>, testId: 'gantt-export-msp', onSelect: whenFree(() => void exportMsp()) }]),
    ...(!desk && onProjectDays ? [{ key: 'days', label: M.PROJECT_DAYS_OPEN, testId: 'gantt-project-days', onSelect: whenFree(onProjectDays) }] : []),
    ...(!desk && !copy && everyTypeWritable(ctx.project) ? [{ key: 'msp-import', label: M.IMPORT_MSP, onSelect: whenFree(() => ctx.showTab('imports')) }] : []),
  ];

  return (
    <div className="view gantt" data-view={view.key} data-testid="gantt-view" data-filter-frame="" {...filter.frameProps}>
      {/* D-1290 : les gestes sur la ligne de « Filtrer » ; dessous, ce que le calcul dit du planning (chemin critique, référence, fin). */}
      <KanbanFilterBar
        {...{ ...filter.barProps, colors: filter.colors }}
        inline={
          <div className="gantt-plan-bar" data-testid="gantt-plan-bar">
            {canEdit && calendar !== null && links.data && !links.error && recalc === null && (
              <button type="button" ref={recalcOpen} className="btn btn-secondary btn-sm" onClick={whenFree(() => openRecalc('push'))} {...paused} data-testid="gantt-recalc-open">
                {M.RESCHEDULE_BUTTON}
              </button>
            )}
            {rare.length > 0 && <MenuButton bare floating size="sm" label={<Sign kind="more" />} ariaLabel={M.MORE_ACTIONS} testId="gantt-more" entries={rare} />}
            {!isNetwork && shownRows.length === 0 && scaleSelect}
          </div>
        }
      />
      <div className="gantt-plan-line small">
        <label>
          <input type="checkbox" checked={criticalOnly} onChange={(e) => setCriticalOnly(e.target.checked)} disabled={calendar === null} data-testid="gantt-critical-only" /> {M.CRITICAL_ONLY}
        </label>
        {!isNetwork && references.data && references.data.length > 0 && (
          <label>
            {M.REF_LABEL}{' '}
            <select value={refId ?? ''} onChange={(e) => setRefChoice(e.target.value || null)} data-testid="gantt-ref-select">
              <option value="">{M.REF_NONE}</option>
              {references.data.map((b) => (
                <option key={b.id} value={b.id}>
                  {M.refOption(b.number, b.label, b.capturedAt)}
                </option>
              ))}
            </select>
          </label>
        )}
        {calendar !== null && planFinish && (
          <p data-testid="gantt-plan-finish">
            {M.planFinishText(planFinish, critical.length, critical.filter((t) => archived.has(t.id)).length, criticalParents.length)}{' '}
            {refShown && refMap && <span data-testid="gantt-ref-finish">{M.refFinishText(refShown.number, refFinish, refFinishGap)}</span>}
          </p>
        )}
      </div>
      <ArchiveMention count={filter.archived} withExport={true} />
      {!canEdit && (
        <p className="muted small" role="note" data-testid="gantt-readonly">
          {readOnlySentence}
        </p>
      )}
      {links.error && <ReadFailed what="les dépendances" error={{ message: links.data ? links.error.message : M.LINKS_UNREAD }} onRetry={links.reload} stale={!!links.data} testId="gantt-links-unread" />}
      {team.data === null && (
        <p className="muted small" role="note" data-testid="gantt-calendar-unread">
          {team.error && `${team.error.message} `}
          {M.CALENDAR_UNREAD}
        </p>
      )}
      {capture !== null && <GanttReferenceForm name={capture} paused={paused} hint={`${M.REF_CAPTURE_HINT}${hasChangeType(ctx) ? ` ${M.REF_CAPTURE_WHERE}` : ''}`} onName={setCapture} onSubmit={() => void submitCapture()} onClose={() => setCapture(null)} />}
      {refShown && !refPlan.loading && refPlan.data === null && (
        <p className="muted small" role="note" data-testid="gantt-ref-unread">
          {M.REF_UNREAD}
        </p>
      )}
      {!isNetwork && viewEmptied && <ViewHidesAll text={VIEW_EMPTY_DATED} condition={filter.barProps.condition} />}
      {!isNetwork && filterEmptied && <FilterHidesAll text={FILTER_EMPTY_PLANNING} />}
      {isNetwork && filter.viewEmpties() && <ViewHidesAll text={N.VIEW_EMPTY_NETWORK} condition={filter.barProps.condition} />}
      {isNetwork && !filter.viewEmpties() && filter.active && filter.kept.length === 0 && filter.allowed.length > 0 && <FilterHidesAll text={N.FILTER_EMPTY_NETWORK} />}
      {criticalOnly && !filterEmptied && !viewEmptied && shownRows.length === 0 && (
        <p className="muted small" role="note" data-testid="gantt-critical-empty">
          {critical.length > 0 ? M.CRITICAL_ONLY_HIDDEN : M.CRITICAL_ONLY_EMPTY}
        </p>
      )}

      {canEdit && calendar !== null && recalc !== null && (
        <GanttRecalcPanel viewKey={view.key} recalc={recalc} title={recalcTitle} note={recalcNote} paused={paused} whenFree={whenFree} onPropose={openRecalc} onApply={applyRecalc} onClose={() => setRecalc(null)} />
      )}

      {/* UI-R01 : l'annonce d'un geste flotte en bas du diagramme au lieu de réserver une ligne au-dessus (le diagramme ne saute pas). */}
      <div className={`gantt-stage${hasDrawing ? ' has-chart' : ''}`}>
      <div className={`gantt-status${hasDrawing ? ' is-floating' : ''}${message.text || lastDone || lastUndone ? '' : ' is-empty'}${faded && !lastDone && !lastUndone ? ' is-faded' : ''}`} data-testid="gantt-status">
        <span role="status" aria-live="polite" aria-atomic="true" className={faded ? 'sr-only' : undefined} data-testid="gantt-announce">
          {message.text}
        </span>
        {lastDone && (
          <FocusBack>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void undo()} title={undoNote ?? M.undoTitle(lastDone.text)} disabled={undoNote !== null} {...paused} data-testid="gantt-undo">
              {undoLabel}
            </button>
          </FocusBack>
        )}
        {lastUndone && (
          <FocusBack>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void goBack('redo')} title={M.redoTitle(lastUndone.text)} {...paused} data-testid="gantt-redo">
              {M.REDO}
            </button>
          </FocusBack>
        )}
      </div>
      {canEdit && targets.length > 0 && <PlanPicked count={targets.length} busy={busy} onShift={(n) => (n === null ? say(M.GROUP_ZERO) : moveGroup(n))} onRow={lines.move} onClear={clearPicked} />}

      {hasDrawing && (
        <button type="button" className="btn btn-secondary btn-sm gantt-skip" onClick={() => listRef.current?.focus()}>
          {M.SKIP_TO_LIST}
        </button>
      )}
      {isNetwork && (links.data || !links.error) && (hasDrawing || viewItems.length === 0) && (
        <Suspense fallback={<Spinner />}>
          <PlanNetwork
            input={network}
            describedBy={`gantt-hint-${view.key}`}
            isFiltered={filter.active}
            canAdd={canEdit && !!addType}
            onOpen={ctx.openItem}
            onLink={canEdit ? (from, to) => addLink(from, to) : undefined}
            onUnlink={canEdit ? (l) => removeLink(l.id, l.from, l.to, { type: l.type, lag: l.lag }) : undefined}
          />
        </Suspense>
      )}
      {!isNetwork && shownRows.length > 0 && (
        <div className="plan-split">
        <PlanTable
          rows={tableRows}
          busy={busy}
          width={display.table ?? TABLE_DEFAULT}
          onWidth={(px) => setDisplay({ ...display, table: px })}
          chart={chartRef}
          chartKey={themeName}
          corner={
            <>
              {scaleSelect}
              <button type="button" className="btn btn-link btn-sm" onClick={() => ganttApi.current && scrollToToday(ganttApi.current, scalePlan.level)} data-testid="gantt-today">
                {M.TODAY_BUTTON}
              </button>
              <button type="button" className="btn btn-link btn-sm" onClick={() => setColumnsOpen(true)} data-testid="plan-columns-open">
                {PLAN_COLUMNS_OPEN}
              </button>
            </>
          }
          columns={{ all: allColumns, chosen: columns }}
          onOpen={ctx.openItem}
          onFold={toggleFold}
          onStart={(id, iso) => typeDates(id, 'move', (item, span, cal) => planStartAt(def, item, span, iso, cal))}
          onEnd={(id, iso) => typeDates(id, 'resize', (item, span, _cal, row) => planEndAt(def, item, span, iso, row.milestone))}
          onDuration={(id, text) => typeDates(id, 'resize', (item, span, cal) => planDuration(def, item, span, text, cal))}
          onPercent={typePercent}
          onPerson={typePerson}
          onPreds={typePreds}
          picked={picked}
          onPick={canEdit ? pick : undefined}
          onDrop={canEdit ? lines.drop : undefined}
          onStale={(id) => say(`Rien n’a changé. ${skippedLine([{ ref: refOf(id), why: CHANGED_SINCE }])}`)}
        />
        <div className="pos-gantt" ref={chartRef} role="region" aria-label={M.GANTT_REGION} aria-describedby={`gantt-hint-${view.key}`} data-testid="gantt-chart" data-scale={scalePlan.level}>
          <PickedRows.Provider value={picked}>
            <Gantt
              key={themeName}
              tasks={tasks}
              links={svarLinks}
              scales={scalePlan.scales}
              columns={false}
              displayMode="chart"
              cellWidth={scalePlan.cellWidth}
              cellHeight={36}
              scaleHeight={30}
              readonly={!canEdit}
              highlightTime={highlightTime}
              taskTemplate={GanttBarText}
              init={init}
            />
          </PickedRows.Provider>
        </div>
        </div>
      )}
      {load && !isNetwork && !copy && shownRows.length > 0 && <PlanLoad ctx={ctx} api={ganttApi} chart={chartRef} scale={scalePlan} chartKey={themeName} changed={desk?.changed} />}
      </div>
      {columnsOpen && (
        <PlanColumnsDialog
          plan={[...EDIT_COLUMNS, ...READ_COLUMNS]}
          fields={ownFields}
          shown={columns ?? columnsFor(display.table ?? TABLE_DEFAULT)}
          onChange={chooseColumns}
          onReset={() => chooseColumns(null)}
          onClose={() => setColumnsOpen(false)}
        />
      )}
      {tool && (
        <PlanTools
          {...{ tool, ctx, view, model, cpm, refOf, today, calendar }}
          items={viewItems}
          rows={shownRows}
          level={scalePlan.level}
          reference={refShown && refMap ? { id: refShown.id, name: M.refOption(refShown.number, refShown.label, refShown.capturedAt) } : null}
          calendarOf={calOf}
          onClose={() => (printing ? setPrinting(false) : onAnalysed?.())}
        />
      )}
      {canEdit && addType && <PlanQuickAdd typeLabel={`Nouvelle ligne (${addType.label.toLowerCase()})`} onAdd={addItem} />}

      <section className="gantt-list" aria-labelledby={`gantt-caption-${view.key}`}>
        {/* F1 (UX-R01) : l'aide du planning, repliée ; ouverte par « Comment lire le planning ? » sous le diagramme (D-648). */}
        <button type="button" className="link-button gantt-help-toggle" aria-expanded={helpOpen} aria-controls={`gantt-help-${view.key}`} onClick={() => setHelpOpen((v) => !v)} data-testid="gantt-help-toggle">
          {M.HELP_TOGGLE}
        </button>
        <div id={`gantt-help-${view.key}`} className="gantt-help muted small" hidden={!helpOpen} data-testid="gantt-help">
          {team.data && <p data-testid="gantt-calendar-sentence">{M.CALENDAR_SENTENCE}</p>}
          <p data-testid="gantt-rule">
            {M.RULE_SENTENCE} {hasPhases && `${M.PHASE_RULE} `}
            {isNetwork ? N.NETWORK_CRITICAL : M.CRITICAL_LEGEND}
          </p>
          {isTree && <p data-testid="gantt-tree-sentence">{M.TREE_SENTENCE}</p>}
          <p id={`gantt-hint-${view.key}`}>
            {isNetwork ? `${N.NETWORK_HINT} ${canEdit ? N.NETWORK_LINK_HINT : readOnlySentence} ${N.NETWORK_KEYBOARD}` : <>{canEdit ? `${M.GANTT_CHART_HINT} ${M.GROUP_HINT}` : readOnlySentence} {M.REF_LEGEND} {M.PROGRESS_LEGEND} {M.LIMIT_LEGEND}</>}
          </p>
        </div>
        {/* Audit de simplicité (S3) : la phrase clavier repliée ; elle reste citée par la liste (aria-describedby). */}
        <MoreHelp label="Raccourcis clavier">
          <p id={`gantt-keys-${view.key}`}>{M.KEYBOARD_HINT}</p>
        </MoreHelp>
        <table className="table gantt-table" ref={listRef} tabIndex={-1} data-testid="gantt-table">
          <caption id={`gantt-caption-${view.key}`}>{isNetwork ? N.LIST_CAPTION : M.TABLE_CAPTION}</caption>
          <thead>
            <tr>
              <th scope="col">{M.COL_ITEM}</th>
              <th scope="col">{M.COL_START}</th>
              <th scope="col">{M.COL_END}</th>
              <th scope="col">{M.COL_DURATION}</th>
              <th scope="col">{M.COL_TOTAL}</th>
              <th scope="col">{M.COL_FREE}</th>
              <th scope="col">{M.COL_CRITICAL}</th>
              <th scope="col">{M.COL_PREDECESSORS}</th>
              <th scope="col">{M.COL_DAYS}</th>
              <th scope="col">{M.COL_PERCENT}</th>
              <th scope="col">{M.COL_ACTUAL_START}</th>
              <th scope="col">{M.COL_ACTUAL_END}</th>
              {refMap && (
                <>
                  <th scope="col">{M.COL_REF_START}</th>
                  <th scope="col">{M.COL_REF_END}</th>
                  <th scope="col" title={M.REAL_GAP_NOTE}>
                    {M.COL_REF_GAP}
                  </th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {lineSlice.shown.map((r) => {
              const s = scheduled.get(r.id);
              const isLinkable = (l: { why: string }): boolean => isNetwork && l.why === 'no_dates';
              const preds = [...shownOf(r.id), ...unseenOf(r.id).filter(isLinkable)];
              const unseen = unseenOf(r.id).filter((l) => !isLinkable(l));
              const externals = externalOf(r.id).filter((x) => x.direction === 'pred');
              return (
                <tr
                  key={r.id}
                  data-row-id={r.id}
                  data-critical={s?.critical ? 'true' : 'false'}
                  className={s?.critical ? 'is-critical' : undefined}
                  {...(r.level !== undefined ? { 'data-level': r.level, 'data-parent-row': r.hasChildren ? 'true' : 'false' } : {})}
                >
                  <th scope="row" {...(r.level !== undefined ? { className: 'gantt-tree-cell', style: { paddingInlineStart: `calc(${r.level - 1} * 1.5em)` } } : {})}>
                    {r.expanded !== undefined && <GanttFold refText={r.ref} expanded={r.expanded} onToggle={() => toggleFold(r.id)} />}
                    {r.phase ? (
                      <span>
                        {r.ref} <span className="muted">({M.PHASE_MILESTONE})</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="link-button"
                        aria-keyshortcuts={canEditRow(r.id) ? M.KEYSHORTCUTS : undefined}
                        aria-describedby={`gantt-keys-${view.key}`}
                        onKeyDown={onRowKey(r)}
                        onClick={() => ctx.openItem(r.id)}
                        data-testid="gantt-row"
                      >
                        <span className="ref">{r.ref}</span> {r.title}
                        {r.milestone ? ` (${M.MILESTONE})` : ''}
                      </button>
                    )}
                    {r.outOfFilter && <span className="muted small"> ({M.OUT_OF_FILTER})</span>}
                  </th>
                  <td>{formatDateFr(r.start)}{r.halves?.start ? ', après-midi' : ''}</td>
                  <td>
                    {formatDateFr(r.end)}{r.halves?.end ? ', midi' : ''}
                    {r.pauses && <span className="muted small" data-testid="gantt-paused"> ({pausesText(r.pauses)})</span>}
                    {r.hasChildren && (
                      <span className="muted small gantt-parent-dates" data-testid="gantt-parent-dates">
                        {' '}
                        ({M.PARENT_COMPUTED} ; {M.ownDates(r.own ?? null)}
                        {r.ownOutside ? <strong data-testid="gantt-own-outside"> ; {M.OWN_OUTSIDE}</strong> : null})
                      </span>
                    )}
                  </td>
                  <td>{r.phase || model.cancelled.has(r.id) || !s ? '—' : decimalText(s.duration)}</td>
                  <td data-testid="gantt-total-float">{marginOf(r, s, 'totalFloat')}</td>
                  <td>{marginOf(r, s, 'freeFloat')}</td>
                  <td data-testid="gantt-critical">{s?.critical ? <strong>{M.YES}</strong> : M.NO}</td>
                  <td tabIndex={-1}>
                    {preds.length === 0 && unseen.length === 0 && externals.length === 0 ? (
                      M.NONE
                    ) : (
                      <ul className="gantt-preds">
                        {preds.map(predLine)}
                        {unseen.map((l) => (
                          <li key={l.id} className="muted">
                            {M.unseenPred(refOf(l.pred), l)}
                          </li>
                        ))}
                        {externals.map((x) => (
                          <li key={x.id} className="muted">
                            {M.externalText(x)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td className="gantt-days-cell" data-testid="gantt-days">
                    {r.phase || model.cancelled.has(r.id) || calendar === null ? (
                      '—'
                    ) : (
                      <>
                        {rowDays.get(r.id)?.origin ?? ''}
                        {rowDays.get(r.id)?.mention && (
                          <span className="muted" data-testid="gantt-days-mention">
                            {' '}
                            ({rowDays.get(r.id)?.mention})
                          </span>
                        )}
                      </>
                    )}
                  </td>
                  <td tabIndex={-1} data-testid="gantt-percent">
                    {r.phase ? '—' : M.percentText(progress.get(r.id)?.computed ? (progress.get(r.id)?.percent ?? null) : (progress.get(r.id)?.percent ?? 0))}
                    {progress.get(r.id)?.computed && <span className="muted small"> ({M.PERCENT_COMPUTED})</span>}
                    {!r.phase && !r.hasChildren && canEditRow(r.id) && !model.cancelled.has(r.id) && (
                      <>
                        {' '}
                        <button
                          type="button"
                          className="btn btn-link btn-sm"
                          onClick={whenFree(() => afterLeaveGuards(() => setProgressEdit(progressEdit === r.id ? null : r.id)))}
                          {...paused}
                          aria-expanded={progressEdit === r.id}
                          aria-label={M.progressEditLabel(r.ref)}
                          data-testid="gantt-progress-open"
                        >
                          {M.PROGRESS_EDIT}
                        </button>
                      </>
                    )}
                    {progressEdit === r.id && (
                      <FocusBack>
                        <GanttProgressForm
                          refText={r.ref}
                          initial={draftOf(progressOf(currentItem(r.id) ?? {}))}
                          planned={r.milestone ? { start: r.end, end: r.end } : { start: r.start, end: r.end }}
                          today={toIsoDate(new Date())}
                          busy={busy}
                          onSubmit={(value) => saveProgress(r.id, value)}
                          onClose={() => setProgressEdit(null)}
                        />
                        {!desk && <PauseTask def={def} item={currentItem(r.id)} calendar={calOf(r.id)} busy={busy} onPlan={(plan) => applyPlan(r, plan, 'resize')} />}
                      </FocusBack>
                    )}
                  </td>
                  <td data-testid="gantt-actual-start">{r.phase ? '—' : formatDateFr(progress.get(r.id)?.actualStart ?? null) || '—'}</td>
                  <td data-testid="gantt-actual-end">{r.phase ? '—' : formatDateFr(progress.get(r.id)?.actualEnd ?? null) || '—'}</td>
                  {refMap && (
                    <>
                      <td data-testid="gantt-ref-start">{refCell(r, 'start')}</td>
                      <td data-testid="gantt-ref-end">{refCell(r, 'end')}</td>
                      <td data-testid="gantt-ref-gap">{r.phase || model.cancelled.has(r.id) ? '—' : M.refGapText(endGap(calOf(r.id), endForGap(r, progress.get(r.id)), refMap.get(r.id)))}</td>
                    </>
                  )}
                </tr>
              );
            })}
            <MoreRow slice={lineSlice} what="lignes" span={refMap ? 15 : 12} />
          </tbody>
        </table>

        {canEdit && linkable.length > 1 && <PlanLinkForm ends={linkable} paused={paused} hintId={`gantt-lag-hint-${view.key}`} onAdd={submitAdd} />}
        {canEdit && (
          <p className="muted small" id={`gantt-lag-hint-${view.key}`}>
            {M.LAG_HINT}
          </p>
        )}

        <GanttNotes external={model.external} lateLinks={cpm.lateLinks} excluded={cpm.excludedTasks} refOf={refOf} />
        {model.unplanned.length > 0 && (
          <section className="unplanned">
            <h3>{M.UNPLANNED_TITLE(model.unplanned.length)}</h3>
            <ul>
              {undatedSlice.shown.map((item) => (
                <li key={item.id}>
                  <button type="button" className="link-button" onClick={() => ctx.openItem(item.id)}>
                    <span className="ref">{item.ref}</span> {item.title}
                  </button>
                  {canEditRow(item.id) && firstDates(def, item.typeKey, today, calOf(item.id)) !== null && (
                    <FocusBack>
                      <button type="button" className="btn btn-link btn-sm" {...paused} aria-label={M.planItLabel(item.ref)} onClick={() => planUndated(item.id)}>
                        {M.PLAN_IT}
                      </button>
                    </FocusBack>
                  )}
                  {isNetwork && writtenOf(item.id).some((l) => itemById.has(l.pred)) && <ul className="gantt-preds">{writtenOf(item.id).filter((l) => itemById.has(l.pred)).map(predLine)}</ul>}
                </li>
              ))}
              <MoreItem slice={undatedSlice} what="lignes" />
            </ul>
          </section>
        )}
      </section>
    </div>
  );
}

/** Ce qu'il contient rend le focus à ce qui l'entoure en disparaissant : sa case dans la liste, sinon le cadre du Gantt (planning-17). */
function FocusBack({ children }: { children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null);
  useFocusBack(box);
  return <span ref={box}>{children}</span>;
}
