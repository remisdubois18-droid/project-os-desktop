/** Lignes des tables `runsheets` et `runsheet_steps` (D-789), lues par le module et par l'archive d'un projet. */
import { compareSteps, type Runsheet, type RunsheetDecision, type RunsheetStep, type RunsheetStepKind, type RunsheetTrack } from './model';

export interface SheetRow {
  id: string;
  project_id: string;
  item_id: string | null;
  title: string;
  notes: string;
  start_at: string;
  started_at: string | null;
  /** Retour décidé hors d'un point de décision ; sinon il se lit de l'étape (`backAtOf`). */
  back_at: string | null;
  ended_at: string | null;
  rev: number;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  /** Lus de l'élément cité ; absents d'une archive. */
  item_ref?: string | null;
  item_title?: string | null;
  item_type?: string | null;
  item_state?: string | null;
}
export interface StepRow {
  id: string;
  runsheet_id: string;
  track: RunsheetTrack;
  kind: RunsheetStepKind;
  title: string;
  details: string;
  assignee: string | null;
  offset_min: number;
  duration_min: number;
  started_at: string | null;
  ended_at: string | null;
  skipped: number;
  decision: RunsheetDecision | null;
  decided_by: string | null;
  note: string;
  rev: number;
  created_at: string;
}

export const toStep = (r: StepRow): RunsheetStep => ({
  id: r.id,
  track: r.track,
  kind: r.kind,
  title: r.title,
  details: r.details,
  assignee: r.assignee,
  offsetMin: Number(r.offset_min),
  durationMin: Number(r.duration_min),
  startedAt: r.started_at,
  endedAt: r.ended_at,
  skipped: Number(r.skipped) === 1,
  decision: r.decision,
  decidedBy: r.decided_by,
  note: r.note,
  createdAt: r.created_at,
  rev: Number(r.rev),
});

/**
 * Heure du retour en arrière : celle du point qui l'a décidé, ou celle du geste fait hors d'un point. Elle n'est écrite qu'à un seul endroit : deux
 * ordinateurs d'une équipe qui décident en même temps finissent avec une seule décision, pas avec deux moitiés.
 */
const backAtOf = (r: SheetRow, steps: readonly RunsheetStep[]): string | null =>
  steps.reduce<string | null>((at, s) => (s.decision === 'back' && s.endedAt !== null && (at === null || s.endedAt < at) ? s.endedAt : at), r.back_at);

/** `cancelled` : l'élément lu avec la ligne est dans un état « annulé » de sa méthode. */
export const toSheet = (r: SheetRow, steps: readonly RunsheetStep[], cancelled = false): Runsheet => ({
  id: r.id,
  projectId: r.project_id,
  itemId: r.item_id,
  itemLabel: !r.item_ref ? null : `${r.item_ref} — ${r.item_title}`,
  itemStopped: r.item_id === null || r.item_ref === undefined ? null : r.item_ref === null ? 'deleted' : cancelled ? 'cancelled' : null,
  title: r.title,
  notes: r.notes,
  startAt: r.start_at,
  startedAt: r.started_at,
  backAt: backAtOf(r, steps),
  endedAt: r.ended_at,
  steps: [...steps].sort(compareSteps),
  createdAt: r.created_at,
  createdBy: r.created_by,
  updatedAt: r.updated_at,
  updatedBy: r.updated_by,
  rev: Number(r.rev),
});
