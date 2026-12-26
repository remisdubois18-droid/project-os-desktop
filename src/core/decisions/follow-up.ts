/**
 * Suite d'une décision (D-572, UC-17) : date limite, date de relecture, options étudiées, conséquences, remplacement par une autre
 * décision et actions qui en découlent. Les champs sont désignés par `modules.raid.decisions` ; le remplacement est un lien
 * (`supersedes`, de la nouvelle décision vers l'ancienne) qui ne vaut qu'une fois la nouvelle prise. L'ancienne n'est jamais modifiée.
 * Fonctions pures.
 */
import type { Item, Link } from '../contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { dayNumber, isIsoDate } from '../domain/dates';
import { displayValue } from '../domain/fields';
import type { Late, LateCounter } from '../domain/late-days';
import { findType, roleDate, stateCategory } from '../domain/method-model';
import { resolveRaidConfig, type RaidConfig, type RaidDecisionConfig } from '../raid/config';
import { actionTypeKeys, CHAIN_LINK_KIND, firstDraft, linkedDraft, linksByItem, type ItemDraft } from '../raid/treatments';
import type { ModuleDeadline } from '../reminders/module-deadlines';
import { assigneeOf, SOON_DAYS, type CalendarOfPerson } from '../reminders/work';
import type { DecisionEntry, DecisionMeeting } from './index';

/** Lien « remplace » : de la nouvelle décision vers l'ancienne. */
export const SUPERSEDES_LINK_KIND = 'supersedes';

export type DecisionRef = DecisionMeeting;

export interface DecisionFollowUp {
  due: string | null;
  /** Responsable de la décision : ses jours de travail comptent son retard. */
  owner: string | null;
  review: string | null;
  options: string | null;
  consequences: string | null;
  /** Décisions que celle-ci remplace. */
  replaces: DecisionRef[];
  /** Décisions prises qui remplacent celle-ci. */
  replacedBy: DecisionRef[];
  /** Décisions encore à prendre qui remplaceraient celle-ci. */
  replacing: DecisionRef[];
  /** Actions reliées ; `done` : terminée. Une action annulée n'est pas comptée. */
  actions: (DecisionRef & { done: boolean })[];
}

const configOf = (raid: RaidConfig | null, typeKey: string): RaidDecisionConfig | undefined => raid?.decisions?.find((d) => d.typeKey === typeKey);
const dateIn = (item: Pick<Item, 'fields'>, key: string | undefined): string | null => {
  const v = key ? item.fields[key] : undefined;
  return isIsoDate(v) ? v : null;
};

/** Date limite d'une décision : le rôle « échéance » de son type, que lisent aussi le tableau de bord, les rappels et le portefeuille. */
export const decisionDue = (type: ObjectTypeDef | undefined, item: Pick<Item, 'fields'>, cfg?: RaidDecisionConfig): string | null =>
  type?.roles?.due ? roleDate(type, item.fields, 'due') : dateIn(item, cfg?.dueField);

/** Suites par décision ; une décision sans rien à dire n'a pas d'entrée. */
export function decisionFollowUps(def: MethodDefinition, raid: RaidConfig | null, items: readonly Item[], links: readonly Link[]): Map<string, DecisionFollowUp> {
  const live = new Map(items.filter((i) => !i.deletedAt && !i.copy).map((i) => [i.id, i]));
  const isDecision = (i: Item | undefined) => !!i && !!findType(def, i.typeKey)?.traits.includes('decision');
  const refOf = (i: Item): DecisionRef => ({ id: i.id, ref: i.ref, title: i.title });
  const linksOf = linksByItem(links);
  const out = new Map<string, DecisionFollowUp>();
  for (const it of live.values()) {
    if (!isDecision(it)) continue;
    const cfg = configOf(raid, it.typeKey);
    const text = (key: string | undefined): string | null => {
      const field = findType(def, it.typeKey)?.fields.find((f) => f.key === key);
      return field ? displayValue(field, it.fields[field.key]).trim() || null : null;
    };
    const f: DecisionFollowUp = {
      due: decisionDue(findType(def, it.typeKey), it, cfg),
      owner: assigneeOf(def, it),
      review: dateIn(it, cfg?.reviewField),
      options: text(cfg?.optionsField),
      consequences: text(cfg?.consequencesField),
      replaces: [],
      replacedBy: [],
      replacing: [],
      actions: [],
    };
    for (const l of linksOf(it.id)) {
      const other = l.fromId === it.id ? live.get(l.toId) : l.toId === it.id ? live.get(l.fromId) : undefined;
      if (!other || other.id === it.id) continue;
      if (l.kind === SUPERSEDES_LINK_KIND && isDecision(other)) {
        const newer = l.fromId === it.id ? it : other;
        const category = stateCategory(def, newer.typeKey, newer.state);
        if (category === 'cancelled') continue;
        if (newer === it) f.replaces.push(refOf(other));
        else (category === 'done' ? f.replacedBy : f.replacing).push(refOf(other));
      } else if (l.kind === CHAIN_LINK_KIND && findType(def, other.typeKey)?.traits.includes('action')) {
        const category = stateCategory(def, other.typeKey, other.state);
        if (category !== 'cancelled' && !f.actions.some((a) => a.id === other.id)) f.actions.push({ ...refOf(other), done: category === 'done' });
      }
    }
    if (f.due || f.review || f.options || f.consequences || f.replaces.length + f.replacedBy.length + f.replacing.length + f.actions.length > 0) out.set(it.id, f);
  }
  return out;
}

