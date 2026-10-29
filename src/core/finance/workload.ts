/**
 * Ressources et charge (UC-18). Hypothèse réversible (faute de comptes, UC-36 / arbitrage A5) : une ressource
 * est la valeur d'un champ `person` (nom libre, comparé après suppression des espaces de bord) ; la capacité par
 * période est saisie dans le module. La charge d'un objet est répartie au prorata des jours calendaires entre
 * ses dates de début et de fin ; avec une seule date, elle tombe entière dans la période de cette date ; sans
 * date, elle est « non planifiée ». Fonctions pures : aucune date courante.
 */
import type { Item } from '../contracts/entities';
import type {
  FinanceConfigState,
  IgnoredCapacity,
  WorkloadCell,
  WorkloadContribution,
  WorkloadPeriod,
  WorkloadPeriodKind,
  WorkloadResource,
  WorkloadConfig,
  WorkloadSummary,
  WorkloadTypeConfig,
} from '../contracts/api/finance';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { dayNumber, formatDateFr, fromDayNumber, isIsoDate } from '../domain/dates';
import { findType } from '../domain/method-model';
import { formatAmount, roundAmount } from './format';
import { itemCategory } from '../domain/item-done';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Période contenant une date : semaine (lundi → dimanche) ou mois civil. */
export function periodOf(kind: WorkloadPeriodKind, iso: string): WorkloadPeriod {
  if (kind === 'week') {
    const n = dayNumber(iso);
    const monday = n - (((n + 3) % 7) + 7) % 7; // 1970-01-05 (jour 4) est un lundi.
    const start = fromDayNumber(monday);
    return { key: start, label: `Semaine du ${formatDateFr(start)}`, start, end: fromDayNumber(monday + 6) };
  }
  const [y, m] = iso.split('-').map(Number) as [number, number];
  const start = `${y}-${String(m).padStart(2, '0')}-01`;
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
  return { key: start.slice(0, 7), label: `${MONTHS[m - 1]} ${y}`, start, end: fromDayNumber(dayNumber(next) - 1) };
}

/** Périodes successives couvrant [from, to]. */
export function periodsBetween(kind: WorkloadPeriodKind, from: string, to: string): WorkloadPeriod[] {
  const out: WorkloadPeriod[] = [];
  let p = periodOf(kind, from);
  const last = dayNumber(to);
  while (dayNumber(p.start) <= last) {
    out.push(p);
    p = periodOf(kind, fromDayNumber(dayNumber(p.end) + 1));
  }
  return out;
}

/** Répartition d'une charge : période → part de charge. */
export function distributeLoad(kind: WorkloadPeriodKind, load: number, start: string | null, end: string | null): Map<string, number> {
  const out = new Map<string, number>();
  if (start && end && dayNumber(end) >= dayNumber(start)) {
    const s = dayNumber(start);
    const e = dayNumber(end);
    const perDay = load / (e - s + 1);
    for (const p of periodsBetween(kind, start, end)) {
      const days = Math.min(e, dayNumber(p.end)) - Math.max(s, dayNumber(p.start)) + 1;
      if (days > 0) out.set(p.key, (out.get(p.key) ?? 0) + perDay * days);
    }
    return out;
  }
  const single = end ?? start;
  if (single) out.set(periodOf(kind, single).key, load);
  return out;
}

interface Resolved {
  cfg: WorkloadTypeConfig;
  type: ObjectTypeDef;
  resourceKey: string | undefined;
  startKey: string | undefined;
  endKey: string | undefined;
}

const label = (type: ObjectTypeDef, key: string | undefined) => (key ? type.fields.find((f) => f.key === key)?.label ?? key : '—');

function emptySummary(state: FinanceConfigState): WorkloadSummary {
  return {
    configured: false,
    issues: state.issues,
    unit: '',
    period: null,
    periods: [],
    resources: [],
    unscheduled: [],
    alerts: [],
    ignoredCapacities: [],
    explanations: [
      state.issues.length
        ? 'La configuration du module Finance de la méthode est invalide : corrigez le bloc « modules.finance » dans le Studio.'
        : 'La méthode de ce projet ne configure pas la charge (partie « workload » du bloc « modules.finance » absente).',
    ],
  };
}

/** Capacité mémorisée avec l'unité et la période de sa saisie (EC-26). */
export interface StoredCapacity {
  resource: string;
  capacity: number;
  unit: string | null;
  period: WorkloadPeriodKind | null;
}

/**
 * Écart EC-26 : une capacité ne s'applique que dans l'unité et pour la période où elle a été saisie ; elle n'est jamais
 * convertie. Une capacité sans unité ni période mémorisées (méthode sans configuration de la charge lors de la saisie)
 * s'applique telle quelle.
 */
export function splitCapacities(config: WorkloadConfig | undefined, stored: StoredCapacity[]): { applied: Record<string, number>; ignored: IgnoredCapacity[] } {
  const applied: Record<string, number> = {};
  const ignored: IgnoredCapacity[] = [];
  for (const c of stored) {
    if (config && c.unit !== null && c.period !== null && (c.unit !== config.unit || c.period !== config.period)) {
      ignored.push({ resource: c.resource, capacity: c.capacity, unit: c.unit, period: c.period });
    } else {
      applied[c.resource] = c.capacity;
    }
  }
  return { applied, ignored };
}

