/** Textes et aides pures de l'onglet « Analyses » (BAO-22). */
import type { OpportunityData } from '../../../core/analyses/opportunity';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { ANALYSIS_KIND_LABELS, DELIVERED_KINDS, MATRIX_SCORE_BOUNDS, SWOT_BOXES, type AnalysisKind, type DecisionMatrixData, type IshikawaData, type ParetoData, type SwotData } from '../../../core/analyses/model';

export const ANALYSES_INTRO =
  'Les analyses rangent des réflexions du projet (SWOT, Pareto, Ishikawa, matrice de décision, dossier d’opportunité…). Ce sont des instantanés : rien n’y est recalculé seul, rien n’y est décidé.';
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

/* ------------------------------------------------------------------ Étape 1b : matrice de décision ---------- */

/** Phrase montrée à côté du score (fiche BAO-22, résultat attendu de l'étape 1). */
export const MATRIX_AID_NOTE = 'Ce score aide à comparer ; il ne décide pas.';
export const MATRIX_NOT_A_DECISION =
  'La matrice ne retient aucune option et n’écrit rien dans le registre des décisions : la décision reste à prendre par les personnes, par le chemin habituel du projet.';
export const MATRIX_RULE_NOTE = `Score de chaque option, en pour cent du score maximal : valeur d’une note = (note − ${MATRIX_SCORE_BOUNDS.min}) / ${MATRIX_SCORE_BOUNDS.max - MATRIX_SCORE_BOUNDS.min}, et 1 − cette valeur pour un critère « plus haut = moins bien » ; puis la somme des poids × valeurs, divisée par la somme des poids. C’est la règle du score des priorités du portefeuille.`;
export const MATRIX_MISSING_NOTE = 'Une note manque : l’option est « incomplète », sans score ni rang (jamais comptée comme 0). Deux scores égaux partagent le rang, « à égalité », dans l’ordre de saisie.';
export const MATRIX_EMPTY = 'Aucun critère ni option : ajoutez des critères et des options pour comparer.';

/** Identifiant suivant d'une matrice (`c1`, `c2`… pour les critères ; `o1`… pour les options) : un de plus que le plus grand déjà pris. */
export function nextMatrixId(prefix: 'c' | 'o', taken: readonly string[]): string {
  let max = 0;
  for (const id of taken) {
    const m = new RegExp(`^${prefix}(\\d+)$`).exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}${max + 1}`;
}

/** Score à l'écran : pour cent au dixième (mise en forme seulement ; le score vient de l'aide de BAO-17). */
export function scoreText(score: number | null): string {
  return score === null ? '—' : percentText(Math.round(score * 10) / 10);
}

/**
 * Matrice prête à l'envoi : libellés rognés ; critère ou option sans nom **et** sans note retirés (une ligne nommée vide avec des
 * notes reste, et le noyau la refuse avec sa phrase) ; notes rattachées à un critère absent retirées.
 */
export function cleanMatrix(data: DecisionMatrixData): DecisionMatrixData {
  const noted = (criterionId: string) => data.options.some((o) => o.scores[criterionId] !== undefined);
  const criteria = data.criteria.map((c) => ({ ...c, label: c.label.trim() })).filter((c) => c.label !== '' || noted(c.id));
  const known = new Set(criteria.map((c) => c.id));
  const options = data.options
    .map((o) => ({ id: o.id, label: o.label.trim(), scores: Object.fromEntries(Object.entries(o.scores).filter(([k]) => known.has(k))) }))
    .filter((o) => o.label !== '' || Object.keys(o.scores).length > 0);
  return { criteria, options };
}

/* ------------------------------------------------------------------ Étape 3 : dossier d'opportunité ---------- */

export const OPPORTUNITY_TYPED_NOTE =
  'Les montants sont tapés ici (investissement, gains et coûts de chaque année, devise) : rien n’est repris du budget, et rien n’est converti d’une devise à l’autre.';
export const OPPORTUNITY_NOT_A_NEED = 'Le dossier ne décrit pas le besoin détaillé : celui-ci reste dans la Note de cadrage.';
export const OPPORTUNITY_RATE_NOTE = 'Taux d’actualisation facultatif, de 0 à 100 % : laissé vide, aucune valeur actuelle nette n’est calculée.';
export const OPPORTUNITY_NO_MATRIX = 'Aucune matrice citée';
export const OPPORTUNITY_EXPORT_DIRTY = 'Enregistrez d’abord vos modifications : le PDF reprend la version enregistrée.';
export const OPPORTUNITY_EXPORT_TITLE = 'Exporter le dossier d’opportunité en PDF';
export const OPPORTUNITY_EXPORT_EXISTS = 'Un fichier porte déjà ce nom : choisissez-en un autre, ou confirmez le remplacement dans la fenêtre d’enregistrement.';
export const opportunityExportDone = (path: string) => `PDF enregistré : ${path}`;

/** Montant saisi : vide → 0 ; virgule acceptée ; illisible → `null` (la saisie précédente est gardée). */
export function parseAmountInput(raw: string): number | null {
  const t = raw.trim().replace(/\s/g, '').replace(',', '.');
  if (t === '') return 0;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Taux saisi : vide → `null` (aucun taux) ; virgule acceptée ; illisible → `undefined` (la saisie précédente est gardée). */
export function parseRateInput(raw: string): number | null | undefined {
  const t = raw.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

/** Dossier prêt à l'envoi : textes et devise rognés (le noyau rogne aussi). */
export function cleanOpportunity(data: OpportunityData): OpportunityData {
  return { ...data, context: data.context.trim(), options: data.options.trim(), risks: data.risks.trim(), recommendation: data.recommendation.trim(), currency: data.currency.trim() };
}
