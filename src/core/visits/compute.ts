/**
 * Réserves et visites (D-791, D-792) : qui doit lever quoi, où et pour quand. Calcul pur sur les éléments du projet ; l'écran, l'export et
 * l'encart lisent tous ce résultat. Une réserve sans personne ou sans échéance prend celles de son action liée encore ouverte (D-293).
 */
import type { Item, Link } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { dayNumber, isIsoDate } from '../domain/dates';
import { displayValue } from '../domain/fields';
import { fileLinks, linkedIds } from '../domain/link-fields';
import { findState, findType, findWorkflow, roleDate, stateCategory } from '../domain/method-model';
import { reserveStatus, type ReserveStatus } from '../quality/campaigns';
import { CHAIN_LINK_KIND } from '../raid/treatments';
import { assigneeOf } from '../reminders/work';
import type { VisitsConfig } from './config';
import { readPlanSpot, type PlanSpot } from './place';

export interface ReserveLine {
  id: string;
  ref: string;
  title: string;
  status: ReserveStatus;
  stateLabel: string | null;
  company: string | null;
  place: string | null;
  owner: string | null;
  due: string | null;
  /** La personne ou l'échéance vient de cette action : la réserve n'en porte pas. */
  action: { id: string; ref: string } | null;
  late: boolean;
  /** Fichiers du champ « Photos », « identifiant/nom ». */
  photos: string[];
  planId: string | null;
  spot: PlanSpot | null;
  visitId: string | null;
  lifted: string | null;
}

export interface VisitLine {
  id: string;
  ref: string;
  title: string;
  stateLabel: string | null;
  /** `planned` : à faire ; `done` : faite ; `dropped` : annulée. */
  status: 'planned' | 'done' | 'dropped';
  date: string | null;
  place: string | null;
  people: string | null;
  notes: string | null;
  photos: string[];
  /** Réserves vues à cette visite, par référence. */
  reserveIds: string[];
  /** Celles qui restent à lever. */
  open: number;
}

export interface VisitsOverview {
  reserves: ReserveLine[];
  /** De la plus récente à la plus ancienne ; sans date à la fin. */
  visits: VisitLine[];
  counts: { open: number; blocked: number; late: number; lifted: number; unassigned: number };
}

/** Une réserve qui attend encore quelqu'un. */
export const isPending = (r: Pick<ReserveLine, 'status'>): boolean => r.status === 'open' || r.status === 'blocked';

const REF_ORDER = new Intl.Collator('fr', { numeric: true });
const compareRefs = (a: { ref: string }, b: { ref: string }): number => REF_ORDER.compare(a.ref, b.ref);
const filledText = (v: string): string | null => (v.trim() ? v.trim() : null);

/** Valeur d'un champ, en mots ; un élément désigné est dit par son titre. */
function wordsOf(def: MethodDefinition, item: Item, key: string | undefined, byId: ReadonlyMap<string, Item>): string | null {
  if (!key) return null;
  const field = findType(def, item.typeKey)?.fields.find((f) => f.key === key);
  const value = item.fields[key];
  if (field?.type !== 'reference') return filledText(displayValue(field, value));
  const target = byId.get(linkedIds(value)[0] ?? '');
  return target ? target.title : null;
}

export function visitsOverview(def: MethodDefinition, config: VisitsConfig, items: readonly Item[], today: string, links: readonly Link[] = []): VisitsOverview {
  const live = items.filter((i) => !i.deletedAt);
  const byId = new Map(live.map((i) => [i.id, i]));
  const { reserves: r, visits: v } = config;
  const actions = new Map<string, Item[]>();
  for (const l of links) {
    if (l.kind !== CHAIN_LINK_KIND) continue;
    for (const [one, other] of [[l.fromId, l.toId], [l.toId, l.fromId]] as const) {
      const target = byId.get(other);
      const category = target && stateCategory(def, target.typeKey, target.state);
      if (byId.get(one)?.typeKey === r.typeKey && target && findType(def, target.typeKey)?.traits.includes('action') && category !== 'done' && category !== 'cancelled') actions.set(one, [...(actions.get(one) ?? []), target]);
    }
  }
  const reserves = live
    .filter((i) => i.typeKey === r.typeKey)
    .map((item): ReserveLine => {
      const status = reserveStatus(def, item);
      const own = { owner: assigneeOf(def, item), due: roleDate(findType(def, item.typeKey), item.fields, 'due') };
      const helpers = (own.owner && own.due) || !isPending({ status }) ? [] : [...(actions.get(item.id) ?? [])].sort(compareRefs);
      const by = helpers.find((a) => (!own.owner && assigneeOf(def, a)) || (!own.due && roleDate(findType(def, a.typeKey), a.fields, 'due')));
      const due = own.due ?? (by ? roleDate(findType(def, by.typeKey), by.fields, 'due') : null);
      const planId = r.planField ? (linkedIds(item.fields[r.planField])[0] ?? null) : null;
      const plan = planId ? byId.get(planId) : undefined;
      const spot = r.spotField ? readPlanSpot(item.fields[r.spotField]) : null;
      const lifted = r.liftedField ? item.fields[r.liftedField] : null;
      return {
        id: item.id,
        ref: item.ref,
        title: item.title,
        status,
        stateLabel: findState(findWorkflow(def, item.typeKey), item.state)?.label ?? null,
        company: wordsOf(def, item, r.companyField, byId),
        place: wordsOf(def, item, r.placeField, byId),
        owner: own.owner ?? (by ? assigneeOf(def, by) : null),
        due,
        action: by ? { id: by.id, ref: by.ref } : null,
        late: isPending({ status }) && due !== null && dayNumber(due) < dayNumber(today),
        photos: r.photosField ? fileLinks(item.fields[r.photosField]) : [],
        planId: plan?.id ?? null,
        // Le plan a été changé dans la fiche : l'endroit choisi sur l'ancien ne se montre pas sur le nouveau.
        spot: spot && spot.plan === plan?.ref ? spot : null,
        visitId: r.visitField ? (linkedIds(item.fields[r.visitField])[0] ?? null) : null,
        // Une réserve rouverte garde sa date dans la fiche : elle n’est plus levée pour autant.
        lifted: status === 'lifted' && isIsoDate(lifted) ? lifted : null,
      };
    })
    .sort(compareRefs);
  const visits = (v ? live.filter((i) => i.typeKey === v.typeKey) : [])
    .map((item): VisitLine => {
      const category = stateCategory(def, item.typeKey, item.state);
      const seen = reserves.filter((x) => x.visitId === item.id);
      const date = item.fields[v!.dateField];
      return {
        id: item.id,
        ref: item.ref,
        title: item.title,
        stateLabel: findState(findWorkflow(def, item.typeKey), item.state)?.label ?? null,
        status: category === 'done' ? 'done' : category === 'cancelled' ? 'dropped' : 'planned',
        date: isIsoDate(date) ? date : null,
        place: wordsOf(def, item, v!.placeField, byId),
        people: wordsOf(def, item, v!.peopleField, byId),
        notes: wordsOf(def, item, v!.notesField, byId),
        photos: v!.photosField ? fileLinks(item.fields[v!.photosField]) : [],
        reserveIds: seen.map((x) => x.id),
        open: seen.filter(isPending).length,
      };
    })
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || compareRefs(b, a));
  const pending = reserves.filter(isPending);
  return {
    reserves,
    visits,
    counts: {
      open: pending.length,
      blocked: pending.filter((x) => x.status === 'blocked').length,
      late: pending.filter((x) => x.late).length,
      lifted: reserves.filter((x) => x.status === 'lifted').length,
      unassigned: pending.filter((x) => !x.owner && !x.company).length,
    },
  };
}

