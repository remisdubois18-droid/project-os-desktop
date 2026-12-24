/**
 * Section « Dates imposées » de la fiche d'une tâche (D-555, comme l'onglet « Confirmé » de Microsoft Project) : contrainte de date, date limite, et
 * « Pourquoi cette date ? ». Enregistrée par un bouton, par `items.setScheduling` ; aucune date de la tâche ne bouge : « Recalculer le planning… »
 * applique la contrainte, après accord. Une tâche qui a des sous-éléments ne reçoit qu'une date limite.
 */
import { useState } from 'react';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { dateDrivers, type DateDrivers } from '../../../core/domain/date-drivers';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { effectiveTiming, timingLong, type TimedTask } from '../../../core/domain/link-timing';
import { checkScheduling, CONSTRAINT_LABELS, CONSTRAINT_TYPES, needsDate, NO_CONSTRAINT_LABEL, schedulingOf, type ConstraintType, type TaskScheduling } from '../../../core/domain/task-constraint';
import { planningSpan } from '../../../core/domain/workday-spans';
import { DEPENDENCY_KIND, timedTaskOf } from '../../../core/portfolio/dependencies';
import { assigneeOf } from '../../../core/reminders/compute';
import { call } from '../../api/client';
import { rowDaysOf } from './gantt/gantt-row-days';
import { constraintText } from './scheduling-text';
import { loadDueDays } from './views/use-automations';
import { loadTeamCalendar } from './views/use-plan-days';

export const SCHEDULING_TITLE = 'Dates imposées';
export const SCHEDULING_NONE = 'Aucune contrainte, aucune date limite.';
export const SCHEDULING_EDIT = 'Imposer une date…';
export const SCHEDULING_WHY = 'Pourquoi cette date ?';
const SCHEDULING_HINT = 'Enregistrer ne déplace pas la tâche. « Recalculer le planning… » applique ensuite la contrainte, après votre accord.';
const SCHEDULING_IDLE = 'Cette contrainte n’agit plus : les dates suivent les sous-éléments.';
const SCHEDULING_PARENT = 'Ses dates suivent ses sous-éléments : seule une date limite se pose ici.';

/** Texte de ce qui est imposé : « Ne pas commencer avant le 04/01/2027. Date limite : 01/02/2027. » */
export function schedulingSummary(s: TaskScheduling): string {
  if (!s.constraint && !s.deadline) return SCHEDULING_NONE;
  return [s.constraint ? `${constraintText(s.constraint)}.` : null, s.deadline ? `Date limite : ${formatDateFr(s.deadline)}.` : null].filter(Boolean).join(' ');
}

export const showsScheduling = (def: MethodDefinition, item: Item): boolean => planningSpan(def, item) !== null || !!item.constraintType || !!item.deadline;

const days = (n: number): string => `${n} jour${n > 1 ? 's' : ''} de travail`;
/** Réponse à « Pourquoi cette date ? », une phrase par cause. */
export function whyLines(d: DateDrivers, s: TaskScheduling): string[] {
  const out: string[] = [];
  for (const l of d.links) {
    const name = `${l.ref} « ${l.title} »${l.via ? `, par ${l.via},` : ''}`;
    const link = l.type === 'fs' && l.lag === 0 ? '' : ` (${timingLong(l.type, l.lag)})`;
    if (l.gap === null) out.push(`${name}${link} n’a pas de dates : ce lien n’est pas compté.`);
    else if (l.gap < 0) out.push(`${name}${link} demande ${days(-l.gap)} de plus : ce lien n’est pas tenu.`);
    else if (l.gap === 0) out.push(`${name}${link} décide de cette date.`);
    else out.push(`${name}${link} laisse ${days(l.gap)} de marge.`);
  }
  if (s.constraint) out.push(`${constraintText(s.constraint)} : ${d.constraint === 'held' ? 'contrainte tenue.' : d.constraint === 'early' ? 'la tâche est placée trop tôt.' : 'la tâche est placée trop tard.'}`);
  if (s.deadline) out.push(d.deadlineMissed ? `La fin prévue dépasse la date limite du ${formatDateFr(s.deadline)}.` : `La date limite du ${formatDateFr(s.deadline)} est tenue.`);
  if (d.chosen) out.push('Aucun lien ni contrainte ne la retient : cette date a été choisie.');
  return out;
}

