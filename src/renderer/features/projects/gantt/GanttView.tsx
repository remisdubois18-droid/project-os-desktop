/**
 * Vue Gantt d'un Planning (BAO-3, UC-16 ; UC-20 en lecture pour les jalons de phase). Le dessin est celui de SVAR React Gantt (édition gratuite, MIT,
 * `docs/DEPENDENCIES.md`) ; tout le reste vient du produit :
 * - période d'un élément : `planningSpan`, la même règle que la frise ; filtre commun des vues : `useViewFilter` ;
 * - dépendances : liens `depends_on` lus par `links.list`, écrits par `links.create` / `links.update` / `links.delete` ; quatre types et un décalage
 *   (GANTT-LIENS, D-258), à la souris (les quatre bouts de SVAR, table `SVAR_TO_TYPE`) et au clavier (formulaire, « Changer… ») ;
 * - chemin critique et marges : `criticalPath` du noyau, chaque élément sur les jours de la personne en charge (`loadDueDays`, relance 1, D-256), sinon
 *   sur ceux de l'équipe (`loadTeamCalendar`, aussi pour les hachures) ; l'origine des jours est dite sur chaque ligne ; aucune fonction PRO de SVAR ;
 * - dates : `items.update` avec `rev`, puis « Annuler » (`gantt-write.ts`) ; un geste qui bouge un élément (ou un lien ajouté ou changé ici) repousse
 *   juste assez ses successeurs non terminés et non annulés (`successor-shift.ts` du noyau, `gantt-shift.ts`), jamais avancés (D-258), en un seul
 *   « Annuler » ;
 * - gestes : selon `projectWritable` et `isCopy` (aucun droit lu en V1, D-313) ; sinon lecture seule, dite par une phrase.
 * Accessibilité : une liste lisible au lecteur d'écran donne chaque ligne (début, fin, durée, marges, critique, prédécesseurs) ; Alt + flèches y déplacent
 * et allongent d'un jour de travail ; chaque changement est annoncé dans une zone `aria-live` ; « Annuler » est un bouton atteignable au clavier.
 * Arbre (FINITIONS-D280 F2) : sous-éléments en retrait, barre d'un parent calculée (`gantt-model.ts`), jamais déplacée (souris et clavier refusés, dit
 * par une phrase) ; plier et déplier par un bouton (`GanttFold`), état de l'écran seulement ; aucun raccourci nouveau.
 * C1 (audit du 18/12/2026) : rouge réservé au retard (règle du noyau `overdueIds`, comme la frise), critique entouré de gris quand la case
 * « Chemin critique seulement » est cochée (PIL-04) ; colonne « Tâche » fixe à gauche, diagramme à la hauteur de ses lignes, tableau sur ses
 * colonnes de base (PIL-08) ; un lien s'ajoute au clavier par le seul formulaire de la rubrique « Dépendances » (PIL-09), la souris trace toujours
 * un lien dans le diagramme (successeurs repoussés), « Changer… » et « × » restent dans le tableau.
 * D6 (audit du 18/12/2026, PIL-01, D-479) : une méthode qui montre le Planning en version simple (Méthode simple 1.15.0, `modules.menu`),
 * outils avancés éteints, n'affiche que la frise et la liste Début · Fin · Responsable · Avancement ; chemin critique, référence,
 * export vers MS Project, recalcul, durée, prédécesseurs et colonnes savantes sont sous le repli « Planification avancée ». La colonne
 * « Jours comptés » ne répète plus les jours de l'équipe sur chaque ligne : ils sont dits une fois au-dessus du tableau.
 */
