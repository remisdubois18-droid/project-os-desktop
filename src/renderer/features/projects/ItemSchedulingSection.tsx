/**
 * Section « Dates imposées » de la fiche d'une tâche (D-555, comme l'onglet « Confirmé » de Microsoft Project) : contrainte de date, date limite, et
 * « Pourquoi cette date ? ». Enregistrée par un bouton, par `items.setScheduling` ; aucune date de la tâche ne bouge : « Recalculer le planning… »
 * applique la contrainte, après accord. Une tâche qui a des sous-éléments ne reçoit qu'une date limite.
 */
import { useRef, useState } from 'react';
import { useFocusKept } from '../../components/focus-kept';
import type { Item, Link } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { dateDrivers, type DateDrivers, type DriverLink, type LatestPlace } from '../../../core/domain/date-drivers';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { halvesText, shownOn, WHOLE_DAYS, type DayHalves } from '../../../core/domain/day-halves';
import { effectiveTiming, isMilestoneType, timingLong, type TimedTask } from '../../../core/domain/link-timing';
import { stateCategory } from '../../../core/domain/method-model';
import { codedRef, withProjectCode } from '../../../core/domain/qualified-ref';
import { checkScheduling, CONSTRAINT_LABELS, CONSTRAINT_TYPES, hasScheduling, needsDate, NO_CONSTRAINT_LABEL, schedulingOf, storedScheduling, type ConstraintType, type TaskScheduling } from '../../../core/domain/task-constraint';
import { leafPauses, pausesIn, pausesText } from '../../../core/domain/task-pauses';
import { plural } from '../../../core/domain/text';
import { projectSpans } from '../../../core/domain/wbs-rollup';
import { planningSpan } from '../../../core/domain/workday-spans';
import type { WorkCalendar } from '../../../core/domain/workdays';
import { DEPENDENCY_KIND, REPLACEMENT_END_LABEL, timedTaskOf } from '../../../core/portfolio/dependencies';
import { assigneeOf } from '../../../core/reminders/compute';
import { call } from '../../api/client';
import { useDirtyGuard } from '../../components/leave-guard';
import { OTHER_PROJECT_END } from './gantt/gantt-messages';
import { buildGanttModel } from './gantt/gantt-model';
import { proposeReschedule } from './gantt/gantt-reschedule';
import { pausedDays, rowDaysOf, type RowDays } from './gantt/gantt-row-days';
import { ItemPause } from './ItemPause';
import { constraintText } from './scheduling-text';
import { loadDueDays } from './views/use-automations';
import { loadTeamCalendar } from './views/use-plan-days';

export const SCHEDULING_TITLE = 'Dates imposées';
export const SCHEDULING_NONE = 'Aucune contrainte, aucune date limite.';
export const SCHEDULING_EDIT = 'Imposer une date…';
export const SCHEDULING_WHY = 'Pourquoi cette date ?';
const SCHEDULING_HINT = 'Enregistrer ne déplace pas l’élément. « Recalculer le planning… » applique ensuite la contrainte, après votre accord.';
const SCHEDULING_IDLE = 'Cette contrainte n’agit plus : les dates suivent les sous-éléments.';
const SCHEDULING_BOTH_HALVES = 'La tâche tient sur un seul jour : cochez l’une ou l’autre, les deux ensemble comptent la journée entière.';
const SCHEDULING_PARENT = 'Ses dates suivent ses sous-éléments : seule une date limite se pose ici.';

/** Texte de ce qui est imposé : « Ne pas commencer avant le 04/01/2027. Date limite : 01/02/2027. » */
export function schedulingSummary(s: TaskScheduling): string {
  if (!hasScheduling(s)) return SCHEDULING_NONE;
  const halves = s.halves && halvesText(s.halves);
  const paused = s.pauses?.length ? pausesText(s.pauses) : '';
  return [s.constraint ? `${constraintText(s.constraint)}.` : null, s.deadline ? `Date limite : ${formatDateFr(s.deadline)}.` : null, halves ? `${halves[0]!.toUpperCase()}${halves.slice(1)}.` : null, paused ? `${paused[0]!.toUpperCase()}${paused.slice(1)}.` : null].filter(Boolean).join(' ');
}

