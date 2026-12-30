/**
 * Étapes de déroulé à venir, tous projets réunis (D-819 ; UC-15, UC-16) : « Mon travail » et le centre de rappels. Fonction pure.
 *
 * Un déroulé lancé montre toutes ses étapes ouvertes jusqu'à `until`, à l'heure attendue : une étape en retard reste due. Un déroulé pas
 * encore lancé ne montre que celles prévues entre `from` et `until` : hier, il n'a pas eu lieu, il ne réclame rien.
 * Lié à un élément annulé ou à la corbeille, il ne réclame rien non plus (D-862).
 */
import { plural } from '../domain/text';
import { runsheetTiming } from './forecast';
import type { Runsheet, RunsheetStepKind } from './model';

export interface UpcomingStep {
  projectId: string;
  projectName: string;
  projectCode: string | null;
  sheetId: string;
  sheetTitle: string;
  stepId: string;
  title: string;
  kind: RunsheetStepKind;
  assignee: string | null;
  /** Heure réelle du début si l'étape est en cours, sinon heure attendue. */
  at: string;
  /** Heure prévue : elle ne glisse pas avec un retard. */
  planned: string;
  /** Fin attendue. */
  until: string;
  running: boolean;
  /** Le déroulé est lancé. */
  live: boolean;
}

export interface UpcomingSource {
  project: { id: string; name: string; code: string | null };
  sheet: Runsheet;
}

const isShown = (at: number): boolean => Number.isFinite(new Date(at).getTime());

export function upcomingSteps(sources: readonly UpcomingSource[], now: number, from: number, until: number): UpcomingStep[] {
  const out: UpcomingStep[] = [];
  for (const { project, sheet } of sources) {
    if (sheet.endedAt !== null) continue;
    const live = sheet.startedAt !== null;
    if (!live && sheet.itemStopped !== null) continue;
    const { main, back } = runsheetTiming(sheet, now);
    for (const { step, state, start, end, plannedStart } of [...main, ...back]) {
      // Une heure illisible ne coupe pas les étapes des autres projets : ce déroulé se corrige sur sa page.
      if (start !== null && !(isShown(start) && isShown(plannedStart ?? start) && isShown(end ?? start))) continue;
      if ((state !== 'todo' && state !== 'running') || start === null || start >= until || (!live && start < from)) continue;
      out.push({
        projectId: project.id, projectName: project.name, projectCode: project.code, sheetId: sheet.id, sheetTitle: sheet.title,
        stepId: step.id, title: step.title, kind: step.kind, assignee: step.assignee, at: new Date(start).toISOString(), planned: new Date(plannedStart ?? start).toISOString(), until: new Date(end ?? start).toISOString(), running: state === 'running', live,
      });
    }
  }
  return out.sort((a, b) => a.at.localeCompare(b.at) || a.sheetId.localeCompare(b.sheetId) || a.stepId.localeCompare(b.stepId));
}

/* ------------------------------------------------------------------ Prévenir (D-832) */

/** Une étape s'annonce dix minutes avant son heure attendue, et encore dix minutes après : au-delà, elle ne se signale plus d'elle-même. */
export const STEP_NOTICE_MIN = 10;
const NOTICE_MS = STEP_NOTICE_MIN * 60_000;

/** Prévue depuis plus longtemps, une étape est celle d'un déroulé que personne n'a terminé : elle reste dans les listes, sans s'annoncer. */
const FORGOTTEN_MS = 12 * 3_600_000;

/** À annoncer une seule fois ; une étape décalée s'annonce de nouveau à sa nouvelle heure. */
export const stepNoticeKey = (s: Pick<UpcomingStep, 'stepId' | 'planned'>): string => `${s.stepId}@${s.planned}`;

/** Étapes à annoncer maintenant. Une étape déjà commencée n'a plus besoin de l'être. */
export const stepsToTell = (steps: readonly UpcomingStep[], now: number): UpcomingStep[] =>
  steps.filter((s) => !s.running && Math.abs(Date.parse(s.at) - now) <= NOTICE_MS && now - Date.parse(s.planned) <= FORGOTTEN_MS);

/** Prochaine heure où une étape s'annoncera ; `null` si aucune. */
export function nextStepNotice(steps: readonly UpcomingStep[], now: number): string | null {
  const next = Math.min(...steps.filter((s) => !s.running).map((s) => Date.parse(s.at) - NOTICE_MS).filter((t) => t > now));
  return Number.isFinite(next) ? new Date(next).toISOString() : null;
}

/** Notification du poste : un nombre, jamais un titre. */
export const stepsSoonText = (n: number): string => `${plural(n, 'étape de déroulé', 'étapes de déroulé')} à faire bientôt`;
