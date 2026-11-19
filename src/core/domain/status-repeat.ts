/**
 * BAO-18, étape A — l'échéance qui se répète sur une **action à statuts** (UC-16 ; UC-36 et UC-42 en contrainte). Calcul pur, sans écriture.
 *
 * Réponse du propriétaire (D-259, Q1 élargie) : l'action suivante est une vraie action du projet (elle compte dans l'avancement, les retards, les rappels et
 * le tableau de bord) ; l'action terminée reste visible, avec son historique (jamais archivée, jamais changée) ; rien n'est créé sans le geste d'une personne.
 *
 * Le signal « terminée » est le **statut** de l'action (catégorie `done` de la méthode), changé par la personne là où il se change déjà ; le logiciel ne change
 * le statut d'aucune action. L'action suivante est une action neuve, au statut de départ de la méthode (posé par `items.create`). La cadence, les dates et la
 * façon de compter sont celles de l'échéance qui se répète d'une carte (T11b, `automation-dates.ts`) : rien de neuf.
 */
import type { FieldValues } from '../contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { advanceDates, advanceWorkdayDates, dueKeyOf, startKeyOf, type RepeatRule } from './automation-dates';
import { DUE_DAYS_UNREAD, type DueDaysOf, type DueDaysResult } from './automation-steps';
import { templateAssigneeOf } from './automation-repeat';
import { isIsoDate } from './dates';
import { findType, findWorkflow } from './method-model';

/** Refus de `automation.setDueRepeat` pour un type à statuts sans statut terminé (texte de la fiche BAO-18). */
export const NO_DONE_STATE = 'Ce type n’a pas de statut terminé : son échéance ne se répète pas.';
/** Refus de `automation.beginRun` (`sourceKind: 'due'`) pour une action à statuts qui n'est pas à un statut terminé. */
export const NOT_AT_DONE_STATE = 'L’action n’est pas à un statut terminé : l’échéance n’avance pas.';
/** Refus de `automation.setDueRepeat` pour un élément dont le type n'est pas dans la méthode du projet (BAO-18, relance 1). */
export const UNKNOWN_TYPE = 'Le type de cet élément n’est pas dans la méthode du projet : son échéance ne se répète pas.';
/** Refus de `automation.beginRun` (`sourceKind: 'due'`) dits « action » pour une action à statuts (une carte sans statuts garde ceux de T11b). */
export const ACTION_NOT_CARRIER = 'Cette action ne porte plus la répétition : rien n’a avancé.';
export const ACTION_DELETED = 'Cette action est supprimée : restaurez-la avant de la passer à un statut terminé.';
export const ACTION_DUE_CHANGED = 'L’échéance de l’action a changé : rien n’a avancé.';
export const STATUS_NOT_ON_BOARD = 'Ce type d’action n’est dans aucun tableau : son échéance ne se répète pas.';
export const STATUS_NO_DATE = 'L’échéance de l’action est vide ou invalide : l’échéance n’avance pas.';

/** Clés des statuts de catégorie « terminé » du type (vide : type sans statuts, ou sans statut terminé). */
export function doneStatesOf(def: MethodDefinition, typeKey: string): string[] {
  return (findWorkflow(def, typeKey)?.states ?? []).filter((s) => s.category === 'done').map((s) => s.key);
}

/** Vrai si le type a des statuts **et** au moins un statut de catégorie « terminé ». */
export function hasDoneState(def: MethodDefinition, typeKey: string): boolean {
  return doneStatesOf(def, typeKey).length > 0;
}

/** Vrai si `state` est un statut de catégorie « terminé » du type. */
export function isDoneStatus(def: MethodDefinition, typeKey: string, state: string | null): boolean {
  return state !== null && doneStatesOf(def, typeKey).includes(state);
}

/** Vrai si le type est à statuts (la section de BAO-18 le concerne ; une carte sans statuts garde celle de T11b). */
export function isStatusType(type: ObjectTypeDef | undefined): boolean {
  return !!type?.workflow;
}

/**
 * La section « Échéance qui se répète » s'applique-t-elle à ce type à statuts ? Il faut un tableau Kanban qui porte le type (la série reste une automatisation
 * du tableau, `view_key` obligatoire) et au moins un statut terminé. Rend le tableau, ou la phrase qui dit pourquoi pas.
 */
export function statusRepeatApplies(def: MethodDefinition, typeKey: string): { ok: true; viewKey: string } | { ok: false; why: string } {
  const type = findType(def, typeKey);
  if (!isStatusType(type)) return { ok: false, why: STATUS_NOT_ON_BOARD };
  const view = def.views.find((v) => v.kind === 'kanban' && v.typeKeys.includes(typeKey));
  if (!view) return { ok: false, why: STATUS_NOT_ON_BOARD };
  if (!hasDoneState(def, typeKey)) return { ok: false, why: NO_DONE_STATE };
  return { ok: true, viewKey: view.key };
}

