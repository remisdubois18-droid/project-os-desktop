/**
 * Étapes de déroulé à venir, tous projets réunis (D-819 ; UC-15, UC-16) : « Mon travail » et le centre de rappels. Fonction pure.
 *
 * Un déroulé lancé montre toutes ses étapes ouvertes jusqu'à `until`, à l'heure attendue : une étape en retard reste due. Un déroulé pas
 * encore lancé ne montre que celles prévues entre `from` et `until` : hier, il n'a pas eu lieu, il ne réclame rien.
 */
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
  running: boolean;
  /** Le déroulé est lancé. */
  live: boolean;
}

export interface UpcomingSource {
  project: { id: string; name: string; code: string | null };
  sheet: Runsheet;
}

export function upcomingSteps(sources: readonly UpcomingSource[], now: number, from: number, until: number): UpcomingStep[] {
  const out: UpcomingStep[] = [];
  for (const { project, sheet } of sources) {
    if (sheet.endedAt !== null) continue;
    const live = sheet.startedAt !== null;
    const { main, back } = runsheetTiming(sheet, now);
    for (const { step, state, start } of [...main, ...back]) {
      if ((state !== 'todo' && state !== 'running') || start === null || start >= until || (!live && start < from)) continue;
      out.push({
        projectId: project.id, projectName: project.name, projectCode: project.code, sheetId: sheet.id, sheetTitle: sheet.title,
        stepId: step.id, title: step.title, kind: step.kind, assignee: step.assignee, at: new Date(start).toISOString(), running: state === 'running', live,
      });
    }
  }
  return out.sort((a, b) => a.at.localeCompare(b.at) || a.sheetId.localeCompare(b.sheetId) || a.stepId.localeCompare(b.stepId));
}
