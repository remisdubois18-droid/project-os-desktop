/**
 * Onglet « Temps » d'un projet (BAO-4, UC-18) : grille de la semaine d'une personne (lignes : éléments ; colonnes : jours) et tableau
 * « prévu, réalisé, reste à faire, écart » par élément.
 *
 * Droits : le **serveur** décide tout, par projet et par élément. L'écran n'appelle jamais « pour voir » : les lectures sont toujours
 * permises au catalogue (le service filtre) ; la saisie de ses temps n'est offerte qu'au compte qui en tient le droit dans ce projet, lu
 * dans l'aperçu de ses droits (`permissionFor` ; D-260 : un Observateur lit, il ne saisit pas ; D-261 : un Valideur saisit les siens) ; la réestimation, que si le
 * serveur le dit par ligne (`canReestimate`) ; la saisie pour une autre personne, que s'il le dit (`canManage`). Chaque appel part sous le compte lu au chargement (`callFor`) : un changement de compte entre la lecture
 * et l'enregistrement est refusé par le noyau, jamais écrit sous un autre compte.
 * Aucune surveillance : aucun classement, aucune alerte de feuille non remplie, aucun total comparé entre personnes.
 */
import { useCallback, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import type { TimesheetReviewPeriodRow, TimesheetReviewSettings, TimesheetSummary, TimesheetSummaryRow, TimesheetWeek } from '../../../core/contracts/api/timesheets';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { dayLongName, shiftWeeks, weekTitle } from '../../../core/domain/calendar-weeks';
import { formatDateFr, isIsoDate, toIsoDate } from '../../../core/domain/dates';
import { projectWritable } from '../../../core/domain/project-writable';
import type { WorkCalendar } from '../../../core/domain/workdays';
import type { WorkcalCalendars } from '../../../core/domain/workcal-resolve';
import { formatAmount } from '../../../core/finance/format';
import { workloadDaysResolver } from '../../../core/finance/workload';
import { personResolver } from '../../../core/people';
import { NOTE_NEEDS_TIME, NOTE_ONE_LINE, NOTE_READERS, nonWorkedText, notReviewedText, type ReviewMode, type ReviewPeriod, otherUnitText, remainingSourceText, TIME_DAY_MAX, TIME_DAY_MIN } from '../../../core/timesheets';
import { accountOfStatus, call, callFor, toApiError, type AccountPin, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { loadCalendarsFor } from '../../api/workcal';
import { permissionFor } from '../../components/permissions';
import { usePeopleChanged } from '../../components/people-context';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { applyEnd, buildReplan, loadReplan, loadShares, replanCandidates, type ReplanEntry } from './replan';
import { NoteField } from './NoteField';
import { ReplanView } from './ReplanView';
import { lockedDays, refusalText } from './review';
import { ReviewView } from './ReviewView';
import {
  cancelledVarianceText,
  cellKey,
  cellNote,
  cellText,
  closedGroupOpenByDefault,
  dayTotal,
  draftChanges,
  entryAccess,
  FOOTER_WORDS,
  minePlannedText,
  nextEnabledRow,
  otherUnitGridText,
  parseQuantity,
  personLine,
  plannedText,
  quantityText,
  rowTotal,
  splitRows,
  varianceText,
  type Draft,
  type EntryPermission,
  type NoteDraft,
} from './model';

interface Loaded {
  account: AccountPin;
  week: TimesheetWeek;
  summary: TimesheetSummary;
  /** Jours de travail lus (`workcal.get`, réduit par le service pour un compte limité) ; `null` : non lus, rien n'est signalé. */
  calendars: WorkcalCalendars | null;
  /** Droit de saisir les temps de la personne affichée dans ce projet (aperçu des droits du compte, jamais un appel « pour voir »). */
  entry: EntryPermission;
  /** R-c : réglage de la validation des temps (tout lecteur du projet) et, au viseur, les états par personne et période. */
  review: TimesheetReviewSettings;
}

const DAY_SHORT = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
const NO_PERSON_TEAM =
  'Votre compte n’est rattaché à aucune personne de la liste des personnes : demandez ce rattachement à un responsable (liste des personnes, ouverte depuis l’onglet « Charge ») pour saisir vos temps. Aucune personne n’est créée automatiquement.';

/** Calendrier de la personne affichée : jours notés sous son nom, sinon sous une de ses autres écritures ; `null` : jours non lus. */
function calendarOf(calendars: WorkcalCalendars | null, week: TimesheetWeek): WorkCalendar | null {
  if (!calendars || !week.person) return null;
  const people = personResolver({ people: [{ id: week.person.id, name: week.person.name, accountId: null, aliases: week.personAliases }] });
  return workloadDaysResolver({ calendars }, people)(week.person.name).calendar;
}

function Grid({ data, ctx, onSaved }: { data: Loaded; ctx: ProjectContext; onSaved: () => void }) {
  const { week, account } = data;
  const toast = useToast();
  const [draft, setDraft] = useState<Draft>(new Map());
  // R-b : notes tapées, et la case dont la note s'affiche sous la grille (la dernière case qui a pris le curseur).
  const [notes, setNotes] = useState<NoteDraft>(new Map());
  const [active, setActive] = useState<{ itemId: string; day: string } | null>(null);
  const noteId = `timesheets-note-${useId()}`;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const table = useRef<HTMLTableElement>(null);
  const unit = week.unit ?? '';
  const person = week.person!;
  const own = week.self?.id === person.id;
  // Saisie offerte seulement si le projet se modifie et si le compte en tient le droit ; sinon lecture seule, raison dite sous la grille
  // et rattachée à chaque case désactivée (`aria-describedby`).
  const access = entryAccess({ projectWritable: projectWritable(ctx.project), permission: data.entry });
  const writable = access.editable;
  const reasonId = `timesheets-readonly-${useId()}`;
  // R-a (D-264, question 9 : « Autorisé ») : un temps se saisit aussi sur un élément terminé ou annulé ; ces lignes sont rangées dans un
  // groupe « Terminés et annulés », replié par défaut (ouvert d'office s'il porte un temps de la semaine, que les totaux du jour comptent).
  const groups = useMemo(() => splitRows(week.rows), [week.rows]);
  const ordered = useMemo(() => [...groups.open, ...groups.closed], [groups]);
  const [closedOpen, setClosedOpen] = useState(() => closedGroupOpenByDefault(groups.closed));
  const closedGroupId = `timesheets-closed-group-${useId()}`;
  const changes = useMemo(() => draftChanges(week, draft, notes), [week, draft, notes]);
  // R-c : jours couverts par un visa posé (cases désactivées, phrase rattachée) ; périodes refusées de la personne, avec le motif.
  const locks = useMemo(() => lockedDays(week.review), [week.review]);
  const lockId = `timesheets-lock-${useId()}`;
  const calendar = useMemo(() => calendarOf(data.calendars, week), [data.calendars, week]);
  const offDays = new Set(week.days.filter((d) => nonWorkedText(calendar, d, person.name) !== null));
  // Signalement, jamais un refus : cases remplies (enregistrées ou en cours de saisie) un jour non travaillé de la personne.
  const offNotes = week.days.filter((d) => offDays.has(d) && week.rows.some((r) => (parseQuantity(cellText(r, d, draft)) || 0) !== 0)).map((d) => nonWorkedText(calendar, d, person.name)!);

  const type = (itemId: string, day: string, text: string) =>
    setDraft((prev) => {
      const next = new Map(prev);
      next.set(cellKey(itemId, day), text);
      return next;
    });
  const typeNote = (itemId: string, day: string, text: string) =>
    setNotes((prev) => {
      const next = new Map(prev);
      next.set(cellKey(itemId, day), text);
      return next;
    });
  const activeRow = active ? week.rows.find((r) => r.itemId === active.itemId) ?? null : null;
  const activeKey = active ? cellKey(active.itemId, active.day) : null;
  const noteError = activeKey === null ? null : changes.noteWithoutTime.includes(activeKey) ? NOTE_NEEDS_TIME : changes.invalidNotes.includes(activeKey) ? NOTE_ONE_LINE : null;
  const savedNotes = ordered.flatMap((row) => row.cells.flatMap((c) => (c.note ? [{ row, day: c.day, note: c.note }] : [])));
  const blocked = changes.invalid.length > 0 || changes.invalidNotes.length > 0 || changes.noteWithoutTime.length > 0;
  /**
   * Flèches haut et bas : la même colonne, à la case active la plus proche (une case désactivée est sautée, elle ne prend pas le
   * curseur) ; Tab et Maj+Tab parcourent les cases dans l'ordre de lecture.
   */
  const move = (e: KeyboardEvent<HTMLInputElement>, rowIndex: number, dayIndex: number) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    const column = ordered.map((_, i) => table.current?.querySelector<HTMLInputElement>(`input[data-row="${i}"][data-day="${dayIndex}"]`) ?? null);
    const next = nextEnabledRow(column.map((c) => c !== null && !c.disabled), rowIndex, e.key === 'ArrowUp' ? -1 : 1);
    const target = next === null ? null : column[next];
    if (!target) return;
    e.preventDefault();
    target.focus();
    target.select();
  };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (blocked || changes.entries.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const params = { projectId: week.projectId, entries: changes.entries };
      const r = own ? await callFor(account, 'timesheets.set', { ...params, expectedPersonId: person.id }) : await callFor(account, 'timesheets.setFor', { ...params, personId: person.id });
      setDraft(new Map());
      setNotes(new Map());
      toast.success(`Temps de la semaine enregistrés (${r.written + r.removed} case${r.written + r.removed > 1 ? 's' : ''} modifiée${r.written + r.removed > 1 ? 's' : ''})`);
      onSaved();
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const renderRow = (r: TimesheetWeek['rows'][number], i: number) => (
    <tr key={r.itemId} data-item={r.ref} data-status={r.status}>
      <th scope="row">
        <button type="button" className="link-button" onClick={() => ctx.openItem(r.itemId)}>
          <span className="ref">{r.ref}</span> {r.title}
        </button>
        {r.status !== 'open' && <span className="muted small"> ({r.status === 'done' ? 'terminé' : 'annulé'})</span>}
      </th>
      {week.days.map((d, k) => {
        const text = cellText(r, d, draft);
        const invalid = parseQuantity(text) === 'invalid';
        const hasNote = cellNote(r, d, notes).trim() !== '';
        return (
          <td key={d} className="timesheets-num" data-note={hasNote ? 'oui' : undefined}>
            <input
              type="text"
              inputMode="decimal"
              className="timesheets-cell"
              value={text}
              onChange={(e) => type(r.itemId, d, e.target.value)}
              onKeyDown={(e) => move(e, i, k)}
              onFocus={() => setActive({ itemId: r.itemId, day: d })}
              disabled={!writable || busy || locks.has(d)}
              aria-label={`${r.ref} ${r.title}${r.status === 'open' ? '' : r.status === 'done' ? ' (terminé)' : ' (annulé)'}, ${dayLongName(d)}, temps en ${unit}${hasNote ? ', avec une note' : ''}`}
              aria-describedby={[access.reason ? reasonId : null, locks.has(d) ? lockId : null, writable ? noteId : null].filter(Boolean).join(' ') || undefined}
              aria-invalid={invalid ? true : undefined}
              data-row={i}
              data-day={k}
              maxLength={12}
              autoComplete="off"
            />
            {hasNote && (
              <span className="timesheets-note-mark" aria-hidden="true" title="Cette case porte une note">
                ✎
              </span>
            )}
          </td>
        );
      })}
      <td className="timesheets-num" data-timesheets="total-element">
        {formatAmount(rowTotal(r, week.days, draft))}
      </td>
    </tr>
  );

  if (week.rows.length === 0) {
    return <p className="muted small" data-timesheets="aucun-element">Aucun élément qui porte une charge, parmi ceux que vous lisez dans ce projet.</p>;
  }
  return (
    <form onSubmit={save} noValidate>
      <ErrorBanner error={error} title="Temps non enregistrés." />
      <div className="table-wrap">
        <table className="table timesheets-grid" ref={table} data-timesheets="grille">
          <caption>
            Temps de {person.name}, en {unit} — {weekTitle(week.days[0]!)}
          </caption>
          <thead>
            <tr>
              <th scope="col">Élément</th>
              {week.days.map((d, k) => (
                <th scope="col" key={d} className="timesheets-num" data-day={d} data-off={offDays.has(d) ? 'oui' : undefined}>
                  <abbr title={dayLongName(d)}>{DAY_SHORT[k]}</abbr> {formatDateFr(d).slice(0, 5)}
                  {offDays.has(d) && <span className="timesheets-off"> (non travaillé)</span>}
                </th>
              ))}
              <th scope="col" className="timesheets-num">
                Total de l’élément
              </th>
            </tr>
          </thead>
          <tbody>{groups.open.map((r, i) => renderRow(r, i))}</tbody>
          {groups.closed.length > 0 && (
            <tbody data-timesheets="groupe-fermes" id={closedGroupId}>
              <tr>
                <th scope="rowgroup" colSpan={week.days.length + 2}>
                  <button type="button" className="link-button" aria-expanded={closedOpen} aria-controls={closedGroupId} onClick={() => setClosedOpen((v) => !v)}>
                    {closedOpen ? '▾' : '▸'} Terminés et annulés ({groups.closed.length})
                  </button>
                  <span className="muted small"> — un temps s’y saisit encore (saisie tardive) ; un élément terminé garde un reste nul, un annulé n’a pas de reste.</span>
                </th>
              </tr>
              {closedOpen && groups.closed.map((r, k) => renderRow(r, groups.open.length + k))}
            </tbody>
          )}
          <tfoot>
            <tr>
              <th scope="row">Total du jour</th>
              {week.days.map((d) => (
                <td key={d} className="timesheets-num" data-timesheets="total-jour" data-day={d}>
                  {formatAmount(dayTotal(week.rows, d, draft))}
                </td>
              ))}
              <td className="timesheets-num" data-timesheets="total-semaine">
                {formatAmount(week.rows.reduce((n, r) => n + rowTotal(r, week.days, draft), 0))}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      {locks.size > 0 && (
        <p className="timesheets-note" role="note" id={lockId} data-timesheets="verrou">
          {[...new Set(locks.values())].join(' ')} Jours verrouillés : {[...locks.keys()].map((d) => dayLongName(d)).join(', ')}. La réestimation du reste à faire reste possible.
        </p>
      )}
      {(week.review?.refusals ?? []).map((r) => (
        <p key={`${r.start}|${r.end}`} className="timesheets-note" role="note" data-timesheets="refus">
          {refusalText(r)}
        </p>
      ))}
      <div id={noteId} className="timesheets-note-zone">
        {!writable ? (
          // Lecture seule (cases désactivées) : les notes de la semaine sont listées, lues par la personne et le responsable seulement.
          savedNotes.length > 0 && (
            <div data-timesheets="notes-lues">
              <p className="muted small">Notes de la semaine — {NOTE_READERS}</p>
              <ul>
                {savedNotes.map((n) => (
                  <li key={`${n.row.itemId}|${n.day}`}>
                    {n.row.ref} {n.row.title}, {dayLongName(n.day)} : {n.note}
                  </li>
                ))}
              </ul>
            </div>
          )
        ) : active && activeRow ? (
          <NoteField
            key={activeKey!}
            id={`${noteId}-champ`}
            label={`Note de la case ${activeRow.ref} ${activeRow.title}, ${dayLongName(active.day)}`}
            value={cellNote(activeRow, active.day, notes)}
            disabled={!writable || busy}
            error={noteError}
            onChange={(t) => typeNote(active.itemId, active.day, t)}
          />
        ) : (
          <p className="muted small" data-timesheets="note-aide">
            Note facultative : choisissez une case de la grille pour lire ou écrire sa note.
          </p>
        )}
      </div>
      {changes.noteWithoutTime.length > 0 && (
        <p className="field-error" role="alert" data-timesheets="note-sans-temps">
          {NOTE_NEEDS_TIME}
        </p>
      )}
      {changes.invalid.length > 0 && (
        <p className="field-error" role="alert">
          Une case contient autre chose qu’un nombre positif ou nul (exemple : 0,5) : corrigez-la avant d’enregistrer.
        </p>
      )}
      {offNotes.length > 0 && (
        <ul className="timesheets-notes" role="note" data-timesheets="jours-non-travailles">
          {offNotes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      {otherUnitGridText(week.otherUnitEntries, unit) && (
        <p className="timesheets-note" role="note" data-timesheets="autre-unite">
          {otherUnitGridText(week.otherUnitEntries, unit)}
        </p>
      )}
      {writable ? (
        <div className="timesheets-actions">
          <Button type="submit" variant="primary" disabled={busy || changes.entries.length === 0 || blocked}>
            Enregistrer la semaine
          </Button>
          <Button
            onClick={() => {
              setDraft(new Map());
              setNotes(new Map());
            }}
            disabled={busy || (draft.size === 0 && notes.size === 0)}
          >
            Annuler les modifications
          </Button>
          <span className="muted small" aria-live="polite">
            {changes.entries.length > 0 ? `${changes.entries.length} case${changes.entries.length > 1 ? 's' : ''} à enregistrer. Une case vide ou à 0 retire le temps.` : 'Aucune modification à enregistrer.'}
          </span>
        </div>
      ) : (
        <p className="muted small" role="note" id={reasonId} data-timesheets="lecture-seule">
          {access.reason}
        </p>
      )}
    </form>
  );
}

/**
 * R-d — section « À replanifier » : éléments ouverts dont la fin est passée et qui gardent un reste à faire (jour du serveur), avec deux
 * propositions de date calculées par le produit, sans IA. « Appliquer cette date » écrit la fin par `items.update` (droit sans condition
 * seulement) ; « Ne pas appliquer » ferme la proposition, rien n'est gardé : elle revient tant que la condition tient.
 */
export function ReplanSection({ data, ctx }: { data: Pick<Loaded, 'summary' | 'calendars'>; ctx: ProjectContext }) {
  const projectId = ctx.project.id;
  const toast = useToast();
  // Relecture m4 : seuls les candidats (ouverts, reste positif) sont lus ; un enregistrement qui ne change pas cette liste ne relit rien.
  // Une modification d'un élément, d'une capacité ou d'une affectation du projet (avis du serveur, hors temps saisis) relit la section.
  const candidates = useMemo(() => replanCandidates(data.summary), [data.summary]);
  const candidateKey = candidates.join(',');
  const q = useQuery(
    () => loadReplan(projectId, candidates),
    [projectId, candidateKey],
    (n) => n.some((x) => (x.projectId === projectId && !x.action.startsWith('timesheets.')) || x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  );
  usePeopleChanged(q.reload);
  // Relance 6 (r2) : parts des affectations lues une fois par ouverture de l'onglet (dès qu'il y a un candidat), jamais à chaque changement
  // de candidats ; relues seulement quand une affectation du projet change.
  const hasCandidates = candidates.length > 0;
  const shares = useQuery(
    () => (hasCandidates ? loadShares(projectId) : Promise.resolve(null)),
    [projectId, hasCandidates],
    (n) => hasCandidates && n.some((x) => x.entityKind === 'resource_assignment' && (x.projectId === projectId || x.projectId === null)),
  );
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<ReadonlyMap<string, ApiError>>(new Map());
  const ids = useId();
  const loaded = q.data;
  const list = useMemo(
    () =>
      loaded
        ? buildReplan({ def: ctx.method.definition, summary: data.summary, items: loaded.items, workload: loaded.workload, calendars: data.calendars, people: loaded.people, assignments: shares.data ?? null })
        : null,
    [loaded, ctx.method.definition, data.summary, data.calendars, shares.data],
  );
  if (!q.data || list === null || list.text === null) return null;
  const apply = async (e: ReplanEntry, date: string) => {
    if (!e.endKey) return;
    setBusy(true);
    const err = await applyEnd({ id: e.itemId, rev: e.rev }, e.endKey, date);
    setBusy(false);
    const next = new Map(errors);
    if (err) next.set(e.itemId, err);
    else next.delete(e.itemId);
    setErrors(next);
    if (!err) toast.success(`Fin de ${e.ref} mise au ${formatDateFr(date)}`);
  };
  return (
    <ReplanView
      ids={ids}
      text={list.text}
      entries={list.entries.filter((e) => !dismissed.has(e.itemId))}
      canApply={q.data.canApply && projectWritable(ctx.project)}
      unit={data.summary.unit ?? ''}
      asOf={data.summary.asOf}
      busy={busy}
      errors={errors}
      onApply={apply}
      onDismiss={(e) => setDismissed(new Set([...dismissed, e.itemId]))}
      onOpen={(e) => ctx.openItem(e.itemId)}
    />
  );
}

/** Réestimation du reste à faire d'un élément : la valeur, ou le retour au calcul. */
function Reestimate({ row, unit, busy, onSet }: { row: TimesheetSummaryRow; unit: string; busy: boolean; onSet: (itemId: string, remaining: number | null) => Promise<boolean> }) {
  const [value, setValue] = useState(row.estimate ? quantityText(row.estimate.remaining) : '');
  const id = `timesheets-remaining-${useId()}`;
  const q = parseQuantity(value);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (q === 'invalid' || q === null) return;
    await onSet(row.itemId, q);
  };
  return (
    <form className="timesheets-reestimate" onSubmit={submit} noValidate>
      <label htmlFor={id} className="sr-only">
        Reste à faire réestimé de {row.ref} {row.title}, en {unit}
      </label>
      <input id={id} type="text" inputMode="decimal" className="timesheets-cell" value={value} onChange={(e) => setValue(e.target.value)} disabled={busy} aria-invalid={q === 'invalid' ? true : undefined} maxLength={12} autoComplete="off" />
      <Button type="submit" size="sm" disabled={busy || q === 'invalid' || q === null || q === (row.estimate?.remaining ?? null)}>
        Réestimer
      </Button>
      {row.estimate && (
        <Button
          size="sm"
          disabled={busy}
          onClick={async () => {
            if (await onSet(row.itemId, null)) setValue('');
          }}
        >
          Revenir au calcul
        </Button>
      )}
    </form>
  );
}

function SummaryTable({ data, ctx, onChanged }: { data: Loaded; ctx: ProjectContext; onChanged: () => void }) {
  const { summary, week, account } = data;
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [erasing, setErasing] = useState<string | null>(null);
  const unit = summary.unit ?? '';
  const writable = projectWritable(ctx.project);
  const run = async (f: () => Promise<unknown>, done: string): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await f();
      toast.success(done);
      onChanged();
      return true;
    } catch (e) {
      setError(toApiError(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const setRemaining = (itemId: string, remaining: number | null) =>
    run(() => callFor(account, 'timesheets.setRemaining', { projectId: summary.projectId, itemId, remaining }), remaining === null ? 'Reste à faire de nouveau calculé' : 'Reste à faire réestimé');
  const amount = (n: number | null) => (n === null ? '—' : formatAmount(n));
  const showMine = week.self !== null;
  const anyReestimate = writable && summary.rows.some((r) => r.canReestimate);
  return (
    <section className="timesheets-block" aria-labelledby="timesheets-summary-title" data-timesheets="tableau">
      <h2 id="timesheets-summary-title">Prévu, réalisé, reste à faire et écart par élément</h2>
      <p className="muted small">
        Prévu : la charge saisie sur l’élément. Réalisé : la somme des temps saisis, toutes personnes confondues. Reste à faire : prévu moins réalisé, jamais
        négatif, tant qu’il n’est pas réestimé par la personne en charge de l’élément ou par un responsable du projet. Écart : réalisé plus reste à faire, moins
        prévu. Un élément terminé compte dans la charge totale et la charge réalisée, pas dans la charge restante (reste nul). Un élément annulé est retiré
        du prévu : son prévu reste écrit sur sa ligne sans entrer dans la charge totale, ses temps restent dans la charge réalisée ; il n’a ni reste ni écart.
      </p>
      <ErrorBanner error={error} title="Modification non enregistrée." />
      {summary.rows.length === 0 ? (
        <p className="muted small">Aucun élément qui porte une charge, parmi ceux que vous lisez dans ce projet.</p>
      ) : (
        <div className="table-wrap">
          <table className="table timesheets-summary">
            <caption className="sr-only">Prévu, réalisé, reste à faire et écart par élément, en {unit}</caption>
            <thead>
              <tr>
                <th scope="col">Élément</th>
                <th scope="col" className="timesheets-num">
                  Prévu ({unit})
                </th>
                <th scope="col" className="timesheets-num">
                  Réalisé ({unit})
                </th>
                {showMine && (
                  <th scope="col" className="timesheets-num">
                    Dont mes temps
                  </th>
                )}
                <th scope="col" className="timesheets-num">
                  Reste à faire ({unit})
                </th>
                <th scope="col">Origine du reste</th>
                <th scope="col" className="timesheets-num">
                  Écart ({unit})
                </th>
                {anyReestimate && <th scope="col">Réestimer le reste à faire</th>}
              </tr>
            </thead>
            <tbody>
              {summary.rows.map((r) => (
                <tr key={r.itemId} data-item={r.ref}>
                  <th scope="row">
                    <button type="button" className="link-button" onClick={() => ctx.openItem(r.itemId)}>
                      <span className="ref">{r.ref}</span> {r.title}
                    </button>
                  </th>
                  <td className="timesheets-num" data-col="prevu" data-compte={r.plannedCounted === false && r.planned !== null ? 'non' : undefined}>
                    {plannedText(r, formatAmount)}
                  </td>
                  <td className="timesheets-num" data-col="realise">
                    {formatAmount(r.actual)}
                    {r.byPerson && r.byPerson.length > 0 && (
                      <details className="timesheets-detail">
                        <summary>par personne</summary>
                        <ul>
                          {r.byPerson.map((p) => (
                            <li key={p.personId}>
                              {p.name ?? 'personne retirée de la liste'} : {personLine(p, unit, formatAmount)}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </td>
                  {showMine && (
                    <td className="timesheets-num" data-col="mes-temps">
                      {formatAmount(r.mine)}
                      {r.minePlanned !== undefined && <span className="muted small"> {minePlannedText(r.minePlanned, formatAmount)}</span>}
                    </td>
                  )}
                  <td className="timesheets-num" data-col="reste">
                    {amount(r.remaining)}
                  </td>
                  <td data-col="origine">{remainingSourceText(r)}</td>
                  <td className="timesheets-num" data-col="ecart">
                    {varianceText(r.variance, formatAmount)}
                  </td>
                  {anyReestimate && <td>{r.canReestimate ? <Reestimate key={`${r.itemId}:${r.estimate?.remaining ?? ''}`} row={r} unit={unit} busy={busy} onSet={setRemaining} /> : <span className="muted small">—</span>}</td>}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total des éléments affichés</th>
                <td className="timesheets-num" data-col="prevu">
                  {formatAmount(summary.totals.planned)} <span className="muted small">{FOOTER_WORDS.planned}</span>
                </td>
                <td className="timesheets-num" data-col="realise">
                  {formatAmount(summary.totals.actual)} <span className="muted small">{FOOTER_WORDS.actual}</span>
                  {summary.notReviewed !== undefined && (
                    <span className="muted small" data-timesheets="non-vises">
                      {' '}
                      ({notReviewedText(summary.notReviewed, unit, formatAmount)})
                    </span>
                  )}
                </td>
                {showMine && <td />}
                <td className="timesheets-num" data-col="reste">
                  {formatAmount(summary.totals.remaining)} <span className="muted small">{FOOTER_WORDS.remaining}</span>
                </td>
                <td />
                <td className="timesheets-num" data-col="ecart">
                  {varianceText(summary.totals.variance, formatAmount)}
                </td>
                {anyReestimate && <td />}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {cancelledVarianceText(summary.rows) && (
        <p className="timesheets-note" role="note" data-timesheets="annule-ecart">
          {cancelledVarianceText(summary.rows)}
        </p>
      )}
      {(otherUnitText(summary.otherUnitEntries, unit) || summary.otherUnitEstimates > 0) && (
        <p className="timesheets-note" role="note" data-timesheets="autre-unite-tableau">
          {otherUnitText(summary.otherUnitEntries, unit)}
          {summary.otherUnitEstimates > 0 && ` ${summary.otherUnitEstimates} reste${summary.otherUnitEstimates > 1 ? 's' : ''} à faire réestimé${summary.otherUnitEstimates > 1 ? 's' : ''} dans une autre unité : non appliqué${summary.otherUnitEstimates > 1 ? 's' : ''}, le calcul vaut.`}
        </p>
      )}
      {summary.removedPeople && summary.removedPeople.length > 0 && (
        <div className="timesheets-note" role="note" data-timesheets="personnes-retirees">
          <p>Des temps de ce projet ont été saisis pour une personne retirée depuis de la liste des personnes. Ils restent comptés dans le réalisé, sans nom.</p>
          <ul>
            {summary.removedPeople.map((p) => (
              <li key={p.personId}>
                Personne retirée : {p.entries} temps saisi{p.entries > 1 ? 's' : ''}.{' '}
                {writable &&
                  (erasing === p.personId ? (
                    <>
                      <Button size="sm" variant="danger" disabled={busy} onClick={() => run(() => callFor(account, 'timesheets.erasePerson', { projectId: summary.projectId, personId: p.personId }), 'Temps de la personne retirée effacés').then(() => setErasing(null))}>
                        Confirmer l’effacement
                      </Button>{' '}
                      <Button size="sm" disabled={busy} onClick={() => setErasing(null)}>
                        Annuler
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" disabled={busy} onClick={() => setErasing(p.personId)}>
                      Effacer ces temps
                    </Button>
                  ))}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function TimesheetTab({ ctx }: { ctx: ProjectContext }) {
  const projectId = ctx.project.id;
  const [weekOf, setWeekOf] = useState(() => toIsoDate(new Date()));
  /** Personne affichée ; `undefined` : celle du compte. */
  const [personId, setPersonId] = useState<string | undefined>(undefined);
  const ids = useId();
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId || x.action.startsWith('workcal.') || x.entityKind.startsWith('workcal') || x.entityKind.startsWith('access_') || x.entityKind === 'workspace');
  const q = useQuery<Loaded>(
    async () => {
      const account = accountOfStatus(await call('access.status'));
      const week = await callFor(account, 'timesheets.week', { projectId, weekOf, ...(personId ? { personId } : {}) });
      const summary = await callFor(account, 'timesheets.summary', { projectId });
      // Jours de travail : lecture toujours permise, réduite par le service pour un compte limité ; illisibles : rien n'est signalé.
      const calendars = await loadCalendarsFor(account, projectId).catch(() => null);
      // Droit de saisir : lu dans l'aperçu des droits du compte (aucun appel d'écriture « pour voir », aucun refus inscrit). La grille d'une
      // autre personne n'est rendue par le serveur qu'avec « Saisir les temps d'une autre personne » : c'est alors ce droit qui compte.
      const own = week.person !== null && week.person.id === week.self?.id;
      const entry = await permissionFor(own || !week.person ? 'timesheets.set' : 'timesheets.setFor', projectId);
      // R-c : lecture toujours permise (le service rend le réglage à tout lecteur du projet, les états au seul viseur).
      const review = await callFor(account, 'timesheets.reviewSettings', { projectId });
      return { account, week, summary, calendars, entry, review };
    },
    [projectId, weekOf, personId],
    concerns,
  );
  const reload = useCallback(() => q.reload(), [q.reload]);
  usePeopleChanged(reload);
  const data = q.data;
  // Une relecture refusée ne laisse jamais affichée la feuille lue avant (droit perdu, compte changé) : l'erreur seule, et le retour à sa feuille.
  if (q.error) {
    return (
      <div className="timesheets">
        <ErrorBanner error={q.error} title="Impossible de lire les temps passés." />
        {personId !== undefined && <Button onClick={() => setPersonId(undefined)}>Revenir à ma feuille de temps</Button>}
      </div>
    );
  }
  if (!data) return <Spinner />;
  const { week } = data;
  if (!week.configured) {
    return (
      <div className="timesheets">
        <section className="timesheets-block" data-timesheets="non-configure">
          <h2>Temps passés</h2>
          <p>La méthode de ce projet ne configure pas la charge : aucun temps ne se saisit. La charge se configure dans le Studio (bloc « Budget et charge » de la méthode).</p>
        </section>
      </div>
    );
  }
  const shown = week.person;
  const choose = week.canManage && week.people.length > 0;
  return (
    <div className="timesheets">
      <ReplanSection data={data} ctx={ctx} />
      <section className="timesheets-block" aria-labelledby={`${ids}-title`} data-timesheets="semaine">
        <h2 id={`${ids}-title`}>Feuille de temps de la semaine</h2>
        <p className="timesheets-purpose" role="note" data-timesheets="usage">
          Les temps servent à suivre l’avancement et le reste à faire des éléments, pas à évaluer les personnes.{' '}
          {week.canManage
            ? week.team
              ? 'Vous voyez et saisissez les temps de toutes les personnes de la liste dans ce projet.'
              : 'Vous saisissez les temps de toute personne de la liste.'
            : `${data.entry === 'yes' ? 'Vous voyez et saisissez vos propres temps' : 'Vous voyez vos propres temps, sans pouvoir en saisir (aucun de vos rôles ne porte sans condition le droit de saisir ses temps dans ce projet)'} ; un responsable du projet voit ceux de tous. Les autres comptes voient seulement le total cumulé par élément. Limite : pour un élément porté par une seule personne, ce total est le sien, et un compte qui relit ce total chaque jour en déduit le temps de chaque jour.`}{' '}
          Les temps sont propres à ce poste : un temps saisi ici ne se voit pas sur un autre poste tant que le partage en équipe est en pause.
        </p>
        <div className="timesheets-toolbar">
          <Button size="sm" onClick={() => setWeekOf(shiftWeeks(week.days[0]!, -1))} aria-label="Semaine précédente">
            ← Semaine précédente
          </Button>
          <Button size="sm" onClick={() => setWeekOf(shiftWeeks(week.days[0]!, 1))} aria-label="Semaine suivante">
            Semaine suivante →
          </Button>
          <div>
            <label htmlFor={`${ids}-day`}>Aller à la semaine du</label>{' '}
            <input
              id={`${ids}-day`}
              type="date"
              min={TIME_DAY_MIN}
              max={TIME_DAY_MAX}
              value={weekOf}
              onChange={(e) => {
                if (isIsoDate(e.target.value) && e.target.value >= TIME_DAY_MIN && e.target.value <= TIME_DAY_MAX) setWeekOf(e.target.value);
              }}
            />
          </div>
          {choose && (
            <div>
              <label htmlFor={`${ids}-person`}>Personne</label>{' '}
              <select id={`${ids}-person`} value={shown?.id ?? ''} onChange={(e) => setPersonId(e.target.value === '' || e.target.value === week.self?.id ? undefined : e.target.value)}>
                {!shown && <option value="">Choisir une personne…</option>}
                {week.people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.id === week.self?.id ? ' (moi)' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        <p className="timesheets-week" aria-live="polite" data-timesheets="titre-semaine">
          <strong>{weekTitle(week.days[0]!)}</strong>
          {shown ? ` — ${shown.name}` : ''}
        </p>
        {shown ? (
          <Grid key={`${shown.id}:${week.days[0]}`} data={data} ctx={ctx} onSaved={reload} />
        ) : (
          <p className="timesheets-note" role="note" data-timesheets="sans-personne">
            {week.team && !week.canManage
              ? NO_PERSON_TEAM
              : week.people.length === 0
                ? 'La liste des personnes est vide : inscrivez d’abord les personnes (liste des personnes, ouverte depuis l’onglet « Charge »), puis choisissez pour qui saisir.'
                : 'Choisissez la personne dont vous saisissez les temps.'}
          </p>
        )}
      </section>
      <SummaryTable data={data} ctx={ctx} onChanged={reload} />
      <ReviewSection data={data} ctx={ctx} onChanged={reload} />
    </div>
  );
}

/** R-c — section « Validation des temps » : appels du réglage et des décisions, sous le compte lu au chargement ; aucun appel « pour voir ». */
function ReviewSection({ data, ctx, onChanged }: { data: Loaded; ctx: ProjectContext; onChanged: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const ids = useId();
  const projectId = ctx.project.id;
  const run = async (f: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setError(null);
    try {
      await f();
      toast.success(done);
      onChanged();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  const target = (r: TimesheetReviewPeriodRow) => ({ projectId, personId: r.personId, start: r.start, end: r.end });
  return (
    <>
      <ErrorBanner error={error} title="Validation non enregistrée." />
      <ReviewView
        ids={ids}
        settings={data.review}
        unit={data.summary.unit ?? ''}
        writable={projectWritable(ctx.project)}
        busy={busy}
        onSettings={(mode: ReviewMode, period: ReviewPeriod) => run(() => callFor(data.account, 'timesheets.setReviewSettings', { projectId, mode, period }), 'Réglage de la validation des temps enregistré')}
        onApprove={(r) => run(() => callFor(data.account, 'timesheets.approve', target(r)), 'Période visée')}
        onUnapprove={(r) => run(() => callFor(data.account, 'timesheets.unapprove', target(r)), r.state === 'approved' ? 'Visa retiré' : 'Refus retiré')}
        onRefuse={(r, reason) => run(() => callFor(data.account, 'timesheets.refuse', { ...target(r), reason }), 'Période refusée')}
      />
    </>
  );
}
