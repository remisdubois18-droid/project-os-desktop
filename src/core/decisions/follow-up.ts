/**
 * Suite d'une décision (D-572, UC-17) : date limite, date de relecture, options étudiées, conséquences, remplacement par une autre
 * décision et actions qui en découlent. Les champs sont désignés par `modules.raid.decisions` ; le remplacement est un lien
 * (`supersedes`, de la nouvelle décision vers l'ancienne) qui ne vaut qu'une fois la nouvelle prise. L'ancienne n'est jamais modifiée.
 * Fonctions pures.
 */
import type { Item, Link } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { dayNumber, isIsoDate } from '../domain/dates';
import { displayValue } from '../domain/fields';
import { findType, roleField, stateCategory } from '../domain/method-model';
import { resolveRaidConfig, type RaidConfig, type RaidDecisionConfig } from '../raid/config';
import { CHAIN_LINK_KIND } from '../raid/treatments';
import type { ModuleDeadline } from '../reminders/module-deadlines';
import { SOON_DAYS, type CalendarOfPerson } from '../reminders/work';
import type { DecisionEntry, DecisionMeeting } from './index';

/** Lien « remplace » : de la nouvelle décision vers l'ancienne. */
export const SUPERSEDES_LINK_KIND = 'supersedes';

export type DecisionRef = DecisionMeeting;

export interface DecisionFollowUp {
  due: string | null;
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
const dateIn = (item: Item, key: string | undefined): string | null => {
  const v = key ? item.fields[key] : undefined;
  return isIsoDate(v) ? v : null;
};

/** Suites par décision ; une décision sans rien à dire n'a pas d'entrée. */
export function decisionFollowUps(def: MethodDefinition, raid: RaidConfig | null, items: readonly Item[], links: readonly Link[]): Map<string, DecisionFollowUp> {
  const live = new Map(items.filter((i) => !i.deletedAt && !i.copy).map((i) => [i.id, i]));
  const isDecision = (i: Item | undefined) => !!i && !!findType(def, i.typeKey)?.traits.includes('decision');
  const refOf = (i: Item): DecisionRef => ({ id: i.id, ref: i.ref, title: i.title });
  const out = new Map<string, DecisionFollowUp>();
  for (const it of live.values()) {
    if (!isDecision(it)) continue;
    const cfg = configOf(raid, it.typeKey);
    const text = (key: string | undefined): string | null => {
      const field = findType(def, it.typeKey)?.fields.find((f) => f.key === key);
      return field ? displayValue(field, it.fields[field.key]).trim() || null : null;
    };
    const f: DecisionFollowUp = {
      due: dateIn(it, cfg?.dueField),
      review: dateIn(it, cfg?.reviewField),
      options: text(cfg?.optionsField),
      consequences: text(cfg?.consequencesField),
      replaces: [],
      replacedBy: [],
      replacing: [],
      actions: [],
    };
    for (const l of links) {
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

/** Ce qui presse sur une décision : date limite dépassée (`late`) ou proche (`soon`), relecture à faire (`review`). */
export type DecisionAlert = { kind: 'late' | 'soon' | 'review'; days: number };

/** `days` : jours du calendrier, positifs pour un retard, une relecture passée ou une échéance à venir. */
export function decisionAlert(e: Pick<DecisionEntry, 'outcome' | 'followUp'>, today: string): DecisionAlert | null {
  const f = e.followUp;
  if (!f) return null;
  if (e.outcome === 'pending' && f.due) {
    const days = dayNumber(f.due) - dayNumber(today);
    if (days < 0) return { kind: 'late', days: -days };
    return days <= SOON_DAYS ? { kind: 'soon', days } : null;
  }
  if (e.outcome === 'taken' && f.review && f.review <= today && f.replacedBy.length === 0) return { kind: 'review', days: dayNumber(today) - dayNumber(f.review) };
  return null;
}

export interface DecisionCounts {
  pending: number;
  late: number;
  review: number;
}

export function decisionCounts(entries: readonly DecisionEntry[], today: string): DecisionCounts {
  const alerts = entries.map((e) => decisionAlert(e, today)?.kind);
  return { pending: entries.filter((e) => e.outcome === 'pending').length, late: alerts.filter((a) => a === 'late').length, review: alerts.filter((a) => a === 'review').length };
}

/** Types d'action proposés pour appliquer une décision. */
export const decisionActionTypes = (def: MethodDefinition): { key: string; label: string }[] =>
  def.objectTypes.filter((t) => t.traits.includes('action') && !t.traits.includes('decision')).map((t) => ({ key: t.key, label: t.label }));

const TITLE_MAX = 500;
const bounded = (t: string) => (t.length > TITLE_MAX ? `${t.slice(0, TITLE_MAX - 1)}…` : t);

/** Action proposée : le titre de la décision et ses conséquences ; ni personne ni échéance inventées. */
export function decisionActionDraft(def: MethodDefinition, e: Pick<DecisionEntry, 'ref' | 'title' | 'followUp'>, typeKey: string) {
  const description = roleField(findType(def, typeKey), 'description');
  const lines = [`Pour appliquer la décision ${e.ref} « ${e.title} ».`, e.followUp?.consequences ?? ''].filter((x) => x !== '');
  return { typeKey, title: bounded(`Appliquer la décision ${e.ref} : ${e.title}`), fields: description ? { [description.key]: lines.join('\n') } : {} };
}

/** Nouvelle décision proposée pour en remplacer une : même titre, à instruire ; la personne écrit le reste. */
export function replacementDraft(def: MethodDefinition, e: Pick<DecisionEntry, 'ref' | 'title'>, typeKey: string) {
  const description = roleField(findType(def, typeKey), 'description');
  return { typeKey, title: bounded(e.title), fields: description ? { [description.key]: `Remplace la décision ${e.ref} « ${e.title} ».` } : {} };
}

/** Rappels : décisions prises à relire dans les prochains jours. Une décision à prendre est déjà dans le groupe des décisions. */
export function decisionReviewDeadlines(def: MethodDefinition, items: readonly Item[], today: string, _calOf: CalendarOfPerson | null): ModuleDeadline[] {
  const raid = resolveRaidConfig(def).config;
  if (!raid?.decisions?.some((d) => d.reviewField)) return [];
  return items.flatMap((item): ModuleDeadline[] => {
    if (item.deletedAt || item.copy || stateCategory(def, item.typeKey, item.state) !== 'done') return [];
    const date = dateIn(item, configOf(raid, item.typeKey)?.reviewField);
    return date && dayNumber(date) - dayNumber(today) <= SOON_DAYS ? [{ item, date, title: `Décision à relire : ${item.title}` }] : [];
  });
}
