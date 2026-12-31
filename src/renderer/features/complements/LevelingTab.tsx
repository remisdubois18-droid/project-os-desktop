/**
 * Onglet « Lissage » (BAO-26, étape 4 ; UC-18) : un bouton « Proposer un lissage », la liste des propositions (élément, avant, après, raison, marge),
 * des cases, et « Appliquer les propositions cochées » en une seule action annulable. Rien n'est appliqué seul ; rien n'avance jamais.
 *
 * Lectures (aucune méthode nouvelle, CH-12) : la charge telle que l'onglet « Charge » la lit (`finance.workload`) ; les liens de dépendance
 * (`links.list`, par `call`) ; les jours de travail (`loadCalendarsFor`, comme `loadTeamCalendar`), d'où le calendrier de l'équipe et le résolveur de la charge (`workloadDaysResolver`). Le calcul est l'aide pure
 * `core/leveling/leveling.ts` ; les écritures sont celles du Gantt (`shiftPlan`, `writeShift`, `undoChange` : `items.update` avec `rev`, l'annulation
 * relit chaque élément et ne remet que ce qui porte encore la valeur écrite).
 *
 * Copie ou projet non modifiable : **aucune proposition n'est calculée ni montrée** (ni cases, ni bouton), seule la phrase qui dit
 * pourquoi (`readOnlySentence`).
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import type { ChangeNotice, Item } from '../../../core/contracts/entities';
import { toIsoDate } from '../../../core/domain/dates';
import { projectWritable } from '../../../core/domain/project-writable';
import { withPauses } from '../../../core/domain/task-pauses';
import { calendarFor, type WorkcalCalendars } from '../../../core/domain/workcal-resolve';
import type { WorkCalendar } from '../../../core/domain/workdays';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { workloadDaysResolver } from '../../../core/finance/workload';
import { levelingUnheld, levelTasksOf, proposeLeveling, type LevelingInput, type LevelingResult } from '../../../core/leveling/leveling';
import { LEVEL_NO_CALENDAR, LEVEL_NO_OVERLOAD, LEVEL_NOT_CONFIGURED, LEVEL_RULES } from '../../../core/leveling/messages';
import { assigneeOf } from '../../../core/reminders/work';
import { call, withBatch } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { loadCalendarsFor } from '../../api/workcal';
import { MoreHelp } from '../../components/MoreHelp';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { isCopy } from '../projects/copy-text';
import * as G from '../projects/gantt/gantt-messages';
import { buildGanttModel, isMilestoneType } from '../projects/gantt/gantt-model';
import { workspaceChanged } from '../projects/gantt/gantt-shift';
import { undoChange, writeShift, type Atomic, type GanttCall, type GanttUndo } from '../projects/gantt/gantt-write';
import { planRefresh } from '../projects/views/plan-refresh';
import type { ProjectContext } from '../types';
import * as M from './leveling-messages';
import { LevelingProposals } from './LevelingProposals';
import { keepLevelingMessage, readLevelingMessage, type LevelingMessage } from './leveling-undo';
import { levelingWrites } from './leveling-writes';

/** Jours de travail du projet : calendrier de l'équipe et calendriers de la charge ; `null` : non lus. */
async function loadLevelDays(projectId: string): Promise<{ team: WorkCalendar; calendars: WorkcalCalendars } | null> {
  try {
    const calendars = await loadCalendarsFor(projectId);
    return { team: calendarFor(null, calendars).calendar, calendars };
  } catch {
    return null;
  }
}

type Message = LevelingMessage;

