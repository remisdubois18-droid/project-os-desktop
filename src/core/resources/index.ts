/**
 * Ressources (chantier BAO-5 ; UC-18) — noyau pur, sans base ni horloge : taux d'une personne, affectations d'un élément à plusieurs
 * personnes, suivi d'une personne fusionnée ou retirée. Le coût prévu est dans `cost.ts`.
 *
 * Principes :
 * - un taux et une affectation visent une **personne de la liste des personnes**, par son identifiant (`person_id`), jamais par un
 *   nom : les éléments gardent le nom saisi dans leur champ « personne », rien n'y est réécrit ;
 * - un taux peut **changer à une date** (D-1335) : « 500 € par j, puis 600 € par j à partir du 01/01/2027 ». Chaque coût prend le taux en
 *   vigueur le jour du travail (`rateOn`) : un nouveau taux daté ne change pas le coût du travail d'avant ;
 * - un **taux** est saisi avec sa devise et son unité de charge (« 450 € par j ») et vaut pour tous les projets ; il n'est
 *   **appliqué** à un projet que si l'unité de charge de la méthode du projet et la devise de son budget sont les mêmes. Sinon il
 *   n'est ni appliqué ni converti, et c'est dit (même règle que les capacités, écart EC-26, `splitCapacities`) ;
 * - **deux taux pour une même personne** (après une fusion) : aucun n'est appliqué tant qu'un seul n'est pas choisi ; jamais
 *   d'addition ni de choix silencieux ;
 * - une **affectation** donne à une personne une part (%) de la charge d'un élément ; total au plus 100 % ; le reste (100 % − total)
 *   reste sur la personne du champ « personne » de l'élément, sinon « sans ressource » ;
 * - **fusion** : l'identifiant d'une personne absorbée suit la personne gardée (`personIdResolver`) ; **retrait** : la part reste
 *   comptée en charge, sans personne et sans coût.
 *
 * Données personnelles : le taux d'une personne dit sa rémunération ou le prix d'un prestataire, et tout coût le révèle
 * (coût ÷ charge). Ces fonctions sont pures ; l'appelant ne les envoie ni à une IA ni au journal.
 */
import { formatDateFr, isIsoDate } from '../domain/dates';
import { normalizeName } from '../domain/workcal-resolve';
import { formatAmount } from '../finance/format';
import type { PeopleDirectory } from '../people';

/* ------------------------------------------------------------------------------------------------ Bornes (transport) */

/** Montant maximal d'un taux : borne de transport, très au-delà de l'usage. */
export const RATE_AMOUNT_MAX = 1_000_000_000;
/** Longueurs de la devise et de l'unité d'un taux : celles du budget (`currency`) et de la charge (`unit`) d'une méthode. */
export const RATE_CURRENCY_MAX = 8;
export const RATE_UNIT_MAX = 20;
/** Nombre maximal de changements datés d'un taux, et leur taille une fois rangés (`packSteps`) : un taux entier tient dans une valeur fermée (`SEALED_BYTES`, D-544). */
export const RATE_STEPS_MAX = 24;
export const RATE_STEPS_BYTES = 700;
/** Nombre maximal de personnes affectées à un élément. */
export const ASSIGNMENT_PARTS_MAX = 20;

/* ------------------------------------------------------------------------------------------------ Charge répartie */

/**
 * Part d'un élément dans la charge du projet : `resource` est le nom de la personne (résolu par le serveur depuis son identifiant) ;
 * chaîne vide : personne retirée de la liste (la part est comptée « sans ressource »).
 */
export interface WorkloadPart {
  readonly resource: string;
  readonly percent: number;
}
/** Affectations d'un projet pour le calcul de la charge : identifiant d'élément → parts. */
export type WorkloadAssignments = ReadonlyMap<string, readonly WorkloadPart[]>;
export const NO_ASSIGNMENTS: WorkloadAssignments = new Map();

/**
 * Lecteur des affectations pour les modules qui calculent la charge (charge du projet, recalcul en lecture partielle) : le module
 * `resources` l'inscrit à l'ouverture de l'espace sous cette clé (`session.service`) ; un consommateur le retrouve par la même clé,
 * sans importer le module (même façon que `PEOPLE_DIRECTORY_SERVICE`). Sans module `resources` : aucune affectation.
 */