export type NextActionPlan =
  | { ok: true; due: string; start: string | null; skipped: number; dueKey: string; startKey: string | null; counted?: { origin: string } }
  | { ok: false; why: string };

const ended = (why: string): string => (/[.!?…»]$/.test(why) ? why : `${why}.`);

/**
 * Dates de l'action suivante (sans rien écrire) : la cadence de la série appliquée à l'échéance de l'action terminée, comme pour une carte (T11b) ; « tous les N
 * jours de travail » compte avec les jours de la personne responsable de l'action suivante (valeur de l'action, sinon valeur par défaut du champ), sinon de l'équipe.
 */
export function planNextAction(def: MethodDefinition, item: { typeKey: string; fields: FieldValues }, rule: RepeatRule, today: string, days?: DueDaysOf): NextActionPlan {
  const type = findType(def, item.typeKey);
  const dueKey = dueKeyOf(type);
  const startKey = startKeyOf(type);
  if (!isStatusType(type) || !dueKey) return { ok: false, why: STATUS_NOT_ON_BOARD };
  const due = typeof item.fields[dueKey] === 'string' && isIsoDate(item.fields[dueKey]) ? (item.fields[dueKey] as string) : null;
  const start = startKey && typeof item.fields[startKey] === 'string' && isIsoDate(item.fields[startKey]) ? (item.fields[startKey] as string) : null;
  if (due === null) return { ok: false, why: STATUS_NO_DATE };
  if (rule.unit === 'workday') {
    if (!days) return { ok: false, why: ended(DUE_DAYS_UNREAD) };
    let found: DueDaysResult;
    try {
      found = days(templateAssigneeOf(def, item.typeKey, item.fields));
    } catch {
      return { ok: false, why: ended(DUE_DAYS_UNREAD) };
    }
    if (!found.ok) return { ok: false, why: ended(found.why) };
    const adv = advanceWorkdayDates(found.calendar, rule.every, due, start, today);
    if (!adv.ok) return { ok: false, why: adv.why };
    return { ok: true, due: adv.due, start: adv.start, skipped: adv.skipped, dueKey, startKey, counted: { origin: found.origin } };
  }
  const next = advanceDates(rule, due, start, today);
  if (!next) return { ok: false, why: STATUS_NO_DATE };
  return { ok: true, due: next.due, start: next.start, skipped: next.skipped, dueKey, startKey };
}

/** Champs de l'action suivante : ceux de l'action terminée, avec l'échéance (et le début) suivants. Le reste de la recette est celle de la copie (T5a). */
export function nextActionFields(fields: FieldValues, plan: { due: string; dueKey: string; start: string | null; startKey: string | null }): FieldValues {
  const out: FieldValues = { ...fields, [plan.dueKey]: plan.due };
  if (plan.startKey && plan.start !== null) out[plan.startKey] = plan.start;
  return out;
}

/**
 * « Créer l'action suivante » est-il proposé à l'ouverture de la fiche (action terminée ailleurs : autre écran, autre poste, import) ? Seulement si la série
 * est en service sur **cette** action, l'action est à un statut terminé avec une échéance valide, et cette échéance n'a jamais avancé (aucune occurrence,
 * même annulée : la clé série + échéance refuserait de toute façon une seconde avance). Les droits et la pause du projet se lisent à part.
 */
export function offerNextAction(a: {
  def: MethodDefinition;
  item: { id: string; typeKey: string; state: string | null; fields: FieldValues; deletedAt: string | null };
  repeat: { series: string; cardId: string; paused: boolean; archivedAt: string | null } | null;
  occurrences: readonly { series: string; cardId: string; dueOn: string }[];
  /** Exécutions récentes (`automation.list`) : une échéance déjà réclamée (même sans occurrence : création échouée, « Laisser », autre poste en cours) n'est plus proposée. */
  runs?: readonly { sourceKind: string; sourceId: string; occurrenceOn: string }[];
}): boolean {
  const { def, item, repeat } = a;
  if (!repeat || repeat.archivedAt !== null || repeat.paused || repeat.cardId !== item.id || item.deletedAt) return false;
  if (!isDoneStatus(def, item.typeKey, item.state)) return false;
  const dueKey = dueKeyOf(findType(def, item.typeKey));
  const due = dueKey ? item.fields[dueKey] : undefined;
  if (typeof due !== 'string' || !isIsoDate(due)) return false;
  if ((a.runs ?? []).some((r) => r.sourceKind === 'due' && r.sourceId === repeat.series && r.occurrenceOn === due)) return false;
  return !a.occurrences.some((o) => o.series === repeat.series && o.cardId === item.id && o.dueOn === due);
}
