/**
 * Matrice de traçabilité (chantier BAO-14 étape 3 ; UC-11 en partie, UC-16) : une ligne par exigence, avec ses cas de test, le
 * dernier résultat de chacun, les anomalies ouvertes, les actions et les réserves reliées ; plus les cas de test sans exigence.
 * Fonction pure, sans base, sans horloge, sans exception : mêmes entrées, même résultat, quel que soit l'ordre reçu.
 *
 * « Dernier résultat » d'un cas de test : son exécution dans la campagne la plus récente (date de fin de la campagne, sinon sa
 * date de début, puis référence ; une exécution abandonnée est passée). Sans exécution : l'état du cas de test lui-même, sauf
 * si la méthode ne note ses résultats que dans des exécutions (aucun statut « en échec » pour le cas) : « à exécuter » (D-870). Une exigence abandonnée n'a pas de ligne ; un cas de test abandonné ne
 * couvre rien. Liens lus par les champs `reference`
 * déclarés dans `modules.quality` et par les liens `relates` / `produced_by` (dans un sens ou dans l'autre). Aucun nom de type ni
 * clé d'état n'est écrit ici ; une action est un élément d'un type de trait « action » (usage déclaré par la méthode).
 */
import type { Item, Link } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { findType, roleDate, stateCategory } from '../domain/method-model';
import { byRef, compareCampaigns, isOpen, outcomeOf, refField as refOf, type Outcome } from './campaigns';
import type { QualityConfig } from './config';

export interface LastResult {
  outcome: Outcome;
  /** `execution` : lu dans une exécution ; `test` : lu dans l'état du cas de test (aucune exécution retenue). */
  source: 'execution' | 'test';
  executionId: string | null;
  campaignId: string | null;
}

export interface TraceTest {
  id: string;
  ref: string;
  title: string;
  last: LastResult;
  /** Anomalies ouvertes reliées au cas de test ou à l'une de ses exécutions. */
  openAnomalyIds: string[];
}

export interface TraceRow {
  id: string;
  ref: string;
  title: string;
  tests: TraceTest[];
  /** Actions reliées à l'exigence, à l'un de ses cas de test ou à l'une de leurs exécutions. */
  actionIds: string[];
  /** Réserves reliées à l'exigence, à l'un de ses cas de test ou à l'une de leurs exécutions. */
  reserveIds: string[];
  /** Vrai si l'exigence n'a aucun cas de test, ou seulement des cas abandonnés (signalé). */
  untested: boolean;
}

export interface TraceMatrix {
  rows: TraceRow[];
  /** Cas de test sans exigence (champ de lien vide), signalés. */
  orphanTests: TraceTest[];
  /**
   * Cas de test dont l'exigence n'est pas visible (champ rempli, exigence absente des éléments reçus : hors du périmètre d'une
   * copie partielle, ou à la corbeille). Signalés à part : ce ne sont pas des cas de test sans exigence.
   */
  hiddenRequirementTests: TraceTest[];
}

export const TRACE_LINK_KINDS: readonly string[] = ['relates', 'produced_by'];

export interface RankedRun {
  execution: Item;
  outcome: Outcome;
  campaignId: string | null;
}

/** Exécutions d'un cas de test, celle de la campagne la plus récente d'abord ; une exécution abandonnée est passée. */
export function runsOfTest(def: MethodDefinition, config: QualityConfig, items: readonly Item[]): (testId: string) => RankedRun[] {
  const exec = config.executions;
  if (!exec) return () => [];
  const live = items.filter((i) => i.deletedAt === null);
  const byId = new Map(live.map((i) => [i.id, i]));
  const executions = live.filter((i) => i.typeKey === exec.typeKey);
  const campaignType = config.campaigns ? findType(def, config.campaigns.typeKey) : undefined;
  const campaignOrder = (id: string | null) => {
    const c = id ? byId.get(id) : undefined;
    return { end: c ? roleDate(campaignType, c.fields, 'due') : null, start: c ? roleDate(campaignType, c.fields, 'start') : null, ref: c?.ref ?? '' };
  };
  return (testId) =>
    executions
      .filter((e) => refOf(e, exec.testField) === testId)
      .map((execution) => ({ execution, outcome: outcomeOf(def, exec, execution), campaignId: refOf(execution, exec.campaignField) }))
      .filter((x) => x.outcome !== 'cancelled')
      .sort((a, b) => compareCampaigns(campaignOrder(a.campaignId), campaignOrder(b.campaignId)) || byRef(b.execution, a.execution));
}