export type ReserveGrouping = 'company' | 'place' | 'visit' | 'none';
export interface ReserveGroup {
  /** `null` : non renseigné. */
  name: string | null;
  rows: ReserveLine[];
}

/** Réserves rangées par entreprise, lieu ou visite, par ordre de nom ; les non renseignées à la fin. */
export function groupReserves(rows: readonly ReserveLine[], by: ReserveGrouping, visits: readonly VisitLine[] = []): ReserveGroup[] {
  if (by === 'none') return rows.length > 0 ? [{ name: null, rows: [...rows] }] : [];
  const visitName = new Map(visits.map((v) => [v.id, `${v.ref} ${v.title}`]));
  const nameOf = (r: ReserveLine) => (by === 'visit' ? (visitName.get(r.visitId ?? '') ?? null) : r[by]);
  const groups = new Map<string, ReserveGroup>();
  for (const r of rows) {
    const name = nameOf(r);
    // « Société Exemple » et « société exemple » : la même entreprise, écrite deux fois.
    const key = name === null ? '' : `n${name.toLocaleLowerCase('fr').replace(/\s+/g, ' ')}`;
    const group = groups.get(key) ?? { name, rows: [] };
    group.rows.push(r);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => Number(a.name === null) - Number(b.name === null) || (a.name ?? '').localeCompare(b.name ?? '', 'fr', { numeric: true }));
}

/* ------------------------------------------------------------------ Mots communs à l'écran, au fichier et à l'encart */

export const RESERVE_STATUS_WORDS: Record<ReserveStatus, string> = { open: 'À lever', blocked: 'Bloquante', lifted: 'Levée', cancelled: 'Annulée' };
/** Couleur de chaque état, la même dans « Recette » et dans « Réserves et visites » (D-1513). */
export const RESERVE_STATUS_TONES: Record<ReserveStatus, 'warning' | 'danger' | 'success' | 'neutral'> = { open: 'warning', blocked: 'danger', lifted: 'success', cancelled: 'neutral' };

export interface VisitsFigure {
  key: string;
  label: string;
  value: number;
  tone?: 'warning' | 'danger';
}

export function visitsFigures(o: VisitsOverview): VisitsFigure[] {
  const c = o.counts;
  return [
    { key: 'open', label: 'Réserves à lever', value: c.open, ...(c.open > 0 ? { tone: 'warning' as const } : {}) },
    { key: 'blocked', label: 'Dont bloquantes', value: c.blocked, ...(c.blocked > 0 ? { tone: 'danger' as const } : {}) },
    { key: 'late', label: 'En retard', value: c.late, ...(c.late > 0 ? { tone: 'warning' as const } : {}) },
    { key: 'lifted', label: 'Levées', value: c.lifted },
  ];
}

/** Réserves d'un compte rendu : vues à cette visite, puis celles des autres visites ou sans visite qui restent à lever. */
export function visitReport(o: VisitsOverview, visitId: string): { visit: VisitLine; seen: ReserveLine[]; earlier: ReserveLine[] } | null {
  const visit = o.visits.find((v) => v.id === visitId);
  if (!visit) return null;
  const dateOf = new Map(o.visits.map((v) => [v.id, v.date]));
  const before = (r: ReserveLine) => {
    const other = r.visitId ? dateOf.get(r.visitId) : null;
    // Une réserve d'une visite plus récente n'existait pas encore ce jour-là.
    return !other || !visit.date || other <= visit.date;
  };
  return { visit, seen: o.reserves.filter((r) => r.visitId === visitId), earlier: o.reserves.filter((r) => r.visitId !== visitId && isPending(r) && before(r)) };
}
