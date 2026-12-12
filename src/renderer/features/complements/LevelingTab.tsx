/**
 * Onglet « Lissage » (BAO-26, étape 4 ; UC-18) : un bouton « Proposer un lissage », la liste des propositions (élément, avant, après, raison, marge),
 * des cases, et « Appliquer les propositions cochées » en une seule action annulable. Rien n'est appliqué seul ; rien n'avance jamais.
 *
 * Lectures (aucune méthode nouvelle, CH-12) : la charge telle que l'onglet « Charge » la lit (`finance.workload`) ; les liens de dépendance
 * (`links.list`, sans trace : `callIfAllowed`) ; les jours de travail lus par le compte (`workcal.get` sous `decisionFor`, comme
 * `loadTeamCalendar`), d'où le calendrier de l'équipe et le résolveur de la charge (`workloadDaysResolver`). Le calcul est l'aide pure
 * `core/leveling/leveling.ts` ; les écritures sont celles du Gantt (`planMove`, `writeShift`, `undoChange` : `items.update` avec `rev`, l'annulation
 * relit chaque élément et ne remet que ce qui porte encore la valeur écrite).
 *
 * Droits (relance 1, D-274, m3 et m4) : copie ou projet non modifiable : aucune lecture de droit ; sinon `items.update` lu sans trace (`decisionFor`),
 * permission entière gardée (`yes`, `partial`, `no`). Sans droit entier, **aucune proposition n'est calculée ni montrée** (ni cases, ni bouton) :
 * seule la phrase qui dit pourquoi (`levelingAccess`). Mention des jours de l'équipe (m5) : droit `workcal.people` lu par `decisionFor`, règle
 * `levelMentionOf`.
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import type { ChangeNotice, Item } from '../../../core/contracts/entities';
import { toIsoDate } from '../../../core/domain/dates';
import { projectWritable } from '../../../core/domain/project-writable';
import { calendarFor } from '../../../core/domain/workcal-resolve';
import type { WorkCalendar } from '../../../core/domain/workdays';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { workloadDaysResolver } from '../../../core/finance/workload';
import { levelTasksOf, proposeLeveling, type LevelingResult } from '../../../core/leveling/leveling';
import { LEVEL_NO_CALENDAR, LEVEL_NO_OVERLOAD, LEVEL_NOT_CONFIGURED, LEVEL_RULES } from '../../../core/leveling/messages';
import { assigneeOf } from '../../../core/reminders/work';
import { call, withBatch } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { loadCalendarsFor } from '../../api/workcal';
import { callIfAllowed, decisionFor } from '../../components/permissions';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { readScreenScope } from '../projects/views/use-current-person';
import { isCopy } from '../projects/copy-text';
import * as G from '../projects/gantt/gantt-messages';
import { buildGanttModel, isMilestoneType } from '../projects/gantt/gantt-model';
import { accessChanged } from '../projects/gantt/gantt-shift';
import { undoChange, writeShift, type Atomic, type GanttCall, type GanttUndo } from '../projects/gantt/gantt-write';
import { planRefresh } from '../projects/views/use-plan-days';
import type { ProjectContext } from '../types';
import { levelingAccess, levelMentionOf, type ItemsUpdatePermission, type LevelDaysRead } from './leveling-access';
import * as M from './leveling-messages';
import { LevelingProposals } from './LevelingProposals';
import { keepLevelingMessage, readLevelingMessage, type LevelingMessage } from './leveling-undo';
import { levelingWrites } from './leveling-writes';

/**
 * Jours lus par le compte pour ce projet : calendrier de l'équipe et calendriers de la charge ; `null` : non lus. Et ce qu'il faut pour la mention
 * (m5) : droit `workcal.people` (sans trace) et personne de l'écran, comme les échéances (`loadDueDays`) et le Gantt.
 */
async function loadLevelDays(projectId: string): Promise<{ team: WorkCalendar; calendars: LevelDaysRead['calendars']; read: LevelDaysRead } | null> {
  try {
    const get = await decisionFor('workcal.get');
    if (get.permission !== 'yes') return null;
    const people = await decisionFor('workcal.people');
    const calendars = await loadCalendarsFor(get.account, projectId);
    const scope = await readScreenScope();
    return { team: calendarFor(null, calendars).calendar, calendars, read: { calendars, readsPeople: people.permission === 'yes', me: scope.me ?? '' } };
  } catch {
    return null;
  }
}

