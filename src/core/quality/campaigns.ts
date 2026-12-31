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
import { RESERVE_LINK_KIND } from '../deliverables/follow-up';
import { findState, findType, findWorkflow, roleDate, stateCategory, typesWithTrait } from '../domain/method-model';
import { plural } from '../domain/text';
import { resolveQualityConfig, type QualityConfig } from './config';

export type Outcome = 'passed' | 'failed' | 'todo' | 'cancelled';
export const OUTCOME_LABELS: Readonly<Record<Outcome, string>> = { passed: 'Réussi', failed: 'En échec', todo: 'À exécuter', cancelled: 'Abandonné' };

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

/** Anomalie ouverte et sa gravité (`null` : non renseignée ou non déclarée), rangée comme dans le compte. */
export interface OpenAnomaly {
  item: Item;
  severity: string | null;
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
  /** Livrables validés avec cette réserve (liens `reserve_on`, de la réserve vers le livrable ; D-574). */
  deliverableIds: string[];
}

/**
 * Portée des anomalies comptées par campagne :
 * - `campaign` : chaque anomalie dit son exécution ; elle compte dans la campagne de cette exécution seulement ;
 * - `mixed` : le lien déclaré vise le cas de test, mais l'anomalie a aussi un champ « exécution » (D-1496). Celles qui le portent comptent
 *   dans leur campagne ; les autres, au moins une, dans chaque campagne qui exécute leur cas de test ;
 * - `tests` : le lien vise le cas de test ; on ne sait pas dans quelle campagne l'anomalie a été ouverte : elle compte dans
 *   chaque campagne qui exécute ce cas de test (« toutes campagnes », dit à l'écran) ;
 * - `null` : pas d'anomalies déclarées.
 */
export type AnomalyScope = 'campaign' | 'mixed' | 'tests' | null;

export interface QualityOverview {
  campaigns: CampaignSummary[];
  anomalyScope: AnomalyScope;
  anomalies: AnomalyCounts;
  /** Les anomalies que compte `anomalies`. */
  openAnomalies: OpenAnomaly[];
  reserves: ReserveRow[];
  reserveCounts: ReserveCounts;
}

const PRODUCED_BY = 'produced_by';

/** Identifiant lu dans un champ de lien d'un élément (`null` : champ non déclaré, vide ou d'une autre forme). Seule copie de BAO-14. */
export const refField = (item: Item, field: string | undefined): string | null => {
  if (!field) return null;
  const v = item.fields[field];
  return typeof v === 'string' && v !== '' ? v : null;
};
const ref = refField;

/** Ordre stable des éléments, quel que soit l'ordre reçu : par référence (numérique), puis par identifiant. */
export const byRef = (a: Item, b: Item): number => a.ref.localeCompare(b.ref, 'fr', { numeric: true }) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Éléments d'une campagne, chacun dans l'ordre des références. */
export interface CampaignMembers {
  /** Exécutions dont `executions.campaignField` vise la campagne. */
  executions: Item[];
  /** Cas de test visés par ces exécutions (`executions.testField`), s'ils sont vivants. */
  tests: Item[];
  /**
   * Anomalies de la campagne : nées de ses exécutions ; sans exécution connue, celles de ses cas de test (`AnomalyScope`) ; et, pour un test en échec
   * qui n'a pas d'anomalie à lui, celles que ce test a reçues dans une autre campagne.
   */
  anomalies: Item[];
  /** Réserves dont `reserves.campaignField` vise la campagne ; aucune si ce champ n'est pas déclaré. */
  reserves: Item[];
}

/**
 * Règle d'appartenance à une campagne (M1, CH-12) — la seule : `qualityOverview` (compteurs de l'onglet) et `campaignRestriction`
 * (listes du procès-verbal) l'appellent. Rend une fonction (identifiant de campagne → ses éléments) ; le tri est fait une fois.
 * Éléments supprimés écartés ; un rôle non déclaré rend une liste vide.
 */
