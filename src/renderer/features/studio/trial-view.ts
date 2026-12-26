/**
 * Composition pure de l'écran « Essayer ma méthode » (E1-METHODE-GUIDEE) : textes, colonnes et cartes à montrer, compteurs en phrases.
 * Aucun appel d'API, aucun stockage : ce fichier ne lit que le projet d'essai en mémoire (`core/studio/trial.ts`).
 */
import type { FieldDef, MethodDefinition } from '../../../core/contracts/method';
import { displayValue, itemNames } from '../../../core/domain/fields';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import { plural } from '../../../core/domain/text';
import {
  compareScenarios,
  evaluateScenario,
  scenarioIndicators,
  scenarioQuestions,
  trialBoards,
  trialColumns,
  trialOptions,
  trialSummary,
  type ScenarioDecider,
  type ScenarioDiffLine,
  type ScenarioIndicatorKey,
  type ScenarioIndicators,
  type ScenarioItem,
  type ScenarioOutcome,
  type ScenarioPresence,
  type TrialBoard,
  type TrialCard,
  type TrialOption,
  type TrialProject,
  type TrialScenario,
} from '../../../core/studio/trial';
import { tied } from '../../../core/domain/spacing';

export const TRIAL_INTRO = 'Ceci est un projet d’essai : il n’existe qu’à l’écran. Rien n’est enregistré et aucun projet n’est créé.';
export const TRIAL_RULES_NOTE =
  'L’essai joue les mêmes règles que le logiciel pour les passages, les champs, les contrôles du type et les colonnes libres ; pour le reste, voyez « Ce que cet essai ne montre pas ».';
export const TRIAL_BOARD_NOTE =
  'Le tableau de l’essai n’est pas le vrai tableau : pas de glisser, pas d’ordre manuel. Il range les cartes par statut pour montrer les passages. Dans un vrai projet, déplacer une carte change son statut ; le projet peut aussi choisir des colonnes libres.';
export const TRIAL_SIMULATION_LINK = 'Pour les alertes de la méthode, voyez « Simulation », dans les réglages avancés.';
/** Dans l'onglet « Simulation » : renvoi vers l'essai. */
export const SIMULATION_TRIAL_LINK = 'Pour essayer la méthode avec plusieurs cartes et un tableau, utilisez « Essayer ma méthode ».';
export const LINKED_NOT_TRIED = 'Cette condition sur les éléments liés n’est pas essayée ici : elle ne s’évalue qu’avec de vrais éléments.';

/** « Ce que cet essai ne montre pas » : chaque limite, dite sans détour. */
export const NOT_SHOWN: readonly string[] = [
  'Les étapes et les jalons.',
  'Les modules (risques, budget, réunions, documents).',
  'Les liens entre éléments et les conditions sur les éléments liés.',
  'Les rappels.',
  'Les actions automatiques à la clôture d’un élément (par exemple un brouillon de compte rendu).',
  'Les vues Planning et Calendrier.',
  'Un tableau simplifié : l’essai range les cartes par statut pour montrer les passages, sans colonnes à retirer ni à déplacer, ni étiquettes ni limites.',
  'Un défaut qui n’apparaît que dans un vrai projet peut donc vous échapper.',
];

export interface TrialCardView {
  id: string;
  ref: string;
  title: string;
  typeLabel: string;
  stateLabel: string | null;
  /** Champs renseignés, en phrases courtes (« Responsable : Alex »). */
  fieldLines: string[];
  /** Passages proposés ; vide pour un type sans étapes. */
  options: TrialOption[];
  typeHasSteps: boolean;
}

export function cardView(p: TrialProject, card: TrialCard): TrialCardView {
  const type = findType(p.def, card.typeKey);
  const workflow = findWorkflow(p.def, card.typeKey);
  const names = itemNames(p.cards);
  const fieldLines = (type?.fields ?? [])
    .map((f: FieldDef) => ({ f, v: card.fields[f.key] }))
    .filter(({ v }) => v !== undefined && v !== null && v !== '')
    .map(({ f, v }) => `${f.label} : ${displayValue(f, v, names)}`);
  return {
    id: card.id,
    ref: card.ref,
    title: card.title,
    typeLabel: type?.label ?? card.typeKey,
    stateLabel: card.state === null ? null : (findState(workflow, card.state)?.label ?? card.state),
    fieldLines,
    options: trialOptions(p, card.id),
    typeHasSteps: workflow !== undefined,
  };
}

export interface TrialBoardView {
  board: TrialBoard;
  columns: { id: string; label: string; provisional: boolean; cards: TrialCardView[] }[];
  /** Colonnes libres que l'on peut ajouter (tableau libre seulement). */
  canAddColumns: boolean;
}

export function trialBoardViews(p: TrialProject): TrialBoardView[] {
  return trialBoards(p.def).map((board) => ({
    board,
    canAddColumns: board.mode === 'free',
    columns: trialColumns(p, board).map((c) => ({
      id: c.id,
      label: c.label,
      provisional: c.provisional,
      cards: c.cardIds.map((id) => p.cards.find((card) => card.id === id)!).map((card) => cardView(p, card)),
    })),
  }));
}