export const showsScheduling = (def: MethodDefinition, item: Item): boolean => planningSpan(def, item) !== null || hasScheduling(schedulingOf(item));

const days = (n: number): string => plural(n, 'jour de travail', 'jours de travail');

/** Ce que dit la fiche d'une contrainte, après son nom. */
function constraintLine(c: NonNullable<DateDrivers['constraint']>): string {
  if (typeof c === 'object') return `le recalcul du planning la placerait ${c.start === c.end ? `au ${formatDateFr(c.end)}` : `du ${formatDateFr(c.start)} au ${formatDateFr(c.end)}`}.`;
  return { held: 'contrainte tenue.', early: 'la tâche est placée trop tôt.', late: 'la tâche est placée trop tard.', idle: 'sans effet sur une tâche commencée, terminée ou annulée.', unknown: 's’applique au prochain recalcul du planning.' }[c];
}

/** Réponse à « Pourquoi cette date ? », une phrase par cause. */
export function whyLines(d: DateDrivers, s: TaskScheduling): string[] {
  const out: string[] = [];
  for (const l of d.links) {
    const who = l.ref ? `${l.ref} « ${l.title} »${l.project ? ` (projet ${l.project})` : ''}` : `Un ${OTHER_PROJECT_END}`;
    // La fin d'un élément d'un autre projet ne se voit pas dans ce planning : elle est dite ici.
    const name = `${who}${l.project && l.span ? `, qui finit le ${formatDateFr(l.span.end)},` : ''}${l.via ? `${l.project && l.span ? '' : ','} par ${l.via},` : ''}`;
    const link = l.type === 'fs' && l.lag === 0 ? '' : ` (${timingLong(l.type, l.lag)})`;
    if (l.out === 'unread') out.push(`${who} (${REPLACEMENT_END_LABEL}) : ses dates ne sont pas connues.`);
    else if (l.out) out.push(`${name} est ${l.out === 'deleted' ? 'supprimé' : 'annulé'} : ce lien n’est pas compté.`);
    else if (!l.span) out.push(`${name}${link} n’a pas de dates : ce lien n’est pas compté.`);
    else if (l.gap === null) out.push(`${name}${link} n’a pas pu être comparé à cette date.`);
    else if (l.gap < 0) out.push(`${name}${link} demande ${days(-l.gap)} de plus : ce lien n’est pas tenu.`);
    else if (l.gap === 0) out.push(`${name}${link} décide de cette date.`);
    else out.push(`${name}${link} laisse ${days(l.gap)} de marge.`);
  }
  if (s.constraint && d.constraint) out.push(`${constraintText(s.constraint)} : ${constraintLine(d.constraint)}`);
  if (s.deadline) out.push(d.deadlineMissed ? `La fin prévue dépasse la date limite du ${formatDateFr(s.deadline)}.` : `La date limite du ${formatDateFr(s.deadline)} est tenue.`);
  if (d.chosen) out.push('Aucun lien ni contrainte ne la retient : cette date a été choisie.');
  return out;
}

/** Jours de travail d'un projet : ceux de l'équipe (`null` : non lus) et ceux d'une ligne du planning, selon la personne en charge. */
interface ProjectDays {
  team: WorkCalendar | null;
  row(assignee: string | null): RowDays;
}
async function readDays(projectId: string): Promise<ProjectDays> {
  const [team, daysOf] = await Promise.all([loadTeamCalendar(projectId), loadDueDays(toIsoDate(new Date()), projectId)]);
  return { team: team?.calendar ?? null, row: (assignee) => rowDaysOf(assignee, daysOf, team) };
}