export function campaignMembership(def: MethodDefinition, config: QualityConfig, items: readonly Item[]): (campaignId: string) => CampaignMembers {
  const live = items.filter((i) => i.deletedAt === null).sort(byRef);
  const ofType = (key: string | undefined) => (key ? live.filter((i) => i.typeKey === key) : []);
  const exec = config.executions;
  const executions = ofType(exec?.typeKey);
  const tests = config.tests ? ofType(config.tests.typeKey) : [];
  const anomalies = ofType(config.anomalies?.typeKey);
  const reserves = ofType(config.reserves?.typeKey);
  const linkField = config.anomalies?.linkField;
  const originOf = anomalyOrigin(def, config, live);
  // Un lien vers une exécution ne dit pas le cas de test : il ne se compare jamais à lui.
  const saysTest = linkField !== undefined && executionField(def, config) !== linkField;
  return (campaignId) => {
    const own = exec ? executions.filter((e) => ref(e, exec.campaignField) === campaignId) : [];
    const testIds = new Set(own.map((e) => ref(e, exec?.testField)).filter((x): x is string => x !== null));
    const ownIds = new Set(own.map((e) => e.id));
    const bornHere = new Set(anomalies.map(originOf).filter((o): o is string => typeof o === 'string' && ownIds.has(o)));
    // Un test qui échoue ici sans anomalie à lui : la fenêtre a montré celle d'une autre campagne, elle explique aussi cet échec.
    const unexplained = new Set(own.filter((e) => exec && outcomeOf(def, exec, e) === 'failed' && !bornHere.has(e.id)).map((e) => ref(e, exec?.testField)));
    const counts = (a: Item): boolean => {
      const origin = originOf(a);
      const link = ref(a, linkField);
      if (origin === undefined) return testIds.has(link ?? '');
      return origin !== null && (ownIds.has(origin) || (saysTest && link !== null && unexplained.has(link)));
    };
    return {
      executions: own,
      tests: tests.filter((t) => testIds.has(t.id)),
      anomalies: anomalies.filter(counts),
      reserves: config.reserves?.campaignField ? reserves.filter((r) => ref(r, config.reserves?.campaignField) === campaignId) : [],
    };
  };
}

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

/** Champ de gravité déclaré par la méthode, avec ses choix. */
function severityField(def: MethodDefinition, config: QualityConfig) {
  const part = config.anomalies;
  return part?.severityField ? findType(def, part.typeKey)?.fields.find((f) => f.key === part.severityField) : undefined;
}

function openAnomaliesOf(def: MethodDefinition, config: QualityConfig, anomalies: readonly Item[]): OpenAnomaly[] {
  const field = severityField(def, config);
  return anomalies
    .filter((a) => isOpen(def, a))
    .map((item) => {
      const v = field ? item.fields[field.key] : undefined;
      return { item, severity: field?.options?.find((o) => o.key === v)?.key ?? null };
    });
}