/** Cartes qui ne sont dans aucun tableau (type sans étapes et sans vue Kanban). */
export function cardsOutsideBoards(p: TrialProject): TrialCardView[] {
  const shown = new Set(trialBoardViews(p).flatMap((b) => b.columns.flatMap((c) => c.cards.map((card) => card.id))));
  return p.cards.filter((c) => !shown.has(c.id)).map((c) => cardView(p, c));
}

/** Compteurs en phrases, chacun d'une source nommée (`computeCockpit`, colonnes) ; un tableau libre n'a que le nombre de cartes par colonne. */
export function summaryLines(p: TrialProject, today: string): string[] {
  const s = trialSummary(p, today);
  const lines: string[] = [];
  for (const g of s.progress) {
    lines.push(`${g.label} : ${plural(g.done, 'carte terminée', 'cartes terminées')}, ${plural(g.cancelled, 'carte abandonnée', 'cartes abandonnées')}, ${plural(g.open, 'carte ouverte', 'cartes ouvertes')}`);
  }
  if (s.overdue.length > 0) lines.push(plural(s.overdue.length, 'carte en retard', 'cartes en retard'));
  if (s.blocked.length > 0) lines.push(plural(s.blocked.length, 'carte bloquée', 'cartes bloquées'));
  for (const b of s.columns) for (const c of b.columns) lines.push(`${b.label} — ${c.label} : ${plural(c.count, 'carte', 'cartes')}`);
  return lines;
}

/* ----------------------------------------------------------------------------------------------- Scénarios (SM-23) */

export const SCENARIO_INTRO =
  'Choisissez des réponses à la fiche du projet : les étapes, les points de validation et le rôle qui en décide, les documents, les réunions, ce qui bloquerait le passage et les indicateurs calculables s’affichent aussitôt. Aucun projet n’est créé.';
export const SCENARIO_NO_STEPS = 'Cette méthode n’a pas d’étape à montrer ici. Essayez des cartes dans l’onglet « Cartes ».';
export const SCENARIO_MAX = 3;
/** « Ce que cet essai ne montre pas », côté scénarios : chaque limite, dite sans détour. */
export const SCENARIO_NOT_SHOWN: readonly string[] = [
  'Les décisions déjà prises, les dates et les éléments d’un vrai projet : un scénario part d’un projet vide, à sa première étape.',
  'Une obligation qui naît après coup, quand une réponse change en cours de projet.',
  'Les prérequis propres à une étape, qui lisent de vrais éléments.',
  'Les rappels.',
  'Les personnes nommées à chaque rôle : l’essai dit seulement quel rôle la méthode désigne pour décider.',
  'Les valeurs des indicateurs : un projet d’essai n’a aucune donnée ; seul ce qui pourra être calculé est montré.',
  'Un défaut qui n’apparaît que dans un vrai projet peut donc vous échapper.',
];

/** Le rôle qui décide d'un point, en mots (tranche l3-2, L3.5-b) ; jamais la clé du rôle. */
export function deciderWords(decider: ScenarioDecider | null): string {
  if (decider === null) return 'Rôle qui décide : non précisé par la méthode';
  return `Rôle qui décide : ${decider.label ?? 'un rôle qui n’existe plus dans la méthode'}`;
}

export const presenceWord = (p: ScenarioPresence, kind?: ScenarioDiffLine['kind']): string => (p === 'required' ? 'obligatoire' : `${p === 'optional' ? 'facultati' : 'absen'}${p === 'optional' ? (kind === 'meeting' ? 've' : 'f') : kind === 'meeting' ? 'te' : 't'}`);
const KIND_WORD: Record<ScenarioDiffLine['kind'], string> = { point: 'Point', document: 'Document', meeting: 'Réunion' };

/** Les écarts entre deux scénarios, en phrases : « obligatoire » est écrit, la couleur ne dit jamais seule. */
export function diffSentences(lines: readonly ScenarioDiffLine[], nameA: string, nameB: string): string[] {
  return lines.map((l) => {
    const head = `${KIND_WORD[l.kind]} « ${l.label} » : `;
    let body: string;
    if (l.a === 'required' && l.b !== 'required') body = `obligatoire seulement dans ${nameA} (${presenceWord(l.b, l.kind)} dans ${nameB}).`;
    else if (l.b === 'required' && l.a !== 'required') body = `obligatoire seulement dans ${nameB} (${presenceWord(l.a, l.kind)} dans ${nameA}).`;
    else body = `présent${l.kind === 'meeting' ? 'e' : ''} seulement dans ${l.a === 'absent' ? nameB : nameA}.`;
    const why = l.because.length === 0 ? '' : ` ${l.because.length > 1 ? 'Règles' : 'Règle'} de la méthode : ${l.because.map((r) => `« ${r} »`).join(', ')}.`;
    // Tranche l3-2 : un point présent d'un seul côté dit qui en décide ; un point sans rôle ne dit rien de plus (comportement d'avant).
    const who = l.kind === 'point' && l.decider ? ` ${deciderWords(l.decider)}.` : '';
    return tied(head + body + why + who);
  });
}

