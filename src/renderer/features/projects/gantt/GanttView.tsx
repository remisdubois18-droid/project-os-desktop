/**
 * Vue Gantt d'un Planning (BAO-3, UC-16 ; UC-20 en lecture pour les jalons de phase). Le dessin est celui de SVAR React Gantt (édition gratuite, MIT,
 * `docs/DEPENDENCIES.md`) ; tout le reste vient du produit :
 * - période d'un élément : `planningSpan`, la même règle que la frise ; filtre commun des vues : `useViewFilter` ;
 * - dépendances : liens `depends_on` lus par `links.list`, écrits par `links.create` / `links.delete` (fin → début seulement) ;
 * - chemin critique et marges : `criticalPath` du noyau, chaque élément sur les jours de la personne en charge (`loadDueDays`, relance 1, D-256), sinon
 *   sur ceux de l'équipe (`loadTeamCalendar`, aussi pour les hachures) ; l'origine des jours est dite sur chaque ligne ; aucune fonction PRO de SVAR ;
 * - dates : `items.update` avec `rev`, puis « Annuler » (`gantt-write.ts`) ; jamais un recalcul des successeurs ;
 * - droits : lus sans trace (`decisionFor`, `callIfAllowed`), `projectWritable`, `isCopy` ; sinon lecture seule, dite par une phrase.
 * Accessibilité : une liste lisible au lecteur d'écran donne chaque ligne (début, fin, durée, marges, critique, prédécesseurs) ; Alt + flèches y déplacent
 * et allongent d'un jour de travail ; chaque changement est annoncé dans une zone `aria-live` ; « Annuler » est un bouton atteignable au clavier.
 */
