/**
 * Compteurs de la recette (chantier BAO-14 étape 2 ; UC-16, UC-20 et UC-11 en partie) : par campagne, exécutions réussies, en
 * échec, à exécuter et abandonnées ; anomalies ouvertes par gravité ; réserves par catégorie d'état. Fonction pure, sans base,
 * sans horloge, sans exception : mêmes entrées, même résultat.
 *
 * Règles, toutes lues dans la méthode : « réussi » / « en échec » = clés d'état LISTÉES dans le bloc `modules.quality` ;
 * « abandonné », « ouvert », « levé » = catégorie de l'état (`stateCategory`) ; « bloquante » = état marqué `blocked`. Aucun nom
 * de type ni clé d'état n'est écrit ici. Les éléments reçus sont ceux que la personne voit (copie partielle comprise) :
 * l'écran le dit.
 */
import type { Item, Link } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { findState, findType, findWorkflow, roleDate, stateCategory } from '../domain/method-model';
import type { QualityConfig } from './config';

export type Outcome = 'passed' | 'failed' | 'todo' | 'cancelled';

export interface OutcomeCounts {
  passed: number;
  failed: number;
  todo: number;
  cancelled: number;
  total: number;
}

/** Nombre d'anomalies ouvertes d'une gravité (`key: null` : gravité non renseignée ou non déclarée). */
export interface SeverityCount {
  key: string | null;
  label: string;
  count: number;
}

export interface AnomalyCounts {
  open: number;
  bySeverity: SeverityCount[];
}

export type ReserveStatus = 'open' | 'blocked' | 'lifted' | 'cancelled';
export type ReserveCounts = Record<ReserveStatus, number>;

export interface CampaignSummary {
  id: string;
  ref: string;
  title: string;
  stateLabel: string | null;
  start: string | null;
  end: string | null;
  executions: OutcomeCounts;
  executionIds: string[];
  anomalies: AnomalyCounts;
  reserves: ReserveCounts;
}

export interface ReserveRow {
  id: string;
  ref: string;
  title: string;
  stateLabel: string | null;
  status: ReserveStatus;
  createdBy: string;
  /** Campagne d'origine (champ déclaré `reserves.campaignField`). */
  campaignId: string | null;
  /** Réunions d'origine (liens `produced_by` de la réserve vers un élément de trait « réunion »). */
  meetingIds: string[];
}

export interface QualityOverview {
  campaigns: CampaignSummary[];
  anomalies: AnomalyCounts;
  reserves: ReserveRow[];
  reserveCounts: ReserveCounts;
}

const PRODUCED_BY = 'produced_by';

const ref = (item: Item, field: string | undefined): string | null => {
  if (!field) return null;
  const v = item.fields[field];
  return typeof v === 'string' && v !== '' ? v : null;
};

/** Résultat d'un élément dont le type déclare ses états « réussi » et « en échec ». */
export function outcomeOf(def: MethodDefinition, part: { passedStates: string[]; failedStates: string[] }, item: Item): Outcome {
  if (item.state !== null && part.passedStates.includes(item.state)) return 'passed';
  if (item.state !== null && part.failedStates.includes(item.state)) return 'failed';
  return stateCategory(def, item.typeKey, item.state) === 'cancelled' ? 'cancelled' : 'todo';
}

/** Une anomalie est ouverte tant que son état n'est ni de catégorie « terminé » ni « annulé ». */
export function isOpen(def: MethodDefinition, item: Item): boolean {
  const c = stateCategory(def, item.typeKey, item.state);
  return c !== 'done' && c !== 'cancelled';
}

export function reserveStatus(def: MethodDefinition, item: Item): ReserveStatus {
  const state = findState(findWorkflow(def, item.typeKey), item.state);
  if (state?.category === 'done') return 'lifted';
  if (state?.category === 'cancelled') return 'cancelled';
  return state?.blocked ? 'blocked' : 'open';
}

export function countOutcomes(list: readonly Outcome[]): OutcomeCounts {
  const c: OutcomeCounts = { passed: 0, failed: 0, todo: 0, cancelled: 0, total: list.length };
  for (const o of list) c[o] += 1;
  return c;
}

function stateLabel(def: MethodDefinition, item: Item): string | null {
  return findState(findWorkflow(def, item.typeKey), item.state)?.label ?? item.state;
}