export function traceabilityMatrix(def: MethodDefinition, config: QualityConfig, items: readonly Item[], links: readonly Link[] = []): TraceMatrix {
  const live = items.filter((i) => i.deletedAt === null).sort(byRef);
  const byId = new Map(live.map((i) => [i.id, i]));
  const ofType = (key: string | undefined) => (key ? live.filter((i) => i.typeKey === key) : []);
  const tests = config.tests;
  if (!tests || !config.requirements) return { rows: [], orphanTests: [], hiddenRequirementTests: [] };

  const exec = config.executions;
  const runsOf = runsOfTest(def, config, live);
  const executions = ofType(exec?.typeKey);
  const anomalies = ofType(config.anomalies?.typeKey).filter((a) => isOpen(def, a));
  const actionTypes = new Set(def.objectTypes.filter((t) => t.traits.includes('action')).map((t) => t.key));
  const reserveType = config.reserves?.typeKey;

  /** Éléments reliés à `ids` par un lien `relates` / `produced_by`, dans un sens ou dans l'autre. */
  const linkedTo = (ids: Set<string>): Item[] => {
    const out = new Set<string>();
    for (const l of links) {
      if (!TRACE_LINK_KINDS.includes(l.kind)) continue;
      if (ids.has(l.fromId)) out.add(l.toId);
      if (ids.has(l.toId)) out.add(l.fromId);
    }
    return [...out].map((id) => byId.get(id)).filter((x): x is Item => x !== undefined).sort(byRef);
  };

  const abandoned = (i: Item): boolean => stateCategory(def, i.typeKey, i.state) === 'cancelled';
  /** Cas de test sans exécution. Si ses statuts n'ont pas d'échec, ils ne notent pas de résultat : « Validé » dit que le cas est au point. */
  const notRun = (t: Item): Outcome => (exec && tests.failedStates.length === 0 && !abandoned(t) ? 'todo' : outcomeOf(def, tests, t));

  const traceTest = (t: Item): TraceTest => {
    const own = exec ? executions.filter((e) => refOf(e, exec.testField) === t.id) : [];
    const top = runsOf(t.id)[0];
    const last: LastResult = top
      ? { outcome: top.outcome, source: 'execution', executionId: top.execution.id, campaignId: top.campaignId }
      : { outcome: notRun(t), source: 'test', executionId: null, campaignId: null };
    const targets = new Set([t.id, ...own.map((e) => e.id)]);
    const openAnomalyIds = anomalies.filter((a) => targets.has(refOf(a, config.anomalies?.linkField) ?? '')).map((a) => a.id);
    return { id: t.id, ref: t.ref, title: t.title, last, openAnomalyIds };
  };

  const allTests = ofType(tests.typeKey);
  const requirements = ofType(config.requirements?.typeKey);
  const reqIds = new Set(requirements.map((r) => r.id));
  const rows: TraceRow[] = requirements.filter((r) => !abandoned(r)).map((r) => {
    const mine = allTests.filter((t) => refOf(t, tests.requirementField) === r.id);
    // Mandat D-288, X-Q : une réserve ou une action reliée à une exécution de ses cas de test compte aussi, comme les anomalies.
    const mineIds = new Set(mine.map((t) => t.id));
    const theirRuns = exec ? executions.filter((e) => mineIds.has(refOf(e, exec.testField) ?? '')).map((e) => e.id) : [];
    const related = linkedTo(new Set([r.id, ...mineIds, ...theirRuns]));
    return {
      id: r.id,
      ref: r.ref,
      title: r.title,
      tests: mine.map(traceTest),
      actionIds: related.filter((x) => actionTypes.has(x.typeKey)).map((x) => x.id),
      reserveIds: reserveType ? related.filter((x) => x.typeKey === reserveType).map((x) => x.id) : [],
      untested: mine.every(abandoned),
    };
  });
  const unlinked = allTests.filter((t) => !reqIds.has(refOf(t, tests.requirementField) ?? ''));
  const orphanTests = unlinked.filter((t) => refOf(t, tests.requirementField) === null).map(traceTest);
  const hiddenRequirementTests = unlinked.filter((t) => refOf(t, tests.requirementField) !== null).map(traceTest);
  return { rows, orphanTests, hiddenRequirementTests };
}

/**
 * Matrice de traçabilité montrée, à l'écran et dans l'export, dès la première exigence. Sans exigence, les cas de test n'y paraissent que si la méthode n'a pas de
 * campagnes : ailleurs, « Préparer une campagne » les montre déjà, et les dire tous « sans exigence » n'aiderait pas (D-870).
 */
export function matrixShown(config: QualityConfig, items: readonly Item[]): boolean {
  const { requirements, tests, campaigns } = config;
  if (!requirements || !tests) return false;
  const live = items.filter((i) => !i.deletedAt);
  return live.some((i) => i.typeKey === requirements.typeKey || (i.typeKey === tests.typeKey && (!campaigns || !!refOf(i, tests.requirementField))));
}
