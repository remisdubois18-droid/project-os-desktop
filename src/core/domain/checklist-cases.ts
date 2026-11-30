/**
 * Détails d'une case (T7b) : un responsable et une échéance facultatifs, la carte créée depuis la case. Règles pures : aucune
 * lecture, aucune écriture, **aucune lecture du jour** (« aujourd'hui » est toujours un paramètre : l'écran le donne, les essais
 * fixent une date).
 */
import type { FieldValues } from '../contracts/entities';
import type { ObjectTypeDef } from '../contracts/method';
import { CONTROL_CHARS, DIRECTION_CHARS, hasInvisibleChar } from './text';

/** Longueur maximale du nom d'un responsable. */
export const CASE_ASSIGNEE_MAX = 200;

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

export type DetailCheck<T> = { ok: true; value: T } | { ok: false; message: string };

/**
 * Responsable : blancs de bord retirés, vide = aucun, 200 signes au plus. Un caractère invisible ou trompeur est refusé (`hasInvisibleChar`,
 * CH-12), sauf pour le responsable déjà gardé (`kept`, comparé après `trim()` : l'écran le renvoie avec l'échéance) ; au rejeu (`replayed`),
 * seuls contrôles et marques de direction sont refusés (B2, B3 de D-274).
 */
export function normalizeAssignee(raw: string | null, { replayed = false, kept = null }: { replayed?: boolean; kept?: string | null } = {}): DetailCheck<string | null> {
  if (raw === null) return { ok: true, value: null };
  const value = raw.trim();
  if (value === '') return { ok: true, value: null };
  if (value !== kept && (replayed ? CONTROL_CHARS.test(value) || DIRECTION_CHARS.test(value) : hasInvisibleChar(value))) return { ok: false, message: 'Le nom du responsable contient un caractère qui ne peut pas s’écrire.' };
  if (value.length > CASE_ASSIGNEE_MAX) return { ok: false, message: `Le nom du responsable fait ${CASE_ASSIGNEE_MAX} signes au plus.` };
  return { ok: true, value };
}

/** Date valide au format AAAA-MM-JJ (le 31 février est refusé). */
export function isValidDay(value: string): boolean {
  const m = DAY.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1) return false;
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return d <= last;
}

/** Échéance : vide = aucune ; sinon une date AAAA-MM-JJ valide, sans heure. */
export function normalizeDueOn(raw: string | null): DetailCheck<string | null> {
  if (raw === null) return { ok: true, value: null };
  const value = raw.trim();
  if (value === '') return { ok: true, value: null };
  if (!isValidDay(value)) return { ok: false, message: 'L’échéance doit être une date valide, au format année-mois-jour.' };
  return { ok: true, value };
}

/** Une case non cochée dont l'échéance est passée est « en retard » (`today` injecté, AAAA-MM-JJ ; le jour même n'est pas en retard). */
export function isCaseLate(c: { done: boolean; dueOn: string | null }, today: string): boolean {
  return !c.done && c.dueOn !== null && c.dueOn < today;
}

/** Nombre de cases en retard d'après les échéances des cases non cochées. */
export function lateCount(dues: readonly string[], today: string): number {
  return dues.filter((d) => d < today).length;
}

/* ------------------------------------------------------------------------------------------------ Conversion en carte */

export interface CaseToCardPlan {
  typeKey: string;
  /** Le texte de la case, tel quel (500 signes au plus pour 2 000 admis : aucune coupe). */
  title: string;
  fields: FieldValues;
  /** `due` : rôle d'échéance de tâche (compte au cockpit) ; `date` : date de carte ; `none` : le type n'a aucun des deux ; `empty` : la case n'a pas d'échéance. */
  dueRole: 'due' | 'date' | 'none' | 'empty';
  assigneeCopied: boolean;
}

/**
 * Plan de la carte créée depuis une case : même type que la carte d'origine, titre = texte de la case, le responsable dans le champ du
 * rôle `assignee`, l'échéance dans celui du rôle `due`, à défaut `date`, à défaut rien (et l'écran le dit). Aucune autre donnée.
 */
export function planCaseToCard(type: ObjectTypeDef, c: { text: string; assignee: string | null; dueOn: string | null }): CaseToCardPlan {
  const fields: FieldValues = {};
  const roles = type.roles ?? {};
  let assigneeCopied = false;
  if (c.assignee !== null && roles.assignee) {
    fields[roles.assignee] = c.assignee;
    assigneeCopied = true;
  }
  let dueRole: CaseToCardPlan['dueRole'] = 'empty';
  if (c.dueOn !== null) {
    const key = roles.due ?? roles.date;
    if (key) {
      fields[key] = c.dueOn;
      dueRole = roles.due ? 'due' : 'date';
    } else dueRole = 'none';
  }
  return { typeKey: type.key, title: c.text, fields, dueRole, assigneeCopied };
}