import { Gantt, type IApi, type ITask } from '@svar-ui/react-gantt';
import '@svar-ui/react-gantt/style.css';
import { useCallback, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { ChangeNotice, Item } from '../../../../core/contracts/entities';
import type { ViewDef } from '../../../../core/contracts/method';
import { criticalPath, type ScheduledTask } from '../../../../core/domain/critical-path';
import { formatDateFr, toIsoDate } from '../../../../core/domain/dates';
import { planningSpan } from '../../../../core/domain/workday-spans';
import { projectWritable } from '../../../../core/domain/project-writable';
import { workParts, type WorkCalendar } from '../../../../core/domain/workdays';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { callIfAllowed, decisionFor } from '../../../components/permissions';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';
import { KanbanFilterBar } from '../views/KanbanFilterBar';
import { loadDueDays } from '../views/use-automations';
import { readScreenScope } from '../views/use-current-person';
import { loadTeamCalendar, planRefresh } from '../views/use-plan-days';
import { useViewFilter } from '../views/use-shared-filter';
import { rowDaysOf, type RowDays } from './gantt-row-days';
import { dropShift, isoOf, localDate, stepper, svarEnd } from './gantt-dates';
import * as M from './gantt-messages';
import { buildGanttModel, isPhaseRow, planMove, planResizeEnd, planResizeStart, type DatePlan, type GanttRow } from './gantt-model';
import { ganttRights, isReadonly, NO_RIGHTS, readOnlySentence as readOnlyOf, type GanttRights } from './gantt-rights';
import { createLink, deleteLink, undoChange, writeDates, type GanttCall, type GanttUndo, type Outcome } from './gantt-write';
import './gantt.css';

const accessChanged = (n: readonly ChangeNotice[]) => n.some((x) => x.entityKind.startsWith('access') || x.entityKind === 'workspace');

export function GanttView({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const projectId = ctx.project.id;
  const copy = isCopy(ctx.project);
  const writableProject = projectWritable(ctx.project);
  const viewItems = useMemo(() => ctx.items.filter((i) => view.typeKeys.includes(i.typeKey)), [ctx.items, view.typeKeys]);
  const filter = useViewFilter(ctx, view.typeKeys, viewItems);

  // Lectures facultatives, sans trace : appelées seulement si le droit est acquis.
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId) || accessChanged(n);
  const links = useQuery(() => callIfAllowed('links.list', { projectId, kind: 'depends_on', includeIncoming: true }, projectId), [projectId], concerns);
  const hasPhases = def.phases.length > 0;
  const phases = useQuery(
    () => (hasPhases && !copy ? callIfAllowed('phases.overview', { projectId }, projectId) : Promise.resolve(null)),
    [projectId, hasPhases, copy],
    concerns,
  );
  const team = useQuery(() => loadTeamCalendar(projectId), [projectId], planRefresh(projectId));
  const calendar = team.data?.calendar ?? null;
  // Jours de chaque personne en charge (relance 1) : même lecture que les échéances en jours de travail (`loadDueDays`), aucune méthode nouvelle.
  const dueDays = useQuery(
    async () => {
      const scope = await readScreenScope();
      // Enveloppé : une fonction rendue telle quelle serait prise par React pour une fonction de mise à jour de l'état.
      return { of: await loadDueDays(scope.me ?? '', toIsoDate(new Date()), projectId) };
    },
    [projectId],
    planRefresh(projectId),
  );
  const rights = useQuery<GanttRights>(() => ganttRights({ projectId, copy, writable: writableProject, decide: decisionFor }), [projectId, copy, writableProject], accessChanged);
  const can = rights.data ?? NO_RIGHTS;
  const readOnlySentence = readOnlyOf(copy, writableProject);

  const model = useMemo(
    () => buildGanttModel({ def, viewItems, kept: filter.kept, projectItems: ctx.items, links: links.data ?? null, phases: phases.data?.phases ?? null }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [def, viewItems, filter.kept.map((i) => `${i.id}:${i.rev}`).join(','), ctx.items, links.data, phases.data],
  );
  // Jours de chaque ligne : la personne en charge, sinon l'équipe (avec une mention si ses jours ne se lisent pas). Tant que la lecture des jours des
  // personnes n'est pas revenue, l'équipe sans mention.
  const rowDays = useMemo(() => {
    const t = team.data ? { calendar: team.data.calendar, origin: team.data.origin } : null;
    const read = dueDays.data?.of;
    return new Map<string, RowDays>(model.cpmTasks.map((x) => [x.id, read === undefined ? rowDaysOf(null, null, t) : rowDaysOf(x.assignee, read, t)]));
  }, [model, team.data, dueDays.data]);
  const calOf = (id: string): WorkCalendar | null => rowDays.get(id)?.calendar ?? calendar;
  const cpm = useMemo(
    () => criticalPath({ tasks: model.cpmTasks.map((x) => ({ ...x, calendar: rowDays.get(x.id)?.calendar ?? null })), links: model.cpmLinks, calendar }),
    [model, rowDays, calendar],
  );
  const scheduled = useMemo(() => new Map<string, ScheduledTask>(cpm.tasks.map((t) => [t.id, t])), [cpm]);
  const itemById = useMemo(() => new Map<string, Item>(ctx.items.map((i) => [i.id, i])), [ctx.items]);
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
      if (busyRef.current) return;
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

  /** Applique un plan de dates (souris ou clavier). */
  const applyPlan = (row: GanttRow, plan: DatePlan, kind: 'move' | 'resize') => {
    if (!plan.ok) return say(plan.why);
    const item = currentItem(row.id);
    if (!item) return;
    void run(
      () => writeDates(gcall, item, plan.fields, plan.before, keep),
      (undo) => ({
        text: row.milestone ? M.announceMilestone(row.ref, plan.end) : kind === 'move' ? M.announceMoved(row.ref, plan.start, plan.end) : M.announceResized(row.ref, plan.start, plan.end),
        undo,
      }),
    );
  };
  const refusal = (row: GanttRow): string | null => (row.phase ? M.PHASE_READONLY : !can.items ? readOnlySentence : null);

  const keyMove = (row: GanttRow, n: number, resize: boolean) => {
    if (busyRef.current) return;
    const refused = refusal(row);
    if (refused) return say(refused);
    const item = currentItem(row.id);
    if (!item) return;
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

  const addLink = (pred: string, succ: string) => {
    void run(
      () => createLink(gcall, { projectId, pred, succ, existing: model.links }),
      (undo) => ({ text: M.announceLinked(refOf(succ), refOf(pred)), undo: { kind: 'link-created', linkId: undo.linkId } }),
    );
  };
  const removeLink = (linkId: string, pred: string, succ: string) => {
    void run(() => deleteLink(gcall, { projectId, linkId, pred, succ }), (undo) => ({ text: M.announceUnlinked(refOf(succ), refOf(pred)), undo }));
  };

  // Gestes de SVAR interceptés : la vue écrit elle-même, puis les données relues redessinent le diagramme (rien n'est appliqué par SVAR).
  const live = useRef({ model, can, currentItem, calOf, applyPlan, say, refusal, addLink, removeLink, ctx });
  live.current = { model, can, currentItem, calOf, applyPlan, say, refusal, addLink, removeLink, ctx };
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
      const item = L.currentItem(row.id);
      if (!item) return false;
      const def = L.ctx.method.definition;
      const diff = ev.diff;
      // La dépose s'aligne sur les jours de travail de la personne en charge (question 5 de la fiche, relance 1).
      const cal = L.calOf(row.id);
      const hasStart = ev.task.start !== undefined;
      const hasEnd = ev.task.end !== undefined;
      if ((hasStart && hasEnd) || row.milestone) L.applyPlan(row, planMove(def, item, dropShift(cal, row.start, diff)), 'move');
      else if (hasEnd) L.applyPlan(row, planResizeEnd(def, item, row.end, dropShift(cal, row.end, diff)), 'resize');
      else if (hasStart) L.applyPlan(row, planResizeStart(def, item, row.start, row.end, dropShift(cal, row.start, diff)), 'resize');
      return false;
    });
    api.intercept('add-link', (ev: { link: { source?: string | number; target?: string | number; type?: string } }) => {
      const L = live.current;
      const pred = String(ev.link.source);
      const succ = String(ev.link.target);
      if (!L.can.linkCreate) L.say(M.LINKS_READONLY);
      else if (ev.link.type !== 'e2s') L.say(M.LINK_TYPE_REFUSED);
      else if (isPhaseRow(pred) || isPhaseRow(succ)) L.say(M.PHASE_READONLY);
      else L.addLink(pred, succ);
      return false;
    });
    api.intercept('delete-link', (ev: { id: string | number }) => {
      const L = live.current;
      const link = L.model.links.find((l) => l.id === String(ev.id));
      if (!link) return false;
      if (!L.can.linkDelete) L.say(M.LINKS_READONLY);
      else L.removeLink(link.id, link.pred, link.succ);
      return false;
    });
    // Ni éditeur, ni ajout, ni suppression, ni réordonnancement de SVAR : la fiche de l'élément s'ouvre à la place de l'éditeur.
    api.intercept('show-editor', (ev: { id: string | number | null }) => {
      if (ev.id !== null && ev.id !== undefined && !isPhaseRow(String(ev.id))) live.current.ctx.openItem(String(ev.id));
      return false;
    });
    for (const action of ['add-task', 'delete-task', 'copy-task', 'move-task', 'indent-task', 'paste-task', 'cut-task', 'split-task']) api.intercept(action, () => false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const undo = async () => {
    const u = message.undo;
    if (!u || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const r = await undoChange(gcall, u, keep);
      setMessage(r.ok ? { text: M.announceUndone, undo: null } : { text: M.undoRefused(r.why), undo: null });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  const undoLabel = busy ? M.WORKING : M.UNDO;

  // Données passées à SVAR (mémorisées : un changement d'identité réinitialise son magasin).
  const tasks = useMemo<ITask[]>(
    () =>
      model.rows.map((r) => {
        const s = scheduled.get(r.id);
        const start = localDate(r.start)!;
        const critical = !!s?.critical;
        return {
          id: r.id,
          text: r.phase ? r.ref : `${critical ? '! ' : ''}${r.ref} ${r.title}`,
          start,
          end: r.milestone ? start : svarEnd(r.end)!,
          type: r.milestone ? 'milestone' : 'task',
          posCritical: critical,
          posPhase: r.phase,
          posCancelled: model.cancelled.has(r.id),
        };
      }),
    [model, scheduled],
  );
  const svarLinks = useMemo(() => model.links.map((l) => ({ id: l.id, source: l.pred, target: l.succ, type: 'e2s' as const })), [model]);
  const scales = useMemo(
    () => [
      { unit: 'month', step: 1, format: (d: Date) => `${M.MONTHS[d.getMonth()]} ${d.getFullYear()}` },
      { unit: 'day', step: 1, format: (d: Date) => String(d.getDate()) },
    ],
    [],
  );
  const highlightTime = useCallback(
    (date: Date, unit: string): string => {
      if (unit !== 'day' || !calendar) return '';
      const iso = isoOf(date);
      if (!iso) return '';
      try {
        const { am, pm } = workParts(calendar, iso);
        return !am && !pm ? 'wx-weekend pos-gantt-off' : !am || !pm ? 'wx-weekend pos-gantt-off-half' : '';
      } catch {
        return '';
      }
    },
    [calendar],
  );

  const readonly = isReadonly(can);
  const linkable = model.rows.filter((r) => !r.phase);
  const [succSel, setSuccSel] = useState('');
  const [predSel, setPredSel] = useState('');
  const marginOf = (r: GanttRow, s: ScheduledTask | undefined, key: 'totalFloat' | 'freeFloat'): string =>
    r.phase ? '—' : model.cancelled.has(r.id) ? 'hors du calcul (annulé)' : calendar === null ? M.NOT_COMPUTED : s ? M.floatText(s[key]) : 'hors du calcul';

  return (
    <div className="view gantt" data-view={view.key} data-testid="gantt-view" data-filter-frame="" {...filter.frameProps}>
      <KanbanFilterBar {...filter.barProps} />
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
      {team.data === null ? (
        <p className="muted small" role="note" data-testid="gantt-calendar-unread">
          {M.CALENDAR_UNREAD}
        </p>
      ) : (
        team.data && (
          <p className="muted small" data-testid="gantt-calendar-sentence">
            {M.CALENDAR_SENTENCE}
          </p>
        )
      )}
      <p className="muted small" data-testid="gantt-rule">
        {M.RULE_SENTENCE} {M.CRITICAL_LEGEND}
      </p>

      <div className="gantt-status" data-testid="gantt-status">
        <span role="status" aria-live="polite" aria-atomic="true" data-testid="gantt-announce">
          {message.text}
        </span>
        {message.undo && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void undo()} disabled={busy} data-testid="gantt-undo">
            {undoLabel}
          </button>
        )}
      </div>

      {model.rows.length > 0 && (
        <div className="pos-gantt" role="region" aria-label={M.GANTT_REGION} aria-describedby={`gantt-hint-${view.key}`} data-testid="gantt-chart">
          <p id={`gantt-hint-${view.key}`} className="muted small">
            {readonly ? readOnlySentence : M.GANTT_CHART_HINT}
          </p>
          <Gantt
            tasks={tasks}
            links={svarLinks}
            scales={scales}
            columns={false}
            cellWidth={32}
            cellHeight={36}
            scaleHeight={30}
            readonly={readonly}
            highlightTime={highlightTime}
            taskTemplate={GanttBarText}
            init={init}
          />
        </div>
      )}

      <section className="gantt-list" aria-labelledby={`gantt-caption-${view.key}`}>
        <p className="muted small" id={`gantt-keys-${view.key}`}>
          {M.KEYBOARD_HINT}
        </p>
        <table className="table gantt-table" data-testid="gantt-table">
          <caption id={`gantt-caption-${view.key}`}>{M.TABLE_CAPTION}</caption>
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
            </tr>
          </thead>
          <tbody>
            {model.rows.map((r) => {
              const s = scheduled.get(r.id);
              const preds = model.links.filter((l) => l.succ === r.id);
              const externals = model.external.filter((x) => x.itemId === r.id && x.direction === 'pred');
              return (
                <tr key={r.id} data-row-id={r.id} data-critical={s?.critical ? 'true' : 'false'} className={s?.critical ? 'is-critical' : undefined}>
                  <th scope="row">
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
                  </th>
                  <td>{formatDateFr(r.start)}</td>
                  <td>{formatDateFr(r.end)}</td>
                  <td>{r.phase || model.cancelled.has(r.id) || !s ? '—' : String(s.duration)}</td>
                  <td data-testid="gantt-total-float">{marginOf(r, s, 'totalFloat')}</td>
                  <td>{marginOf(r, s, 'freeFloat')}</td>
                  <td data-testid="gantt-critical">{s?.critical ? <strong>{M.YES}</strong> : M.NO}</td>
                  <td>
                    {preds.length === 0 && externals.length === 0 ? (
                      M.NONE
                    ) : (
                      <ul className="gantt-preds">
                        {preds.map((l) => (
                          <li key={l.id}>
                            {refOf(l.pred)}
                            {can.linkDelete && (
                              <button type="button" className="btn btn-link btn-sm" onClick={() => removeLink(l.id, l.pred, l.succ)} disabled={busy} aria-label={M.REMOVE_LINK(refOf(l.pred))}>
                                ×
                              </button>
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
                  <td data-testid="gantt-days">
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
                </tr>
              );
            })}
          </tbody>
        </table>

        {can.linkCreate && linkable.length > 1 && (
          <form
            className="gantt-add-link"
            aria-label={M.ADD_LINK_TITLE}
            onSubmit={(e) => {
              e.preventDefault();
              if (succSel && predSel) addLink(predSel, succSel);
            }}
          >
            <h3 className="small">{M.ADD_LINK_TITLE}</h3>
            <label>
              {M.ADD_LINK_SUCC}{' '}
              <select value={succSel} onChange={(e) => setSuccSel(e.target.value)} data-testid="gantt-link-succ">
                <option value="">{M.CHOOSE}</option>
                {linkable.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.ref} {r.title}
                  </option>
                ))}
              </select>
            </label>{' '}
            <label>
              {M.ADD_LINK_PRED}{' '}
              <select value={predSel} onChange={(e) => setPredSel(e.target.value)} data-testid="gantt-link-pred">
                <option value="">{M.CHOOSE}</option>
                {linkable.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.ref} {r.title}
                  </option>
                ))}
              </select>
            </label>{' '}
            <button type="submit" className="btn btn-secondary btn-sm" disabled={busy || !succSel || !predSel}>
              {M.ADD_LINK_SUBMIT}
            </button>
          </form>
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

/** Contenu d'une barre : le texte, et « ! » devant un élément critique (marqué autrement que par la couleur). */
function GanttBarText({ data }: { data: ITask }) {
  const cls = `pos-gantt-bar${data.posCritical ? ' is-critical' : ''}${data.posPhase ? ' is-step' : ''}${data.posCancelled ? ' is-cancelled' : ''}`;
  return (
    <span className={cls} data-pos-critical={data.posCritical ? 'true' : 'false'} title={String(data.text ?? '')}>
      {data.type === 'milestone' ? '' : String(data.text ?? '')}
    </span>
  );
}