export const RESOURCE_ASSIGNMENTS_SERVICE = 'resources.assignments';
export interface ResourceAssignmentsSource {
  /** Affectations des éléments du projet, prêtes pour `computeWorkload`. Jamais d'erreur : illisibles, aucune. */
  forProject(projectId: string): WorkloadAssignments;
}
export const NO_ASSIGNMENTS_SOURCE: ResourceAssignmentsSource = { forProject: () => NO_ASSIGNMENTS };

/**
 * D-274, S1-D1 — lecteur interne des **taux enregistrés**, pour le réalisé valorisé (BAO-4, source S1 ; BAO-24 étape 2a). Le module
 * `resources` l'inscrit à l'ouverture de l'espace sous cette clé ; aucune méthode de l'API ni aucun écran ne l'expose.
 * `rates` : les taux d'aujourd'hui, chaque `personId` déjà résolu (personne absorbée →
 * personne gardée ; personne retirée : absente) ; `resolvePerson` : personne de la liste d'aujourd'hui → elle-même ; sinon `null` (règle
 * D4 : les temps d'une personne absorbée suivent par le port `personMerged`, jamais par l'empreinte).
 * Jamais d'erreur : `null`.
 */
export const RESOURCE_RATES_SERVICE = 'resources.rates';
export interface StoredRatesView {
  readonly rates: readonly StoredRate[];
  readonly resolvePerson: (personId: string) => string | null;
}
export interface ResourceRatesSource {
  /** Les taux qui valent dans ce projet : les siens s'il est partagé, sinon ceux de la liste d'ici. `null` aussi pour qui n'a pas à les lire (D-544). */
  stored(projectId: string): StoredRatesView | null;
}
export const NO_RATES_SOURCE: ResourceRatesSource = { stored: () => null };

/**
 * D-544 — ce que le mode équipe demande au module `resources` pour les taux d'un projet partagé, lisibles de ses responsables seulement. Même façon de
 * se retrouver que les autres lecteurs, par cette clé.
 */
export const PROJECT_RATES_SERVICE = 'resources.project-rates';
export interface ListedRate extends StoredRate {
  readonly updatedAt: string;
  readonly updatedBy: string;
  /** Fiches de cette personne que le projet cite ; `isCard` : cette fiche est-elle la sienne, fusions d'ici comprises. */
  readonly cards: readonly string[];
  readonly isCard: (personId: string) => boolean;
}
export interface ProjectRatesPort {
  /** Taux de la liste d'ici des personnes qui ont un rôle dans ce projet, sauf celles de `known`. Deux taux pour une personne : aucun. */
  missing(projectId: string, known: ReadonlySet<string>): ListedRate[];
  /** Le partage est arrêté : les taux du projet entrent dans la liste d'ici, pour les personnes qui n'y en ont pas. */
  keep(projectId: string): void;
}
export const NO_PROJECT_RATES: ProjectRatesPort = { missing: () => [], keep: () => undefined };

/**
 * D-328 (audit US-012, DATA-04) — **une seule capacité par personne** : saisie une fois sur la fiche de la personne (identifiant de la
 * liste des personnes), par unité de charge et par période, et lue telle quelle par l'onglet « Charge » de chaque projet et par la charge
 * du portefeuille. Le module `resources` l'inscrit à l'ouverture de l'espace sous cette clé ; les consommateurs la retrouvent par la même
 * clé, sans importer le module. `name` : nom d'aujourd'hui de la personne (une personne absorbée par une fusion suit la personne gardée,
 * qui garde sa propre capacité si elle en a une ; une personne retirée de la liste n'a plus de capacité). Jamais d'erreur : illisibles, aucune.
 */
export const RESOURCE_CAPACITIES_SERVICE = 'resources.capacities';
export interface StoredPersonCapacity {
  readonly personId: string;
  readonly name: string;
  readonly unit: string;
  readonly period: 'week' | 'month';
  readonly capacity: number;
  readonly updatedAt: string;
  readonly updatedBy: string;
}

