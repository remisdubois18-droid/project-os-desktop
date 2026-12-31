/**
 * Coût prévu des ressources d'un projet (chantier BAO-5 ; UC-18) — aide **pure** : aucune base, aucune horloge, aucun droit.
 *
 *   coût d'une part = charge de l'élément × part (%) × taux appliqué de la personne
 *
 * Taux qui change à une date (D-1335) : la charge est comptée au taux en vigueur **pendant** le travail prévu, entre le début et la fin de l'élément, au
 * prorata des jours de travail de la personne (mêmes dates et mêmes jours que la charge du projet). Une seule date : le taux de ce jour. Aucune date : le
 * taux d'aujourd'hui, ou pour un élément terminé celui de sa fin réelle, sinon de sa dernière modification.
 *
 * Mêmes éléments que la charge du projet (`computeWorkload`) : types de la partie « workload » du bloc `modules.finance`, charge
 * saisie positive, éléments supprimés et **annulés exclus**. Étape 2, demande R-a3 (D-264 q. 11, lecture de la coordination) : le
 * **coût total** (par personne, projet : `total`, et les montants d'une personne) compte les éléments **terminés** ; le **coût restant**
 * (`remaining`) ne compte que les éléments non terminés ; le réglage `includeDone` de la méthode n'a plus d'effet ici. Le **coût par
 * élément** est rendu pour tout élément non annulé, **terminés compris** (`done`), pour la valeur acquise (BAO-24).
 *
 * Une part sans taux appliqué (personne sans taux, hors liste, retirée, taux dans une autre unité ou une autre devise, deux taux
 * depuis une fusion) compte sa charge en `unratedLoad` et **aucun coût** : un coût affiché est donc toujours « sur la charge qui a
 * un taux ». Rien n'est converti, additionné ni estimé.
 *
 * Tout ce que rend cette aide (taux, coût par personne, par élément, total) est une donnée personnelle ou la révèle (coût ÷ charge) :
 * elle reste sur le poste. Forme figée à l'intégration de BAO-5, étape 1 : la changer est une demande au coordinateur.
 */
import type { Item } from '../contracts/entities';
import type { FinanceConfigState } from '../contracts/api/finance';
import type { MethodDefinition } from '../contracts/method';
import { addDays, isIsoDate, toIsoDate } from '../domain/dates';
import { findType, stateCategory } from '../domain/method-model';
import { leafPauses, withPauses, type TaskPause } from '../domain/task-pauses';
import { normalizeName } from '../domain/workcal-resolve';
import { roundAmount } from '../finance/format';
import { followsPlan, usableDate, workloadDateKeys, workloadDaysResolver, workShares, type WorkloadDaysParam } from '../finance/workload';
import { personResolver, type PeopleDirectory, type PersonEntry } from '../people';
import { chooseRate, rateNotAppliedText, restOf, type RateChoice, type RateContext, type RateReason, type StoredRate } from './index';

/** Parts des éléments, personnes déjà résolues (`resolveParts`) : `personId: null`, personne retirée de la liste. */
export type CostParts = ReadonlyMap<string, readonly { personId: string | null; percent: number }[]>;

export interface CostInput {
  /** Liste des personnes : rattache le nom du champ « personne » d'un élément (nom ou autre écriture) à sa personne. */
  people: PeopleDirectory | null | undefined;
  parts: CostParts;
  /** Taux enregistrés, personnes déjà résolues ; plusieurs taux pour une personne : aucun n'est appliqué. */
  rates: readonly StoredRate[];
  /** Jour du poste (AAAA-MM-JJ) : le taux d'un travail sans date, et celui que montre la ligne d'une personne. */
  today: string;
  /** Jours de travail ; appelé seulement si un taux change à une date. Absent : lundi à vendredi. */
  days?: (() => WorkloadDaysParam) | undefined;
}

export interface CostAmounts {
  /** Charge comptée, dans l'unité de la méthode. */
  load: number;
  /** Coût de la charge qui a un taux appliqué, dans la devise du budget. */
  cost: number;
  /** Charge sans taux appliqué : elle n'entre dans aucun coût. */
  unratedLoad: number;
}

/** Taux non appliqué d'une personne, et pourquoi. */
export interface RateNote {
  personId: string;
  name: string;
  reason: RateReason;
  text: string;
}