type Predecessor = Omit<DriverLink, 'type' | 'lag' | 'via'>;

/** Prédécesseur absent des éléments du projet : supprimé, d'un autre projet, ou que ce poste ne détient pas (`toEnd`, ce que le lien en porte). */
async function readElsewhere(link: Link, projectId: string): Promise<Predecessor> {
  if (link.toEnd) return { ref: link.toEnd.ref, title: link.toEnd.title, span: null, out: link.toEnd.deleted ? 'deleted' : 'unread' };
  try {
    const item = await call('items.get', { id: link.toId });
    const { project, method } = await call('projects.get', { id: item.projectId });
    const here = item.projectId === projectId;
    const name = { ref: here ? item.ref : codedRef(withProjectCode(project), item.ref), title: item.title, ...(here ? {} : { project: project.name }) };
    if (item.deletedAt || project.deletedAt) return { ...name, span: null, out: 'deleted' };
    // Ce lien n'est contrôlé nulle part dans ce planning : un élément découpé finit avec ses sous-éléments, il faut donc lire son projet.
    const [days, items] = await Promise.all([readDays(item.projectId), call('items.list', { projectId: item.projectId })]);
    return { ...name, ...placeOf(item, method.definition, timedTaskOf(item, method.definition, projectSpans(method.definition, items)), days) };
  } catch {
    return { ref: '', title: '', span: null, out: 'unread' };
  }
}

/** Période d'un prédécesseur et ses jours de travail ; annulé, il est hors du planning, comme pour le recalcul. */
const placeOf = (item: Item, def: MethodDefinition, span: TimedTask | null, d: ProjectDays): Pick<Predecessor, 'span' | 'out' | 'calendar'> =>
  stateCategory(def, item.typeKey, item.state) === 'cancelled' ? { span: null, out: 'cancelled' } : { span, calendar: pausedDays(d.row(assigneeOf(def, item)), item.pauses).calendar };

/** Place d'une tâche « le plus tard possible » : celle que « Recalculer le planning… » proposerait maintenant, par le même calcul. */
function latestPlace(item: Item, def: MethodDefinition, items: readonly Item[], links: readonly Link[], d: ProjectDays, now: TimedTask): LatestPlace {
  const category = stateCategory(def, item.typeKey, item.state);
  if (item.actualStart || (category !== null && category !== 'todo')) return 'idle';
  const view = def.views.find((v) => v.kind === 'timeline' && v.typeKeys.includes(item.typeKey));
  const byId = new Map(items.map((i) => [i.id, i]));
  if (!view || !byId.has(item.id)) return 'unknown';
  const model = buildGanttModel({ def, viewItems: items.filter((i) => view.typeKeys.includes(i.typeKey)), kept: [], projectItems: items, links, phases: null });
  const plan = proposeReschedule(
    {
      def,
      model,
      rowDays: new Map(model.cpmTasks.map((t) => [t.id, d.row(t.assignee)])),
      team: d.team,
      projectItemIds: new Set(byId.keys()),
      currentItem: (id) => byId.get(id),
      refOf: (id) => byId.get(id)?.ref ?? OTHER_PROJECT_END,
      parentIds: model.parentIds,
    },
    'push',
  );
  if (!plan.ok) return 'unknown';
  return plan.lines.find((l) => l.id === item.id)?.after ?? { start: now.start, end: now.end };
}