/**
 * Port du module pour la liste des personnes : `people.remove` l'appelle avant de retirer une fiche, dans sa transaction. Ce que le module
 * gardait d'elle seule part avec elle, puisque aucun écran ne le montrerait plus.
 */
export const RESOURCES_PEOPLE_SERVICE = 'resources.people';
export interface ResourcesPeoplePort {
  /** D-730 : les parts de `from` dans ce projet passent à `to`, dans la transaction en cours ; rend le nombre de parts. */
  handOver(projectId: string, from: string, to: string): number;
  /** Parts de cette personne, par projet : toutes, et celles des éléments qui ne sont pas à la corbeille. */
  assignmentsOf(personId: string): ReadonlyMap<string, { all: number; live: number }>;
  /** `cited` : un projet partagé la cite encore ; sa capacité, vue de l'équipe, y reste. */
  personRemoved(personId: string, cited: boolean): void;
}
/** Repli quand le module des ressources n'est pas inscrit : rien à retirer. */
export const NO_RESOURCES_PEOPLE: ResourcesPeoplePort = { handOver: () => 0, assignmentsOf: () => new Map(), personRemoved: () => undefined };
export interface ResourceCapacitiesSource {
  list(): readonly StoredPersonCapacity[];
}
export const NO_CAPACITIES_SOURCE: ResourceCapacitiesSource = { list: () => [] };
/** Borne d'une capacité (transport) : celle des anciennes saisies. */
export const CAPACITY_MAX = 1_000_000;

/* ------------------------------------------------------------------------------------------------ Taux */

/** Un montant par unité de charge, dans une devise. */
export interface RateValue {
  readonly amount: number;
  readonly currency: string;
  readonly unit: string;
}
/** Taux qui remplace le précédent à partir de ce jour, compris (AAAA-MM-JJ). */
export interface RateStep extends RateValue {
  readonly from: string;
}
/** Taux enregistré d'une personne : celui du début, puis ses changements datés, dans l'ordre des dates (absent ou vide : un seul taux). */
export interface StoredRate extends RateValue {
  readonly personId: string;
  readonly later?: readonly RateStep[] | undefined;
}

export const sameRateValue = (a: RateValue, b: RateValue): boolean => a.amount === b.amount && a.currency === b.currency && a.unit === b.unit;

/** Le taux en vigueur ce jour-là. */
export function rateOn(rate: RateValue & { readonly later?: readonly RateStep[] | undefined }, day: string): RateValue {
  const { amount, currency, unit } = (rate.later ?? []).findLast((s) => s.from <= day) ?? rate;
  return { amount, currency, unit };
}

/** Changements datés mis en ordre ; un changement qui ne change rien est retiré. `null` : date illisible, ou deux taux le même jour. */
export function orderSteps(first: RateValue, steps: readonly RateStep[]): RateStep[] | null {
  if (steps.some((s) => !isIsoDate(s.from)) || new Set(steps.map((s) => s.from)).size !== steps.length) return null;
  const out: RateStep[] = [];
  for (const { from, amount, currency, unit } of [...steps].sort((a, b) => (a.from < b.from ? -1 : 1))) {
    if (!sameRateValue(out.at(-1) ?? first, { amount, currency, unit })) out.push({ from, amount, currency, unit });
  }
  return out;
}

