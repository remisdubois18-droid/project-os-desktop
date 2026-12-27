/**
 * Suivi des demandes de changement (D-573, UC-19) : urgence, réponse attendue, qui décide, ancienneté et actions qui appliquent la demande ;
 * effet des demandes sur le budget et le délai, avant et après. Champs désignés par `modules.changes`. Fonctions pures.
 */
import type { Item, Link } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { dayNumber, isIsoDate } from '../domain/dates';
import { findType, stateCategory } from '../domain/method-model';
import { actionTypeKeys, CHAIN_LINK_KIND, firstDraft, linkedDraft, linksByItem, type ItemDraft } from '../raid/treatments';
import { assigneeOf, SOON_DAYS } from '../reminders/work';
import type { ChangesConfig } from './config';
import type { ChangeImpacts, ChangeRow, ImpactAxis, ImpactTotal } from './impacts';

export interface ChangeFollowUp {
  /** `rank` : place dans la liste de la méthode, de la plus faible à la plus forte ; `top` : la plus forte. */
  urgency: { label: string; rank: number; top: boolean } | null;
  due: string | null;
  /** Responsable de la demande : ses jours de travail comptent le retard de la réponse. */
  owner: string | null;
  decider: string | null;
  /** Jours depuis la création de la demande. */
  age: number;
  /** Jours de retard de la réponse (demande en attente seulement), en jours du calendrier : pour trier et compter ; les écrans disent `LateCounter`. */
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
  const linksOf = linksByItem(links);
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
    for (const l of linksOf(row.id)) {
      if (l.kind !== CHAIN_LINK_KIND) continue;
      const other = l.fromId === row.id ? byId.get(l.toId) : l.toId === row.id ? byId.get(l.fromId) : undefined;
      if (!other || actions.some((a) => a.id === other.id) || !findType(def, other.typeKey)?.traits.includes('action')) continue;
      const category = stateCategory(def, other.typeKey, other.state);
      if (category !== 'cancelled') actions.push({ id: other.id, ref: other.ref, title: other.title, done: category === 'done' });
    }
    out.set(row.id, {
      urgency: rank < 0 ? null : { label: options[rank]!.label, rank, top: rank === options.length - 1 && options.length > 1 },
      due,
      owner: assigneeOf(def, item),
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
  delay: AxisEffect | null;
  cost: AxisEffect | null;
}

/** `null` à la place d'un axe : la méthode ne règle cet impact pour aucune demande, aucune somme n'a de sens. */
export interface AxisEffect {
  approved: number;
  pending: number;
  /** Demandes approuvées ou en attente sans valeur : la somme est alors incomplète. */
  unrated: number;
}

export function changeEffect(impacts: ChangeImpacts, follow: ReadonlyMap<string, ChangeFollowUp>): ChangeEffect {
  const pending = impacts.rows.filter((r) => r.status === 'pending');
  const counted = impacts.rows.filter((r) => r.status === 'pending' || r.status === 'approved');
  const axis = (key: ImpactAxis): AxisEffect | null =>
    impacts.rows.every((r) => r[key].kind === 'unset')
      ? null
      : { approved: net(impacts.approved[key]), pending: net(impacts.pending[key]), unrated: counted.filter((r) => r[key].kind !== 'value').length };
  return {
    pending: pending.length,
    late: pending.filter((r) => (follow.get(r.id)?.late ?? 0) > 0).length,
    delay: axis('delay'),
    cost: axis('cost'),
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

/** Enveloppe si toutes les hausses étaient acceptées et reportées ; `items` : corbeille comprise ; `lineTypeKeys` : types des lignes du budget. */
export function envelopeOutlook(impacts: ChangeImpacts, envelope: number, links: readonly Link[], items: readonly Item[], lineTypeKeys: ReadonlySet<string>): EnvelopeOutlook {
  const typeOf = new Map(items.map((i) => [i.id, i.typeKey]));
  // Une trace dont l'élément n'est plus lu compte comme un report (même prudence que le report au budget).
  const reported = new Set(links.filter((l) => l.kind === REPORTED_LINK_KIND && (!typeOf.has(l.toId) || lineTypeKeys.has(typeOf.get(l.toId)!))).map((l) => l.fromId));
  const rise = (r: ChangeRow) => (r.cost.kind === 'value' ? Math.max(0, r.cost.value) : 0);
  const sum = (rows: ChangeRow[]) => rows.reduce((n, r) => n + rise(r), 0);
  const toReport = sum(impacts.rows.filter((r) => r.status === 'approved' && !reported.has(r.id)));
  const pending = sum(impacts.rows.filter((r) => r.status === 'pending' && !reported.has(r.id)));
  return { current: envelope, toReport, pending, after: envelope + toReport + pending };
}

/** Action proposée pour appliquer une demande approuvée ; `null` si la méthode n'a pas de type d'action utilisable. */
export const changeActionDraft = (def: MethodDefinition, row: Pick<ChangeRow, 'ref' | 'title'>): ItemDraft | null =>
  firstDraft(actionTypeKeys(def).map((k) => linkedDraft(def, k, `Appliquer ${row.ref} : ${row.title}`, [`Pour appliquer la demande ${row.ref} « ${row.title} ».`])));