import { MoreHelp } from '../../../components/MoreHelp';
import { Gantt, type IApi, type ITask } from '@svar-ui/react-gantt';
import '@svar-ui/react-gantt/style.css';
import './gantt-recalc.css';
import './gantt-plan.css';
import './gantt-actual.css';
import { useCallback, useContext, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { DEPENDENCY_TYPES, effectiveTiming, type DependencyType } from '../../../../core/domain/link-timing';
import { OverdueTag, overdueIds } from '../../../components/overdue';
import type { ChangeNotice, Item } from '../../../../core/contracts/entities';
import type { ViewDef } from '../../../../core/contracts/method';
import { criticalPath, type ScheduledTask } from '../../../../core/domain/critical-path';
import { formatDateFr, toIsoDate } from '../../../../core/domain/dates';
import { planningSpan } from '../../../../core/domain/workday-spans';
import { projectWritable } from '../../../../core/domain/project-writable';
import { workParts, type WorkCalendar } from '../../../../core/domain/workdays';
import { call, withBatch } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { useThemeName } from '../../../shell/use-theme-name';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';
import { KanbanFilterBar } from '../views/KanbanFilterBar';
import { loadDueDays } from '../views/use-automations';
import { readScreenScope } from '../views/use-current-person';
import { loadTeamCalendar, planRefresh } from '../views/use-plan-days';
import { useViewFilter } from '../views/use-shared-filter';
import { rowDaysOf, type RowDays } from './gantt-row-days';
import { dropShift, isoOf, stepper } from './gantt-dates';
import * as M from './gantt-messages';
import { columnHoldsToday, ganttScaleAvailable, ganttScalePlan, registerMondayWeek, spanDays } from './gantt-scale';
import { GANTT_DEFAULT, useDisplay, type GanttDisplay } from '../views/view-display-memory';
import { TIMELINE_SCALES, type TimelineScale } from '../../../../core/domain/timeline-scale';
import { SCALE_LABELS, SCALE_TOO_FINE } from '../views/timeline-messages';
import { GanttFold } from './GanttFold';
import { PlanningSideSlot } from './planning-side-slot';
import { useSimpleScreen } from '../advanced-tools';
import { createPortal } from 'react-dom';
import { buildGanttModel, isPhaseRow, planMove, planResizeEnd, planResizeStart, type DatePlan, type GanttRow } from './gantt-model';
import { ALWAYS_YES, ganttRights, isReadonly, NO_RIGHTS, readOnlySentence as readOnlyOf, type GanttRights } from './gantt-rights';
import { createLink, deleteLink, undoChange, updateLink, writeProgress, writeShift, type Atomic, type GanttCall, type GanttUndo, type Outcome, type ShiftUndo, type Timing, type UndoReport } from './gantt-write';
import { proposeReschedule, sameProposal, type RescheduleMode, type RescheduleProposal } from './gantt-reschedule';
import { accessChanged, accountUnreadSentence, dueDaysRefresh, gestureBlocked, mouseSpan, parseLag, shiftText, successorWrites, TYPE_TO_SVAR, typeOfSvar, withLink, type ShiftContext } from './gantt-shift';
import { ganttTasks } from './gantt-tasks';
import { endGap, referenceFinish } from './gantt-reference';
import { draftOf, endForGap, progressByItem } from './gantt-progress';
import { GanttProgressForm } from './GanttProgressForm';
import { progressOf } from '../../../../core/domain/actual-progress';
import { capturePlanReference, loadPlanReferences, loadReferenceSpans } from '../views/use-plan-reference';
import { exportPlanToMsProject } from '../views/plan-ms-project';
import './gantt.css';
import './gantt-stage.css';
import { MenuButton } from '../../../components/Menu';

// Unité « semaine » au lundi, déclarée une fois avant tout diagramme (UX-N10).
registerMondayWeek();

export function GanttView({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const projectId = ctx.project.id;
  const copy = isCopy(ctx.project);
  const writableProject = projectWritable(ctx.project);
  const viewItems = useMemo(() => ctx.items.filter((i) => view.typeKeys.includes(i.typeKey)), [ctx.items, view.typeKeys]);
  const filter = useViewFilter(ctx, view.typeKeys, viewItems);

  // Lectures facultatives, sans trace : appelées seulement si le droit est acquis.
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId) || accessChanged(n);
  const links = useQuery(() => call('links.list', { projectId, kind: 'depends_on', includeIncoming: true }), [projectId], concerns);
  const hasPhases = def.phases.length > 0;
  const phases = useQuery(
    () => (hasPhases && !copy ? call('phases.overview', { projectId }) : Promise.resolve(null)),
    [projectId, hasPhases, copy],
    concerns,
  );
  const team = useQuery(() => loadTeamCalendar(projectId), [projectId], planRefresh(projectId));
  const calendar = team.data?.calendar ?? null;
  // Jours de chaque personne en charge (relance 1) : même lecture que les échéances en jours de travail (`loadDueDays`), aucune méthode nouvelle.
  // Relus aussi quand les droits ou le compte changent (suite de BAO-3 : `dueDaysRefresh`). `accountKey` nul : le compte de l'écran n'a pas pu être lu.
  const dueDays = useQuery(
    async () => {
      const scope = await readScreenScope();
      // Enveloppé : une fonction rendue telle quelle serait prise par React pour une fonction de mise à jour de l'état.
      return { of: await loadDueDays(scope.me ?? '', toIsoDate(new Date()), projectId), accountKey: scope.accountKey };
    },
    [projectId],
    dueDaysRefresh(projectId),
  );
  const accountUnread = accountUnreadSentence(dueDays.data);
  const rights = useQuery<GanttRights>(() => ganttRights({ projectId, copy, writable: writableProject, decide: ALWAYS_YES }), [projectId, copy, writableProject], accessChanged);
  const can = rights.data ?? NO_RIGHTS;
  const readOnlySentence = readOnlyOf(copy, writableProject);

  // Parents pliés (arbre) : état de l'écran, rien d'enregistré.
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const toggleFold = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const model = useMemo(
    () => buildGanttModel({ def, viewItems, kept: filter.kept, projectItems: ctx.items, links: links.data ?? null, phases: phases.data?.phases ?? null, collapsed }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [def, viewItems, filter.kept.map((i) => `${i.id}:${i.rev}`).join(','), ctx.items, links.data, phases.data, collapsed],
  );
  const isTree = model.rows.some((r) => r.hasChildren === true || (r.level ?? 1) > 1);
  // Jours de chaque ligne : la personne en charge, sinon l'équipe (avec une mention si ses jours ne se lisent pas). Tant que la lecture des jours des
  // personnes n'est pas revenue, l'équipe sans mention.
  const rowDays = useMemo(() => {
    const t = team.data ? { calendar: team.data.calendar, origin: team.data.origin } : null;
    const read = dueDays.data?.of;
    return new Map<string, RowDays>(model.cpmTasks.map((x) => [x.id, read === undefined ? rowDaysOf(null, null, t) : rowDaysOf(x.assignee, read, t)]));
  }, [model, team.data, dueDays.data]);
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
  // « Chemin critique seulement » (D-329) : état de l'écran, rien d'enregistré ; le calcul reste fait sur tout le planning.
  const [criticalOnly, setCriticalOnly] = useState(false);
  // D6 (PIL-01, D-479) : version simple du Planning ; « Planification avancée » rouvre tout (état de l'écran, rien d'enregistré).
  const simple = useSimpleScreen('planning');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const expert = !simple || advancedOpen;
  const shownRows = useMemo(() => (criticalOnly ? model.rows.filter((r) => scheduled.get(r.id)?.critical === true) : model.rows), [criticalOnly, model.rows, scheduled]);
  // Planning de référence (D-329, UC-19) : la plus récente par défaut, ou celle choisie (`null` : aucune) ; jamais lue sur une copie partielle.
  const references = useQuery(() => (copy ? Promise.resolve(null) : loadPlanReferences(projectId)), [projectId, copy], concerns);
  const [refChoice, setRefChoice] = useState<string | null | undefined>(undefined);
  // D6 : en version simple (planification avancée repliée), aucune référence n'est montrée.
  const refId = !expert ? null : refChoice === undefined ? (references.data?.[0]?.id ?? null) : refChoice;
  const refShown = references.data?.find((x) => x.id === refId) ?? null;
  const refSpans = useQuery(() => (refShown ? loadReferenceSpans(def, projectId, refShown.id, ctx.items) : Promise.resolve(null)), [refShown?.id, def, projectId, ctx.items], concerns);
  // Pendant une lecture, la réponse précédente (autre référence) n'est jamais montrée (relecture D-329).
  const refMap = refShown && !refSpans.loading ? (refSpans.data ?? null) : null;
  const [capture, setCapture] = useState<string | null>(null);
  const planFinish = cpm.finish;
  const refFinish = refMap ? referenceFinish(cpm.tasks.map((t) => t.id).filter((id) => !model.parentIds.has(id)), refMap) : null;
  const refFinishGap = refFinish && planFinish && calendar ? endGap(calendar, { end: planFinish }, { start: refFinish, end: refFinish }) : null;
  const itemById = useMemo(() => new Map<string, Item>(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  // PIL-04 : retard selon la règle du noyau (la même que la frise et le tableau de bord) ; le seul rouge du Gantt.
  const late = useMemo(() => overdueIds(def, ctx.items), [def, ctx.items]);
  // PIL-08 : tableau sous le diagramme sur ses colonnes de base ; les autres à la demande (état de l'écran).
  const [allColumns, setAllColumns] = useState(false);
  // D6 (PIL-01, D-479) : version simple du Planning ; « Planification avancée » rouvre tout (état de l'écran, rien d'enregistré).
  const teamDays = team.data ? rowDaysOf(null, null, { calendar: team.data.calendar, origin: team.data.origin }).origin : '';
  const refOf = (id: string): string => itemById.get(id)?.ref ?? M.OTHER_PROJECT_END;

  const [message, setMessage] = useState<{ text: string; undo: GanttUndo | null }>({ text: '', undo: null });
  /** Une phrase qui n'est pas un changement réussi (refus, échec) : l'annulation précédente reste offerte (I1, relance 1). */
  const say = useCallback((text: string) => setMessage((prev) => ({ text, undo: prev.undo })), []);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  // Éléments rendus par `items.update` : un second geste rapide part de leur `rev`, même si la liste du projet n'est pas encore relue (I1, relance 1).
  const saved = useRef(new Map<string, Item>());
  const keep = useCallback((item: Item) => {
    const known = saved.current.get(item.id);
    if (!known || item.rev > known.rev) saved.current.set(item.id, item);
  }, []);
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
        if (r.ok) setMessage(done(r.value));
        else say(M.announceFailed(r.why));
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [say],
  );
  const gcall = call as unknown as GanttCall;

  // Repoussement des successeurs (GANTT-LIENS) : entrée du plan, lue au moment du geste.
  const projectItemIds = useMemo(() => new Set(ctx.items.map((i) => i.id)), [ctx.items]);
  const shiftCtx = (): ShiftContext => ({ def, model, rowDays, team: calendar, projectItemIds, currentItem, refOf });

  /**
   * Écrit un geste composé : d'abord `first` (dates de la tâche du geste, ou rien pour un lien), puis les successeurs repoussés ; un seul « Annuler ».
   * Un arrêt en cours dit ce qui n'est pas écrit et garde l'annulation de la partie écrite.
   */
  const writeComposite = async (
    first: { item: Item; fields: Record<string, string>; before: Record<string, string | null> } | null,
    w: Extract<ReturnType<typeof successorWrites>, { ok: true }>,
  ): Promise<{ undo: ShiftUndo; written: { ref: string; days: number }[]; stopped: string | null; failedWhy: string | null }> => {
    const writes = [...(first ? [{ item: first.item, fields: first.fields, before: first.before }] : []), ...w.writes];
    const r = await writeShift(gcall, writes, keep, withBatch as unknown as Atomic<GanttCall>);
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
  const applyPlan = (row: GanttRow, plan: DatePlan, kind: 'move' | 'resize') => {
    if (!plan.ok) return say(plan.why);
    const item = currentItem(row.id);
    const blocked = gestureBlocked(busyRef.current, !!item);
    if (blocked || !item) return say(blocked ?? M.ITEM_GONE);
    const w = successorWrites(shiftCtx(), { id: row.id, start: plan.start, end: plan.end });
    if (!w.ok) return say(w.why);
    const base = row.milestone ? M.announceMilestone(row.ref, plan.end) : kind === 'move' ? M.announceMoved(row.ref, plan.start, plan.end) : M.announceResized(row.ref, plan.start, plan.end);
    void run(
      async () => {
        const r = await writeComposite({ item, fields: plan.fields, before: plan.before }, w);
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
  const refusal = (row: GanttRow): string | null => (row.phase ? M.PHASE_READONLY : !can.items ? readOnlySentence : null);

  const keyMove = (row: GanttRow, n: number, resize: boolean) => {
    // Suite de BAO-3 : un geste ignoré le dit (écriture en cours, élément introuvable).
    if (busyRef.current) return say(M.BUSY);
    const refused = refusal(row);
    if (refused) return say(refused);
    // Arbre : la barre d'un parent suit ses sous-éléments (jamais déplacée ni allongée).
    if (row.hasChildren) return say(M.PARENT_FIXED);
    const item = currentItem(row.id);
    if (!item) return say(M.ITEM_GONE);
    // Un jour de travail de la personne en charge (sinon de l'équipe) ; la fin montrée est relue sur l'élément le plus récent.
    const step = stepper(calOf(row.id));
    const shift = (iso: string) => step(iso, n);
    const end = planningSpan(def, item)?.end ?? row.end;
    if (resize && !row.milestone) applyPlan(row, planResizeEnd(def, item, end, shift), 'resize');
    else applyPlan(row, planMove(def, item, shift), 'move');
  };
  const onRowKey = (row: GanttRow) => (e: KeyboardEvent<HTMLElement>) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
    e.preventDefault();
    keyMove(row, e.key === 'ArrowRight' ? 1 : -1, e.shiftKey);
  };

  /** Période d'un élément relue sur l'élément le plus récent (relance 1 : jamais la ligne du modèle, peut-être périmée). */
  const freshSpan = (id: string): { start: string; end: string } | null => {
    const it = currentItem(id);
    return it ? planningSpan(def, it) : null;
  };
  /** Successeurs à repousser après un lien ajouté ou changé : seul ce lien est suivi depuis le prédécesseur, à ses dates actuelles. */
  const linkShift = (pred: string, succ: string, timing: Timing): ReturnType<typeof successorWrites> => {
    const p = freshSpan(pred);
    if (!p) return { ok: true, writes: [], kept: [], note: null };
    const w = successorWrites(shiftCtx(), { id: pred, start: p.start, end: p.end }, withLink(model.cpmLinks, pred, succ, timing), { pred, succ });
    // Sans le droit de changer les dates : le lien est écrit, aucun successeur n'est repoussé, et la phrase le dit.
    if (w.ok && w.writes.length > 0 && !can.items) return { ok: true, writes: [], kept: w.kept, note: M.SHIFT_NO_RIGHTS };
    return w;
  };

  // Recalcul du planning (D-323) : proposé d'abord, écrit en un seul lot sur « Appliquer », un seul « Annuler ».
  const [recalc, setRecalc] = useState<{ mode: RescheduleMode; late: boolean; proposal: RescheduleProposal; changed?: boolean } | null>(null);
  // D6 (relecture) : revenu à la version simple (repli refermé, ou outils avancés éteints depuis le menu), les options savantes sont
  // remises à zéro et les panneaux de la planification avancée fermés : rien de caché ne reste actif.
  useEffect(() => {
    if (expert) return;
    setCriticalOnly(false);
    setAllColumns(false);
    setCapture(null);
    setRecalc(null);
  }, [expert]);
  const recalcTitle = useRef<HTMLHeadingElement>(null);
  // D1 (VIS-09) : « Recalculer le planning… » est rangé dans « Autres commandes » ; le focus revient sur ce bouton.
  const recalcOpen = useRef<HTMLSpanElement>(null);
  /** F1 (UX-R01) : aide du planning repliée par défaut. */
  const [helpOpen, setHelpOpen] = useState(false);
  const sideSlot = useContext(PlanningSideSlot);
  // D-440 : échelle choisie à la main (comme la Frise), gardée pour ce projet le temps de la session, jamais écrite.
  const [display, setDisplay] = useDisplay<GanttDisplay>('gantt', projectId, view.key, GANTT_DEFAULT);
  const recalcWasOpen = useRef(false);
  // Accessibilité : le focus va au titre du panneau à l'ouverture, et revient au bouton à la fermeture.
  useEffect(() => {
    if (recalc !== null && !recalcWasOpen.current) recalcTitle.current?.focus();
    if (recalc === null && recalcWasOpen.current) recalcOpen.current?.querySelector('button')?.focus();
    recalcWasOpen.current = recalc !== null;
  }, [recalc]);
  // D-337 : « travail en retard » reporté après le jour du poste, au choix de la personne (décoché par défaut, comme Microsoft Project).
  const proposeNow = (mode: RescheduleMode, late: boolean) => proposeReschedule({ ...shiftCtx(), parentIds: model.parentIds }, mode, late ? { today: toIsoDate(new Date()) } : null);
  const openRecalc = (mode: RescheduleMode, late = recalc?.late ?? false) => setRecalc({ mode, late, proposal: proposeNow(mode, late) });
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
        const r = await writeShift(gcall, p.writes, keep, withBatch as unknown as Atomic<GanttCall>);
        if (r.failed) return { ok: false as const, why: `${refOf(r.failed.itemId)} : ${r.failed.why}. Rien n’a été écrit.` };
        return { ok: true as const, value: r.steps };
      },
      (steps) => ({ text: M.rescheduleDone(steps.length, M.rescheduleFinish(p.finishBefore, p.finishAfter)), undo: { kind: 'shift', steps } as ShiftUndo }),
    );
  };

  const addLink = (pred: string, succ: string, timing: Timing = { type: 'fs', lag: 0 }) => {
    void run(
      async () => {
        const c = await createLink(gcall, { projectId, pred, succ, existing: model.links, timing });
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
  const changeLink = (linkId: string, pred: string, succ: string, before: Timing, after: Timing) => {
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
  const removeLink = (linkId: string, pred: string, succ: string, timing?: Timing) => {
    void run(() => deleteLink(gcall, { projectId, linkId, pred, succ, ...(timing ? { timing } : {}) }), (undo) => ({ text: M.announceUnlinked(refOf(succ), refOf(pred)), undo }));
  };

  // Gestes de SVAR interceptés : la vue écrit elle-même, puis les données relues redessinent le diagramme (rien n'est appliqué par SVAR).
  const busy0 = () => busyRef.current;
  const live = useRef({ model, can, currentItem, calOf, applyPlan, say, refusal, addLink, removeLink, ctx, busy: busy0 });
  live.current = { model, can, currentItem, calOf, applyPlan, say, refusal, addLink, removeLink, ctx, busy: busy0 };
  // SVAR dessine le quadrillage d'après la couleur de bordure lue au montage : le remonter quand le thème change.
  const themeName = useThemeName();
  const ganttApi = useRef<IApi | null>(null);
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
      if ((hasStart && hasEnd) || row.milestone) L.applyPlan(row, planMove(def, item, dropShift(cal, span.start, diff)), 'move');
      else if (hasEnd) L.applyPlan(row, planResizeEnd(def, item, span.end, dropShift(cal, span.end, diff)), 'resize');
      else if (hasStart) L.applyPlan(row, planResizeStart(def, item, span.start, span.end, dropShift(cal, span.start, diff)), 'resize');
      return false;
    });
    api.intercept('add-link', (ev: { link: { source?: string | number; target?: string | number; type?: string } }) => {
      const L = live.current;
      const pred = String(ev.link.source);
      const succ = String(ev.link.target);
      // Les quatre types de SVAR sont acceptés (GANTT-LIENS) et convertis par une table unique (`SVAR_TO_TYPE`).
      const type = typeOfSvar(ev.link.type);
      if (!L.can.linkCreate) L.say(M.LINKS_READONLY);
      else if (type === null) L.say(M.LINK_TYPE_REFUSED);
      else if (isPhaseRow(pred) || isPhaseRow(succ)) L.say(M.PHASE_READONLY);
      else L.addLink(pred, succ, { type, lag: 0 });
      return false;
    });
    api.intercept('delete-link', (ev: { id: string | number }) => {
      const L = live.current;
      const link = L.model.links.find((l) => l.id === String(ev.id));
      if (!link) return false;
      if (!L.can.linkDelete) L.say(M.LINKS_READONLY);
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
    setTimeout(() => scrollToToday(api), 0);
  }, []);

  const undo = async () => {
    const u = message.undo;
    if (!u || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const r = await undoChange(gcall, u, keep);
      const report = r.ok ? (r.value as UndoReport | null) : null;
      setMessage(
        r.ok
          ? { text: report ? M.undoReport(report.restored, report.kept.map((k) => ({ ref: refOf(k.itemId), why: k.why })), report.linkWhy, report.linkNote) : M.announceUndone, undo: null }
          : { text: M.undoRefused(r.why), undo: null },
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  const undoLabel = busy ? M.WORKING : M.UNDO;

  // Données passées à SVAR (mémorisées : un changement d'identité réinitialise son magasin).
  const tasks = useMemo<ITask[]>(() => ganttTasks({ rows: shownRows, cancelled: model.cancelled }, scheduled, refMap, progress, late), [shownRows, model.cancelled, scheduled, refMap, progress, late]);
  // Chaque flèche prend son vrai type (GANTT-LIENS) ; SVAR ne dessine pas le décalage : la liste et la phrase de l'annonce le disent en texte.
  const svarLinks = useMemo(() => {
    const shown = new Set(shownRows.map((r) => r.id));
    return model.links.filter((l) => shown.has(l.pred) && shown.has(l.succ)).map((l) => ({ id: l.id, source: l.pred, target: l.succ, type: TYPE_TO_SVAR[l.type ?? 'fs'] }));
  }, [model, shownRows]);
  // UX-N10 : jours, semaines (au lundi) ou mois selon la durée du planning montré, comme « Automatique » de la Frise.
  const days = spanDays(tasks);
  // D-440 : choix de la personne, « Automatique » si le niveau choisi est trop fin pour la durée montrée.
  const scaleChoice: TimelineScale = ganttScaleAvailable(display.scale, days) ? display.scale : 'auto';
  const scalePlan = useMemo(() => ganttScalePlan(days, scaleChoice), [days, scaleChoice]);
  // C1 (PIL-08) : la colonne « Tâche » prend de la largeur ; un changement d'échelle revient sur aujourd'hui (sinon la position en pixels de
  // l'échelle d'avant peut le laisser hors de l'écran).
  const firstLevel = useRef(scalePlan.level);
  useEffect(() => {
    if (firstLevel.current === scalePlan.level) return;
    firstLevel.current = scalePlan.level;
    const api = ganttApi.current;
    // E1 : saut fait dans l'effet même (SVAR a déjà pris la nouvelle échelle : l'effet de l'enfant passe avant celui-ci), avant que le
    // navigateur ne bride l'ancienne position. Remis à plus tard (`setTimeout`), il arrivait après ce bridage, que SVAR prend pour un
    // défilement de la personne : le saut suivant n'était alors pas appliqué à l'écran (aujourd'hui hors de vue, essai intermittent).
    if (api) scrollToToday(api);
  }, [scalePlan.level]);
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

  const readonly = isReadonly(can);
  const linkable = model.rows.filter((r) => !r.phase);
  // « Changer… » d'un prédécesseur : le lien ouvert et ses deux champs.
  const [editing, setEditing] = useState<{ linkId: string; type: DependencyType; lag: string } | null>(null);
  const submitChange = (l: { id: string; pred: string; succ: string; type?: DependencyType; lag?: number }) => {
    if (!editing) return;
    const lag = parseLag(editing.lag);
    if (lag === null) return say(M.LAG_INVALID);
    const before = effectiveTiming(l);
    const after = { type: editing.type, lag };
    setEditing(null);
    if (before.type === after.type && before.lag === after.lag) return;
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
      busyRef.current = false;
      setBusy(false);
    }
  };
  const submitCapture = async () => {
    const name = (capture ?? '').trim();
    if (!name || busyRef.current) return;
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
      busyRef.current = false;
      setBusy(false);
    }
  };
  const refCell = (r: GanttRow, side: 'start' | 'end'): string => {
    const x = refMap?.get(r.id);
    return r.phase || x === undefined ? '—' : x === 'absent' ? M.REF_ADDED : x === null ? '—' : formatDateFr(x[side]);
  };

  const marginOf = (r: GanttRow, s: ScheduledTask | undefined, key: 'totalFloat' | 'freeFloat'): string =>
    r.phase ? '—' : model.cancelled.has(r.id) ? 'hors du calcul (annulé)' : calendar === null ? M.NOT_COMPUTED : s ? M.floatText(s[key]) : 'hors du calcul';

  // D-440 : choix de l'échelle, sous la bascule « Frise | Gantt » (place libre) ; hors de la bascule (essais), au bout des outils.
  const scaleSelect = (
    <label className="small gantt-scale-choice" title={M.SCALE_LABEL}>
      <span className="sr-only">{M.SCALE_LABEL}</span>
      <select
        value={scaleChoice}
        onChange={(e) => {
          const next = e.target.value as TimelineScale;
          setDisplay({ ...display, scale: next });
          say(M.announceScale(SCALE_LABELS[next]));
        }}
        data-testid="gantt-scale-select"
      >
        {TIMELINE_SCALES.map((sc) => (
          <option key={sc} value={sc} disabled={!ganttScaleAvailable(sc, days)} title={ganttScaleAvailable(sc, days) ? undefined : SCALE_TOO_FINE}>
            {SCALE_LABELS[sc]}
            {ganttScaleAvailable(sc, days) ? '' : M.SCALE_TOO_FINE_SUFFIX}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="view gantt" data-view={view.key} data-testid="gantt-view" data-filter-frame="" {...filter.frameProps}>
      {/* F1 (UI-R01), puis D1 (VIS-09, audit du 18/12/2026) : une seule ligne d'outils — Filtrer, chemin critique, référence montrée,
          Aujourd'hui, aide, échelle ; l'export vers MS Project, l'enregistrement d'une référence et le recalcul sont rangés dans
          « Autres commandes ». La phrase de fin du planning passe sous la ligne. */}
      <KanbanFilterBar
        {...filter.barProps}
        inline={
          <div className="gantt-plan-bar" data-testid="gantt-plan-bar">
            {simple && (
              <button
                type="button"
                className="btn btn-link btn-sm"
                aria-expanded={advancedOpen}
                onClick={() => {
                  setAdvancedOpen((v) => !v);
                }}
                data-testid="gantt-advanced-toggle"
              >
                {M.ADVANCED_PLANNING} <span aria-hidden="true">{advancedOpen ? '▾' : '▸'}</span>
              </button>
            )}
            {expert && (
            <label className="small">
              <input type="checkbox" checked={criticalOnly} onChange={(e) => setCriticalOnly(e.target.checked)} disabled={calendar === null} data-testid="gantt-critical-only" /> {M.CRITICAL_ONLY}
            </label>
            )}
            {expert && references.data && references.data.length > 0 && (
              <label className="small">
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
            <button type="button" className="btn btn-link btn-sm" onClick={() => ganttApi.current && scrollToToday(ganttApi.current)} disabled={shownRows.length === 0} data-testid="gantt-today">
              {M.TODAY_BUTTON}
            </button>
            <button type="button" className="link-button gantt-help-toggle" aria-expanded={helpOpen} aria-controls={`gantt-help-${view.key}`} onClick={() => setHelpOpen((v) => !v)} data-testid="gantt-help-toggle">
              {M.HELP_TOGGLE}
            </button>
            {sideSlot === null && scaleSelect}
            {expert && (
            <span ref={recalcOpen} className="gantt-more">
              <MenuButton
                size="sm"
                label={<>{M.MORE_COMMANDS} <span aria-hidden="true">▾</span></>}
                testId="gantt-more"
                entries={[
                  { key: 'msp', label: M.EXPORT_MSP, testId: 'gantt-export-msp', onSelect: () => void exportMsp(), ...(busy ? { disabled: M.BUSY_REASON } : {}) },
                  ...(!copy && writableProject && references.data !== null && capture === null
                    ? [{ key: 'ref', label: M.REF_CAPTURE, testId: 'gantt-ref-capture', onSelect: () => setCapture(M.refDefaultName(toIsoDate(new Date()))), ...(busy ? { disabled: M.BUSY_REASON } : {}) }]
                    : []),
                  ...(!readonly && calendar !== null && recalc === null
                    ? [{ key: 'recalc', label: M.RESCHEDULE_BUTTON, testId: 'gantt-recalc-open', onSelect: () => openRecalc('push'), ...(busy ? { disabled: M.BUSY_REASON } : {}) }]
                    : []),
                ]}
              />
            </span>
            )}
          </div>
        }
      />
      {calendar !== null && planFinish && (
        <p className="small gantt-plan-finish" data-testid="gantt-plan-finish">
          {expert ? M.planFinishText(planFinish, cpm.tasks.filter((t) => t.critical && !model.parentIds.has(t.id)).length) : M.planFinishSimple(planFinish)}{' '}
          {refShown && refMap && <span data-testid="gantt-ref-finish">{M.refFinishText(refShown.number, refFinish, refFinishGap)}</span>}
        </p>
      )}
      {sideSlot !== null && createPortal(scaleSelect, sideSlot)}
      {rights.data && readonly && (
        <p className="muted small" role="note" data-testid="gantt-readonly">
          {readOnlySentence}
        </p>
      )}
      {rights.data && !readonly && !can.items && (
        <p className="muted small" role="note" data-testid="gantt-readonly-items">
          {readOnlySentence}
        </p>
      )}
      {links.data === null && (
        <p className="muted small" role="note" data-testid="gantt-links-unread">
          {M.LINKS_UNREAD}
        </p>
      )}
      {team.data === null && (
        <p className="muted small" role="note" data-testid="gantt-calendar-unread">
          {M.CALENDAR_UNREAD}
        </p>
      )}
      {accountUnread && (
        <p className="muted small" role="note" data-testid="gantt-account-unread">
          {accountUnread}
        </p>
      )}

      {/* F1 (UX-R01) : l'aide du planning, repliée ; ouverte par « Comment lire le planning ? » de la ligne d'outils. */}
      <div id={`gantt-help-${view.key}`} className="gantt-help muted small" hidden={!helpOpen} data-testid="gantt-help">
        {/* D6 (PIL-01) : en version simple, l'aide ne parle ni de marges, ni de chemin critique, ni d'export. */}
        {expert && team.data && <p data-testid="gantt-calendar-sentence">{M.CALENDAR_SENTENCE}</p>}
        {expert && (
          <p data-testid="gantt-rule">
            {M.RULE_SENTENCE} {M.CRITICAL_LEGEND}
          </p>
        )}
        {/* D1 (VIS-09) : l'explication de l'export, quand il est rangé dans « Autres commandes ». */}
        {expert && (
          <p data-testid="gantt-export-msp-hint">
            « {M.EXPORT_MSP} » : {M.EXPORT_MSP_HINT}
          </p>
        )}
        {isTree && <p data-testid="gantt-tree-sentence">{M.TREE_SENTENCE}</p>}
        <p id={`gantt-hint-${view.key}`}>
          {readonly ? readOnlySentence : M.GANTT_CHART_HINT} {expert ? M.REF_LEGEND : ''} {M.PROGRESS_LEGEND}
        </p>
      </div>
      {capture !== null && (
        <form
          className="gantt-ref-capture"
          aria-label={M.REF_CAPTURE_TITLE}
          onSubmit={(e) => {
            e.preventDefault();
            void submitCapture();
          }}
          data-testid="gantt-ref-capture-form"
        >
          <label className="small">
            {M.REF_CAPTURE_NAME}{' '}
            <input type="text" value={capture} maxLength={200} onChange={(e) => setCapture(e.target.value)} data-testid="gantt-ref-name" autoFocus />
          </label>{' '}
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !capture.trim()} data-testid="gantt-ref-save">
            {M.REF_CAPTURE_SUBMIT}
          </button>{' '}
          <button type="button" className="btn btn-link btn-sm" onClick={() => setCapture(null)}>
            {M.REF_CAPTURE_CLOSE}
          </button>
          <p className="muted small">{M.REF_CAPTURE_HINT}</p>
        </form>
      )}
      {refShown && !refSpans.loading && refSpans.data === null && (
        <p className="muted small" role="note" data-testid="gantt-ref-unread">
          {M.REF_UNREAD}
        </p>
      )}
      {criticalOnly && shownRows.length === 0 && (
        <p className="muted small" role="note" data-testid="gantt-critical-empty">
          {M.CRITICAL_ONLY_EMPTY}
        </p>
      )}

      {!readonly && calendar !== null && recalc !== null && (
        <div className="gantt-recalc" data-testid="gantt-recalc">
          <section aria-labelledby={`gantt-recalc-title-${view.key}`} className="gantt-recalc-panel" data-testid="gantt-recalc-panel">
            <h3 className="small" id={`gantt-recalc-title-${view.key}`} ref={recalcTitle} tabIndex={-1}>
              {M.RESCHEDULE_TITLE}
            </h3>
            <p className="muted small">{M.RESCHEDULE_INTRO}</p>
            <fieldset>
              <legend className="small">{M.RESCHEDULE_MODE_LEGEND}</legend>
              {(['push', 'asap'] as const).map((mode) => (
                <label key={mode} className="small gantt-recalc-mode">
                  <input type="radio" name={`gantt-recalc-mode-${view.key}`} value={mode} checked={recalc.mode === mode} disabled={busy} onChange={() => openRecalc(mode)} data-testid={`gantt-recalc-${mode}`} />{' '}
                  {mode === 'push' ? M.RESCHEDULE_MODE_PUSH : M.RESCHEDULE_MODE_ASAP}
                </label>
              ))}
            </fieldset>
            <p className="small">
              <label>
                <input type="checkbox" checked={recalc.late} disabled={busy} onChange={(e) => openRecalc(recalc.mode, e.target.checked)} aria-describedby={`gantt-recalc-late-hint-${view.key}`} data-testid="gantt-recalc-late" />{' '}
                {M.RESCHEDULE_LATE}
              </label>{' '}
              <span className="muted" id={`gantt-recalc-late-hint-${view.key}`}>
                {M.RESCHEDULE_LATE_HINT}
              </span>
            </p>
            <p className="muted small">{M.RESCHEDULE_FIXED_RULE}</p>
            {recalc.changed && (
              <p role="alert" data-testid="gantt-recalc-changed">
                {M.RESCHEDULE_CHANGED}
              </p>
            )}
            {!recalc.proposal.ok ? (
              <p role="alert" data-testid="gantt-recalc-refused">
                {recalc.proposal.why}
              </p>
            ) : (
              <div data-testid="gantt-recalc-result">
                <p data-testid="gantt-recalc-sentence">
                  {recalc.proposal.lines.length === 0 ? M.RESCHEDULE_NOTHING : M.rescheduleCount(recalc.proposal.lines.length)} {M.rescheduleFinish(recalc.proposal.finishBefore, recalc.proposal.finishAfter)}
                </p>
                {recalc.proposal.lines.length > 0 && (
                  <table className="table gantt-table" data-testid="gantt-recalc-table">
                    <caption className="small">{M.RESCHEDULE_TITLE}</caption>
                    <thead>
                      <tr>
                        <th scope="col">{M.RESCHEDULE_COL_TASK}</th>
                        <th scope="col">{M.RESCHEDULE_COL_BEFORE}</th>
                        <th scope="col">{M.RESCHEDULE_COL_AFTER}</th>
                        <th scope="col">{M.RESCHEDULE_COL_SHIFT}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recalc.proposal.lines.map((l) => (
                        <tr key={l.id}>
                          <th scope="row">{l.ref}</th>
                          <td>{M.rescheduleSpan(l.before)}</td>
                          <td>{M.rescheduleSpan(l.after)}</td>
                          <td>
                            {M.rescheduleShift(l.days)}
                            {l.actual && !l.late && <span className="muted"> ({M.ACTUAL_MOVE})</span>}
                            {l.late && <span className="muted"> ({M.LATE_MOVE})</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {recalc.proposal.kept.length > 0 && (
                  <ul className="small" data-testid="gantt-recalc-kept">
                    {recalc.proposal.kept.map((k) => (
                      <li key={k.ref}>{M.rescheduleKept(k)}</li>
                    ))}
                  </ul>
                )}
                {(recalc.proposal.ignoredLinks > 0 || recalc.proposal.note) && (
                  <p className="muted small">{[M.rescheduleIgnored(recalc.proposal.ignoredLinks), recalc.proposal.note ?? ''].filter((x) => x !== '').join(' ')}</p>
                )}
                {!can.items && <p className="muted small">{M.RESCHEDULE_NO_RIGHTS}</p>}
              </div>
            )}
            <div className="gantt-recalc-actions">
              {recalc.proposal.ok && recalc.proposal.lines.length > 0 && can.items && (
                <button type="button" className="btn btn-primary btn-sm" onClick={applyRecalc} disabled={busy} data-testid="gantt-recalc-apply">
                  {M.RESCHEDULE_APPLY}
                </button>
              )}{' '}
              <button type="button" className="btn btn-link btn-sm" onClick={() => setRecalc(null)} data-testid="gantt-recalc-close">
                {M.RESCHEDULE_CLOSE}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* UI-R01 : l'annonce d'un geste flotte en bas du diagramme au lieu de réserver une ligne au-dessus (le diagramme ne saute pas). */}
      <div className={`gantt-stage${shownRows.length > 0 ? ' has-chart' : ''}`}>
      <div className={`gantt-status${shownRows.length > 0 ? ' is-floating' : ''}${message.text || message.undo ? '' : ' is-empty'}`} data-testid="gantt-status">
        <span role="status" aria-live="polite" aria-atomic="true" data-testid="gantt-announce">
          {message.text}
        </span>
        {message.undo && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void undo()} disabled={busy} data-testid="gantt-undo">
            {undoLabel}
          </button>
        )}
      </div>

      {shownRows.length > 0 && (
        <div
          className={`pos-gantt is-fitted${criticalOnly ? ' shows-critical' : ''}${expert ? '' : ' is-simple'}`}
          role="region"
          aria-label={M.GANTT_REGION}
          aria-describedby={`gantt-hint-${view.key}`}
          data-testid="gantt-chart"
          data-scale={scalePlan.level}
          // PIL-08 : hauteur à la mesure des lignes montrées (plus de grille vide sous deux actions), au plus celle d'avant.
          style={{ ['--pos-gantt-fit' as string]: `${chartHeight(shownRows.length, scalePlan.scales.length)}px` }}
        >
          <Gantt
            key={themeName}
            tasks={tasks}
            links={svarLinks}
            scales={scalePlan.scales}
            columns={NAME_COLUMNS}
            cellWidth={scalePlan.cellWidth}
            cellHeight={36}
            scaleHeight={30}
            readonly={readonly}
            highlightTime={highlightTime}
            taskTemplate={GanttBarText}
            init={init}
          />
        </div>
      )}
      </div>

      <section className="gantt-list" aria-labelledby={`gantt-caption-${view.key}`}>
        {/* Audit de simplicité (S3) : la phrase clavier repliée ; elle reste citée par la liste (aria-describedby). */}
        <MoreHelp label="Raccourcis clavier">
          <p id={`gantt-keys-${view.key}`}>{M.KEYBOARD_HINT}</p>
        </MoreHelp>
        {expert && (
        <label className="small gantt-all-columns">
          <input type="checkbox" checked={allColumns} onChange={(e) => setAllColumns(e.target.checked)} data-testid="gantt-all-columns" /> {M.ALL_COLUMNS}
        </label>
        )}
        {/* D6 (PIL-01) : les jours comptés de l'équipe, dits une fois ; une ligne ne dit que les jours d'une personne ou une mention. */}
        {expert && allColumns && teamDays && (
          <p className="muted small" data-testid="gantt-days-once">
            {M.daysOnce(teamDays)}
          </p>
        )}
        <table className="table gantt-table" data-testid="gantt-table">
          <caption id={`gantt-caption-${view.key}`}>{M.TABLE_CAPTION}</caption>
          <thead>
            <tr>
              <th scope="col">{M.COL_ITEM}</th>
              <th scope="col">{M.COL_START}</th>
              <th scope="col">{M.COL_END}</th>
              {simple && <th scope="col">{M.COL_ASSIGNEE}</th>}
              {expert && <th scope="col">{M.COL_DURATION}</th>}
              {allColumns && (
                <>
                  <th scope="col">{M.COL_TOTAL}</th>
                  <th scope="col">{M.COL_FREE}</th>
                  <th scope="col">{M.COL_CRITICAL}</th>
                </>
              )}
              {expert && <th scope="col">{M.COL_PREDECESSORS}</th>}
              {allColumns && <th scope="col">{M.COL_DAYS}</th>}
              <th scope="col">{simple ? M.PROGRESS_EDIT : M.COL_PERCENT}</th>
              {allColumns && (
                <>
                  <th scope="col">{M.COL_ACTUAL_START}</th>
                  <th scope="col">{M.COL_ACTUAL_END}</th>
                </>
              )}
              {refMap && allColumns && (
                <>
                  <th scope="col">{M.COL_REF_START}</th>
                  <th scope="col">{M.COL_REF_END}</th>
                </>
              )}
              {refMap && (
                <th scope="col" title={M.REAL_GAP_NOTE}>
                  {M.COL_REF_GAP}
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {shownRows.map((r) => {
              const s = scheduled.get(r.id);
              const preds = model.links.filter((l) => l.succ === r.id);
              const externals = model.external.filter((x) => x.itemId === r.id && x.direction === 'pred');
              return (
                <tr
                  key={r.id}
                  data-row-id={r.id}
                  data-critical={s?.critical ? 'true' : 'false'}
                  {...(late.has(r.id) ? { 'data-late': 'true' } : {})}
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
                        aria-keyshortcuts={can.items ? M.KEYSHORTCUTS : undefined}
                        aria-describedby={`gantt-keys-${view.key}`}
                        onKeyDown={onRowKey(r)}
                        onClick={() => ctx.openItem(r.id)}
                        data-testid="gantt-row"
                      >
                        <span className="ref">{r.ref}</span> {r.title}
                        {r.milestone ? ` (${M.MILESTONE})` : ''}
                      </button>
                    )}
                    {!r.phase && late.has(r.id) && !model.cancelled.has(r.id) && (
                      <>
                        {' '}
                        <OverdueTag compact />
                      </>
                    )}
                    {r.outOfFilter && <span className="muted small"> ({M.OUT_OF_FILTER})</span>}
                  </th>
                  <td>{formatDateFr(r.start)}</td>
                  <td>
                    {formatDateFr(r.end)}
                    {r.hasChildren && (
                      <span className="muted small gantt-parent-dates" data-testid="gantt-parent-dates">
                        {' '}
                        ({M.PARENT_COMPUTED} ; {M.ownDates(r.own ?? null)}
                        {r.ownOutside ? <strong data-testid="gantt-own-outside"> ; {M.OWN_OUTSIDE}</strong> : null})
                      </span>
                    )}
                  </td>
                  {simple && <td className="cell-person" data-testid="gantt-assignee">{r.phase || !r.assignee ? <span className="muted">—</span> : r.assignee}</td>}
                  {expert && <td>{r.phase || model.cancelled.has(r.id) || !s ? '—' : String(s.duration)}</td>}
                  {allColumns && (
                    <>
                      <td data-testid="gantt-total-float">{marginOf(r, s, 'totalFloat')}</td>
                      <td>{marginOf(r, s, 'freeFloat')}</td>
                      <td data-testid="gantt-critical">{s?.critical ? <strong>{M.YES}</strong> : M.NO}</td>
                    </>
                  )}
                  {expert && (
                  <td>
                    {preds.length === 0 && externals.length === 0 ? (
                      M.NONE
                    ) : (
                      <ul className="gantt-preds">
                        {preds.map((l) => (
                          <li key={l.id} data-testid="gantt-pred">
                            <span data-testid="gantt-pred-text">{M.predText(refOf(l.pred), l.type ?? 'fs', l.lag ?? 0)}</span>
                            {can.linkUpdate && (
                              <button
                                type="button"
                                className="btn btn-link btn-sm"
                                onClick={() => setEditing(editing?.linkId === l.id ? null : { linkId: l.id, type: l.type ?? 'fs', lag: String(l.lag ?? 0) })}
                                disabled={busy}
                                aria-expanded={editing?.linkId === l.id}
                                aria-label={M.CHANGE_LINK(refOf(l.pred))}
                              >
                                {M.CHANGE_LINK_TEXT}
                              </button>
                            )}
                            {can.linkDelete && (
                              <button type="button" className="btn btn-link btn-sm" onClick={() => removeLink(l.id, l.pred, l.succ, effectiveTiming(l))} disabled={busy} aria-label={M.REMOVE_LINK(refOf(l.pred))}>
                                ×
                              </button>
                            )}
                            {editing?.linkId === l.id && (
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
                                <button type="submit" className="btn btn-secondary btn-sm" disabled={busy}>
                                  {M.CHANGE_SUBMIT}
                                </button>{' '}
                                <button type="button" className="btn btn-link btn-sm" onClick={() => setEditing(null)}>
                                  {M.CHANGE_CLOSE}
                                </button>
                              </form>
                            )}
                          </li>
                        ))}
                        {externals.map((x) => (
                          <li key={x.id} className="muted">
                            {x.otherRef ?? M.OTHER_PROJECT_END} ({M.OTHER_PROJECT_END})
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                  )}
                  {allColumns && (
                    <td data-testid="gantt-days">
                      {r.phase || model.cancelled.has(r.id) || calendar === null ? (
                        '—'
                      ) : (
                        <>
                          {(rowDays.get(r.id)?.origin ?? '') === teamDays ? M.TEAM_DAYS_SHORT : (rowDays.get(r.id)?.origin ?? '')}
                          {rowDays.get(r.id)?.mention && (
                            <span className="muted" data-testid="gantt-days-mention">
                              {' '}
                              ({rowDays.get(r.id)?.mention})
                            </span>
                          )}
                        </>
                      )}
                    </td>
                  )}
                  <td data-testid="gantt-percent">
                    {r.phase ? '—' : M.percentText(progress.get(r.id)?.computed ? (progress.get(r.id)?.percent ?? null) : (progress.get(r.id)?.percent ?? 0))}
                    {progress.get(r.id)?.computed && <span className="muted small"> ({M.PERCENT_COMPUTED})</span>}
                    {!r.phase && !r.hasChildren && can.progress && !model.cancelled.has(r.id) && (
                      <>
                        {' '}
                        <button
                          type="button"
                          className="btn btn-link btn-sm"
                          onClick={() => setProgressEdit(progressEdit === r.id ? null : r.id)}
                          disabled={busy}
                          aria-expanded={progressEdit === r.id}
                          aria-label={M.progressEditLabel(r.ref)}
                          data-testid="gantt-progress-open"
                        >
                          {M.PROGRESS_EDIT}
                        </button>
                      </>
                    )}
                    {progressEdit === r.id && (
                      <GanttProgressForm
                        refText={r.ref}
                        initial={draftOf(progressOf(currentItem(r.id) ?? {}))}
                        planned={r.milestone ? { start: r.end, end: r.end } : { start: r.start, end: r.end }}
                        today={toIsoDate(new Date())}
                        busy={busy}
                        onSubmit={(value) => saveProgress(r.id, value)}
                        onClose={() => setProgressEdit(null)}
                      />
                    )}
                  </td>
                  {allColumns && (
                    <>
                      <td data-testid="gantt-actual-start">{r.phase ? '—' : formatDateFr(progress.get(r.id)?.actualStart ?? null) || '—'}</td>
                      <td data-testid="gantt-actual-end">{r.phase ? '—' : formatDateFr(progress.get(r.id)?.actualEnd ?? null) || '—'}</td>
                    </>
                  )}
                  {refMap && allColumns && (
                    <>
                      <td data-testid="gantt-ref-start">{refCell(r, 'start')}</td>
                      <td data-testid="gantt-ref-end">{refCell(r, 'end')}</td>
                    </>
                  )}
                  {refMap && (
                    <>
                      <td data-testid="gantt-ref-gap">{r.phase || model.cancelled.has(r.id) ? '—' : M.refGapText(endGap(calOf(r.id), endForGap(r, progress.get(r.id)), refMap.get(r.id)))}</td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>

        {can.linkCreate && linkable.length > 1 && (
          <p className="small gantt-link-tasks">
            <button type="button" className="btn btn-link btn-sm" onClick={() => ctx.showTab('dependencies', { anchor: M.LINK_FORM_ANCHOR })} aria-describedby={`gantt-link-hint-${view.key}`} data-testid="gantt-link-tasks">
              {M.LINK_TASKS}
            </button>{' '}
            <span className="muted" id={`gantt-link-hint-${view.key}`}>
              {M.LINK_TASKS_HINT}
            </span>
          </p>
        )}
        {can.linkUpdate && expert && (
          <p className="muted small" id={`gantt-lag-hint-${view.key}`}>
            {M.LAG_HINT}
          </p>
        )}

        {model.external.length > 0 && (
          <section data-testid="gantt-external">
            <h3 className="small">{M.OTHER_PROJECT_TITLE}</h3>
            <ul>
              {model.external.map((x) => (
                <li key={`${x.id}-${x.direction}`}>
                  {x.direction === 'pred' ? M.externalPred(refOf(x.itemId), x.otherRef) : M.externalSucc(refOf(x.itemId), x.otherRef)}
                </li>
              ))}
            </ul>
          </section>
        )}
        {cpm.lateLinks.length > 0 && (
          <section data-testid="gantt-late">
            <h3 className="small">{M.LATE_TITLE}</h3>
            <ul>
              {cpm.lateLinks.map((l) => (
                <li key={`${l.pred}-${l.succ}`}>{M.lateLine(refOf(l.succ), refOf(l.pred), l.days)}</li>
              ))}
            </ul>
          </section>
        )}
        {cpm.excludedTasks.length > 0 && (
          <section data-testid="gantt-excluded">
            <h3 className="small">{M.EXCLUDED_TITLE}</h3>
            <ul>
              {cpm.excludedTasks.map((x) => (
                <li key={x.id}>
                  {refOf(x.id)} : {M.excludedReason(x.reason)}
                </li>
              ))}
            </ul>
          </section>
        )}
        {model.unplanned.length > 0 && (
          <section className="unplanned">
            <h3>{M.UNPLANNED_TITLE(model.unplanned.length)}</h3>
            <ul>
              {model.unplanned.map((item) => (
                <li key={item.id}>
                  <button type="button" className="link-button" onClick={() => ctx.openItem(item.id)}>
                    <span className="ref">{item.ref}</span> {item.title}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </section>
    </div>
  );
}

/** Contenu d'une barre : le texte ; `is-late` (rouge, le mot « En retard » est écrit dans la colonne « Tâche »), `is-critical` (contour gris si la case
 *  « Chemin critique seulement » est cochée) ; barre d'un parent : `is-parent`. */
function GanttBarText({ data }: { data: ITask }) {
  const cls = `pos-gantt-bar${data.posCritical ? ' is-critical' : ''}${data.posLate ? ' is-late' : ''}${data.posPhase ? ' is-step' : ''}${data.posCancelled ? ' is-cancelled' : ''}${data.posParent ? ' is-parent' : ''}`;
  const floatPx = typeof data.posFloatPx === 'number' ? data.posFloatPx : 0;
  const percent = typeof data.posPercent === 'number' ? data.posPercent : 0;
  const ref = data.posRef as { left: number; width: number } | undefined;
  return (
    <>
      <span className={cls} data-pos-critical={data.posCritical ? 'true' : 'false'} {...(data.posParent ? { 'data-pos-parent': 'true' } : {})} title={`${String(data.text ?? '')}${data.posLate ? ` (${M.LATE_WORD})` : ''}`}>
        {data.type === 'milestone' ? '' : String(data.text ?? '')}
      </span>
      {/* D-329 : marge totale après la barre, référence sous la barre ; décoratifs (la liste sous le diagramme dit les mêmes valeurs). Jalon (D-333) :
          dessinés dans un repère remis droit au centre du losange (SVAR le tourne de 45°). */}
      {data.type === 'milestone' ? (
        (floatPx > 0 || ref) && (
          <span className="pos-gantt-ms" aria-hidden="true">
            {floatPx > 0 && <span className="pos-gantt-ms-float" style={{ width: `${floatPx}px` }} data-testid="gantt-float" title={M.floatTitle(Number(data.posFloatDays))} />}
            {ref && <span className="pos-gantt-ms-ref" style={{ left: `${ref.left}px` }} data-testid="gantt-ref-bar" />}
          </span>
        )
      ) : (
        <>
          {floatPx > 0 && <span className="pos-gantt-float" style={{ width: `${floatPx}px` }} aria-hidden="true" data-testid="gantt-float" title={M.floatTitle(Number(data.posFloatDays))} />}
          {ref && <span className="pos-gantt-ref" style={{ left: `${ref.left}px`, width: `${ref.width}px` }} aria-hidden="true" data-testid="gantt-ref-bar" />}
        </>
      )}
      {/* D-333 : part achevée, trait sombre dans la barre (la colonne « % achevé » de la liste dit la même valeur). */}
      {percent > 0 && data.type !== 'milestone' && <span className="pos-gantt-done" style={{ width: `${percent}%` }} aria-hidden="true" data-testid="gantt-done" />}
    </>
  );
}

/** Hauteur du diagramme (PIL-08) : lignes de 36 px, une ou deux lignes d'échelle de 30 px, la barre de défilement ; au moins trois lignes. */
export function chartHeight(rows: number, scaleRows: number): number {
  return Math.max(rows, 3) * 36 + scaleRows * 30 + 20;
}

/** Colonne « Tâche » (PIL-08) : référence et titre à gauche, collés au diagramme, avec « En retard » écrit (jamais la seule couleur). */
function GanttNameCell({ row }: { row: ITask }) {
  const text = String(row.text ?? '');
  return (
    <span className="pos-gantt-name" title={text} data-testid="gantt-name-cell">
      {row.posLate === true && <OverdueTag compact />}
      <span className="pos-gantt-name-text">{text}</span>
    </span>
  );
}
const NAME_COLUMNS = [{ id: 'text', header: M.NAME_COLUMN, width: 240, sort: false, cell: GanttNameCell }];

/** Fait défiler le diagramme jusqu'à aujourd'hui moins sept jours (UX-N10). */
function scrollToToday(api: IApi): void {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - 7);
  api.exec('scroll-chart', { date: d });
}