export interface ScenarioColumnView {
  scenario: TrialScenario;
  questions: FieldDef[];
  outcome: ScenarioOutcome;
}

/** Une colonne par scénario : les questions de la méthode et ce que ses réponses donnent. Calcul pur, rien n'est écrit. */
export function scenarioColumns(def: MethodDefinition, scenarios: readonly TrialScenario[]): ScenarioColumnView[] {
  const questions = scenarioQuestions(def);
  return scenarios.map((scenario) => ({ scenario, questions, outcome: evaluateScenario(def, scenario.answers, scenario.title) }));
}

export interface ScenarioDiffView {
  title: string;
  sentences: string[];
  /** Phrase quand rien ne change. */
  none: string | null;
}

/** Chaque scénario est comparé au premier. Moins de deux scénarios : aucune comparaison. */
export function scenarioDiffs(columns: readonly ScenarioColumnView[]): ScenarioDiffView[] {
  const first = columns[0];
  if (!first) return [];
  return columns.slice(1).map((col) => {
    const sentences = diffSentences(compareScenarios(first.outcome, col.outcome), first.scenario.label, col.scenario.label);
    const both = columns.length === 2 ? 'les deux scénarios' : `${first.scenario.label} et ${col.scenario.label}`;
    return { title: `Différences entre ${first.scenario.label} et ${col.scenario.label}`, sentences, none: sentences.length === 0 ? `Aucune différence entre ${both}.` : null };
  });
}

/** Où un document ou une réunion est contrôlé, en mots. */
export function whereWords(where: ScenarioItem['where'], kind?: 'meeting'): string {
  const checked = kind === 'meeting' ? 'contrôlée' : 'contrôlé';
  if (where.kind === 'reminder') return 'simple rappel dans cette étape';
  if (where.kind === 'uncontrolled') return where.label === null ? `non ${checked} : son point de validation ne s’applique pas ici` : `non ${checked} : le point « ${where.label} » ne s’applique pas ou n’est que pour information`;
  return where.label === null ? `${checked} à la sortie` : `${checked} à « ${where.label} »`;
}

/* ------------------------------------------------------------------ Indicateurs de ce projet (tranche l3-2, L3.5-c) */

export const SCENARIO_INDICATORS_TITLE = 'Indicateurs de ce projet';
export const SCENARIO_INDICATORS_NOTE =
  'Ils dépendent de la méthode, pas des réponses à la fiche : ils sont les mêmes pour chaque scénario. « Calculable » veut dire que le portefeuille et le tableau de bord sauront le calculer dès que le projet aura des données. « Non applicable » vaut pour le portefeuille : le projet est exclu des totaux de cet indicateur, jamais compté comme zéro. Sur le tableau de bord du projet, l’encart correspondant reste affiché, vide ou à 0 (par exemple « Aucun élément en retard ») : ce n’est pas une valeur mesurée.';

/** Libellés des indicateurs du portefeuille, comme l'écran du portefeuille les nomme. */
export const INDICATOR_LABELS: Record<ScenarioIndicatorKey, string> = {
  phase: 'Étape en cours',
  nextMilestone: 'Prochain jalon',
  progress: 'Avancement',
  overdue: 'En retard',
  blocked: 'Éléments bloqués',
  pendingDecisions: 'Décisions en attente',
  risks: 'Risques',
  budget: 'Budget',
};

const judged = (label: string, calculable: boolean, reason: string | null): string => (calculable ? `${label} : calculable` : `${label} : non applicable — ${reason ?? ''}`.trimEnd());
/**
 * Un encart du tableau de bord : le tableau de bord du projet (`CockpitView.tsx`) l'affiche toujours, vide ou à 0, même quand
 * l'indicateur du portefeuille est « non applicable » (relecture R2) ; la raison reste celle du portefeuille.
 */
const cardJudged = (label: string, calculable: boolean, reason: string | null): string =>
  calculable ? `${label} : calculable` : `${label} : l’encart restera vide ou à 0 ; au portefeuille, non applicable — ${reason ?? ''}`.trimEnd();

export interface ScenarioIndicatorsView {
  indicators: string[];
  dashboardTitle: string;
  dashboard: string[];
}

/** Indicateurs et encarts en phrases, pour le premier scénario (ils ne dépendent pas des réponses : `scenarioIndicators`). */
export function scenarioIndicatorsView(def: MethodDefinition, scenarios: readonly TrialScenario[]): ScenarioIndicatorsView | null {
  const first = scenarios[0];
  if (!first) return null;
  const ind: ScenarioIndicators = scenarioIndicators(def, first.answers, first.title);
  return {
    indicators: ind.indicators.map((i) => judged(INDICATOR_LABELS[i.key], i.calculable, i.reason)),
    dashboardTitle: ind.composedByMethod ? 'Encarts du tableau de bord composé par la méthode' : 'Encarts du tableau de bord d’un projet neuf (composition par défaut)',
    dashboard: ind.dashboard.map((c) => cardJudged(c.label, c.calculable, c.reason)),
  };
}