/** Anomalies ouvertes par gravité, dans l'ordre des options déclarées, puis « non renseignée ». */
export function countAnomalies(def: MethodDefinition, config: QualityConfig, anomalies: readonly Item[]): AnomalyCounts {
  const open = openAnomaliesOf(def, config, anomalies);
  const options = severityField(def, config)?.options ?? [];
  const bySeverity: SeverityCount[] = options.map((o) => ({ key: o.key, label: o.label, count: 0 }));
  let none = 0;
  for (const a of open) {
    const slot = bySeverity.find((s) => s.key === a.severity);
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
 * pour les origines « réunion » et « livrable » des réserves).
 */
export function qualityOverview(def: MethodDefinition, config: QualityConfig, items: readonly Item[], links: readonly Link[] = []): QualityOverview {
  // Ordre stable, quel que soit l'ordre reçu : par référence.
  const live = items.filter((i) => i.deletedAt === null).sort(byRef);
  const ofType = (key: string | undefined) => (key ? live.filter((i) => i.typeKey === key) : []);
  const byId = new Map(live.map((i) => [i.id, i]));
  const typeKeys = (trait: 'meeting' | 'deliverable') => new Set(typesWithTrait(def, trait).map((t) => t.key));
  const meetingTypes = typeKeys('meeting');
  const deliverableTypes = typeKeys('deliverable');
  const linkedFrom = (r: Item, kind: string, types: ReadonlySet<string>) => links.filter((l) => l.kind === kind && l.fromId === r.id && types.has(byId.get(l.toId)?.typeKey ?? '')).map((l) => l.toId);

  const anomalies = ofType(config.anomalies?.typeKey);
  const reserves: ReserveRow[] = ofType(config.reserves?.typeKey).map((r) => ({
    id: r.id,
    ref: r.ref,
    title: r.title,
    stateLabel: stateLabel(def, r),
    status: reserveStatus(def, r),
    createdBy: r.createdBy,
    campaignId: ref(r, config.reserves?.campaignField),
    meetingIds: linkedFrom(r, PRODUCED_BY, meetingTypes),
    deliverableIds: linkedFrom(r, RESERVE_LINK_KIND, deliverableTypes),
  }));
  const reserveRow = new Map(reserves.map((r) => [r.id, r]));

  const exec = config.executions;
  const campaignType = config.campaigns ? findType(def, config.campaigns.typeKey) : undefined;
  const anomalyScope = anomalyScopeOf(def, config, live);
  const membersOf = campaignMembership(def, config, live);
  const campaigns: CampaignSummary[] = ofType(config.campaigns?.typeKey).map((c) => {
    const members = membersOf(c.id);
    return {
      id: c.id,
      ref: c.ref,
      title: c.title,
      stateLabel: stateLabel(def, c),
      start: roleDate(campaignType, c.fields, 'start'),
      end: roleDate(campaignType, c.fields, 'due'),
      executions: countOutcomes(exec ? members.executions.map((e) => outcomeOf(def, exec, e)) : []),
      executionIds: members.executions.map((e) => e.id),
      anomalies: countAnomalies(def, config, members.anomalies),
      reserves: countReserves(members.reserves.map((r) => reserveRow.get(r.id)!)),
    };
  });
  // Campagne la plus récente d'abord (date de fin, sinon de début, puis référence) : même ordre que le « dernier résultat » de la matrice.
  campaigns.sort(compareCampaigns);
  return { campaigns, anomalyScope, anomalies: countAnomalies(def, config, anomalies), openAnomalies: openAnomaliesOf(def, config, anomalies), reserves, reserveCounts: countReserves(reserves) };
}

/** Champ de l'anomalie qui dit son exécution : le lien déclaré s'il en vise une, sinon le seul champ de lien vers une exécution (D-1496). */
function executionField(def: MethodDefinition, config: QualityConfig): string | undefined {
  const part = config.anomalies;
  const exec = config.executions;
  if (!part || !exec) return undefined;
  const to = (findType(def, part.typeKey)?.fields ?? []).filter((f) => f.type === 'reference' && !f.formula && f.refType === exec.typeKey);
  return (to.find((f) => f.key === part.linkField) ?? (to.length === 1 ? to[0] : undefined))?.key;
}

/**
 * Exécution d'où vient une anomalie. `undefined` : on ne la connaît pas, l'anomalie suit son cas de test ; c'est aussi le cas quand
 * l'exécution notée n'est plus dans le projet, ou quand sa campagne manque. `null` : le lien déclaré vise une exécution, et il est vide.
 * `items` : les éléments vivants du projet.
 */
function anomalyOrigin(def: MethodDefinition, config: QualityConfig, items: readonly Item[]): (anomaly: Item) => string | null | undefined {
  const field = executionField(def, config);
  if (field !== undefined && field === config.anomalies?.linkField) return (a) => ref(a, field);
  const campaigns = new Set(items.filter((i) => i.typeKey === config.campaigns?.typeKey).map((i) => i.id));
  const known = new Set(items.filter((i) => i.typeKey === config.executions?.typeKey && campaigns.has(ref(i, config.executions?.campaignField) ?? '')).map((e) => e.id));
  return (a) => {
    const id = ref(a, field);
    return id !== null && known.has(id) ? id : undefined;
  };
}

/** Portée des anomalies par campagne (voir `AnomalyScope`) ; `items` : les éléments vivants du projet. */
function anomalyScopeOf(def: MethodDefinition, config: QualityConfig, items: readonly Item[]): AnomalyScope {
  const part = config.anomalies;
  if (!part) return null;
  const field = executionField(def, config);
  if (field === undefined) return 'tests';
  if (field === part.linkField) return 'campaign';
  const originOf = anomalyOrigin(def, config, items);
  // Seules les anomalies ouvertes sont comptées à l'écran : une anomalie close sans exécution n'y change rien.
  return items.some((i) => i.typeKey === part.typeKey && isOpen(def, i) && originOf(i) === undefined) ? 'mixed' : 'campaign';
}

export interface CampaignOrder {
  end: string | null;
  start?: string | null;
  ref: string;
}

/** Date qui range une campagne : sa date de fin, sinon (campagne sans fin, en cours) sa date de début ; sans date : `null`. */
export const campaignDate = (c: CampaignOrder): string | null => c.end ?? c.start ?? null;

/**
 * Ordre des campagnes : date (fin, sinon début) la plus récente d'abord ; sans aucune date, après ; à égalité, référence
 * décroissante.
 */
export function compareCampaigns(a: CampaignOrder, b: CampaignOrder): number {
  const da = campaignDate(a);
  const db = campaignDate(b);
  if (da !== db) {
    if (da === null) return 1;
    if (db === null) return -1;
    return da < db ? 1 : -1;
  }
  return b.ref.localeCompare(a.ref, 'fr', { numeric: true });
}

/** Cas de test à proposer pour une campagne : un test abandonné ne se rejoue pas (D-1379). */
export const testsToPlan = (def: MethodDefinition, config: QualityConfig, tests: readonly Item[]): Item[] => (config.tests ? tests.filter((t) => outcomeOf(def, config.tests!, t) !== 'cancelled') : [...tests]);

/**
 * À dire avant de terminer une campagne : tests en échec ou jamais exécutés, anomalies encore ouvertes et leur gravité (D-1379). Rien n'est refusé, et
 * aucune gravité n'est jugée à la place de la personne. `null` : rien à dire. `items` n'est lu que pour une campagne.
 */
export function campaignWarning(def: MethodDefinition, campaign: Pick<Item, 'id' | 'typeKey'>, items: () => readonly Item[]): string | null {
  if (!def.modules?.quality) return null;
  const { config } = resolveQualityConfig(def);
  if (!config || config.campaigns?.typeKey !== campaign.typeKey) return null;
  const members = campaignMembership(def, config, items())(campaign.id);
  const exec = config.executions;
  const { failed, todo } = countOutcomes(exec ? members.executions.map((e) => outcomeOf(def, exec, e)) : []);
  const { open, bySeverity } = countAnomalies(def, config, members.anomalies);
  const graded = bySeverity.filter((s) => s.count > 0).map((s) => `${s.label} : ${s.count}`);
  const parts = [
    failed > 0 && plural(failed, 'test en échec', 'tests en échec'),
    todo > 0 && plural(todo, 'test à exécuter', 'tests à exécuter'),
    open > 0 && `${plural(open, 'anomalie ouverte', 'anomalies ouvertes')}${bySeverity.some((s) => s.key !== null && s.count > 0) ? ` (${graded.join(', ')})` : ''}`,
  ].filter((x): x is string => typeof x === 'string');
  return parts.length === 0 ? null : `Il reste dans cette campagne : ${parts.join(', ')}.`;
}
