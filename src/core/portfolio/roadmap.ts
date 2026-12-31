/**
 * Feuille de route du portefeuille (BAO-17, D-259 ; UC-21) — calcul pur, lecture seule. Une ligne par projet vu :
 * - période : plus petit début et plus grande fin des périodes montrées au Gantt (`projectSpans`, D-1466 : un élément
 *   découpé a les dates de ses sous-éléments) ; aucun élément daté : `span` nul (« Aucune date »), jamais une barre inventée ; aucune date n'est réécrite ;
 * - jalons datés : éléments de trait `milestone` avec une date (rôles `date`, `due`, `start`, même ordre que le
 *   prochain jalon du tableau du portefeuille) ; un jalon sans date n'est jamais placé ;
 * - étapes, fins prévues et jalons de sortie : seulement pour un projet dont la vue des étapes est donnée ; sinon
 *   « Étapes non lues » (marque `card` retirée, D-428 lot 3) ;
 * - conflits de dépendance : nombre fourni par l'appelant (`portfolio.overview`), jamais recompté ici.
 * Un élément supprimé ou annulé est ignoré.
 */
import type { Indicator, PortfolioRoadmapMilestone, PortfolioRoadmapPhase, PortfolioRoadmapRow } from '../contracts/api/portfolio';
import type { Item, Project } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { findType, roleDate, stateCategory } from '../domain/method-model';
import { phaseMilestoneLabel } from '../domain/phases';
import { projectSpans } from '../domain/wbs-rollup';
import type { PortfolioPhasesView } from './indicators';

/** Raison affichée quand la vue des étapes n'est pas donnée. */
export const ROADMAP_PHASES_NOT_READ = 'Étapes non lues';
const NO_PHASES = 'Sans objet : la méthode n’a pas d’étapes.';

export interface RoadmapProjectInput {
  project: Pick<Project, 'id' | 'code' | 'name' | 'status'>;
  def: MethodDefinition;
  items: readonly Item[];
  /** Vue des étapes (méthode à étapes) ; null sinon. */
  phases: PortfolioPhasesView | null;
  dependencyConflicts: number;
}

export const ROADMAP_RULES: readonly string[] = [
  'Période d’un projet : du plus petit début à la plus grande fin de ses éléments datés (même règle que le planning : un élément découpé a les dates de ses sous-éléments). Un projet sans élément daté n’a pas de barre : « Aucune date ».',
  'Jalons : éléments de type jalon qui ont une date. Un jalon sans date n’est pas placé.',
  'Un élément ou un jalon annulé ne compte plus : ni dans la période, ni parmi les jalons.',
  'Étapes et fins prévues : celles de chaque projet ; « Étapes non lues » si elles n’ont pas pu être lues. Une fin prévue dépassée de l’étape en cours d’un projet actif est signalée.',
  'Conflits : nombre de dépendances en conflit d’un projet actif, comme dans la rubrique « Dépendances ».',
  'La feuille de route ne change rien aux projets : elle se lit seulement.',
];

const byDateThenRef = (a: PortfolioRoadmapMilestone, b: PortfolioRoadmapMilestone): number => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.ref.localeCompare(b.ref, 'fr', { numeric: true }));

function phasesOf(input: RoadmapProjectInput, today: string): Indicator<PortfolioRoadmapPhase[]> {
  if (input.def.phases.length === 0) return { applicable: false, reason: NO_PHASES };
  if (!input.phases) return { applicable: false, reason: ROADMAP_PHASES_NOT_READ };
  const view = input.phases;
  const currentIndex = view.phases.findIndex((p) => p.key === view.current);
  return {
    applicable: true,
    value: view.phases.map((p, i) => {
      // Étape en cours nommée mais introuvable parmi les étapes de la méthode : état neutre (on ne sait pas), jamais « toutes
      // passées » ; aucune étape en cours (`null`) : le projet est arrivé au bout, toutes sont passées.
      const state: PortfolioRoadmapPhase['state'] =
        currentIndex < 0 ? (view.current === null ? 'passed' : 'unknown') : i < currentIndex ? 'passed' : i === currentIndex ? 'current' : 'upcoming';
      const defPhase = input.def.phases.find((d) => d.key === p.key);
      const milestoneLabel = phaseMilestoneLabel(p.label, defPhase?.exit?.label);
      // Même règle que le jalon de phase du tableau de bord (`PortfolioMilestone.late`) : étape en cours, projet actif.
      const late = state === 'current' && p.plannedEnd !== null && p.plannedEnd < today && input.project.status === 'active';
      return { key: p.key, label: p.label, plannedEnd: p.plannedEnd, state, milestoneLabel, late };
    }),
  };
}

export function computeRoadmapRow(input: RoadmapProjectInput, today: string): PortfolioRoadmapRow {
  let start: string | null = null;
  let end: string | null = null;
  let datedItems = 0;
  const milestones: PortfolioRoadmapMilestone[] = [];
  const spans = projectSpans(input.def, input.items);
  for (const it of input.items) {
    // Annulé : ni jalon, ni date du projet, comme au tableau de bord.
    if (it.deletedAt || stateCategory(input.def, it.typeKey, it.state) === 'cancelled') continue;
    const span = spans.of(it);
    if (span) {
      datedItems += 1;
      if (start === null || span.start < start) start = span.start;
      if (end === null || span.end > end) end = span.end;
    }
    const type = findType(input.def, it.typeKey);
    if (type?.traits.includes('milestone')) {
      const date = roleDate(type, it.fields, 'date', 'due', 'start');
      if (date !== null) milestones.push({ itemId: it.id, ref: it.ref, title: it.title, date });
    }
  }
  return {
    projectId: input.project.id,
    code: input.project.code,
    name: input.project.name,
    status: input.project.status,
    span: start !== null && end !== null ? { start, end } : null,
    datedItems,
    phases: phasesOf(input, today),
    milestones: milestones.sort(byDateThenRef),
    dependencyConflicts: input.dependencyConflicts,
  };
}

/** Échelle commune : plus petite et plus grande des dates dessinées (périodes, fins prévues, jalons), aujourd'hui compris. */
export function roadmapRange(rows: readonly PortfolioRoadmapRow[], today: string): { start: string; end: string } {
  let start = today;
  let end = today;
  const take = (d: string | null) => {
    if (d === null) return;
    if (d < start) start = d;
    if (d > end) end = d;
  };
  for (const r of rows) {
    if (r.span) {
      take(r.span.start);
      take(r.span.end);
    }
    for (const m of r.milestones) take(m.date);
    if (r.phases.applicable) for (const p of r.phases.value) take(p.plannedEnd);
  }
  return { start, end };
}
