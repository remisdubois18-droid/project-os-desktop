/**
 * Vue de la feuille de la semaine tous projets (BAO-4 étape 3, UC-18, D-274) — sans appel ni horloge : tout vient de ses paramètres.
 * Repliée par défaut : la phrase fixe, les totaux de la semaine par unité et le bouton « Saisir mes temps de la semaine ». Dépliée : une
 * grille, lignes groupées par projet (éléments en charge ou qui portent déjà un temps ; les autres dans des groupes repliés), colonnes :
 * les sept jours ; totaux par ligne, par projet et par jour, **par unité**. Aucun geste de visa (« personne n'approuve ses propres
 * heures », réponse du propriétaire du 2026-11-27) ; les notes ne se saisissent pas ici. Aucune surveillance : ni comparaison entre
 * personnes, ni alerte de feuille non remplie.
 */
import { Fragment, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { dayLongName, shiftWeeks, weekTitle } from '../../../core/domain/calendar-weeks';
import { formatDateFr, isIsoDate, toIsoDate } from '../../../core/domain/dates';
import { formatAmount } from '../../../core/finance/format';
import { nonWorkedText, TIME_DAY_MAX, TIME_DAY_MIN } from '../../../core/timesheets';
import { timeDoubts } from '../../../core/timesheets/doubts';
import { LiveTitle } from '../../components/live-title';
import { Button } from '../../components/ui';
import { HeldCells } from './HeldCells';
import { calendarOf, cellKey, cellText, DAY_SHORT, enteredDays, heldCells, nextEnabledRow, otherUnitGridText, parseQuantity, rowTotal, typeCell, WORKDAYS_UNREAD } from './model';
import { lockedDays, refusalText } from './review';
import {
  failedText,
  groupRows,
  noteRemovals,
  notTrackedText,
  projectChanges,
  somethingToSay,
  unitTotals,
  unitTotalsText,
  WEEK_ALL_CLOSE,
  WEEK_ALL_NOTE,
  WEEK_ALL_OPEN,
  type Drafts,
  type ProjectWeek,
  type SaveResult,
  type WeekAll,
} from './week-all';
import type { Draft } from './model';
import type { TimesheetWeekRow } from '../../../core/contracts/api/timesheets';
import { Sign } from '../../components/icons';

const NO_DRAFT: Draft = new Map();
const NO_PERSON =
  'Aucune fiche de la liste des personnes n’est marquée « moi » ni ne porte le nom de votre profil. Vos temps ne peuvent pas être rattachés à vous ici. Inscrivez-vous dans la liste des personnes, ou saisissez dans la rubrique « Temps » d’un projet en choisissant la personne. Aucune personne n’est créée automatiquement.';
const WAIT_NOTE = 'Les cases tapées attendent « Enregistrer la semaine ». Si vous changez de semaine ou d’écran avant, une question vous est posée.';

export interface WeekAllViewProps {
  ids: string;
  data: WeekAll;
  drafts: Drafts;
  open: boolean;
  /** La personne a déjà déplié ou changé de semaine : le panneau reste rendu même sans rien à dire pour la semaine montrée. */
  sticky?: boolean;
  busy: boolean;
  /** Compte rendu du dernier enregistrement ; `null` : aucun. */
  report: readonly SaveResult[] | null;
  onToggle(): void;
  onWeek(day: string): void;
  onDraft(projectId: string, next: Draft): void;
  onSave(): void;
  onCancel(): void;
  onOpenItem(projectId: string, itemId: string): void;
}

export function WeekAllView({ ids, data, drafts, open, sticky = false, busy, report, onToggle, onWeek, onDraft, onSave, onCancel, onOpenItem }: WeekAllViewProps) {
  const table = useRef<HTMLTableElement>(null);
  // Groupes dépliés à la main : « autres:<projet> », « fermes:<projet> ». Non mémorisé.
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(new Set());
  if (!sticky && !somethingToSay(data)) return null;

  const { days, projects } = data;
  const draftOf = (p: ProjectWeek) => drafts.get(p.projectId) ?? NO_DRAFT;
  const changes = projects.map((p) => ({ p, changes: projectChanges(p, draftOf(p)) }));
  const pending = changes.reduce((n, c) => n + c.changes.entries.length, 0);
  const invalid = changes.some((c) => c.changes.invalid.length > 0);
  const held = projects.filter((p) => p.access.editable).map((p) => ({ id: p.projectId, project: p.name, unit: p.unit, draft: draftOf(p), cells: heldCells(p.week, draftOf(p)) }));
  const blocked = invalid || held.some((g) => g.cells.some((c) => c.why === 'changed'));
  const removedNotes = changes.flatMap((c) => noteRemovals(c.p, c.changes).map((n) => ({ ...n, project: c.p.name })));
  const doubts = timeDoubts(enteredDays(changes.map(({ p, changes: c }) => ({ unit: p.unit, rows: p.week.rows, draft: draftOf(p), entries: c.entries }))), toIsoDate(new Date()));
  const editable = projects.some((p) => p.access.editable);
  const noPerson = data.self === null;
  const bodyId = `${ids}-corps`;
  const titleId = `${ids}-titre`;
  const toggle = (key: string) =>
    setUnfolded((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  /** Flèches haut et bas : la même colonne, à la case active la plus proche de toute la grille (une case désactivée est sautée). */
  const move = (e: KeyboardEvent<HTMLInputElement>, rowIndex: number, dayIndex: number, rowCount: number) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    const column = Array.from({ length: rowCount }, (_, i) => table.current?.querySelector<HTMLInputElement>(`input[data-row="${i}"][data-day="${dayIndex}"]`) ?? null);
    const next = nextEnabledRow(column.map((c) => c !== null && !c.disabled), rowIndex, e.key === 'ArrowUp' ? -1 : 1);
    const target = next === null ? null : column[next];
    if (!target) return;
    e.preventDefault();
    target.focus();
    target.select();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!busy && pending > 0 && !blocked) onSave();
  };

  // Lignes affichées de toute la grille, numérotées dans l'ordre de lecture (clavier).
  const layout = projects.map((p) => {
    const g = groupRows(p.week.rows);
    const othersOpen = unfolded.has(`autres:${p.projectId}`);
    const closedOpen = unfolded.has(`fermes:${p.projectId}`);
    return { p, g, othersOpen, closedOpen, visible: [...g.shown, ...(othersOpen ? g.others : []), ...(closedOpen ? g.closed : [])] };
  });
  const rowCount = layout.reduce((n, l) => n + l.visible.length, 0);
  let nextRow = 0;

  const renderRow = (p: ProjectWeek, r: TimesheetWeekRow, index: number, locks: ReadonlyMap<string, string>, lockId: string, reasonId: string) => {
    const draft = draftOf(p);
    const state = r.status === 'open' ? '' : r.status === 'done' ? ' (terminé)' : ' (annulé)';
    return (
      <tr key={r.itemId} data-item={r.ref} data-status={r.status}>
        <th scope="row">
          <button type="button" className="link-button" onClick={() => onOpenItem(p.projectId, r.itemId)}>
            <span className="ref">{r.ref}</span> {r.title}
          </button>
          {state && <span className="muted small">{state}</span>}
        </th>
        {days.map((d, k) => {
          const text = cellText(r, d, draft);
          const note = r.cells.find((c) => c.day === d)?.note;
          return (
            <td key={d} className="timesheets-num" data-note={note ? 'oui' : undefined}>
              <input
                type="text"
                inputMode="decimal"
                className="timesheets-cell"
                value={text}
                onChange={(e) => onDraft(p.projectId, typeCell(draft, r, d, e.target.value))}
                onKeyDown={(e) => move(e, index, k, rowCount)}
                disabled={!p.access.editable || busy || locks.has(d)}
                aria-label={`${p.name}, ${r.ref} ${r.title}${state}, ${dayLongName(d)}, temps en ${p.unit}${note ? ', avec une note' : ''}`}
                aria-describedby={[p.access.reason ? reasonId : null, locks.has(d) ? lockId : null].filter(Boolean).join(' ') || undefined}
                aria-invalid={parseQuantity(text) === 'invalid' ? true : undefined}
                data-cell={cellKey(r.itemId, d)}
                data-row={index}
                data-day={k}
                maxLength={12}
                autoComplete="off"
              />
              {note && (
                <span className="timesheets-note-mark" title={`Note : ${note}`}>
                  <span aria-hidden="true">✎</span>
                  <span className="sr-only"> Note : {note}</span>
                </span>
              )}
            </td>
          );
        })}
        <td className="timesheets-num" data-timesheets="tous-total-element">
          {formatAmount(rowTotal(r, days, draft))}
        </td>
      </tr>
    );
  };

  return (
    <section className="timesheets-block timesheets-week-all" aria-labelledby={titleId} data-timesheets="semaine-tous-projets">
      <h2 id={titleId}>Mes temps de la semaine, tous projets</h2>
      <p className="muted small" role="note" data-timesheets="tous-phrase-fixe">
        {WEEK_ALL_NOTE}
      </p>
      <div className="timesheets-toolbar">
        <LiveTitle as="span" data-timesheets="tous-semaine">
          <strong>{weekTitle(days[0]!)}</strong>
        </LiveTitle>
        <span>
          Total de la semaine :{' '}
          <strong className="timesheets-num" data-timesheets="tous-total-semaine">
            {unitTotalsText(unitTotals(projects, drafts))}
          </strong>
        </span>
        <Button variant={open ? 'secondary' : 'primary'} aria-expanded={open} aria-controls={bodyId} onClick={onToggle} data-timesheets="tous-ouvrir">
          {open ? WEEK_ALL_CLOSE : WEEK_ALL_OPEN}
        </Button>
      </div>
      {open && (
        <div id={bodyId}>
          <div className="timesheets-toolbar">
            <Button size="sm" onClick={() => onWeek(shiftWeeks(days[0]!, -1))} aria-label="Semaine précédente, tous projets" disabled={busy}>
              ← Semaine précédente
            </Button>
            <Button size="sm" onClick={() => onWeek(shiftWeeks(days[0]!, 1))} aria-label="Semaine suivante, tous projets" disabled={busy}>
              Semaine suivante →
            </Button>
            <div>
              <label htmlFor={`${ids}-jour`}>Aller à la semaine du (tous projets)</label>{' '}
              <input
                id={`${ids}-jour`}
                type="date"
                min={TIME_DAY_MIN}
                max={TIME_DAY_MAX}
                value={days[0]!}
                disabled={busy}
                onChange={(e) => {
                  if (isIsoDate(e.target.value) && e.target.value >= TIME_DAY_MIN && e.target.value <= TIME_DAY_MAX) onWeek(e.target.value);
                }}
              />
            </div>
          </div>
          {notTrackedText(data.notTracked) && (
            <p className="muted small" data-timesheets="tous-sans-suivi">
              {notTrackedText(data.notTracked)}
            </p>
          )}
          {failedText(data.failed) && (
            <p className="timesheets-note" role="note" data-timesheets="tous-non-lus">
              {failedText(data.failed)}
            </p>
          )}
          {projects.some((p) => p.calendars === null) && <p className="timesheets-note" role="note" data-timesheets="tous-jours-non-lus">{WORKDAYS_UNREAD}</p>}
          {noPerson ? (
            editable && (
              <p className="timesheets-note" role="note" data-timesheets="tous-sans-personne">
                {NO_PERSON}
              </p>
            )
          ) : projects.length === 0 ? (
            <p className="muted small" data-timesheets="tous-aucun-projet">
              Aucun projet actif ne suit les temps cette semaine.
            </p>
          ) : (
            <form onSubmit={submit} noValidate>
              <div className="table-wrap">
                <table className="table timesheets-grid" ref={table} data-timesheets="tous-grille">
                  <caption className="sr-only">
                    Temps de {data.self!.name}, tous projets — {weekTitle(days[0]!)}. Les unités ne sont ni converties ni additionnées entre elles.
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Projet et élément</th>
                      {days.map((d, k) => (
                        <th scope="col" key={d} className="timesheets-num" data-day={d}>
                          <abbr title={dayLongName(d)}>{DAY_SHORT[k]}</abbr> {formatDateFr(d).slice(0, 5)}
                        </th>
                      ))}
                      <th scope="col" className="timesheets-num">
                        Total
                      </th>
                    </tr>
                  </thead>
                  {layout.map(({ p, g, othersOpen, closedOpen }) => {
                    const draft = draftOf(p);
                    const locks = lockedDays(p.week.review);
                    const lockId = `${ids}-verrou-${p.projectId}`;
                    const reasonId = `${ids}-lecture-${p.projectId}`;
                    const group = (key: string, label: string, rows: TimesheetWeekRow[], isOpen: boolean) =>
                      rows.length > 0 && (
                        <Fragment key={key}>
                          <tr data-timesheets={`tous-groupe-${key}`}>
                            <th scope="row" colSpan={days.length + 2}>
                              <button type="button" className="link-button" aria-expanded={isOpen} onClick={() => toggle(`${key}:${p.projectId}`)}>
                                <Sign kind={isOpen ? 'open' : 'closed'} /> {label} ({rows.length})
                              </button>
                            </th>
                          </tr>
                          {isOpen && rows.map((r) => renderRow(p, r, nextRow++, locks, lockId, reasonId))}
                        </Fragment>
                      );
                    const calendar = calendarOf(p.calendars, p.week);
                    const offNotes = days
                      .filter((d) => nonWorkedText(calendar, d, data.self!.name) !== null && p.week.rows.some((r) => (parseQuantity(cellText(r, d, draft)) || 0) !== 0))
                      .map((d) => nonWorkedText(calendar, d, data.self!.name)!);
                    const otherUnit = otherUnitGridText(p.week.otherUnitEntries, p.unit);
                    const notes = [
                      ...(locks.size > 0 ? [{ id: lockId, kind: 'verrou', text: `${[...new Set(locks.values())].join(' ')} Jours verrouillés : ${[...locks.keys()].map((d) => dayLongName(d)).join(', ')}.` }] : []),
                      ...(p.week.review?.refusals ?? []).map((r) => ({ id: undefined, kind: 'refus', text: refusalText(r, null) })),
                      ...offNotes.map((text) => ({ id: undefined, kind: 'jour-non-travaille', text })),
                      ...(otherUnit ? [{ id: undefined, kind: 'autre-unite', text: otherUnit }] : []),
                      ...(p.access.reason ? [{ id: reasonId, kind: 'lecture-seule', text: p.access.reason }] : []),
                    ];
                    return (
                      <tbody key={p.projectId} data-project={p.projectId} aria-label={`${p.name}, temps en ${p.unit}`}>
                        <tr className="timesheets-project">
                          <th scope="rowgroup" colSpan={days.length + 2}>
                            {p.name} <span className="muted small">— temps en {p.unit}</span>
                          </th>
                        </tr>
                        {g.shown.map((r) => renderRow(p, r, nextRow++, locks, lockId, reasonId))}
                        {g.shown.length === 0 && (
                          <tr>
                            <td colSpan={days.length + 2} className="muted small">
                              Aucun élément dont vous avez la charge, aucun temps cette semaine : dépliez « Autres éléments » pour en saisir.
                            </td>
                          </tr>
                        )}
                        {group('autres', 'Autres éléments', g.others, othersOpen)}
                        {group('fermes', 'Terminés et annulés', g.closed, closedOpen)}
                        {notes.length > 0 && (
                          <tr>
                            <td colSpan={days.length + 2} className="timesheets-week-all-notes">
                              {notes.map((n) => (
                                <p key={`${n.kind}:${n.text}`} id={n.id} className="small" role="note" data-timesheets={`tous-${n.kind}`}>
                                  {n.text}
                                </p>
                              ))}
                            </td>
                          </tr>
                        )}
                        <tr className="timesheets-project-total">
                          <th scope="row">Total — {p.name}</th>
                          {days.map((d) => (
                            <td key={d} className="timesheets-num">
                              {formatAmount(unitTotals([p], drafts, d)[0]!.total)}
                            </td>
                          ))}
                          <td className="timesheets-num" data-timesheets="tous-total-projet" data-project={p.projectId}>
                            {unitTotalsText(unitTotals([p], drafts))}
                          </td>
                        </tr>
                      </tbody>
                    );
                  })}
                  <tfoot>
                    <tr>
                      <th scope="row">Total du jour, par unité</th>
                      {days.map((d) => (
                        <td key={d} className="timesheets-num" data-timesheets="tous-total-jour" data-day={d}>
                          {unitTotalsText(unitTotals(projects, drafts, d))}
                        </td>
                      ))}
                      <td className="timesheets-num">{unitTotalsText(unitTotals(projects, drafts))}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <HeldCells groups={held} table={table} disabled={busy} onDraft={onDraft} />
              {invalid && (
                <p className="field-error" role="alert">
                  Une case contient autre chose qu’un nombre positif ou nul (exemple : 0,5) : corrigez-la avant d’enregistrer.
                </p>
              )}
              {removedNotes.length > 0 && (
                <p className="timesheets-note" role="note" data-timesheets="tous-note-retiree">
                  Retirer ce temps retire aussi sa note : {removedNotes.map((n) => `${n.project}, ${n.ref} ${n.title}, ${dayLongName(n.day)}`).join(' ; ')}.
                </p>
              )}
              {doubts && (
                <p className="timesheets-note" role="status" data-timesheets="tous-a-verifier">
                  {doubts}
                </p>
              )}
              {editable && (
                <div className="timesheets-actions">
                  <Button data-shortcut="save" type="submit" variant="primary" disabled={busy || pending === 0 || blocked}>
                    Enregistrer la semaine
                  </Button>
                  <Button onClick={onCancel} disabled={busy || drafts.size === 0}>
                    Annuler les modifications
                  </Button>
                  <span className="muted small" aria-live="polite">
                    {pending > 0 ? `${pending} case${pending > 1 ? 's' : ''} à enregistrer, projet par projet. Une case vide ou à 0 retire le temps.` : 'Aucune modification à enregistrer.'}
                  </span>
                </div>
              )}
              {editable && (
                <p className="muted small" data-timesheets="tous-brouillon">
                  {WAIT_NOTE} Les notes se saisissent dans la rubrique « Temps » de chaque projet ; les temps ne se visent pas ici.
                </p>
              )}
            </form>
          )}
          {report && report.length > 0 && (
            <div className="timesheets-note" role="status" data-timesheets="tous-compte-rendu">
              {report.some((r) => r.ok) && (
                <p>
                  Enregistré :{' '}
                  {report
                    .flatMap((r) => (r.ok ? [`${r.name} (${r.cells} case${r.cells > 1 ? 's' : ''})`] : []))
                    .join(', ')}
                  .
                </p>
              )}
              {report.flatMap((r) => (r.ok ? [] : [r])).map((r) => (
                <p key={r.projectId}>
                  Non enregistré : {r.name} — {r.message}
                </p>
              ))}
              {report.some((r) => !r.ok) && <p>Chaque projet s’enregistre séparément. Pour un projet non enregistré, sa saisie est gardée à l’écran tant qu’il y reste affiché ; rien n’est gardé ailleurs.</p>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
