/**
 * Suivi des demandes de changement (D-573, UC-19) : urgence, réponse attendue, qui décide, ancienneté et actions qui appliquent la demande ;
 * effet des demandes sur le budget et le délai, avant et après. Champs désignés par `modules.changes`. Fonctions pures.
 */
import type { Item, Link } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { dayNumber, isIsoDate } from '../domain/dates';
import { findType, roleField, stateCategory } from '../domain/method-model';
import { CHAIN_LINK_KIND } from '../raid/treatments';
import { SOON_DAYS } from '../reminders/work';
import type { ChangesConfig } from './config';
import type { ChangeImpacts, ChangeRow, ImpactTotal } from './impacts';

export interface ChangeFollowUp {
  /** `rank` : place dans la liste de la méthode, de la plus faible à la plus forte ; `top` : la plus forte. */
  urgency: { label: string; rank: number; top: boolean } | null;
  due: string | null;
  decider: string | null;
  /** Jours depuis la création de la demande. */
  age: number;
  /** Jours de retard de la réponse (demande en attente seulement). */
  late: number;
  /** Jours avant la réponse attendue, si elle est proche ; sinon `null`. */
  soon: number | null;
  actions: { id: string; ref: string; title: string; done: boolean }[];
}

/** Jour local d'un instant : une demande créée le soir ne compte pas un jour de trop. */
const localDay = (at: string): string | null => {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function changeFollowUps(def: MethodDefinition, config: ChangesConfig | null, rows: readonly ChangeRow[], items: readonly Item[], links: readonly Link[], today: string): Map<string, ChangeFollowUp> {
  const byId = new Map(items.filter((i) => !i.deletedAt).map((i) => [i.id, i]));
  const out = new Map<string, ChangeFollowUp>();
  for (const row of rows) {
    const item = byId.get(row.id);
    if (!item) continue;
    const cfg = config?.types.find((t) => t.typeKey === row.typeKey);
    const options = findType(def, row.typeKey)?.fields.find((f) => f.key === cfg?.urgencyField)?.options ?? [];
    const rank = cfg?.urgencyField ? options.findIndex((o) => o.key === item.fields[cfg.urgencyField!]) : -1;
    const value = (key: string | undefined) => (key ? item.fields[key] : undefined);
    const rawDue = value(cfg?.dueField);
    const due = isIsoDate(rawDue) ? rawDue : null;
    const decider = value(cfg?.deciderField);
    const left = due && row.status === 'pending' ? dayNumber(due) - dayNumber(today) : null;
    const created = localDay(item.createdAt);
    const actions: ChangeFollowUp['actions'] = [];
    for (const l of links) {
      if (l.kind !== CHAIN_LINK_KIND) continue;
      const other = l.fromId === row.id ? byId.get(l.toId) : l.toId === row.id ? byId.get(l.fromId) : undefined;
      if (!other || actions.some((a) => a.id === other.id) || !findType(def, other.typeKey)?.traits.includes('action')) continue;
      const category = stateCategory(def, other.typeKey, other.state);
      if (category !== 'cancelled') actions.push({ id: other.id, ref: other.ref, title: other.title, done: category === 'done' });
    }
    out.set(row.id, {
      urgency: rank < 0 ? null : { label: options[rank]!.label, rank, top: rank === options.length - 1 && options.length > 1 },
      due,
      decider: typeof decider === 'string' && decider.trim() ? decider.trim() : null,
      age: created ? Math.max(0, dayNumber(today) - dayNumber(created)) : 0,
      late: left !== null && left < 0 ? -left : 0,
      soon: left !== null && left >= 0 && left <= SOON_DAYS ? left : null,
      actions,
    });
  }
  return out;
}

/** À décider d'abord (réponse en retard, puis la plus urgente, puis la réponse la plus proche), puis les autres dans l'ordre reçu. */
export function sortChanges(rows: readonly ChangeRow[], follow: ReadonlyMap<string, ChangeFollowUp>): ChangeRow[] {
  const pending = (r: ChangeRow) => r.status === 'pending' || r.status === 'unknown';
  return rows
    .map((row, i) => ({ row, i, f: follow.get(row.id) }))
    .sort((a, b) => {
      if (pending(a.row) !== pending(b.row)) return pending(a.row) ? -1 : 1;
      if (!pending(a.row)) return a.i - b.i;
      return (b.f?.late ?? 0) - (a.f?.late ?? 0) || (b.f?.urgency?.rank ?? -1) - (a.f?.urgency?.rank ?? -1) || (a.f?.due ?? '9999').localeCompare(b.f?.due ?? '9999') || a.i - b.i;
    })
    .map((x) => x.row);
}

const net = (t: ImpactTotal) => t.total + t.negativeTotal;

export interface ChangeEffect {
  pending: number;
  late: number;
  /** Somme des impacts, économies et gains compris. */
  delay: { approved: number; pending: number };
  cost: { approved: number; pending: number };
  /** Demandes en attente dont le coût ou le délai n'est pas chiffré : la somme en attente est alors incomplète. */
  unrated: number;
}

export function changeEffect(impacts: ChangeImpacts, follow: ReadonlyMap<string, ChangeFollowUp>): ChangeEffect {
  const pending = impacts.rows.filter((r) => r.status === 'pending');
  return {
    pending: pending.length,
    late: pending.filter((r) => (follow.get(r.id)?.late ?? 0) > 0).length,
    delay: { approved: net(impacts.approved.delay), pending: net(impacts.pending.delay) },
    cost: { approved: net(impacts.approved.cost), pending: net(impacts.pending.cost) },
    unrated: pending.filter((r) => r.delay.kind === 'empty' || r.cost.kind === 'empty').length,
  };
}

/** Lien « le report de la demande a créé ou repoussé cet élément » (de la demande vers l'élément). */
export const REPORTED_LINK_KIND = 'changes.reported';

export interface EnvelopeOutlook {
  current: number;
  /** Hausses approuvées qui n'ont pas encore leur ligne au budget. */
  toReport: number;
  /** Hausses en attente. Une économie ne baisse l'enveloppe que si la personne le choisit : elle n'est pas comptée ici. */
  pending: number;
  after: number;
}

/** Enveloppe si toutes les hausses étaient acceptées et reportées ; `lineTypeKeys` : types des lignes du budget. */
export function envelopeOutlook(impacts: ChangeImpacts, envelope: number, links: readonly Link[], items: readonly Item[], lineTypeKeys: ReadonlySet<string>): EnvelopeOutlook {
  const typeOf = new Map(items.map((i) => [i.id, i.typeKey]));
  // Une trace dont l'élément n'est plus lu compte comme un report (même prudence que le report au budget).
  const reported = new Set(links.filter((l) => l.kind === REPORTED_LINK_KIND && (!typeOf.has(l.toId) || lineTypeKeys.has(typeOf.get(l.toId)!))).map((l) => l.fromId));
  const rise = (r: ChangeRow) => (r.cost.kind === 'value' ? Math.max(0, r.cost.value) : 0);
  const sum = (rows: ChangeRow[]) => rows.reduce((n, r) => n + rise(r), 0);
  const toReport = sum(impacts.rows.filter((r) => r.status === 'approved' && !reported.has(r.id)));
  const pending = sum(impacts.rows.filter((r) => r.status === 'pending'));
  return { current: envelope, toReport, pending, after: envelope + toReport + pending };
}

/** Action proposée pour appliquer une demande approuvée ; `null` si la méthode n'a pas de type d'action. */
export function changeActionDraft(def: MethodDefinition, row: Pick<ChangeRow, 'ref' | 'title'>): { typeKey: string; title: string; fields: Record<string, string> } | null {
  const type = def.objectTypes.find((t) => t.traits.includes('action'));
  if (!type) return null;
  const description = roleField(type, 'description');
  const title = `Appliquer ${row.ref} : ${row.title}`;
  return { typeKey: type.key, title: title.length > 500 ? `${title.slice(0, 499)}…` : title, fields: description ? { [description.key]: `Pour appliquer la demande ${row.ref} « ${row.title} ».` } : {} };
}