export interface PersonCost extends CostAmounts {
  /** Personne de la liste ; `null` : nom hors liste (`name`), ou charge non attribuée (`name: null`). */
  personId: string | null;
  name: string | null;
  /** Taux appliqué aujourd'hui ; `null` : aucun. */
  rate: { amount: number; currency: string; unit: string } | null;
  notApplied: RateNote | null;
  /** Coût restant de la personne : ses éléments non terminés seulement (R-a3). Les montants ci-dessus, eux, comptent les terminés. */
  remaining: CostAmounts;
}

export interface ItemCost extends CostAmounts {
  itemId: string;
  ref: string;
  title: string;
  /** Élément terminé. */
  done: boolean;
  /** Compté dans le coût total par personne et du projet : toujours vrai depuis R-a3 (tout élément rendu y entre, terminé ou non) ; champ gardé pour la forme figée. */
  counted: boolean;
  /** D-1335 : tronçons du travail, un par taux de chaque personne, quand un taux change pendant l'élément ; de somme `cost`, avant arrondi. */
  spans?: CostSpan[];
}

/** Une part de la charge d'un élément, du jour `start` au jour `end` compris, et son coût. */
export interface CostSpan {
  start: string;
  end: string;
  load: number;
  cost: number;
}

export interface ResourceCost {
  configured: boolean;
  /** Unité de charge de la méthode et devise du budget (« € » par défaut) : celles qu'un taux doit porter pour être appliqué. */
  unit: string;
  currency: string;
  /** Par personne, triées par nom ; puis les noms hors liste ; la charge non attribuée en dernier. */
  people: PersonCost[];
  /** Par élément, dans l'ordre reçu ; terminés compris, annulés exclus. */
  items: ItemCost[];
  /** Coût total : éléments terminés compris (R-a3). */
  total: CostAmounts;
  /** Coût restant : éléments non terminés seulement (R-a3). */
  remaining: CostAmounts;
  notApplied: RateNote[];
  explanations: string[];
}

const ZERO: CostAmounts = { load: 0, cost: 0, unratedLoad: 0 };
const rounded = (a: CostAmounts): CostAmounts => ({ load: roundAmount(a.load), cost: roundAmount(a.cost), unratedLoad: roundAmount(a.unratedLoad) });

/** Devise du budget d'une méthode, celle de `computeBudget` (`budget.ts`). */
export function budgetCurrencyOf(state: FinanceConfigState): string {
  return state.config?.budget?.currency ?? '€';
}

/** Ce qu'un taux doit porter pour s'appliquer à un projet de cette méthode ; `null` : la méthode ne configure pas la charge. */
export function rateContextOf(state: FinanceConfigState): RateContext | null {
  const workload = state.config?.workload;
  return workload ? { unit: workload.unit, currency: budgetCurrencyOf(state) } : null;
}

/** Jour d'un élément terminé qui n'a ni début ni fin prévus. */
function undatedDay(it: Item): string | null {
  const real = it.actualEnd ?? it.actualStart;
  if (isIsoDate(real)) return real as string;
  const at = new Date(it.updatedAt);
  return Number.isNaN(at.getTime()) ? null : toIsoDate(at);
}