/** Changements rangés pour une valeur fermée : la devise et l'unité ne sont écrites que si elles changent. */
export function packSteps(first: RateValue, steps: readonly RateStep[]): unknown[][] {
  return steps.map((s, i) => {
    const before = steps[i - 1] ?? first;
    return s.currency === before.currency && s.unit === before.unit ? [s.from, s.amount] : [s.from, s.amount, s.currency, s.unit];
  });
}
/** L'inverse ; `null` : écrit autrement, ou hors des bornes d'un taux. */
export function unpackSteps(first: RateValue, packed: unknown): RateStep[] | null {
  if (!Array.isArray(packed) || packed.length > RATE_STEPS_MAX) return null;
  const out: RateStep[] = [];
  for (const p of packed as unknown[]) {
    if (!Array.isArray(p)) return null;
    const before = out.at(-1) ?? first;
    const [from, amount, currency = before.currency, unit = before.unit] = p as unknown[];
    if (typeof from !== 'string' || typeof amount !== 'number' || !(amount >= 0 && amount <= RATE_AMOUNT_MAX)) return null;
    if (typeof currency !== 'string' || currency.length > RATE_CURRENCY_MAX || typeof unit !== 'string' || unit.length > RATE_UNIT_MAX) return null;
    out.push({ from, amount, currency, unit });
  }
  return orderSteps(first, out);
}
export const stepsFit = (first: RateValue, steps: readonly RateStep[]): boolean =>
  steps.length <= RATE_STEPS_MAX && new TextEncoder().encode(JSON.stringify(packSteps(first, steps))).length <= RATE_STEPS_BYTES;

/** « 600 € par j à partir du 01/01/2027, puis 650 € par j à partir du 01/01/2028 ». */
export const rateStepsText = (steps: readonly RateStep[]): string => steps.map((s) => `${rateText(s)} à partir du ${formatDateFr(s.from)}`).join(', puis ');
/** « 500 € par j, puis 600 € par j à partir du 01/01/2027 ». */
export const rateHistoryText = (rate: RateValue & { readonly later?: readonly RateStep[] | undefined }): string =>
  rate.later?.length ? `${rateText(rate)}, puis ${rateStepsText(rate.later)}` : rateText(rate);

/** Ce qu'un projet demande à un taux : l'unité de charge de sa méthode et la devise de son budget. */
export interface RateContext {
  readonly unit: string;
  readonly currency: string;
}

/** Pourquoi un taux n'est pas appliqué : deux taux depuis une fusion, autre unité de charge, autre devise. */
export type RateReason = 'several' | 'unit' | 'currency';

export interface RateChoice {
  /** Taux appliqué au projet, celui du jour demandé ; `null` : aucun. */
  readonly applied: StoredRate | null;
  /** Raison quand des taux existent et qu'aucun n'est appliqué ; `null` : un taux est appliqué, ou la personne n'en a pas. */
  readonly reason: RateReason | null;
  /** Le taux en vigueur ce jour-là ; plusieurs depuis une fusion : tous, avec leurs changements. */
  readonly entries: readonly StoredRate[];
  /** Jour demandé, quand le taux change à une date. */
  readonly day?: string;
}

/**
 * Le taux d'une personne appliqué à un projet. `entries` : tous les taux qui visent la personne (plusieurs seulement après une
 * fusion). Jamais d'addition, de moyenne ni de conversion. `day` : le jour du travail, qui dit le taux en vigueur.
 */
export function chooseRate(stored: readonly StoredRate[], ctx: RateContext, day: string): RateChoice {
  const entries = stored.map((r): StoredRate => (r.later?.length ? { personId: r.personId, ...rateOn(r, day) } : r));
  if (entries.length === 0) return { applied: null, reason: null, entries };
  if (entries.length > 1) return { applied: null, reason: 'several', entries: stored };
  const only = entries[0]!;
  const dated = stored[0]!.later?.length ? { day } : {};
  if (only.unit !== ctx.unit) return { applied: null, reason: 'unit', entries, ...dated };
  if (only.currency !== ctx.currency) return { applied: null, reason: 'currency', entries, ...dated };
  return { applied: only, reason: null, entries };
}

/** « 450 € par j ». */
export function rateText(r: { amount: number; currency: string; unit: string }): string {
  return `${formatAmount(r.amount)} ${r.currency} par ${r.unit}`;
}

/** Phrase d'un taux non appliqué ; `null` s'il n'y a rien à dire. */
export function rateNotAppliedText(name: string, choice: RateChoice, ctx: RateContext): string | null {
  if (choice.reason === null) return null;
  if (choice.reason === 'several') {
    const count = choice.entries.length === 2 ? 'deux' : String(choice.entries.length);
    return `« ${name} » a ${count} taux depuis une fusion (${choice.entries.map(rateHistoryText).join(', ')}) : aucun n’est appliqué tant qu’un seul n’est pas choisi.`;
  }
  const only = choice.entries[0]!;
  const unit = only.unit !== ctx.unit;
  const currency = only.currency !== ctx.currency;
  const why = unit && currency ? `Le projet compte la charge en ${ctx.unit} et son budget est en ${ctx.currency}` : unit ? `Le projet compte la charge en ${ctx.unit}` : `Le budget du projet est en ${ctx.currency}`;
  return `Taux de « ${name} »${choice.day ? ` au ${formatDateFr(choice.day)}` : ''} : ${rateText(only)}. ${why} : ce taux n’est ni appliqué ni converti.`;
}