/** Anomalies ouvertes par gravité, dans l'ordre des options déclarées, puis « non renseignée ». */
export function countAnomalies(def: MethodDefinition, config: QualityConfig, anomalies: readonly Item[]): AnomalyCounts {
  const open = anomalies.filter((a) => isOpen(def, a));
  const part = config.anomalies;
  const field = part?.severityField ? findType(def, part.typeKey)?.fields.find((f) => f.key === part.severityField) : undefined;
  const options = field?.options ?? [];
  const bySeverity: SeverityCount[] = options.map((o) => ({ key: o.key, label: o.label, count: 0 }));
  let none = 0;
  for (const a of open) {
    const v = field ? a.fields[field.key] : undefined;
    const slot = typeof v === 'string' ? bySeverity.find((s) => s.key === v) : undefined;
    if (slot) slot.count += 1;
    else none += 1;
  }
  if (none > 0) bySeverity.push({ key: null, label: 'Gravité non renseignée', count: none });
  return { open: open.length, bySeverity };
}

function countReserves(rows: readonly ReserveRow[]): ReserveCounts {
  const c: ReserveCounts = { open: 0, blocked: 0, lifted: 0, cancelled: 0 };
  for (const r of rows) c[r.status] += 1;
  return c;
}

/**
 * Vue d'ensemble de la recette d'un projet. `items` : éléments non supprimés que la personne voit ; `links` : liens lus (facultatif,
 * pour l'origine « réunion » des réserves).
 */
export function qualityOverview(def: MethodDefinition, config: QualityConfig, items: readonly Item[], links: readonly Link[] = []): QualityOverview {
  // Ordre stable, quel que soit l'ordre reçu : par référence.
  const live = items.filter((i) => i.deletedAt === null).sort((a, b) => a.ref.localeCompare(b.ref, 'fr', { numeric: true }) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const ofType = (key: string | undefined) => (key ? live.filter((i) => i.typeKey === key) : []);
  const byId = new Map(live.map((i) => [i.id, i]));
  const meetingTypes = new Set(def.objectTypes.filter((t) => t.traits.includes('meeting')).map((t) => t.key));

  const anomalies = ofType(config.anomalies?.typeKey);
  const reserves: ReserveRow[] = ofType(config.reserves?.typeKey).map((r) => ({
    id: r.id,
    ref: r.ref,
    title: r.title,
    stateLabel: stateLabel(def, r),
    status: reserveStatus(def, r),
    createdBy: r.createdBy,
    campaignId: ref(r, config.reserves?.campaignField),
    meetingIds: links.filter((l) => l.kind === PRODUCED_BY && l.fromId === r.id && meetingTypes.has(byId.get(l.toId)?.typeKey ?? '')).map((l) => l.toId),
  }));

  const exec = config.executions;
  const executions = ofType(exec?.typeKey);
  const campaignType = config.campaigns ? findType(def, config.campaigns.typeKey) : undefined;
  const campaigns: CampaignSummary[] = ofType(config.campaigns?.typeKey).map((c) => {
    const own = exec ? executions.filter((e) => ref(e, exec.campaignField) === c.id) : [];
    const ownIds = new Set(own.map((e) => e.id));
    const testIds = new Set(own.map((e) => ref(e, exec?.testField)).filter((x): x is string => x !== null));
    const linkField = config.anomalies?.linkField;
    const campaignAnomalies = anomalies.filter((a) => {
      const target = ref(a, linkField);
      if (target === null) return false;
      const t = byId.get(target);
      if (exec && t?.typeKey === exec.typeKey) return ownIds.has(target);
      return testIds.has(target);
    });
    const ownReserves = reserves.filter((r) => r.campaignId === c.id);
    return {
      id: c.id,
      ref: c.ref,
      title: c.title,
      stateLabel: stateLabel(def, c),
      start: roleDate(campaignType, c.fields, 'start'),
      end: roleDate(campaignType, c.fields, 'due'),
      executions: countOutcomes(exec ? own.map((e) => outcomeOf(def, exec, e)) : []),
      executionIds: own.map((e) => e.id),
      anomalies: countAnomalies(def, config, campaignAnomalies),
      reserves: countReserves(ownReserves),
    };
  });
  // Campagne la plus récente d'abord (date de fin, puis référence) : même ordre que le « dernier résultat » de la matrice.
  campaigns.sort(compareCampaigns);
  return { campaigns, anomalies: countAnomalies(def, config, anomalies), reserves, reserveCounts: countReserves(reserves) };
}

/** Ordre des campagnes : fin la plus récente d'abord ; sans date de fin, après ; à égalité, référence décroissante. */
export function compareCampaigns(a: { end: string | null; ref: string }, b: { end: string | null; ref: string }): number {
  if (a.end !== b.end) {
    if (a.end === null) return 1;
    if (b.end === null) return -1;
    return a.end < b.end ? 1 : -1;
  }
  return b.ref.localeCompare(a.ref, 'fr', { numeric: true });
}
