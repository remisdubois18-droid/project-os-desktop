/**
 * Vue Planning (frise) : période de chaque objet selon les rôles start/due/date de la méthode. T8 : échelle du temps au choix
 * (« Automatique » = la règle d'avant) et regroupement par responsable, étiquette, colonne ou champ « Plusieurs personnes » (D-613) ; réglages gardés en session par
 * `view-display-memory.ts`, jamais écrits. Un élément à plusieurs étiquettes est dans chacun de ses groupes ; l'export et le
 * compte « N éléments » le comptent une fois (`shownIds` = ce que le filtre retient).
 */
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { ViewDef } from '../../../../core/contracts/method';
import { dayNumber, formatDateFr, fromDayNumber, toIsoDate } from '../../../../core/domain/dates';
import { stateCategory, findType } from '../../../../core/domain/method-model';
import { groupByPeople, groupCards, type CardGroup, type CardGroupBy, type TimelineGroupBy } from '../../../../core/domain/card-groups';
import { citedPeople, isPeopleGroup, peopleGroupFields } from '../../../../core/domain/people-groups';
import { sortLabels } from '../../../../core/domain/labels';
import { graduations, monthSegments, planScale, rescaleScroll, scaleAvailable, spansToPixels, TIMELINE_SCALES, type TimelineScale } from '../../../../core/domain/timeline-scale';
import { nearestPlanned } from '../../../../core/domain/plan-opening';
import { cutBar, pausesText, shownPauses } from '../../../../core/domain/task-pauses';
import { shownSpans } from '../../../../core/domain/wbs-rollup';
import { barDays, nonWorkingSpans, PLANNING_MAX_DAYS } from '../../../../core/domain/workday-spans';
import { unitOf } from '../../../../core/documents/timeline-print';
import { BlockedTag, OverdueTag, blockedWords, overdueIds } from '../../../components/overdue';
import type { ProjectContext, ViewExportScope } from '../../types';
import { isCopy } from '../copy-text';
import { BarPauses, roomStyle } from './BarPauses';
import { refNumber } from './common';
import { ArchiveMention } from './KanbanArchivePanel';
import { ExportScopePublisher } from './export-scope-publisher';
import { KanbanFilterBar } from './KanbanFilterBar';
import { FilterHidesAll, ViewHidesAll, filterEmptiesPlanning } from './FilterHidesAll';
import { FILTER_EMPTY_PLANNING, VIEW_EMPTY_DATED } from './kanban-filter-messages';
import { makeFilterEnv, peopleIn } from './kanban-filter';
import { columnsSource, useBoardColumnsView } from './board-columns-view';
import { TimelineControls } from './TimelineControls';
import { MilestoneOffWord } from '../milestones/MilestoneWord';
import { isPointMilestone, milestoneOffDay, milestoneTimelineName, milestoneTimelineTitle } from '../milestones/milestone-marks';
import { COLUMNS_COPY, COLUMNS_UNREAD, DAYS_UNREAD, NOTHING_DATED, LABELS_COPY, LABELS_UNREAD, MANY_LABELS_NOTE, MANY_PEOPLE_NOTE, NO_ASSIGNEE, PERSONS_FAILED, SCALE_TOO_FINE, announceGroup, announceScale, barOrigin, columnsReason, daysSentence, groupTitle, notDrawn, offList } from './timeline-messages';
import './timeline-days.css';
import { MoreHelp } from '../../../components/MoreHelp';
import { TimelinePrintDialog } from './TimelinePrintDialog';
import { TIMELINE_PRINT_ENTRY, TIMELINE_PRINT_ENTRY_HINT, TIMELINE_PRINT_WAIT, type TimelinePrintSnapshot } from './timeline-print-messages';
import { usePlanDays } from './use-plan-days';
import { useViewFilter } from './use-shared-filter';
import { TIMELINE_DEFAULT, useDisplay, type TimelineDisplay } from './view-display-memory';
import { assigneeOf } from '../../../../core/reminders/compute';
import { dueOr } from '../../../../core/domain/work-due';

/** Largeur de la colonne des noms, en pixels (DSA-22) ; la feuille la lit dans `--timeline-names`. */
const NAMES_WIDTH = 320;

type Row = { item: ProjectContext['items'][number]; start: string; end: string };