/* ------------------------------------------------------------------------------------------------ Affectations */

/** Part enregistrée : une personne de la liste (identifiant) et sa part de la charge de l'élément, en %. */
export interface StoredPart {
  readonly personId: string;
  readonly percent: number;
}

/**
 * Partage de la charge de plusieurs éléments à la fois (import, D-1525), dans la transaction de l'appelant : la liste des personnes n'est lue qu'une fois.
 * Le module `resources` l'inscrit sous cette clé ; sans lui, rien n'est partagé.
 */
export const ITEM_SHARES_SERVICE = 'resources.shares';
/** Part gardée pour une annulation, avec l'empreinte du nom : la personne se retrouve même si sa fiche a été fusionnée entre-temps. */
export interface KeptPart extends StoredPart {
  readonly nameKey: string;
}
/** Parts d'un élément avant et après une écriture, pour pouvoir l'annuler. */
export interface SharesChange {
  readonly before: readonly KeptPart[];
  readonly after: readonly KeptPart[];
}
export interface ItemSharesPort {
  /** Remplace les parts des éléments donnés ; `name` : nom exact d'une personne de la liste. Rend ce qui a changé. */
  set(projectId: string, wanted: ReadonlyMap<string, readonly { name: string; percent: number }[]>, correlationId: string): ReadonlyMap<string, SharesChange>;
  /** Remet les parts d'avant, sauf celles que quelqu'un a changées depuis. */
  undo(projectId: string, changes: ReadonlyMap<string, SharesChange>, correlationId: string): void;
}
export const NO_ITEM_SHARES: ItemSharesPort = { set: () => new Map(), undo: () => undefined };

export type PartsCheck = { ok: true; parts: StoredPart[] } | { ok: false; message: string };

const NOTHING_WRITTEN = 'Rien n’est enregistré.';
/** Centièmes de % : les sommes se font en entiers (33,33 × 3 = 99,99, sans écart de virgule flottante). */
const hundredths = (percent: number): number => Math.round(percent * 100);

/**
 * Parts voulues pour un élément (valeurs absolues : la liste remplace les affectations de l'élément ; vide : plus aucune).
 * Refusée en entier, sans rien écrire : une part hors de ]0 ; 100] ou à plus de deux décimales, une personne citée deux fois, une
 * personne absente de la liste, un total au-delà de 100 %.
 */
export function validateParts(parts: readonly StoredPart[], listed: (personId: string) => boolean): PartsCheck {
  if (parts.length > ASSIGNMENT_PARTS_MAX) return { ok: false, message: `Un élément a ${ASSIGNMENT_PARTS_MAX} personnes affectées au plus. ${NOTHING_WRITTEN}` };
  const seen = new Set<string>();
  let total = 0;
  for (const p of parts) {
    if (!Number.isFinite(p.percent) || p.percent <= 0 || p.percent > 100 || Math.abs(p.percent * 100 - hundredths(p.percent)) > 1e-6) {
      return { ok: false, message: `Une part est un pourcentage supérieur à 0 et au plus égal à 100, avec deux décimales au plus. ${NOTHING_WRITTEN}` };
    }
    if (seen.has(p.personId)) return { ok: false, message: `Une même personne est citée deux fois : donnez-lui une seule part. ${NOTHING_WRITTEN}` };
    seen.add(p.personId);
    if (!listed(p.personId)) return { ok: false, message: `Une personne affectée n’est pas dans la liste des personnes : inscrivez-la d’abord. ${NOTHING_WRITTEN}` };
    total += hundredths(p.percent);
  }
  if (total > 10000) return { ok: false, message: `Le total des parts fait ${formatAmount(total / 100)} % : il ne dépasse pas 100 %. ${NOTHING_WRITTEN}` };
  return { ok: true, parts: parts.map((p) => ({ personId: p.personId, percent: hundredths(p.percent) / 100 })) };
}