export function computeResourceCost(def: MethodDefinition, state: FinanceConfigState, items: readonly Item[], input: CostInput): ResourceCost {
  const config = state.config?.workload;
  const ctx = rateContextOf(state);
  if (!config || !ctx) {
    return {
      configured: false,
      unit: '',
      currency: budgetCurrencyOf(state),
      people: [],
      items: [],
      total: { ...ZERO },
      remaining: { ...ZERO },
      notApplied: [],
      explanations: ['La méthode de ce projet ne configure pas la charge : aucun coût des ressources n’est calculé.'],
    };
  }

  /* Personnes : par identifiant, et par nom écrit (le nom d'une personne passe avant l'autre écriture d'une autre). */
  const byId = new Map<string, PersonEntry>((input.people?.people ?? []).map((p) => [p.id, p]));
  const byName = new Map<string, PersonEntry>();
  for (const p of byId.values()) byName.set(normalizeName(p.name), p);
  for (const p of byId.values()) for (const a of p.aliases) if (normalizeName(a) !== '' && !byName.has(normalizeName(a))) byName.set(normalizeName(a), p);

  /* Taux appliqué de chaque personne (jamais additionnés). */
  const ratesOf = new Map<string, StoredRate[]>();
  for (const r of input.rates) ratesOf.set(r.personId, [...(ratesOf.get(r.personId) ?? []), r]);
  const pausesOf = leafPauses(items);
  const choiceOf = (personId: string, day: string) => chooseRate(ratesOf.get(personId) ?? [], ctx, day);
  const isDated = input.rates.some((r) => r.later?.length);
  const daysOf = workloadDaysResolver(isDated ? input.days?.() : undefined, personResolver(input.people));
  /** Tronçons du travail de cette personne sur un élément, chacun à son taux ; parts de somme 1. */
  const spansOf = (personId: string, start: string | null, end: string | null, undated: string, pauses: readonly TaskPause[] | undefined): { share: number; choice: RateChoice; from?: string; to?: string }[] => {
    const only = end ?? start ?? undated;
    if (!start || !end || start >= end) return [{ share: 1, choice: choiceOf(personId, only) }];
    const cuts = [...new Set((ratesOf.get(personId) ?? []).flatMap((r) => (r.later ?? []).map((s) => s.from)))].filter((d) => d > start && d <= end).sort();
    if (cuts.length === 0) return [{ share: 1, choice: choiceOf(personId, start) }];
    const cal = daysOf(byId.get(personId)?.name ?? null).calendar;
    const shares = workShares(start, end, cuts, cal && withPauses(cal, pauses));
    return [start, ...cuts].map((day, i) => ({ share: shares[i]!, choice: choiceOf(personId, day), from: day, to: cuts[i] ? addDays(cuts[i], -1) : end })).filter((s) => s.share > 0);
  };

  type Bucket = { personId: string | null; name: string | null; amounts: CostAmounts; remaining: CostAmounts; refused: RateChoice | null };
  const buckets = new Map<string, Bucket>();
  const bucket = (personId: string | null, name: string | null): Bucket => {
    const key = personId !== null ? `i:${personId}` : name !== null ? `n:${name}` : '-';
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { personId, name, amounts: { ...ZERO }, remaining: { ...ZERO }, refused: null }));
    return b;
  };

  const loadField = new Map(config.types.flatMap((cfg) => {
    const type = findType(def, cfg.typeKey);
    return type ? [[type.key, { loadField: cfg.loadField, resourceKey: cfg.resourceField ?? type.roles?.assignee }] as const] : [];
  }));

  const dateKeys = workloadDateKeys(def, config);

  const itemCosts: ItemCost[] = [];
  const total: CostAmounts = { ...ZERO };
  const remaining: CostAmounts = { ...ZERO };
  for (const it of items) {
    const cfg = loadField.get(it.typeKey);
    if (!cfg || it.deletedAt) continue;
    const cat = stateCategory(def, it.typeKey, it.state);
    if (cat === 'cancelled') continue;
    const load = it.fields[cfg.loadField];
    if (typeof load !== 'number' || !Number.isFinite(load) || load <= 0) continue;
    const done = cat === 'done';
    const keys = dateKeys.get(it.typeKey);
    const start = keys?.start ? usableDate(it.fields[keys.start]) : null;
    const end = keys?.end ? usableDate(it.fields[keys.end]) : null;
    const undated = done ? undatedDay(it) ?? input.today : input.today;

    /* Parts de l'élément : une par personne ; le reste sur la personne du champ « personne », sinon non attribué. */
    const written = cfg.resourceKey ? it.fields[cfg.resourceKey] : null;
    const writtenName = typeof written === 'string' && written.trim() ? written.trim() : null;
    const owner = writtenName !== null ? byName.get(writtenName) ?? null : null;
    const shares = new Map<string, { personId: string | null; name: string | null; percent: number }>();
    const add = (personId: string | null, name: string | null, percent: number): void => {
      const key = personId !== null ? `i:${personId}` : name !== null ? `n:${name}` : '-';
      const s = shares.get(key);
      if (s) s.percent += percent;
      else shares.set(key, { personId, name, percent });
    };
    const assigned = input.parts.get(it.id) ?? [];
    for (const p of assigned) {
      const person = p.personId !== null ? byId.get(p.personId) ?? null : null;
      add(person?.id ?? null, person ? normalizeName(person.name) : null, p.percent);
    }
    const rest = assigned.length > 0 ? restOf(assigned) : 100;
    if (rest > 0) add(owner?.id ?? null, owner ? normalizeName(owner.name) : writtenName, rest);

    const line: CostAmounts = { ...ZERO };
    const spans: CostSpan[] = [];
    const pauses = followsPlan(findType(def, it.typeKey), keys) ? pausesOf(it.id) : undefined;
    let isCut = false;
    for (const s of shares.values()) {
      // Charge de la part arrondie au centième, comme dans la charge du projet (`computeWorkload`).
      const part = roundAmount((load * s.percent) / 100);
      const b = bucket(s.personId, s.name);
      const amounts: CostAmounts = { load: part, cost: 0, unratedLoad: s.personId === null ? part : 0 };
      for (const { share, choice, from, to } of s.personId === null ? [] : spansOf(s.personId, start, end, undated, pauses)) {
        const cost = choice.applied ? part * share * choice.applied.amount : 0;
        isCut ||= from !== undefined;
        if (start && end) spans.push({ start: from ?? start, end: to ?? end, load: part * share, cost });
        if (choice.applied) amounts.cost += cost;
        else amounts.unratedLoad += part * share;
        if (choice.reason !== null) b.refused ??= choice;
      }
      // R-a3 : tout élément entre dans le coût total ; seul un élément non terminé entre dans le coût restant (`includeDone` sans effet).
      for (const target of done ? [line, total, b.amounts] : [line, total, b.amounts, remaining, b.remaining]) {
        target.load += amounts.load;
        target.cost += amounts.cost;
        target.unratedLoad += amounts.unratedLoad;
      }
    }
    itemCosts.push({ itemId: it.id, ref: it.ref, title: it.title, done, counted: true, ...rounded(line), ...(isCut ? { spans } : {}) });
  }

  /* Par personne : chaque personne qui a une charge comptée ; les taux non appliqués sont dits. */
  const notApplied: RateNote[] = [];
  const order = (b: Bucket): number => (b.personId !== null ? 0 : b.name !== null ? 1 : 2);
  const people: PersonCost[] = [...buckets.values()]
    .sort((a, b) => order(a) - order(b) || (a.name ?? '').localeCompare(b.name ?? '', 'fr'))
    .map((b) => {
      const choice = b.refused;
      const text = choice && b.name !== null ? rateNotAppliedText(b.name, choice, ctx) : null;
      const note: RateNote | null = choice?.reason && text !== null ? { personId: b.personId!, name: b.name!, reason: choice.reason, text } : null;
      if (note) notApplied.push(note);
      const applied = b.personId !== null ? choiceOf(b.personId, input.today).applied : null;
      return { personId: b.personId, name: b.name, ...rounded(b.amounts), rate: applied ? { amount: applied.amount, currency: applied.currency, unit: applied.unit } : null, notApplied: note, remaining: rounded(b.remaining) };
    });

  return {
    configured: true,
    unit: ctx.unit,
    currency: ctx.currency,
    people,
    items: itemCosts,
    total: rounded(total),
    remaining: rounded(remaining),
    notApplied,
    explanations: [
      `Coût prévu d’une personne = charge de ses éléments × sa part × son taux (en ${ctx.currency} par ${ctx.unit}). Sans affectation, la charge entière d’un élément est comptée à la personne de son champ « personne ».`,
      `Un taux n’est appliqué que s’il est saisi en ${ctx.currency} par ${ctx.unit} : la devise du budget et l’unité de charge de la méthode. Sinon, il n’est ni appliqué ni converti. Deux taux pour une même personne après une fusion : aucun n’est appliqué tant qu’un seul n’est pas choisi.`,
      'La charge sans taux appliqué n’entre dans aucun coût. C’est le cas d’une personne sans taux, hors de la liste des personnes ou retirée de la liste, et d’une charge non attribuée. Le coût affiché porte sur la seule charge qui a un taux.',
      'Coût total : éléments terminés compris ; coût restant : éléments non terminés seulement ; éléments annulés exclus des deux.',
      'Quand un taux change à une date, la charge est comptée au taux en vigueur pendant le travail prévu. Ce travail va du début à la fin de l’élément, sur les jours de travail de la personne. Sans aucune date, un élément est compté au taux d’aujourd’hui ; terminé, au taux de sa fin réelle, sinon de sa dernière modification.',
    ],
  };
}