export function TimelineView({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const copy = isCopy(ctx.project);
  const today = toIsoDate(new Date());
  // Retard : règle du noyau (R1).
  const late = overdueIds(def, ctx.items, today);
  const blocked = blockedWords(def, ctx.items, today);
  const viewItems = ctx.items.filter((i) => view.typeKeys.includes(i.typeKey));
  // Période montrée : règle unique du noyau, celle du Gantt et des jours lus par le serveur ; un parent couvre ses sous-éléments, filtrés ou non.
  const spans = useMemo(() => shownSpans(def, ctx.items, view.typeKeys), [def, ctx.items, view.typeKeys]);
  const pausesOf = useMemo(() => shownPauses(ctx.items.filter((i) => view.typeKeys.includes(i.typeKey))), [ctx.items, view.typeKeys]);
  const isPlanned = (i: Item) => spans.of(i) !== null;
  // Jalon ponctuel (BAO-26) ; un jalon qui a des sous-éléments est une barre, comme dans le Gantt.
  const isPoint = (i: Item) => isPointMilestone(def, i.typeKey) && !spans.parentIds.has(i.id);
  // Filtre commun des vues (TL3) : une ligne masquée n'est pas rendue ; « Non planifiés » ne liste que les éléments gardés.
  const filter = useViewFilter(ctx, view, viewItems);
  const items = [...filter.kept].sort((a, b) => refNumber(a.ref) - refNumber(b.ref));

  // DSA-22 : « Exporter la frise en PDF… » est offert par la fenêtre « Exporter… » ; le geste lit la frise au moment du clic.
  const openPrint = useRef<() => void>(() => undefined);
  const [printWaiting, setPrintWaiting] = useState(false);
  const hasDates = useMemo(() => filter.kept.some((i) => spans.of(i) !== null), [filter.kept, spans]);
  // Ce que l'export peut offrir (TL3C) : tout ce que le filtre retient est affiché (lignes datées et « Non planifiés »), chaque élément une fois.
  const { legend, byId } = filter.colors;
  const exportScope = useMemo<ViewExportScope>(
    () => ({ total: viewItems.length, shownIds: filter.kept.map((i) => i.id), filterActive: filter.narrowed, byView: filter.byView, archived: filter.archived, colors: { legend, byId }, ...(hasDates ? { drawing: { label: TIMELINE_PRINT_ENTRY, hint: TIMELINE_PRINT_ENTRY_HINT, wait: printWaiting ? TIMELINE_PRINT_WAIT : null, open: () => openPrint.current() } } : {}) }),
    [viewItems.length, filter.kept, filter.narrowed, filter.byView, filter.archived, hasDates, printWaiting, legend, byId],
  );

  const rows = useMemo(
    () =>
      items.map((i) => {
        const span = spans.of(i);
        return span ? { item: i, start: span.start, end: span.end } : { item: i, start: null, end: null };
      }),
    [items, spans],
  );
  const planned = rows.filter((r): r is Row => !!r.start && !!r.end);
  const unplanned = rows.filter((r) => !r.start);
  // ERG-06 (audit du 21/12/2026) : rien à dessiner — ni réglages, ni frise, ni export.
  const nothingDated = planned.length === 0;

  // Réglages gardés pour la session et pour ce projet (jamais écrits).
  const [display, setDisplay] = useDisplay<TimelineDisplay>('timeline', ctx.project.id, view.key, TIMELINE_DEFAULT);
  const [announcement, setAnnouncement] = useState('');
  const [printing, setPrinting] = useState<TimelinePrintSnapshot | null>(null);

  // Période montrée : la règle d'avant T8 (numéros de jour, sans repasser par une date : sûr même pour une date lointaine).
  const first = planned.reduce((m, r) => (r.start < m ? r.start : m), today);
  const last = planned.reduce((m, r) => (r.end > m ? r.end : m), today);
  const from = dayNumber(first) - 3;
  const to = Math.max(dayNumber(last) + 7, from + 34);
  const days = to - from + 1;
  const scale: TimelineScale = scaleAvailable(display.scale, days) ? display.scale : 'auto';
  const plan = planScale(scale, days);
  const { dayWidth, width } = plan;
  const lastDrawn = from + plan.drawnDays - 1;
  // Dates trop éloignées (même « Par mois » dépasse le plafond) : non dessinées, mais comptées et exportées.
  const drawn = plan.truncated ? planned.filter((r) => dayNumber(r.end) >= from && dayNumber(r.start) <= lastDrawn) : planned;
  const months = monthSegments(from, plan.drawnDays, dayWidth);
  // Jours non travaillés (CAL-h) : jours de l'équipe en tête et en colonnes, seulement à l'échelle « par jour » (20 px ou plus) et jusqu'à 1 200 jours. Non lus : rien de grisé.
  // Jalon ponctuel posé un jour non travaillé (jalon-ferme, CH-390) : hors de l'échelle « par jour », les mêmes jours sont lus pour le seul signal des jalons dessinés,
  // sur la fenêtre du premier au dernier de ces jalons (au plus 1 200 jours) ; rien n'est alors grisé ni hachuré et aucune phrase des jours n'est écrite (rendu d'avant).
  const byDay = plan.ticks === 'day';
  const points = drawn.filter((r) => isPoint(r.item)).map((r) => dayNumber(r.end));
  const readFrom = byDay ? from : Math.min(...points);
  const readTo = byDay ? lastDrawn : Math.max(...points);
  const planDays = usePlanDays({
    projectId: ctx.project.id,
    viewKey: view.key,
    from: fromDayNumber(byDay || points.length > 0 ? readFrom : from),
    to: fromDayNumber(byDay || points.length > 0 ? readTo : lastDrawn),
    enabled: (byDay || points.length > 0) && (byDay ? plan.drawnDays : readTo - readFrom + 1) <= PLANNING_MAX_DAYS,
  });
  const teamCalendar = planDays?.team?.calendar ?? null;
  const ticks = graduations(from, plan, byDay ? teamCalendar : null);
  const bands = byDay && teamCalendar ? spansToPixels(nonWorkingSpans(teamCalendar, fromDayNumber(from), fromDayNumber(lastDrawn)), from, dayWidth, plan.drawnDays) : [];

  // La date au bord gauche reste au bord gauche quand l'échelle change.
  const scroller = useRef<HTMLDivElement>(null);
  const previousWidth = useRef(dayWidth);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && previousWidth.current !== dayWidth) el.scrollLeft = rescaleScroll(el.scrollLeft, previousWidth.current, dayWidth);
    previousWidth.current = dayWidth;
  }, [dayWidth]);

  // Regrouper par : étiquettes et colonnes des crochets existants, jamais d'appel direct.
  const source = useMemo(() => columnsSource(def, view), [def, view]);
  const board = useBoardColumnsView(ctx, source.ok ? source.view : null);
  const labels = filter.labels;
  const hasAssignee = view.typeKeys.some((k) => findType(def, k)?.roles?.assignee !== undefined);
  const columnsReadable = !board.ready || board.columnsRead || board.mode === 'fixed';
  const groupReasons: Partial<Record<CardGroupBy, string>> = {};
  if (!hasAssignee) groupReasons.assignee = NO_ASSIGNEE;
  if (copy) groupReasons.label = LABELS_COPY;
  else if (labels.ready && labels.state === null) groupReasons.label = LABELS_UNREAD;
  if (!source.ok) groupReasons.column = columnsReason(source.reason);
  else if (copy) groupReasons.column = COLUMNS_COPY;
  else if (!columnsReadable) groupReasons.column = COLUMNS_UNREAD;
  const scaleReasons: Partial<Record<TimelineScale, string>> = {};
  for (const s of TIMELINE_SCALES) if (!scaleAvailable(s, days)) scaleReasons[s] = SCALE_TOO_FINE;
  const peopleFields = useMemo(() => peopleGroupFields(def, view.typeKeys), [def, view.typeKeys]);
  const offered = isPeopleGroup(display.groupBy) ? peopleFields.some((f) => f.key === display.groupBy) : groupReasons[display.groupBy] === undefined;
  const groupBy: TimelineGroupBy = offered ? display.groupBy : 'none';

  const drawnIds = drawn.map((r) => r.item.id).join(',');
  const lanes = useMemo<{ by: Exclude<TimelineGroupBy, 'none'>; groups: CardGroup[] } | null>(() => {
    if (groupBy === 'none' || (groupBy === 'column' && !board.ready) || (groupBy === 'label' && !labels.ready)) return null;
    const cards = drawn.map((r) => r.item);
    if (groupBy === 'assignee') {
      const personOf = makeFilterEnv({ def, items: ctx.items, assignments: [], late: new Set(), today }).personOf;
      return { by: 'assignee', groups: groupCards({ cards, by: 'assignee', personOf: (id) => personOf({ id } as never), people: peopleIn(cards, personOf) }) };
    }
    if (isPeopleGroup(groupBy)) return { by: groupBy, groups: groupByPeople(cards, (c) => citedPeople(def, c, groupBy.slice('field:'.length))) };
    if (groupBy === 'label') return { by: 'label', groups: groupCards({ cards, by: 'label', labelsOf: labels.labelsOf, labels: sortLabels(labels.state?.labels ?? []) }) };
    return { by: 'column', groups: groupCards({ cards, by: 'column', columns: board.columns }) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupBy, drawnIds, board.ready, board.columns, labels.state, ctx.items, def]);

  const todayLeft = (dayNumber(today) - from) * dayWidth + dayWidth / 2;
  // UX-N10 (C5) : la frise s'ouvre sur aujourd'hui, une semaine de marge à gauche (une seule fois, ensuite la personne défile) ; rien à y voir : sur la tâche
  // la plus proche (D-1242).
  const openedOnToday = useRef(false);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || openedOnToday.current || todayLeft < 0 || el.scrollWidth <= el.clientWidth) return; // frise pas encore dessinée
    openedOnToday.current = true;
    const seen = Math.max(1, Math.floor((el.clientWidth - NAMES_WIDTH) / dayWidth));
    const start = Math.max(from, dayNumber(today) - 7);
    const nearest = nearestPlanned(drawn, fromDayNumber(start), fromDayNumber(start + seen - 1));
    const left = !nearest ? dayNumber(today) - 7 + 0.5 : nearest.side === 'after' ? dayNumber(nearest.date) - 7 : dayNumber(nearest.date) + 8 - seen;
    el.scrollLeft = Math.max(0, (left - from) * dayWidth);
  });
  const renderRow = ({ item, start, end }: Row) => {
    const left = (dayNumber(start) - from) * dayWidth;
    const w = (dayNumber(end) - dayNumber(start) + 1) * dayWidth;
    const cat = stateCategory(def, item.typeKey, item.state) ?? 'todo';
    // Jours de la personne responsable (sinon de l'équipe) pendant la période de l'élément : tirés de la seule réponse du serveur, hachurés SUR la barre.
    const read = planDays?.persons === 'ready' && planDays.response ? barDays(planDays.response, item.id) : null;
    // Jalon ponctuel (BAO-26) : trait `milestone` seulement ; dessiné comme un point à sa date.
    const point = isPoint(item);
    // Jalon posé un jour non travaillé : même règle que « Mon travail » (`milestoneOffDay`), sur les seuls jours rendus par la partie locale.
    const offDay = point && milestoneOffDay(read, end);
    const own = byDay ? read : null;
    const origin = own ? barOrigin(own.origin, own.key.kind === 'person' ? own.key.name : null, own.assignee) : '';
    const offText = own ? offList(own.off) : '';
    const hatches = own ? spansToPixels(own.off, dayNumber(start), dayWidth, dayNumber(end) - dayNumber(start) + 1) : [];
    // Interruptions (D-1558) : par-dessus les jours hachurés.
    const pauses = point ? [] : pausesOf(item.id, { start, end });
    const cut = cutBar({ start, end }, pauses);
    const paused = pausesText(pauses);
    const inPx = (n: number) => `${n * dayWidth}px`;
    const stop = blocked.get(item.id);
    const title = point ? milestoneTimelineTitle(item.ref, item.title, end, offDay) : `${item.ref} — ${item.title} : ${formatDateFr(start)} → ${formatDateFr(end)}${paused ? ` · ${paused}` : ''}${origin ? ` · ${origin}` : ''}${offText ? ` · ${offText}` : ''}`;
    const label = point ? milestoneTimelineName(item.ref, item.title, end, late.has(item.id), offDay) : `${item.ref} ${item.title}, du ${formatDateFr(start)} au ${formatDateFr(end)}${paused ? `, ${paused}` : ''}${late.has(item.id) ? ', en retard' : ''}${stop !== undefined ? `, ${stop.toLowerCase()}` : ''}${origin ? `, ${origin}` : ''}${offText ? `, ${offText}` : ''}`;
    // Retard à l'œil (D-520) : de l'échéance à aujourd'hui, comme sur le tableau de bord. Décoratif : le nom de la barre dit « en retard ».
    const tail = late.has(item.id) && !point ? Math.min(todayLeft, width) - (left + w) : 0;
    return (
      <div key={item.id} className="timeline-row" data-item-ref={item.ref}>
        <div className="timeline-label-col">
          {/* Marque avant le titre : jamais coupée par l'ellipse (MC69-U-3). */}
          {stop !== undefined && <BlockedTag label={stop} />}
          {late.has(item.id) && (stop === undefined ? <OverdueTag compact due={dueOr(def, item, end) ?? undefined} who={assigneeOf(def, item)} /> : <span className="sr-only" data-overdue="true">En retard</span>)}
          {offDay && <MilestoneOffWord />}
          <button type="button" className="link-button" title={title} onClick={() => ctx.openItem(item.id)}>
            <span className="ref">{item.ref}</span> {item.title}
          </button>
        </div>
        <div className="timeline-track" style={{ width }}>
          {tail > 0 && <span className={`timeline-late-tail${stop !== undefined ? ' is-blocked' : ''}`} aria-hidden="true" style={{ left: left + w, width: tail }} />}
          <button
            type="button"
            data-item-color={point || stop !== undefined ? undefined : filter.colors.of(item.id)}
            className={`timeline-bar cat-${cat}${late.has(item.id) ? ' is-overdue' : ''}${stop !== undefined ? ' is-blocked' : ''}${point ? ' is-milestone' : ''}`}
            style={{ left, width: Math.max(w, 8) }}
            title={title}
            aria-label={label}
            onClick={() => ctx.openItem(item.id)}
          >
            {hatches.map((h) => (
              <span key={`${h.from}-${h.part}`} className="timeline-bar-off" aria-hidden="true" data-from={h.from} data-to={h.to} data-part={h.part} style={{ left: h.left, width: h.width }} />
            ))}
            <BarPauses cut={cut} size={inPx} />
            {(cut ? cut.room.days * dayWidth : w) > 60 && (hatches.length > 0 || cut ? <span className="timeline-bar-text" style={roomStyle(cut, inPx, 10)}>{item.title}</span> : item.title)}
          </button>
        </div>
      </div>
    );
  };
  const rowById = new Map(drawn.map((r) => [r.item.id, r]));

  // Cliché de la frise telle que l'écran la montre (échelle réellement dessinée, regroupement, filtre) : pris au clic (fenêtre « Exporter… »), envoyé tel quel à `documents.exportTimelinePdf`.
  const groupsReady = groupBy === 'none' || lanes !== null;
  const takePrintSnapshot = (): TimelinePrintSnapshot => {
    const groups = lanes ? lanes.groups.map((g) => ({ label: g.none ? null : g.label, ids: g.ids.filter((id) => rowById.has(id)) })).filter((g) => g.ids.length > 0) : [{ label: null, ids: drawn.map((r) => r.item.id) }];
    const lo = drawn.reduce((m, r) => Math.min(m, unitOf(plan.level, dayNumber(r.start))), Infinity);
    const hi = drawn.reduce((m, r) => Math.max(m, unitOf(plan.level, dayNumber(r.end))), -Infinity);
    return {
      level: plan.level,
      groupBy: lanes ? lanes.by : 'none',
      groupField: peopleFields.find((f) => f.key === lanes?.by)?.label,
      groups: drawn.length > 0 ? groups : [],
      unplannedIds: unplanned.map((r) => r.item.id),
      notDrawn: planned.length - drawn.length,
      units: drawn.length > 0 ? hi - lo + 1 : 0,
    };
  };

  useLayoutEffect(() => {
    openPrint.current = () => setPrinting(takePrintSnapshot());
  });
  useLayoutEffect(() => setPrintWaiting(!groupsReady), [groupsReady]);

  return (
    <div className="view timeline" data-view={view.key} data-filter-frame="" {...filter.frameProps}>
      <ExportScopePublisher projectId={ctx.project.id} viewKey={view.key} scope={exportScope} />
      {/* Audit du 21/12/2026 (ERG-06) : sans élément daté, ni réglages d'échelle ni frise vide ni « Exporter la frise » ; la phrase
          dit comment faire paraître un élément. */}
      <KanbanFilterBar
        {...filter.barProps}
        colors={filter.colors}
        inline={
          nothingDated ? null : (
            <TimelineControls
              scale={scale}
              groupBy={groupBy}
              peopleFields={peopleFields}
              scaleReasons={scaleReasons}
              groupReasons={groupReasons}
              announcement={announcement}
              onScale={(next) => {
                setDisplay({ ...display, scale: next });
                setAnnouncement(announceScale(next));
              }}
              onGroup={(next) => {
                setDisplay({ ...display, groupBy: next });
                setAnnouncement(announceGroup(next, peopleFields));
              }}
            />
          )
        }
      />
      <ArchiveMention count={filter.archived} withExport={true} exportRule="choice" />
      {printing && <TimelinePrintDialog project={ctx.project} view={view} snapshot={printing} onClose={() => setPrinting(null)} />}
      {(groupBy === 'label' || isPeopleGroup(groupBy)) && (
        <p className="muted small" data-testid="timeline-many-labels">
          {groupBy === 'label' ? MANY_LABELS_NOTE : MANY_PEOPLE_NOTE}
        </p>
      )}
      {plan.truncated && planned.length > drawn.length && (
        <p className="muted small" role="status" data-testid="timeline-not-drawn">
          {notDrawn(planned.length - drawn.length)}
        </p>
      )}
      {planned.length === 0 &&
        (filter.viewEmpties(isPlanned) ? (
          <ViewHidesAll text={VIEW_EMPTY_DATED} condition={filter.barProps.condition} />
        ) : filterEmptiesPlanning({ active: filter.active, total: filter.allowed.length, kept: filter.kept.length, hasDated: filter.allowed.some(isPlanned) }) ? (
          <FilterHidesAll text={FILTER_EMPTY_PLANNING} />
        ) : copy ? (
          <p className="muted">Aucun élément daté dans votre périmètre.</p>
        ) : (
          <p className="muted" data-testid="timeline-empty">{NOTHING_DATED}</p>
        ))}
      {!nothingDated && <div className="timeline-scroll" role="region" aria-label="Planning" tabIndex={0} ref={scroller}>
        <div className="timeline-grid" style={{ width: width + NAMES_WIDTH, '--timeline-names': `${NAMES_WIDTH}px` } as CSSProperties}>
          <div className="timeline-header">
            <div className="timeline-label-col">Éléments</div>
            <div className="timeline-scale" style={{ width }}>
              {months.map((m) => (
                <div key={m.label + m.left} className="timeline-month" style={{ left: m.left, width: m.width }}>
                  <span>{m.label}</span>
                </div>
              ))}
              {ticks.map((t) => (
                <div key={t.key} className={`timeline-day${t.off ? ` off off-${t.off}` : ''}`} data-day={t.key} {...(t.off ? { 'data-off': t.off } : {})} style={{ left: t.left, width: t.width }}>
                  {t.label}
                </div>
              ))}
            </div>
          </div>
          <div className="timeline-body">
            {bands.length > 0 && (
              <div className="timeline-off-layer" aria-hidden="true">
                {bands.map((b) => (
                  <div key={`${b.from}-${b.part}`} className="timeline-off-band" data-from={b.from} data-to={b.to} data-part={b.part} style={{ left: NAMES_WIDTH + b.left, width: b.width }} />
                ))}
              </div>
            )}
            {todayLeft >= 0 && dayNumber(today) <= lastDrawn && <div className="timeline-today" style={{ left: NAMES_WIDTH + todayLeft }} aria-hidden="true" />}
            {lanes
              ? lanes.groups.map((g, n) => {
                  // Le rang, pas le nom : « Zoé » et « Zoè » donneraient le même identifiant.
                  const titleId = `lane-${view.key}-${n}`;
                  return (
                    <div key={g.key} role="group" aria-labelledby={titleId} className="timeline-lane" data-lane={g.none ? 'none' : g.key}>
                      <div id={titleId} className="timeline-lane-title">
                        {groupTitle(lanes.by, g.none ? null : g.label, g.ids.length, peopleFields)}
                      </div>
                      {g.ids.map((id) => rowById.get(id)).filter((r): r is Row => !!r).map(renderRow)}
                    </div>
                  );
                })
              : drawn.map(renderRow)}
          </div>
        </div>
      </div>}
      {byDay && planDays && (planDays.team === null ? (
        <p className="muted small" role="status" data-testid="timeline-days-unread">
          {DAYS_UNREAD}
        </p>
      ) : (
        <>
          <MoreHelp label="Que montrent les jours grisés ?" testId="timeline-days-sentence">
            <p>{daysSentence(planDays.team.origin)}</p>
          </MoreHelp>
          {planDays.persons === 'failed' && (
            <p className="muted small" role="status" data-testid="timeline-persons-note">
              {PERSONS_FAILED}
            </p>
          )}
        </>
      ))}
      {unplanned.length > 0 && (
        <section className="unplanned">
          <h3>Non planifiés ({unplanned.length})</h3>
          <ul>
            {unplanned.map(({ item }) => (
              <li key={item.id}>
                <button type="button" className="link-button" onClick={() => ctx.openItem(item.id)}>
                  <span className="ref">{item.ref}</span> {item.title}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
