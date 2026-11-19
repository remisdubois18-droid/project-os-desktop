/** Textes et aides pures de l'onglet « Analyses » (BAO-22). */
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { ANALYSIS_KIND_LABELS, DELIVERED_KINDS, SWOT_BOXES, type AnalysisKind, type IshikawaData, type ParetoData, type SwotData } from '../../../core/analyses/model';

export const ANALYSES_INTRO =
  'Les analyses rangent des réflexions du projet (SWOT, Pareto, Ishikawa…). Ce sont des instantanés : rien n’y est recalculé seul, rien n’y est décidé.';
export const ANALYSES_NO_READ = 'Vous ne pouvez pas lire les analyses de ce projet.';
export const ANALYSES_READ_ONLY = 'Vous pouvez lire les analyses de ce projet ; les modifier demande le droit de modifier le projet, et un projet modifiable.';
export const ANALYSES_EMPTY = 'Aucune analyse dans ce projet.';
export const BLANK_LINES_NOTE = 'Les lignes vides ne sont pas gardées à l’enregistrement.';

/** Jour d'une heure ISO dans le fuseau du poste (jamais le jour UTC pris par découpe du texte) ; illisible : vide. */
export function localDayText(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : formatDateFr(toIsoDate(d));
}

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

/* ------------------------------------------------------------------ Étape 2 : Pareto et Ishikawa ---------- */

export const PARETO_SCOPE_NOTE =
  'Le comptage prend tous les éléments du type choisi dans le projet, sans le filtre des vues ; un parent et ses sous-tâches comptent chacun. Les éléments archivés et ceux de la corbeille sont écartés. Le résultat est un instantané : il ne se met pas à jour seul.';
export const PARETO_NO_ARCHIVE_READ = 'Le comptage a besoin de lire les cartes archivées du projet, pour les écarter ; votre compte ne le peut pas.';
export const PARETO_PARTIAL_NOTE = 'Comptage partiel : fait par un compte qui ne lisait qu’une partie des éléments du projet ; d’autres éléments peuvent manquer.';
export const PARETO_MARKER_NOTE = 'Repère des 80 % : les premières catégories qui, ensemble, atteignent 80 % du total. C’est un repère d’usage, pas une règle.';

/** Pareto prête à l'envoi : libellés rognés, lignes sans libellé et à zéro retirées. */
export function cleanPareto(data: ParetoData): ParetoData {
  return { source: data.source, categories: data.categories.map((c) => ({ label: c.label.trim(), count: c.count })).filter((c) => c.label !== '' || c.count !== 0) };
}

/** Ishikawa prête à l'envoi : textes rognés, causes vides retirées, familles sans nom ni cause retirées. */
export function cleanIshikawa(data: IshikawaData): IshikawaData {
  return {
    effect: data.effect.trim(),
    families: data.families
      .map((f) => ({ label: f.label.trim(), causes: f.causes.map((c) => c.trim()).filter((c) => c !== '') }))
      .filter((f) => f.label !== '' || f.causes.length > 0),
  };
}

/** Pour cent au dixième, virgule décimale, sans dépendre de la langue du poste. */
export function percentText(value: number | null): string {
  return value === null ? '—' : `${String(value).replace('.', ',')} %`;
}