/** Date limite d'une décision encore à prendre. */
export interface DecisionLimit {
  date: string;
  /** Jour passé : même règle que `decisionAlert`. */
  late: boolean;
}

/** Date limite (« À décider avant le ») d'une décision encore à prendre ; `null` pour une décision prise ou abandonnée, sans date, ou pour un autre élément. */
export function decisionLimit(def: MethodDefinition, raid: RaidConfig | null, item: Pick<Item, 'typeKey' | 'state' | 'fields'>, today: string): DecisionLimit | null {
  const type = findType(def, item.typeKey);
  if (!type?.traits.includes('decision')) return null;
  const date = decisionDue(type, item, configOf(raid, item.typeKey));
  const category = stateCategory(def, item.typeKey, item.state);
  return date && category !== 'done' && category !== 'cancelled' ? { date, late: date < today } : null;
}

/** Ce qui presse sur une décision : date limite dépassée (`late`) ou proche (`soon`), relecture à faire (`review`). */
export type DecisionAlert = { kind: 'late' | 'soon' | 'review'; days: number };

/** `days` : jours du calendrier, positifs pour un retard, une relecture passée ou une échéance à venir. */
export function decisionAlert(e: Pick<DecisionEntry, 'outcome' | 'followUp' | 'closed'>, today: string): DecisionAlert | null {
  const f = e.followUp;
  // Projet clôturé ou archivé : la décision reste une trace, plus personne ne peut la prendre ni la relire.
  if (!f || e.closed) return null;
  if (e.outcome === 'pending' && f.due) {
    const days = dayNumber(f.due) - dayNumber(today);
    if (days < 0) return { kind: 'late', days: -days };
    return days <= SOON_DAYS ? { kind: 'soon', days } : null;
  }
  if (e.outcome === 'taken' && f.review && f.review <= today && f.replacedBy.length === 0) return { kind: 'review', days: dayNumber(today) - dayNumber(f.review) };
  return null;
}

/** Retard d'une décision à prendre, comme le compte la personne (D-620). */
export const decisionLate = (e: Pick<DecisionEntry, 'followUp' | 'projectIds'>, today: string, count: LateCounter): Late =>
  count(e.followUp?.due ?? today, today, e.followUp?.owner, e.projectIds.length === 1 ? e.projectIds[0] : null);

export interface DecisionCounts {
  pending: number;
  late: number;
  review: number;
}

export function decisionCounts(entries: readonly DecisionEntry[], today: string): DecisionCounts {
  const alerts = entries.map((e) => decisionAlert(e, today)?.kind);
  return { pending: entries.filter((e) => e.outcome === 'pending' && !e.closed).length, late: alerts.filter((a) => a === 'late').length, review: alerts.filter((a) => a === 'review').length };
}

/** Action proposée : le titre de la décision et ses conséquences ; ni personne ni échéance inventées. `null` : geste impossible. */
export function decisionActionDraft(def: MethodDefinition, e: Pick<DecisionEntry, 'ref' | 'title' | 'followUp'>): ItemDraft | null {
  const lines = [`Pour appliquer la décision ${e.ref} « ${e.title} ».`, e.followUp?.consequences ?? ''];
  return firstDraft(actionTypeKeys(def).map((k) => linkedDraft(def, k, `Appliquer la décision ${e.ref} : ${e.title}`, lines)));
}

/** Nouvelle décision proposée pour en remplacer une : même titre, à instruire ; la personne écrit le reste. `null` : geste impossible. */
export const replacementDraft = (def: MethodDefinition, e: Pick<DecisionEntry, 'ref' | 'title'>, typeKey: string): ItemDraft | null =>
  linkedDraft(def, typeKey, e.title, [`Remplace la décision ${e.ref} « ${e.title} ».`]);

/**
 * Rappels : décisions prises à relire dans les prochains jours. Une décision à prendre est déjà dans le groupe des décisions ; une décision
 * remplacée ne se relit plus (`links` : les liens de remplacement du projet, lus par l'appelant quand une relecture approche).
 */
export function decisionReviewDeadlines(def: MethodDefinition, items: readonly Item[], today: string, _calOf: CalendarOfPerson | null, links: readonly Link[] = []): ModuleDeadline[] {
  const raid = resolveRaidConfig(def).config;
  if (!raid?.decisions?.some((d) => d.reviewField)) return [];
  const taken = new Set(items.filter((i) => !i.deletedAt && !i.copy && stateCategory(def, i.typeKey, i.state) === 'done').map((i) => i.id));
  const replaced = new Set(links.filter((l) => l.kind === SUPERSEDES_LINK_KIND && taken.has(l.fromId)).map((l) => l.toId));
  return items.flatMap((item): ModuleDeadline[] => {
    if (!taken.has(item.id) || replaced.has(item.id)) return [];
    const date = dateIn(item, configOf(raid, item.typeKey)?.reviewField);
    return date && dayNumber(date) - dayNumber(today) <= SOON_DAYS ? [{ item, date, title: `Décision à relire : ${item.title}` }] : [];
  });
}