/** Reste d'un élément (100 % − total des parts), jamais négatif. */
export function restOf(parts: readonly { percent: number }[]): number {
  return Math.max(0, 10000 - parts.reduce((acc, p) => acc + hundredths(p.percent), 0)) / 100;
}

/* ------------------------------------------------------------------------------------------------ Fusion et retrait */

/**
 * Personne connue du module : son identifiant et l'**empreinte** de son nom au dernier enregistrement d'un taux ou d'une affectation
 * (un condensat, jamais le nom). Elle seule permet de reconnaître, après une fusion, la personne gardée : la fusion retire la personne
 * absorbée de la liste et fait de son nom une autre écriture de la personne gardée.
 */
export interface KnownPerson {
  readonly personId: string;
  readonly nameKey: string;
}

/**
 * Identifiant enregistré → personne de la liste qu'il désigne aujourd'hui :
 *   - une personne de la liste : elle-même ;
 *   - une personne **absorbée par une fusion** (absente de la liste, et l'empreinte de son nom est celle d'une autre écriture d'une
 *     personne) : la personne gardée ;
 *   - sinon (retirée de la liste, inconnue) : `null`. Une personne réinscrite plus tard sous le même nom est une autre personne.
 * `keyOf` : l'empreinte d'un nom (espaces de bord retirés), la même qu'à l'enregistrement.
 */
export function personIdResolver(dir: PeopleDirectory | null | undefined, known: readonly KnownPerson[], keyOf: (name: string) => string): (personId: string) => string | null {
  const listed = new Set((dir?.people ?? []).map((p) => p.id));
  const keys = new Map(known.map((k) => [k.personId, k.nameKey]));
  const absorbed = new Map((dir?.people ?? []).flatMap((p) => (p.absorbed ?? []).map((id) => [id, p.id] as const)));
  let byAliasKey: Map<string, string | null> | null = null;
  const aliasKeys = (): Map<string, string | null> => {
    if (!byAliasKey) {
      byAliasKey = new Map();
      for (const p of dir?.people ?? []) {
        for (const a of p.aliases) {
          const name = normalizeName(a);
          if (name === '') continue;
          const key = keyOf(name);
          // Une même empreinte sous deux personnes (liste incohérente) : ne désigne personne.
          byAliasKey.set(key, byAliasKey.has(key) && byAliasKey.get(key) !== p.id ? null : p.id);
        }
      }
    }
    return byAliasKey;
  };
  return (personId) => {
    if (listed.has(personId)) return personId;
    const kept = absorbed.get(personId);
    if (kept !== undefined) return kept;
    const key = keys.get(personId);
    return key === undefined ? null : aliasKeys().get(key) ?? null;
  };
}

/**
 * Parts d'un élément après résolution des personnes : une ligne par personne d'aujourd'hui (les parts d'une personne absorbée
 * s'ajoutent à celles de la personne gardée — une part n'est pas un taux), puis, s'il y en a, la part des personnes retirées
 * (`personId: null`). L'ordre des personnes est celui de leur première part.
 */
export function resolveParts(parts: readonly StoredPart[], resolve: (personId: string) => string | null): { personId: string | null; percent: number }[] {
  const byPerson = new Map<string | null, number>();
  for (const p of parts) {
    const id = resolve(p.personId);
    byPerson.set(id, (byPerson.get(id) ?? 0) + hundredths(p.percent));
  }
  const out = [...byPerson.entries()].filter(([id]) => id !== null).map(([personId, h]) => ({ personId, percent: h / 100 }));
  if (byPerson.has(null)) out.push({ personId: null, percent: byPerson.get(null)! / 100 });
  return out;
}

/** « personne retirée de la liste » : le mot d'une part dont la personne n'est plus dans la liste. */
export const REMOVED_PERSON_LABEL = 'personne retirée de la liste';