export function LevelingTab({ ctx }: { ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const projectId = ctx.project.id;
  const copy = isCopy(ctx.project);
  const writable = projectWritable(ctx.project, 'taches');
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId || x.action.startsWith('workcal.') || x.entityKind.startsWith('workcal')) || workspaceChanged(n);
  const workload = useQuery(() => call('finance.workload', { projectId }), [projectId], concerns);
  const days = useQuery(() => loadLevelDays(projectId), [projectId], planRefresh(projectId));
  const links = useQuery(() => call('links.list', { projectId, kind: 'depends_on', includeIncoming: true }), [projectId], concerns);
  const readOnly = M.readOnlySentence(copy, writable);
  const can = readOnly === null;

  const [result, setResult] = useState<LevelingResult | null>(null);
  /** Ce que la proposition a lu : le choix des cases se vérifie dessus. */
  const [basis, setBasis] = useState<Pick<LevelingInput, 'tasks' | 'links' | 'calendar'> | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  // Message et « Annuler » gardés par projet : ils survivent à un passage par l'onglet « Charge ».
  const [message, setMessageState] = useState<Message>(() => readLevelingMessage(projectId));
  const setMessage = useCallback(
    (next: Message | ((prev: Message) => Message)) =>
      setMessageState((prev) => {
        const value = typeof next === 'function' ? next(prev) : next;
        keepLevelingMessage(projectId, value);
        return value;
      }),
    [projectId],
  );
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  // Éléments rendus par `items.update` : une écriture qui suit part de leur `rev` (comme le Gantt, I1).
  const saved = useRef(new Map<string, Item>());
  const keep = useCallback((item: Item) => {
    const known = saved.current.get(item.id);
    if (!known || item.rev > known.rev) saved.current.set(item.id, item);
  }, []);
  const itemById = useMemo(() => new Map<string, Item>(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  const currentItem = (id: string): Item | undefined => {
    const listed = itemById.get(id);
    const kept = saved.current.get(id);
    return !kept ? listed : !listed || kept.rev > listed.rev ? kept : listed;
  };
  const refOf = (id: string): string => itemById.get(id)?.ref ?? G.OTHER_PROJECT_END;
  const gcall = call as unknown as GanttCall;
  const atomic = withBatch as unknown as Atomic<GanttCall>;
  const today = toIsoDate(new Date());

  /** Résolveur des jours de la charge et jours de chaque élément (sa personne responsable, sinon l'équipe). */
  const resolver = useMemo(() => (days.data ? workloadDaysResolver({ calendars: days.data.calendars, asOf: today }) : null), [days.data, today]);
  const calendarOf = (item: Item): WorkCalendar | null => {
    const who = assigneeOf(def, item);
    const own = who && resolver ? resolver(who).calendar : null;
    const base = own ?? days.data?.team;
    return item.pauses && base ? withPauses(base, item.pauses) : own;
  };

  const propose = () => {
    const w = workload.data;
    if (!can || !w || !days.data || !resolver || !links.data) return;
    const items = ctx.items.map((i) => currentItem(i.id) ?? i);
    const model = buildGanttModel({ def, viewItems: items, kept: items, projectItems: items, links: links.data, phases: null });
    const tasks = levelTasksOf(def, items, resolveFinanceConfig(def).config?.workload, (k) => isMilestoneType(def, k), calendarOf);
    const r = proposeLeveling({ workload: w, tasks, links: model.cpmLinks, calendar: days.data.team, days: resolver, today });
    setResult(r);
    setBasis({ tasks, links: model.cpmLinks, calendar: days.data.team });
    setChecked(new Set(r.status === 'ok' ? r.initial : []));
    setMessage((m) => ({ text: '', undo: m.undo }));
  };

  const unheld = useMemo(() => (basis && result?.status === 'ok' ? levelingUnheld(basis, result.proposals, checked) : []), [basis, result, checked]);

  const run = async (work: () => Promise<Message | string>) => {
    if (busyRef.current) return setMessage((m) => ({ ...m, text: G.BUSY }));
    busyRef.current = true;
    setBusy(true);
    try {
      const r = await work();
      if (typeof r === 'string') setMessage((m) => ({ ...m, text: r }));
      else setMessage(r);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const apply = () => {
    if (!result || result.status !== 'ok' || !can) return;
    if (checked.size === 0) return setMessage((m) => ({ ...m, text: M.NOTHING_CHECKED }));
    if (unheld.length > 0) return setMessage((m) => ({ ...m, text: M.UNHELD_REFUSED }));
    const team = days.data?.team ?? null;
    if (!team) return setMessage((m) => ({ ...m, text: LEVEL_NO_CALENDAR }));
    const w = levelingWrites(def, result.proposals, checked, currentItem, (item) => calendarOf(item) ?? team);
    if (!w.ok) return setMessage((m) => ({ ...m, text: w.why }));
    void run(async () => {
      const r = await writeShift(gcall, w.writes, keep, atomic);
      const undo: GanttUndo = { kind: 'shift', steps: r.steps };
      setResult(null);
      if (r.failed && r.rolledBack) return G.shiftRefused(refOf(r.failed.itemId), r.failed.why);
      if (r.failed) {
        const at = w.writes.findIndex((x) => x.item.id === r.failed!.itemId);
        const text = G.shiftStopped(refOf(r.failed.itemId), r.failed.why, w.writes.slice(at).map((x) => x.ref));
        return r.steps.length > 0 ? { text, undo } : text;
      }
      return { text: M.applied(w.writes.map((x) => x.ref)), undo };
    });
  };

  const undo = () => {
    const u = message.undo;
    if (!u) return;
    void run(async () => {
      const r = await undoChange(gcall, u, keep, atomic);
      if (!r.ok) return { text: G.undoRefused(r.why), undo: u };
      const report = r.value;
      return { text: report ? G.undoReport(report.restored, report.kept.map((k) => ({ ref: refOf(k.itemId), why: k.why }))) : G.announceUndone, undo: null };
    });
  };

  const toggle = (id: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (workload.error) return <ErrorBanner error={workload.error} title="Impossible de lire la charge." />;
  if (!workload.data) return <Spinner />;
  const w = workload.data;
  const ready = !!days.data && !!links.data;
  const statusText =
    result === null
      ? null
      : result.status === 'not_configured'
        ? LEVEL_NOT_CONFIGURED
        : result.status === 'no_calendar'
          ? LEVEL_NO_CALENDAR
          : result.before === 0
            ? LEVEL_NO_OVERLOAD
            : result.proposals.length === 0
              ? M.NONE_FOUND
              : null;

  return (
    <div className="complements-leveling" data-testid="leveling">
      <section className="finance-block" aria-labelledby="leveling-title">
        <h2 id="leveling-title">{M.TITLE}</h2>
        <MoreHelp lead={M.INTRO}>
          <ul className="finance-explain" data-leveling="regles">
            {LEVEL_RULES.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </MoreHelp>
        {!w.configured && <p className="muted">{LEVEL_NOT_CONFIGURED}</p>}
        {w.configured && days.data === null && <p className="muted">{LEVEL_NO_CALENDAR}</p>}
        {w.configured && !links.data && links.error && <p className="muted">{M.LINKS_UNREAD}</p>}
        {readOnly && <p className="muted small" data-leveling="lecture-seule">{readOnly}</p>}
        {can && (
          <Button onClick={propose} disabled={!w.configured || !ready || busy}>
            {M.PROPOSE}
          </Button>
        )}
      </section>
      {can && result && (
        <section className="finance-block" aria-labelledby="leveling-proposals-title" data-leveling="propositions">
          <h2 id="leveling-proposals-title">Propositions</h2>
          {statusText && <p data-leveling="statut">{statusText}</p>}
          {result.status === 'ok' && <LevelingProposals can={can} result={result} checked={checked} toggle={toggle} unheld={unheld} refOf={refOf} onAdd={(ids) => setChecked((prev) => new Set([...prev, ...ids]))} busy={busy} onApply={apply} />}
        </section>
      )}
      <div className="complements-leveling-bar">
        <span role="status" aria-live="polite" aria-atomic="true" data-testid="leveling-announce">
          {message.text}
        </span>
        {message.undo && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={undo} disabled={busy}>
            {busy ? G.WORKING : G.UNDO}
          </button>
        )}
      </div>
    </div>
  );
}
