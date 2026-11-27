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
 * Droits : copie ou projet non modifiable : aucune lecture de droit, le lissage se lit ; sinon `items.update` lu sans trace (`decisionFor`).
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import type { ChangeNotice, Item } from '../../../core/contracts/entities';
import { toIsoDate } from '../../../core/domain/dates';
import { projectWritable } from '../../../core/domain/project-writable';
import { calendarFor } from '../../../core/domain/workcal-resolve';
import type { WorkCalendar } from '../../../core/domain/workdays';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { workloadDaysResolver } from '../../../core/finance/workload';
import { LEVEL_MAX, levelTasksOf, proposeLeveling, type LevelingResult, type LevelProposal } from '../../../core/leveling/leveling';
import { EXCLUSION_WORDS, LEVEL_NO_CALENDAR, LEVEL_NO_OVERLOAD, LEVEL_NOT_CONFIGURED, LEVEL_RULES, MARGIN_WORDS, levelBounded } from '../../../core/leveling/messages';
import { assigneeOf } from '../../../core/reminders/work';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { loadCalendarsFor } from '../../api/workcal';
import { callIfAllowed, decisionFor } from '../../components/permissions';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { isCopy } from '../projects/copy-text';
import * as G from '../projects/gantt/gantt-messages';
import { buildGanttModel, isMilestoneType } from '../projects/gantt/gantt-model';
import { accessChanged } from '../projects/gantt/gantt-shift';
import { undoChange, writeShift, type GanttCall, type GanttUndo } from '../projects/gantt/gantt-write';
import { planRefresh } from '../projects/views/use-plan-days';
import type { ProjectContext } from '../types';
import * as M from './leveling-messages';
import { keepLevelingMessage, readLevelingMessage, type LevelingMessage } from './leveling-undo';
import { levelingWrites } from './leveling-writes';

/** Jours lus par le compte pour ce projet : calendrier de l'équipe et calendriers de la charge ; `null` : non lus. */
async function loadLevelDays(projectId: string) {
  try {
    const get = await decisionFor('workcal.get');
    if (get.permission !== 'yes') return null;
    const calendars = await loadCalendarsFor(get.account, projectId);
    return { team: calendarFor(null, calendars).calendar, calendars };
  } catch {
    return null;
  }
}

type Message = LevelingMessage;

function ProposalRows({ list, checked, toggle, disabled }: { list: readonly LevelProposal[]; checked: ReadonlySet<string>; toggle: (id: string) => void; disabled: boolean }) {
  return (
    <div className="table-wrap">
      <table className="table complements-leveling-table">
        <thead>
          <tr>
            <th scope="col">{M.COL_APPLY}</th>
            <th scope="col">{M.COL_ITEM}</th>
            <th scope="col">{M.COL_BEFORE}</th>
            <th scope="col">{M.COL_AFTER}</th>
            <th scope="col">{M.COL_REASON}</th>
            <th scope="col">{M.COL_MARGIN}</th>
          </tr>
        </thead>
        <tbody>
          {list.map((p) => (
            <tr key={p.id} data-leveling-item={p.ref} data-margin={p.margin}>
              <td>
                <input type="checkbox" checked={checked.has(p.id)} onChange={() => toggle(p.id)} disabled={disabled} aria-label={M.checkLabel(p.ref)} />
              </td>
              <th scope="row">
                <span className="ref">{p.ref}</span> {p.title}
                {p.followers.length > 0 && <span className="muted small complements-leveling-followers">{M.followersText(p.followers)}</span>}
              </th>
              <td>{M.span(p.before)}</td>
              <td>
                {M.span(p.after)} <span className="muted small">(+ {M.workdays(p.days)})</span>
              </td>
              <td>{p.reason}</td>
              <td>{MARGIN_WORDS[p.margin]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function LevelingTab({ ctx }: { ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const projectId = ctx.project.id;
  const copy = isCopy(ctx.project);
  const writable = projectWritable(ctx.project);
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId || x.action.startsWith('workcal.') || x.entityKind.startsWith('workcal')) || accessChanged(n);
  const workload = useQuery(() => call('finance.workload', { projectId }), [projectId], concerns);
  const days = useQuery(() => loadLevelDays(projectId), [projectId], planRefresh(projectId));
  const links = useQuery(() => callIfAllowed('links.list', { projectId, kind: 'depends_on', includeIncoming: true }, projectId), [projectId], concerns);
  const rights = useQuery<boolean>(
    () => (copy || !writable ? Promise.resolve(false) : decisionFor('items.update', projectId).then((d) => d.permission === 'yes')),
    [projectId, copy, writable],
    accessChanged,
  );
  const can = !copy && writable && rights.data === true;
  const refusal = copy || !writable || rights.data === false ? M.readOnlySentence(copy, writable) : null;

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

  const propose = () => {
    const w = workload.data;
    if (!w || !days.data || !resolver || links.data === null || links.data === undefined) return;
    const items = ctx.items.map((i) => currentItem(i.id) ?? i);
    const model = buildGanttModel({ def, viewItems: items, kept: items, projectItems: items, links: links.data, phases: null });
    const tasks = levelTasksOf(def, items, resolveFinanceConfig(def).config?.workload, (k) => isMilestoneType(def, k), calendarOf);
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
      const r = await writeShift(gcall, w.writes, keep);
      const undo: GanttUndo = { kind: 'shift', steps: r.steps };
      setResult(null);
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
  const inMargins = result?.status === 'ok' ? result.proposals.filter((p) => p.margin !== 'end') : [];
  const pushesEnd = result?.status === 'ok' ? result.proposals.filter((p) => p.margin === 'end') : [];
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
        {refusal && <p className="muted small" data-leveling="lecture-seule">{refusal}</p>}
        <Button onClick={propose} disabled={!w.configured || !ready || busy}>
          {M.PROPOSE}
        </Button>
      </section>
      {result && (
        <section className="finance-block" aria-labelledby="leveling-proposals-title" data-leveling="propositions">
          <h2 id="leveling-proposals-title">Propositions</h2>
          {statusText && <p data-leveling="statut">{statusText}</p>}
          {result.status === 'ok' && result.bounded && <p role="note">{levelBounded(LEVEL_MAX)}</p>}
          {inMargins.length > 0 && (
            <>
              <h3>{M.IN_MARGINS_TITLE}</h3>
              <ProposalRows list={inMargins} checked={checked} toggle={toggle} disabled={busy} />
            </>
          )}
          {pushesEnd.length > 0 && (
            <>
              <h3>{M.END_TITLE}</h3>
              <ProposalRows list={pushesEnd} checked={checked} toggle={toggle} disabled={busy} />
            </>
          )}
          {result.status === 'ok' && result.remaining.length > 0 && (
            <div data-leveling="restantes">
              <h3>{M.REMAINING_TITLE}</h3>
              <ul className="finance-alerts">
                {result.remaining.map((o) => (
                  <li key={`${o.resource}:${o.period}`} className="finance-alert-danger">
                    {o.text}
                    {o.kept.length > 0 && <> — {o.kept.map((k) => `${k.ref} : ${EXCLUSION_WORDS[k.reason]}`).join(' ; ')}</>}.
                  </li>
                ))}
              </ul>
            </div>
          )}
          {result.status === 'ok' && result.proposals.length > 0 && (
            <Button onClick={apply} disabled={!can || busy || checked.size === 0}>
              {busy ? M.WORKING : M.APPLY}
            </Button>
          )}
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
