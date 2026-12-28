/** Un déroulé en tableaux (D-790) : export PDF ou Excel, archive d'un projet lisible sans Project OS. Heures du poste. Fonctions pures. */
import { formatDateFr } from '../domain/dates';
import { clockIn } from '../meetings/order';
import { delayText, durationText, runsheetTiming, STEP_STATE_LABELS, type StepTiming } from './forecast';
import { RUNSHEET_DECISION_LABELS, RUNSHEET_KIND_LABELS, RUNSHEET_STATE_LABELS, RUNSHEET_TRACK_LABELS, runsheetState, type Runsheet, type RunsheetTrack } from './model';

/** « 28/12/2026 22:30 », à l'heure du poste. */
export function momentText(at: number | string): string {
  const { date, time } = clockIn(new Date(at));
  return `${formatDateFr(date)} ${time}`;
}

export interface RunsheetTable {
  heading: string;
  columns: string[];
  rows: string[][];
}

const COLUMNS = ['Prévu', 'Durée', 'Étape', 'Responsable', 'Début réel', 'Fin réelle', 'État', 'Consignes et notes'];
const NONE = '—';

const line = (t: StepTiming): string[] => {
  const s = t.step;
  const state = s.decision ? RUNSHEET_DECISION_LABELS[s.decision] : STEP_STATE_LABELS[t.state];
  return [
    t.plannedStart === null ? `${durationText(s.offsetMin)} après la décision` : momentText(t.plannedStart),
    durationText(s.durationMin),
    s.kind === 'gate' ? `${RUNSHEET_KIND_LABELS.gate} : ${s.title}` : s.title,
    s.assignee ?? NONE,
    s.startedAt === null ? NONE : momentText(s.startedAt),
    s.endedAt === null || s.skipped ? NONE : momentText(s.endedAt),
    s.decision && s.decidedBy ? `${state} (${s.decidedBy})` : state,
    [s.details, s.note].filter((x) => x !== '').join('\n') || NONE,
  ];
};

/** « En cours ; début prévu le 28/12/2026 22:30, élément MEP-3 — … ; fin attendue 23:10, 10 min de retard ». */
export function runsheetFacts(r: Runsheet, now: number): string[] {
  const t = runsheetTiming(r, now);
  const state = runsheetState(r);
  return [
    RUNSHEET_STATE_LABELS[state],
    `début prévu le ${momentText(r.startAt)}`,
    ...(r.startedAt === null ? [] : [`lancé le ${momentText(r.startedAt)}`]),
    ...(r.backAt === null ? [] : [`retour en arrière décidé le ${momentText(r.backAt)}`]),
    ...(r.endedAt === null ? [] : [`terminé le ${momentText(r.endedAt)}`]),
    ...(t.expectedEnd === null ? [] : [state === 'preparation' ? `fin prévue le ${momentText(t.expectedEnd)}` : delayText(t.delayMin)]),
    ...(r.itemLabel === null ? [] : [r.itemLabel]),
  ];
}

export function runsheetTables(r: Runsheet, now: number, named = false): RunsheetTable[] {
  const t = runsheetTiming(r, now);
  const table = (track: RunsheetTrack, rows: StepTiming[]) => (rows.length === 0 ? [] : [{ heading: named ? `${r.title} : ${RUNSHEET_TRACK_LABELS[track].toLowerCase()} (${runsheetFacts(r, now).join(' ; ')})` : RUNSHEET_TRACK_LABELS[track], columns: COLUMNS, rows: rows.map(line) }]);
  return [...table('main', t.main), ...table('back', t.back)];
}