/** Ce que la fiche répond à « Pourquoi cette date ? » : liens, jours de travail et prédécesseurs relus à la demande. */
export async function readWhy(item: Item, def: MethodDefinition, projectItems: readonly Item[]): Promise<string[]> {
  const span = timedTaskOf(item, def);
  if (!span) return ['Cette tâche n’a pas encore de dates.'];
  const [links, projectDays] = await Promise.all([call('links.list', { projectId: item.projectId, kind: DEPENDENCY_KIND }), readDays(item.projectId)]);
  // La fiche relit son élément avant la liste du projet : sa version est la plus à jour.
  const items = projectItems.filter((i) => !i.deletedAt).map((i) => (i.id === item.id ? item : i));
  const byId = new Map(items.map((i) => [i.id, i]));
  // Un parent est à la période de ses sous-éléments, comme dans le planning.
  const spans = projectSpans(def, items);
  // Les liens « fin → début » et « début → début » d'un parent valent pour ses sous-éléments (D-329).
  const parents: Item[] = [];
  for (let p = item.parentId ? byId.get(item.parentId) : undefined; p && !parents.includes(p); p = p.parentId ? byId.get(p.parentId) : undefined) parents.push(p);
  const pausesOf = leafPauses(items);
  const s = schedulingOf(item);
  const preds = await Promise.all(
    links.flatMap((l) => {
      const via = parents.find((p) => p.id === l.fromId);
      const timing = effectiveTiming({ type: l.dependencyType, lag: l.lagDays });
      if ((l.fromId !== item.id && !via) || (via && timing.type !== 'fs' && timing.type !== 'ss')) return [];
      const pred = byId.get(l.toId);
      const read = pred ? Promise.resolve<Predecessor>({ ref: pred.ref, title: pred.title, ...placeOf({ ...pred, pauses: pausesOf(pred.id) }, def, timedTaskOf(pred, def, spans), projectDays) }) : readElsewhere(l, item.projectId);
      return [read.then((p): DriverLink => ({ ...p, ...timing, ...(via ? { via: via.ref } : {}) }))];
    }),
  );
  const latest = s.constraint?.type === 'alap' ? latestPlace(item, def, items, links, projectDays, span) : 'unknown';
  return whyLines(dateDrivers({ span, scheduling: s, links: preds, calendar: pausedDays(projectDays.row(assigneeOf(def, item)), item.pauses).calendar, latest }), s);
}

interface Draft {
  type: ConstraintType | '';
  date: string;
  deadline: string;
  halves: DayHalves;
}
/** Ce que le formulaire enregistrerait. */
const schedulingIn = (d: Draft): TaskScheduling & { halves: DayHalves } => ({ constraint: d.type === '' ? null : { type: d.type, date: needsDate(d.type) ? d.date || null : null }, deadline: d.deadline || null, halves: d.halves });