async function readWhy(item: Item, def: MethodDefinition, items: readonly Item[]): Promise<string[]> {
  const span = timedTaskOf(item, def);
  if (!span) return ['Cette tâche n’a pas encore de dates.'];
  const [links, team, daysOf] = await Promise.all([
    call('links.list', { projectId: item.projectId, kind: DEPENDENCY_KIND }),
    loadTeamCalendar(item.projectId),
    loadDueDays(toIsoDate(new Date()), item.projectId),
  ]);
  const byId = new Map(items.map((i) => [i.id, i]));
  const daysFor = (i: Item) => rowDaysOf(assigneeOf(def, i), daysOf, team ? { calendar: team.calendar, origin: team.origin } : null).calendar ?? team?.calendar ?? null;
  // Un parent est à la période de ses sous-éléments, comme dans le planning.
  const spanOf = (i: Item): TimedTask | null => {
    const spans = items.filter((c) => c.parentId === i.id && !c.deletedAt).flatMap((c) => spanOf(c) ?? []);
    if (spans.length === 0) return timedTaskOf(i, def);
    return { start: spans.map((x) => x.start).sort()[0]!, end: spans.map((x) => x.end).sort().at(-1)!, milestone: false };
  };
  // Les liens « fin → début » et « début → début » d'un parent valent pour ses sous-éléments (D-329).
  const parents: Item[] = [];
  for (let p = item.parentId ? byId.get(item.parentId) : undefined; p && !parents.includes(p); p = p.parentId ? byId.get(p.parentId) : undefined) parents.push(p);
  const s = schedulingOf(item);
  const preds = links.flatMap((l) => {
    const via = parents.find((p) => p.id === l.fromId);
    const pred = (l.fromId === item.id || via) && l.toId ? byId.get(l.toId) : undefined;
    const timing = effectiveTiming({ type: l.dependencyType, lag: l.lagDays });
    if (!pred || pred.deletedAt || (via && timing.type !== 'fs' && timing.type !== 'ss')) return [];
    return [{ ref: pred.ref, title: pred.title, span: spanOf(pred), calendar: daysFor(pred), ...timing, ...(via ? { via: via.ref } : {}) }];
  });
  return whyLines(dateDrivers({ span, scheduling: s, links: preds, calendar: daysFor(item) }), s);
}

export function ItemSchedulingSection({ item, def, items }: { item: Item; def: MethodDefinition; items: readonly Item[] }) {
  const now = schedulingOf(item);
  const [draft, setDraft] = useState<{ type: ConstraintType | ''; date: string; deadline: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [why, setWhy] = useState<string[] | null>(null);
  if (!showsScheduling(def, item)) return null;
  const parent = items.some((i) => i.parentId === item.id && !i.deletedAt);
  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    if (!draft) return;
    const value: TaskScheduling = { constraint: draft.type === '' ? null : { type: draft.type, date: needsDate(draft.type) ? draft.date || null : null }, deadline: draft.deadline || null };
    const verdict = checkScheduling(value);
    if (!verdict.ok) return setError(verdict.message);
    void act(async () => {
      await call('items.setScheduling', { id: item.id, ...value });
      setDraft(null);
      setWhy(null);
    });
  };
  return (
    <section data-testid="item-scheduling" aria-label={SCHEDULING_TITLE}>
      <h3>{SCHEDULING_TITLE}</h3>
      <p className="small" data-testid="item-scheduling-value">
        {schedulingSummary(now)}
      </p>
      {parent && now.constraint && (
        <p className="small">
          {SCHEDULING_IDLE}{' '}
          <button type="button" className="btn btn-link btn-sm" disabled={busy} onClick={() => void act(async () => void (await call('items.setScheduling', { id: item.id, constraint: null, deadline: now.deadline })))}>
            Retirer la contrainte
          </button>
        </p>
      )}
      {draft === null ? (
        <p className="item-scheduling-actions">
          {!item.deletedAt && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDraft({ type: now.constraint?.type ?? '', date: now.constraint?.date ?? '', deadline: now.deadline ?? '' })} data-testid="item-scheduling-open">
              {SCHEDULING_EDIT}
            </button>
          )}
          {!parent && (
            <button type="button" className="btn btn-link btn-sm" aria-expanded={why !== null} disabled={busy} onClick={() => (why ? setWhy(null) : void act(async () => setWhy(await readWhy(item, def, items))))} data-testid="item-scheduling-why">
              {SCHEDULING_WHY}
            </button>
          )}
        </p>
      ) : (
        <form
          aria-label={SCHEDULING_TITLE}
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          {parent ? (
            <p className="small muted">{SCHEDULING_PARENT}</p>
          ) : (
            <label className="field">
              Contrainte
              <select value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as ConstraintType | '' })} autoFocus>
                <option value="">{NO_CONSTRAINT_LABEL}</option>
                {CONSTRAINT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {CONSTRAINT_LABELS[t]}
                    {needsDate(t) ? '…' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!parent && draft.type !== '' && needsDate(draft.type) && (
            <label className="field">
              Date de la contrainte
              <input type="date" min="2000-01-01" max="2999-12-31" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
            </label>
          )}
          <label className="field">
            Date limite
            <input type="date" min="2000-01-01" max="2999-12-31" value={draft.deadline} onChange={(e) => setDraft({ ...draft, deadline: e.target.value })} />
          </label>
          <p className="small muted">{SCHEDULING_HINT}</p>
          <button type="submit" className="btn btn-secondary btn-sm" disabled={busy} data-testid="item-scheduling-save">
            Enregistrer
          </button>{' '}
          <button type="button" className="btn btn-link btn-sm" onClick={() => (setDraft(null), setError(''))}>
            Fermer
          </button>
        </form>
      )}
      {why !== null && (
        <ul className="small" data-testid="item-scheduling-reasons">
          {why.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      {error && (
        <p className="small" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
