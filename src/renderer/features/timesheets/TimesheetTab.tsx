/**
 * Onglet « Temps » d'un projet (BAO-4, UC-18) : grille de la semaine d'une personne (lignes : éléments ; colonnes : jours) et tableau
 * « prévu, réalisé, reste à faire, écart » par élément.
 *
 * La saisie est offerte sur un projet modifiable, pour toute personne de la liste ; la réestimation, que si le serveur le dit par ligne
 * (`canReestimate`).
 * Aucune surveillance : aucun classement, aucune alerte de feuille non remplie, aucun total comparé entre personnes.
 */
import { useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import type { TimesheetReviewPeriodRow, TimesheetReviewSettings, TimesheetSummary, TimesheetSummaryRow, TimesheetWeek } from '../../../core/contracts/api/timesheets';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { dayLongName, shiftWeeks, weekTitle } from '../../../core/domain/calendar-weeks';
import { formatDateFr, isIsoDate, toIsoDate } from '../../../core/domain/dates';
import { projectWritable, readOnlyNote } from '../../../core/domain/project-writable';
import type { WorkcalCalendars } from '../../../core/domain/workcal-resolve';
import { formatAmount } from '../../../core/finance/format';
import { NOTE_NEEDS_TIME, NOTE_ONE_LINE, NOTE_READERS, nonWorkedText, notReviewedText, type ReviewMode, type ReviewPeriod, otherUnitEstimatesText, otherUnitText, lateItemsText, remainingSourceText, TIME_DAY_MAX, TIME_DAY_MIN } from '../../../core/timesheets';
import { timeDoubts } from '../../../core/timesheets/doubts';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { afterLeaveGuards, useDirtyGuard } from '../../components/leave-guard';
import { loadCalendarsFor } from '../../api/workcal';
import { LiveTitle } from '../../components/live-title';
import { usePeopleChanged } from '../../components/people-context';
import { useToast } from '../../components/toast';
import { MoreHelp } from '../../components/MoreHelp';
import { MoreButton, SLICE, sliceWith, useSlices } from '../../components/slices';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { applyEnd, buildReplan, loadReplan, loadShares, replanCandidates, type ReplanEntry } from './replan';
import { HeldCells } from './HeldCells';
import { NoteField } from './NoteField';
import { ReplanView } from './ReplanView';
import { REPLAN_ANCHOR } from '../../components/anchor-focus';
import { lockedDays, refusalText } from './review';
import { ReviewView } from './ReviewView';
import {
  calendarOf,
  cancelledVarianceText,
  cellKey,
  cellNote,
  cellText,
  closedGroupOpenByDefault,
  DAY_SHORT,
  dayTotal,
  enteredDays,
  draftChanges,
  entryAccess,
  FOOTER_WORDS,
  heldCells,
  minePlannedText,
  nextEnabledRow,
  otherUnitGridText,
  parseQuantity,
  personLine,
  plannedText,
  quantityText,
  rowTotal,
  splitRows,
  typeCell,
  varianceText,
  type Draft,
  type NoteDraft,
  WORKDAYS_UNREAD,
} from './model';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import { Sign } from '../../components/icons';

interface Loaded {
  week: TimesheetWeek;
  summary: TimesheetSummary;
  /** Jours de travail lus (`workcal.get`) ; `null` : non lus, rien n'est signalé. */
  calendars: WorkcalCalendars | null;
  /** R-c : réglage de la validation des temps et, en mode visa, les états par personne et période. */
  review: TimesheetReviewSettings;
}

function Grid({ data, ctx, onSaved }: { data: Loaded; ctx: ProjectContext; onSaved: () => void }) {
  const { week } = data;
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
  // Saisie offerte seulement si le projet se modifie ; sinon lecture seule, raison dite sous la grille
  // et rattachée à chaque case désactivée (`aria-describedby`).
  // Projet partagé (D-535) : chacun note ses propres temps ; ceux d'une autre personne demandent la Modification des temps.
  const rubric = own ? undefined : ('temps' as const);
  const access = entryAccess(projectWritable(ctx.project, rubric), readOnlyNote(ctx.project, rubric));
  const writable = access.editable;
  const reasonId = `timesheets-readonly-${useId()}`;
  // R-a (D-264, question 9 : « Autorisé ») : un temps se saisit aussi sur un élément terminé ou annulé ; ces lignes sont rangées dans un
  // groupe « Terminés et annulés », replié par défaut (ouvert d'office s'il porte un temps de la semaine, que les totaux du jour comptent).
  const groups = useMemo(() => splitRows(week.rows), [week.rows]);
  const ordered = useMemo(() => [...groups.open, ...groups.closed], [groups]);
  // Longues listes par tranches (D-897) ; une ligne où quelque chose est tapé reste dessinée, où qu'elle soit rangée après une relecture.
  const slices = useSlices();
  const typed = new Set([...draft.keys(), ...notes.keys()]);
  const shownOf = (rows: TimesheetWeek['rows'], key: string): number =>
    Math.max(slices.limitOf(key), typed.size === 0 ? 0 : sliceWith(rows.findLastIndex((r) => week.days.some((d) => typed.has(cellKey(r.itemId, d)))), SLICE));
  const openShown = shownOf(groups.open, 'open');
  const closedShown = shownOf(groups.closed, 'closed');
  const [closedOpen, setClosedOpen] = useState(() => closedGroupOpenByDefault(groups.closed));
  const closedGroupId = `timesheets-closed-group-${useId()}`;
  const changes = useMemo(() => draftChanges(week, draft, notes), [week, draft, notes]);
  const held = useMemo(() => heldCells(week, draft, notes), [week, draft, notes]);
  // RCI-05 (audit du 21/12/2026) : heures ou notes tapées et non enregistrées : quitter la rubrique, changer de semaine ou de
  // personne demande confirmation (la grille est remontée à chaque semaine, la saisie serait perdue).
  const blocked = held.some((c) => c.why === 'changed') || changes.invalid.length > 0 || changes.invalidNotes.length > 0 || changes.noteWithoutTime.length > 0;
  useDirtyGuard(changes.entries.length + changes.invalid.length + changes.invalidNotes.length + changes.noteWithoutTime.length > 0, blocked ? undefined : () => save());
  // R-c : jours couverts par un visa posé (cases désactivées, phrase rattachée) ; périodes refusées de la personne, avec le motif.
  const locks = useMemo(() => lockedDays(week.review), [week.review]);
  const lockId = `timesheets-lock-${useId()}`;
  const calendar = useMemo(() => calendarOf(data.calendars, week), [data.calendars, week]);
  const offDays = new Set(week.days.filter((d) => nonWorkedText(calendar, d, person.name) !== null));
  // Signalement, jamais un refus : cases remplies (enregistrées ou en cours de saisie) un jour non travaillé de la personne.
  const doubts = timeDoubts(enteredDays([{ unit, rows: week.rows, draft, entries: changes.entries }]), toIsoDate(new Date()));
  const offNotes = week.days.filter((d) => offDays.has(d) && week.rows.some((r) => (parseQuantity(cellText(r, d, draft)) || 0) !== 0)).map((d) => nonWorkedText(calendar, d, person.name)!);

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
  const save = async (): Promise<boolean> => {
    if (busy || blocked || changes.entries.length === 0) return false;
    setBusy(true);
    setError(null);
    try {
      const params = { projectId: week.projectId, entries: changes.entries };
      const r = own ? await call('timesheets.set', { ...params, expectedPersonId: person.id }) : await call('timesheets.setFor', { ...params, personId: person.id });
      setDraft(new Map());
      setNotes(new Map());
      toast.success(`Temps de la semaine enregistrés (${r.written + r.removed} case${r.written + r.removed > 1 ? 's' : ''} modifiée${r.written + r.removed > 1 ? 's' : ''})`);
      onSaved();
      return true;
    } catch (err) {
      const refused = toApiError(err);
      setError(refused);
      // Un temps a changé entre la lecture et l'envoi : la feuille relue montre lequel, et le choix.
      if (refused.code === 'CONFLICT') onSaved();
      return false;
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
              onChange={(e) => setDraft((prev) => typeCell(prev, r, d, e.target.value))}
              onKeyDown={(e) => move(e, i, k)}
              onFocus={() => setActive({ itemId: r.itemId, day: d })}
              disabled={!writable || busy || locks.has(d)}
              aria-label={`${r.ref} ${r.title}${r.status === 'open' ? '' : r.status === 'done' ? ' (terminé)' : ' (annulé)'}, ${dayLongName(d)}, temps en ${unit}${hasNote ? ', avec une note' : ''}`}
              aria-describedby={[access.reason ? reasonId : null, locks.has(d) ? lockId : null, writable ? noteId : null].filter(Boolean).join(' ') || undefined}
              aria-invalid={invalid ? true : undefined}
              data-cell={cellKey(r.itemId, d)}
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

  const moreRow = (key: string, rows: number, shown: number) =>
    rows > shown && (
      <tr>
        <td colSpan={week.days.length + 2}>
          <MoreButton what="lignes de la semaine" rest={rows - shown} onMore={() => slices.more(key, shown)} />
        </td>
      </tr>
    );

  if (week.rows.length === 0) {
    return <p className="muted small" data-timesheets="aucun-element">Aucun élément qui porte une charge dans ce projet.</p>;
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      noValidate
    >
      <ErrorBanner error={error} title="Temps non enregistrés." />
      <div className="table-wrap">
        <table className="table timesheets-grid" ref={table} data-timesheets="grille">
          <caption className="sr-only">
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
          <tbody>
            {groups.open.slice(0, openShown).map((r, i) => renderRow(r, i))}
            {moreRow('open', groups.open.length, openShown)}
          </tbody>
          {groups.closed.length > 0 && (
            <tbody data-timesheets="groupe-fermes" id={closedGroupId}>
              <tr>
                <th scope="rowgroup" colSpan={week.days.length + 2}>
                  <button type="button" className="link-button" aria-expanded={closedOpen} aria-controls={closedGroupId} onClick={() => setClosedOpen((v) => !v)}>
                    <Sign kind={closedOpen ? 'open' : 'closed'} /> Terminés et annulés ({groups.closed.length})
                  </button>
                  <span className="muted small"> — un temps s’y saisit encore (saisie tardive) ; un élément terminé garde un reste nul, un annulé n’a pas de reste.</span>
                </th>
              </tr>
              {closedOpen && groups.closed.slice(0, closedShown).map((r, k) => renderRow(r, groups.open.length + k))}
              {closedOpen && moreRow('closed', groups.closed.length, closedShown)}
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
      <HeldCells
        groups={[{ id: week.projectId, unit, draft, cells: held }]}
        table={table}
        disabled={busy}
        onDraft={(_, next) => {
          setDraft(next);
          setError(null);
        }}
      />
      {locks.size > 0 && (
        <p className="timesheets-note" role="note" id={lockId} data-timesheets="verrou">
          {[...new Set(locks.values())].join(' ')} Jours verrouillés : {[...locks.keys()].map((d) => dayLongName(d)).join(', ')}. La réestimation du reste à faire reste possible.
        </p>
      )}
      {(week.review?.refusals ?? []).map((r) => (
        <p key={`${r.start}|${r.end}`} className="timesheets-note" role="note" data-timesheets="refus">
          {refusalText(r, own ? null : person.name)}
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
      {doubts && (
        <p className="timesheets-note" role="status" data-timesheets="a-verifier">
          {doubts}
        </p>
      )}
      {otherUnitGridText(week.otherUnitEntries, unit) && (
        <p className="timesheets-note" role="note" data-timesheets="autre-unite">
          {otherUnitGridText(week.otherUnitEntries, unit)}
        </p>
      )}
      {writable ? (
        <div className="timesheets-actions">
          <Button data-shortcut="save" type="submit" variant="primary" disabled={busy || changes.entries.length === 0 || blocked}>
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
 * propositions de date calculées par le produit, sans IA. « Appliquer cette date » écrit la fin par `items.update` ; « Ne pas appliquer » ferme la proposition, rien n'est gardé : elle revient tant que la condition tient.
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
    (n) => n.some((x) => (x.projectId === projectId && !x.action.startsWith('timesheets.')) || x.entityKind === 'workspace'),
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
  const entries = list?.entries.filter((e) => !dismissed.has(e.itemId)) ?? [];
  if (!q.data || list === null || entries.length === 0) return null;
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
      startOpen={ctx.opening?.anchor === REPLAN_ANCHOR}
      text={lateItemsText(entries.length) ?? ''}
      entries={entries}
      canApply={projectWritable(ctx.project, 'taches')}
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
  const { summary, week } = data;
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [erasing, setErasing] = useState<string | null>(null);
  const unit = summary.unit ?? '';
  const writable = projectWritable(ctx.project, 'temps');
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
    run(() => call('timesheets.setRemaining', { projectId: summary.projectId, itemId, remaining }), remaining === null ? 'Reste à faire de nouveau calculé' : 'Reste à faire réestimé');
  const amount = (n: number | null) => (n === null ? '—' : formatAmount(n));
  const showMine = week.self !== null;
  // Une ligne dont le reste est en cours de saisie reste dessinée, même si une relecture la déplace (D-897).
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const slices = useSlices();
  const shown = Math.max(slices.limitOf('summary'), touched.size === 0 ? 0 : sliceWith(summary.rows.findLastIndex((r) => touched.has(r.itemId)), SLICE));
  const anyReestimate = writable && summary.rows.some((r) => r.canReestimate);
  return (
    <section className="timesheets-block" aria-labelledby="timesheets-summary-title" data-timesheets="tableau">
      <h2 id="timesheets-summary-title">Prévu, réalisé, reste à faire et écart par élément</h2>
      <MoreHelp label="Comment c’est calculé">
      <p>
        Prévu : la charge saisie sur l’élément. Réalisé : la somme des temps saisis, toutes personnes confondues. Reste à faire : prévu moins réalisé, jamais
        négatif, tant qu’il n’est pas réestimé. Écart : réalisé plus reste à faire, moins
        prévu. Un élément terminé compte dans la charge totale et la charge réalisée, pas dans la charge restante (reste nul). Un élément annulé est retiré
        du prévu : son prévu reste écrit sur sa ligne sans entrer dans la charge totale, ses temps restent dans la charge réalisée ; il n’a ni reste ni écart.
      </p>
      </MoreHelp>
      {summary.rows.length > 0 && <RegisterExportButton register="times" project={ctx.project} />}
      <ErrorBanner error={error} title="Modification non enregistrée." />
      {summary.rows.length === 0 ? (
        <p className="muted small">Aucun élément qui porte une charge dans ce projet.</p>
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
              {summary.rows.slice(0, shown).map((r) => (
                <tr key={r.itemId} data-item={r.ref} onInput={() => touched.has(r.itemId) || setTouched(new Set([...touched, r.itemId]))}>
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
              {summary.rows.length > shown && (
                <tr>
                  <td colSpan={6 + (showMine ? 1 : 0) + (anyReestimate ? 1 : 0)}>
                    <MoreButton what="éléments" rest={summary.rows.length - shown} onMore={() => slices.more('summary', shown)} />
                  </td>
                </tr>
              )}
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
          {/* Phrase unique (MANDAT-AUTONOMIE l3-3, `otherUnitEstimatesText`), reprise par la coordination à l'intégration (CH-329). */}
          {summary.otherUnitEstimates > 0 && ` ${otherUnitEstimatesText(summary.otherUnitEstimates)}`}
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
                      <Button size="sm" variant="danger" disabled={busy} onClick={() => run(() => call('timesheets.erasePerson', { projectId: summary.projectId, personId: p.personId }), 'Temps de la personne retirée effacés').then(() => setErasing(null))}>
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
  /** Personne affichée ; `undefined` : soi. */
  const [personId, setPersonId] = useState<string | undefined>(undefined);
  const ids = useId();
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId || x.action.startsWith('workcal.') || x.entityKind.startsWith('workcal') || x.entityKind === 'workspace');
  const q = useQuery<Loaded>(
    async () => {
      const week = await call('timesheets.week', { projectId, weekOf, ...(personId ? { personId } : {}) });
      const summary = await call('timesheets.summary', { projectId });
      // Jours de travail illisibles : rien n'est signalé, la feuille le dit.
      const calendars = await loadCalendarsFor(projectId).catch(() => null);
      const review = await call('timesheets.reviewSettings', { projectId });
      return { week, summary, calendars, review };
    },
    [projectId, weekOf, personId],
    concerns,
  );
  const { reload } = q;
  usePeopleChanged(reload);
  const data = q.data;
  // Une relecture en échec ne laisse jamais affichée la feuille lue avant : l'erreur seule, et le retour à sa feuille.
  if (q.error) {
    return (
      <div className="timesheets">
        <ErrorBanner error={q.error} title="Impossible de lire les temps passés." />
        {personId !== undefined && <Button onClick={() => afterLeaveGuards(() => setPersonId(undefined))}>Revenir à ma feuille de temps</Button>}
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
  return (
    <div className="timesheets">
      <ReplanSection data={data} ctx={ctx} />
      <section className="timesheets-block" aria-labelledby={`${ids}-title`} data-timesheets="semaine">
        <h2 id={`${ids}-title`}>Feuille de temps de la semaine</h2>
        <p className="timesheets-purpose" role="note" data-timesheets="usage">
          Les temps servent à suivre l’avancement et le reste à faire des éléments, pas à évaluer les personnes.{' '}
          {projectWritable(ctx.project, 'temps') && 'Vous saisissez les temps de toute personne de la liste. '}
          Si le projet est partagé avec votre équipe, ses membres reçoivent ces temps. Une note se lit par la personne et par qui gère les temps, pas par les autres.
        </p>
        {data.calendars === null && <p className="timesheets-note" role="note" data-timesheets="jours-non-lus">{WORKDAYS_UNREAD}</p>}
        <div className="timesheets-toolbar">
          <Button size="sm" onClick={() => afterLeaveGuards(() => setWeekOf(shiftWeeks(week.days[0]!, -1)))} aria-label="Semaine précédente">
            ← Semaine précédente
          </Button>
          <Button size="sm" onClick={() => afterLeaveGuards(() => setWeekOf(shiftWeeks(week.days[0]!, 1)))} aria-label="Semaine suivante">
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
                if (isIsoDate(e.target.value) && e.target.value >= TIME_DAY_MIN && e.target.value <= TIME_DAY_MAX) {
                  const day = e.target.value;
                  afterLeaveGuards(() => setWeekOf(day));
                }
              }}
            />
          </div>
          {week.people.length > 0 && (
            <div>
              <label htmlFor={`${ids}-person`}>Personne</label>{' '}
              <select id={`${ids}-person`} value={shown?.id ?? ''} onChange={(e) => {
                const next = e.target.value === '' || e.target.value === week.self?.id ? undefined : e.target.value;
                afterLeaveGuards(() => setPersonId(next));
              }}>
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
        <LiveTitle as="p" className="timesheets-week" data-timesheets="titre-semaine">
          <strong>{weekTitle(week.days[0]!)}</strong>
          {shown ? ` — ${shown.name}` : ''}
          {shown && week.unit ? `, temps en ${week.unit}` : ''}
        </LiveTitle>
        {shown ? (
          <Grid key={`${shown.id}:${week.days[0]}`} data={data} ctx={ctx} onSaved={reload} />
        ) : (
          <p className="timesheets-note" role="note" data-timesheets="sans-personne">
            {week.people.length === 0
              ? 'La liste des personnes est vide : inscrivez d’abord les personnes (liste des personnes, ouverte depuis la rubrique « Charge »), puis choisissez pour qui saisir.'
              : 'Choisissez la personne dont vous saisissez les temps.'}
          </p>
        )}
      </section>
      <SummaryTable data={data} ctx={ctx} onChanged={reload} />
      <ReviewSection data={data} ctx={ctx} onChanged={reload} />
    </div>
  );
}

/** R-c — section « Validation des temps » : appels du réglage et des décisions. */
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
        writable={projectWritable(ctx.project, 'temps')}
        busy={busy}
        onSettings={(mode: ReviewMode, period: ReviewPeriod) => run(() => call('timesheets.setReviewSettings', { projectId, mode, period }), 'Réglage de la validation des temps enregistré')}
        onApprove={(r) => run(() => call('timesheets.approve', target(r)), 'Période visée')}
        onUnapprove={(r) => run(() => call('timesheets.unapprove', target(r)), r.state === 'approved' ? 'Visa retiré' : 'Refus retiré')}
        onRefuse={(r, reason) => run(() => call('timesheets.refuse', { ...target(r), reason }), 'Période refusée')}
      />
    </>
  );
}