export function ItemSchedulingSection({ item, def, items, readOnly = false }: { item: Item; def: MethodDefinition; items: readonly Item[]; /** Fiche en consultation : ce qui est imposé et pourquoi, sans rien changer. */ readOnly?: boolean }) {
  const span = planningSpan(def, item);
  const stored = schedulingOf(item);
  // Raccourcie à un seul jour, une tâche « après-midi → midi » n'a plus de demi-journée : ses deux marques ne se montrent plus, et partent au prochain enregistrement (PN-07).
  const now = span ? storedScheduling({ ...stored, halves: shownOn(span, stored.halves) }) : stored;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [why, setWhy] = useState<string[] | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const section = useRef<HTMLElement>(null);
  useFocusKept(section, '[data-testid="item-scheduling-open"]');
  /** Fait `work`, l'erreur dite dans la section ; vrai si tout s'est bien passé. */
  const act = async (work: () => Promise<void>): Promise<boolean> => {
    setBusy(true);
    setError('');
    try {
      await work();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const save = async (): Promise<boolean> => {
    if (!draft) return true;
    // Date à moitié tapée ou hors des bornes, demandée par la fenêtre de sortie : le bouton « Enregistrer », lui, est arrêté avant par la page.
    if (form.current?.checkValidity() === false) {
      setError('Une date est incomplète ou hors des années 2000 à 2999. Corrigez-la, puis enregistrez.');
      return false;
    }
    const value = schedulingIn(draft);
    const verdict = checkScheduling(value);
    if (!verdict.ok) {
      setError(verdict.message);
      return false;
    }
    return act(async () => {
      await call('items.setScheduling', { id: item.id, ...value });
      setDraft(null);
      setWhy(null);
    });
  };
  // Cette section ne s'enregistre pas toute seule, contrairement au reste de la fiche : sa saisie se garde comme celle d'un formulaire (planning-11).
  useDirtyGuard(() => draft !== null && !readOnly && (JSON.stringify(storedScheduling(schedulingIn(draft))) !== JSON.stringify({ ...now, pauses: undefined }) || form.current?.checkValidity() === false), save);
  if (!showsScheduling(def, item)) return null;
  const parent = items.some((i) => i.parentId === item.id && !i.deletedAt);
  const milestone = isMilestoneType(def, item.typeKey);
  const oneDay = span !== null && span.start === span.end;
  return (
    <section ref={section} data-testid="item-scheduling" aria-label={SCHEDULING_TITLE}>
      <h3>{SCHEDULING_TITLE}</h3>
      <p className="small" data-testid="item-scheduling-value">
        {schedulingSummary({ ...now, pauses: parent || !span ? [] : pausesIn(span, now.pauses) })}
      </p>
      {parent && now.pauses && (
        <p className="small">
          Son interruption n’agit plus : les dates suivent les sous-éléments.{' '}
          {!readOnly && (
            <button type="button" className="btn btn-link btn-sm" disabled={busy} onClick={() => void act(async () => void (await call('items.setScheduling', { id: item.id, pauses: [] })))}>
              Retirer l’interruption
            </button>
          )}
        </p>
      )}
      {parent && now.constraint && (
        <p className="small">
          {SCHEDULING_IDLE}{' '}
          {!readOnly && (
            <button type="button" className="btn btn-link btn-sm" disabled={busy} onClick={() => void act(async () => void (await call('items.setScheduling', { id: item.id, constraint: null, deadline: now.deadline })))}>
              Retirer la contrainte
            </button>
          )}
        </p>
      )}
      {!parent && !readOnly && <ItemPause item={item} def={def} readDays={() => readDays(item.projectId)} />}
      {draft === null || readOnly ? (
        <p className="item-scheduling-actions">
          {!item.deletedAt && !readOnly && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDraft({ type: now.constraint?.type ?? '', date: now.constraint?.date ?? '', deadline: now.deadline ?? '', halves: now.halves ?? WHOLE_DAYS })} data-testid="item-scheduling-open">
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
          ref={form}
          aria-label={SCHEDULING_TITLE}
          onSubmit={(e) => {
            e.preventDefault();
            void save();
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
          {!parent && (
            <fieldset className="item-scheduling-halves">
              <legend className="small">Demi-journées</legend>
              {!milestone && (
                <label className="checkbox">
                  <input type="checkbox" checked={draft.halves.start} onChange={(e) => setDraft({ ...draft, halves: { ...draft.halves, start: e.target.checked } })} /> Commence l’après-midi
                </label>
              )}
              <label className="checkbox">
                <input type="checkbox" checked={draft.halves.end} onChange={(e) => setDraft({ ...draft, halves: { ...draft.halves, end: e.target.checked } })} /> {milestone ? 'À midi, et non le soir' : 'Finit à midi'}
              </label>
              {draft.halves.start && draft.halves.end && oneDay && <p className="small muted">{SCHEDULING_BOTH_HALVES}</p>}
            </fieldset>
          )}
          <p className="small muted">{SCHEDULING_HINT}</p>
          <button type="submit" className="btn btn-secondary btn-sm" disabled={busy} data-testid="item-scheduling-save">
            Enregistrer
          </button>{' '}
          <button type="button" className="btn btn-link btn-sm" onClick={() => (setDraft(null), setError(''))}>
            Fermer
          </button>
        </form>
      )}
      <div role="status">
        {why !== null && (
          <ul className="small" data-testid="item-scheduling-reasons">
            {why.map((line, n) => (
              <li key={n}>{line}</li>
            ))}
          </ul>
        )}
      </div>
      {error && (
        <p className="small" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