export function computeWorkload(def: MethodDefinition, state: FinanceConfigState, items: Item[], capacities: Record<string, number> = {}): WorkloadSummary {
  const config = state.config?.workload;
  if (!config) return emptySummary(state);
  const kind = config.period;
  const unit = config.unit;
  const resolved: Resolved[] = config.types
    .map((cfg) => ({ cfg, type: findType(def, cfg.typeKey) }))
    .filter((x): x is { cfg: WorkloadTypeConfig; type: ObjectTypeDef } => !!x.type)
    .map(({ cfg, type }) => ({
      cfg,
      type,
      resourceKey: cfg.resourceField ?? type.roles?.assignee,
      startKey: cfg.startField ?? type.roles?.start,
      endKey: cfg.endField ?? type.roles?.due,
    }));
  const byType = new Map(resolved.map((r) => [r.type.key, r]));

  type Entry = { resource: string | null; contribution: WorkloadContribution; shares: Map<string, number> };
  const entries: Entry[] = [];
  let skippedDone = 0;
  for (const it of items) {
    const r = byType.get(it.typeKey);
    if (!r || it.deletedAt) continue;
    const cat = itemCategory(def, it);
    if (cat === 'cancelled') continue;
    if (cat === 'done' && !config.includeDone) {
      skippedDone++;
      continue;
    }
    const load = it.fields[r.cfg.loadField];
    if (typeof load !== 'number' || !Number.isFinite(load) || load <= 0) continue;
    const res = r.resourceKey ? it.fields[r.resourceKey] : null;
    const resource = typeof res === 'string' && res.trim() ? res.trim() : null;
    const start = r.startKey && isIsoDate(it.fields[r.startKey]) ? (it.fields[r.startKey] as string) : null;
    const end = r.endKey && isIsoDate(it.fields[r.endKey]) ? (it.fields[r.endKey] as string) : null;
    entries.push({ resource, contribution: { itemId: it.id, ref: it.ref, title: it.title, load }, shares: distributeLoad(kind, load, start, end) });
  }

  /* Périodes : de la première à la dernière période chargée, sans trou. */
  const keys = entries.flatMap((e) => [...e.shares.keys()]);
  let periods: WorkloadPeriod[] = [];
  if (keys.length) {
    const starts = keys.map((k) => (kind === 'week' ? k : `${k}-01`)).sort();
    periods = periodsBetween(kind, starts[0]!, starts[starts.length - 1]!);
  }

  /* Ressources : celles qui ont une charge, plus celles qui ont une capacité saisie. */
  const names = new Set<string | null>(entries.map((e) => e.resource));
  for (const name of Object.keys(capacities)) names.add(name);
  const alerts: WorkloadSummary['alerts'] = [];
  const resources: WorkloadResource[] = [...names]
    .sort((a, b) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b, 'fr')))
    .map((name) => {
      const mine = entries.filter((e) => e.resource === name);
      const capacity = name !== null && Object.prototype.hasOwnProperty.call(capacities, name) ? capacities[name]! : null;
      const cells: WorkloadCell[] = periods.map((p) => {
        const contributions = mine
          .filter((e) => e.shares.has(p.key))
          .map((e) => ({ ...e.contribution, load: roundAmount(e.shares.get(p.key)!) }));
        const load = roundAmount(mine.reduce((acc, e) => acc + (e.shares.get(p.key) ?? 0), 0));
        const overload = capacity !== null && load > capacity + 1e-9;
        if (overload) {
          alerts.push({
            resource: name,
            period: p.key,
            message: `Surcharge : ${name} — ${p.label} : ${formatAmount(load)} ${unit} pour une capacité du projet de ${formatAmount(capacity)} ${unit} (dépassement de ${formatAmount(load - capacity)} ${unit}).`,
          });
        }
        return { period: p.key, load, overload, contributions };
      });
      const unscheduled = roundAmount(mine.filter((e) => e.shares.size === 0).reduce((acc, e) => acc + e.contribution.load, 0));
      return {
        resource: name,
        label: name ?? 'Sans ressource',
        capacity,
        cells,
        total: roundAmount(mine.reduce((acc, e) => acc + e.contribution.load, 0)),
        unscheduled,
        overloadedPeriods: cells.filter((c) => c.overload).length,
      };
    });

  const typeTexts = resolved.map(
    (r) =>
      `${r.type.pluralLabel} : charge = champ « ${label(r.type, r.cfg.loadField)} », ressource = champ « ${label(r.type, r.resourceKey)} », période du champ « ${label(r.type, r.startKey)} » au champ « ${label(r.type, r.endKey)} »`,
  );
  return {
    configured: true,
    issues: [],
    unit,
    period: kind,
    periods,
    resources,
    unscheduled: entries.filter((e) => e.shares.size === 0).map((e) => e.contribution),
    alerts,
    ignoredCapacities: [],
    explanations: [
      `Charge d’une ressource sur une ${kind === 'week' ? 'semaine' : 'période mensuelle'} = somme des charges des objets dont elle est la ressource, réparties au prorata des jours calendaires entre début et fin (une seule date : charge entière dans sa période ; aucune date : « non planifiée »).`,
      `${typeTexts.join(' ; ')}.`,
      config.includeDone
        ? 'Objets annulés exclus ; objets terminés comptés (réglage de la méthode).'
        : `Seule la charge saisie des objets non terminés compte, en entier (pas de « reste à faire » calculé) : objets terminés et annulés exclus${skippedDone ? ` (${skippedDone} objet(s) terminé(s) ignoré(s))` : ''}.`,
      `Surcharge = charge de la période supérieure à la capacité du projet, saisie dans cet onglet pour la ressource (en ${unit} par ${kind === 'week' ? 'semaine' : 'mois'}). La capacité partagée saisie dans le portefeuille (charge de tous les projets) n’est pas appliquée ici. Ressource = valeur libre du champ, faute de comptes utilisateurs.`,
    ],
  };
}
