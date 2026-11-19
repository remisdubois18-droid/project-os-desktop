/** Textes et aides pures de l'onglet « Analyses » (BAO-22). */
import { ANALYSIS_KIND_LABELS, DELIVERED_KINDS, SWOT_BOXES, type AnalysisKind, type SwotData } from '../../../core/analyses/model';

export const ANALYSES_INTRO =
  'Les analyses rangent des réflexions du projet (SWOT, Pareto, Ishikawa…). Ce sont des instantanés : rien n’y est recalculé seul, rien n’y est décidé.';
export const ANALYSES_NO_READ = 'Vous ne pouvez pas lire les analyses de ce projet.';
export const ANALYSES_READ_ONLY = 'Vous pouvez lire les analyses de ce projet ; les modifier demande le droit de modifier le projet, et un projet modifiable.';
export const ANALYSES_EMPTY = 'Aucune analyse dans ce projet.';
export const BLANK_LINES_NOTE = 'Les lignes vides ne sont pas gardées à l’enregistrement.';

/** Sortes offertes à la création : les sortes livrées seulement. */
export function creatableKinds(): { kind: AnalysisKind; label: string }[] {
  return DELIVERED_KINDS.map((kind) => ({ kind, label: ANALYSIS_KIND_LABELS[kind] }));
}

/** Titre proposé à la création. */
export function defaultTitle(kind: AnalysisKind): string {
  return `${ANALYSIS_KIND_LABELS[kind]} du projet`;
}

/** SWOT prête à l'envoi : textes rognés, lignes vides retirées (le noyau refuserait une ligne vide). */
export function cleanSwot(data: SwotData): SwotData {
  const out = {} as SwotData;
  for (const box of SWOT_BOXES) out[box] = data[box].map((l) => l.trim()).filter((l) => l !== '');
  return out;
}