type Message = LevelingMessage;

export function LevelingTab({ ctx }: { ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const projectId = ctx.project.id;
  const copy = isCopy(ctx.project);
  const writable = projectWritable(ctx.project);
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId || x.action.startsWith('workcal.') || x.entityKind.startsWith('workcal')) || accessChanged(n);
  const workload = useQuery(() => call('finance.workload', { projectId }), [projectId], concerns);
  const days = useQuery(() => loadLevelDays(projectId), [projectId], planRefresh(projectId));
  const links = useQuery(() => callIfAllowed('links.list', { projectId, kind: 'depends_on', includeIncoming: true }, projectId), [projectId], concerns);
  const rights = useQuery<ItemsUpdatePermission>(
    () => (copy || !writable ? Promise.resolve('no' as const) : decisionFor('items.update', projectId).then((d) => d.permission)),
    [projectId, copy, writable],
    accessChanged,
  );
  const access = levelingAccess(copy, writable, rights.data);
  const can = access.can;

  const [result, setResult] = useState<LevelingResult | null>(null);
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
  const today = toIsoDate(new Date());

  /** Résolveur des jours de la charge et jours de chaque élément (sa personne responsable, sinon l'équipe). */
  const resolver = useMemo(() => (days.data ? workloadDaysResolver({ calendars: days.data.calendars, asOf: today }) : null), [days.data, today]);
  const calendarOf = (item: Item): WorkCalendar | null => {
    const who = assigneeOf(def, item);
    return who && resolver ? resolver(who).calendar : null;
  };
  const mentionOf = (item: Item): string | null => (days.data ? levelMentionOf(assigneeOf(def, item), days.data.read, today) : null);

  const propose = () => {
    const w = workload.data;
    if (!can || !w || !days.data || !resolver || links.data === null || links.data === undefined) return;
    const items = ctx.items.map((i) => currentItem(i.id) ?? i);
    const model = buildGanttModel({ def, viewItems: items, kept: items, projectItems: items, links: links.data, phases: null });
    const tasks = levelTasksOf(def, items, resolveFinanceConfig(def).config?.workload, (k) => isMilestoneType(def, k), calendarOf, mentionOf);
    const r = proposeLeveling({ workload: w, tasks, links: model.cpmLinks, calendar: days.data.team, days: resolver, today });
    setResult(r);
    setChecked(new Set(r.status === 'ok' ? r.proposals.filter((p) => p.margin !== 'end').map((p) => p.id) : []));
    setMessage((m) => ({ text: '', undo: m.undo }));
  };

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
    const team = days.data?.team ?? null;
    if (!team) return setMessage((m) => ({ ...m, text: LEVEL_NO_CALENDAR }));
    const w = levelingWrites(def, result.proposals, checked, currentItem, (item) => calendarOf(item) ?? team);
    if (!w.ok) return setMessage((m) => ({ ...m, text: w.why }));
    void run(async () => {
      const r = await writeShift(gcall, w.writes, keep, withBatch as unknown as Atomic<GanttCall>);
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
      const r = await undoChange(gcall, u, keep);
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
  const ready = !!days.data && links.data !== undefined && links.data !== null;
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
        <p>{M.INTRO}</p>
        <ul className="finance-explain" data-leveling="regles">
          {LEVEL_RULES.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        {!w.configured && <p className="muted">{LEVEL_NOT_CONFIGURED}</p>}
        {w.configured && days.data === null && <p className="muted">{LEVEL_NO_CALENDAR}</p>}
        {w.configured && links.data === null && <p className="muted">{M.LINKS_UNREAD}</p>}
        {access.sentence && <p className="muted small" data-leveling="lecture-seule">{access.sentence}</p>}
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
          {result.status === 'ok' && <LevelingProposals can={can} result={result} checked={checked} toggle={toggle} busy={busy} onApply={apply} />}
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
