/**
 * Avancement réel d'une tâche (D-333 ; UC-16, UC-19 ; suite de D-323 et D-329), comme le suivi de Microsoft Project : noyau pur, sans base, sans
 * horloge (le jour du poste est toujours un paramètre), sans exception.
 *
 * Trois valeurs par élément : **pourcentage achevé** (entier de 0 à 100), **début réel**, **fin réelle** (AAAA-MM-JJ). Règles, refusées avec une
 * phrase simple, jamais corrigées en silence (la vue propose les valeurs de Microsoft Project, la personne valide) :
 * - une fin réelle exige un début réel, le même jour ou avant ;
 * - une fin réelle vaut 100 % ; 100 % exige une fin réelle (Microsoft Project la met alors à la fin prévue : la vue la propose) ;
 * - un pourcentage au-dessus de 0 exige un début réel (Microsoft Project le met au début prévu : la vue le propose) ; un début réel à 0 % est permis
 *   (commencée, rien d'achevé encore) ;
 * - aucune date réelle après le jour du poste (le réel est ce qui s'est passé).
 *
 * Tâche récapitulative (parent) : son avancement n'est pas saisi, il se calcule depuis ses sous-tâches comme Microsoft Project (`rollupPercent`) :
 * pourcentage pondéré par la durée en jours de travail de chaque sous-tâche (une sous-tâche annulée ou sans dates ne compte pas).
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { isIsoDate } from './dates';
import { stateCategory } from './method-model';
import { MAX_DATE, MIN_DATE } from './workdays';

export interface ActualProgress {
  percentComplete: number;
  actualStart: string | null;
  actualEnd: string | null;
}

export const PERCENT_RANGE_MESSAGE = 'Le pourcentage achevé est un nombre entier de 0 à 100.';
export const DATE_MESSAGE = 'Cette date n’existe pas au calendrier.';
export const RANGE_MESSAGE = 'Une date réelle va du 1er janvier 2000 au 31 décembre 2999.';
export const END_WITHOUT_START_MESSAGE = 'Une fin réelle demande un début réel : indiquez d’abord le jour où la tâche a commencé.';
export const END_BEFORE_START_MESSAGE = 'La fin réelle ne peut pas précéder le début réel.';
export const END_NOT_FULL_MESSAGE = 'Une tâche qui a une fin réelle est achevée à 100 %.';
export const FULL_WITHOUT_END_MESSAGE = 'Une tâche achevée à 100 % a une fin réelle : indiquez le jour où elle s’est terminée.';
export const PERCENT_WITHOUT_START_MESSAGE = 'Une tâche avancée a un début réel : indiquez le jour où elle a commencé.';
export const FUTURE_MESSAGE = 'Une date réelle ne peut pas être après aujourd’hui : le réel est ce qui s’est déjà passé.';

export type ProgressCheck = { ok: true } | { ok: false; field: 'percentComplete' | 'actualStart' | 'actualEnd'; message: string };

/** Date réelle dans les bornes du calcul des jours de travail (2000 à 2999). */
export const inRange = (iso: string): boolean => iso >= MIN_DATE && iso <= MAX_DATE;

/** Contrôle des trois valeurs voulues, au jour du poste `today` (AAAA-MM-JJ). Le premier refus est rendu, avec le champ qu'il vise. */
export function checkProgress(p: ActualProgress, today: string): ProgressCheck {
  if (!Number.isInteger(p.percentComplete) || p.percentComplete < 0 || p.percentComplete > 100) return { ok: false, field: 'percentComplete', message: PERCENT_RANGE_MESSAGE };
  if (p.actualStart !== null && !isIsoDate(p.actualStart)) return { ok: false, field: 'actualStart', message: DATE_MESSAGE };
  if (p.actualEnd !== null && !isIsoDate(p.actualEnd)) return { ok: false, field: 'actualEnd', message: DATE_MESSAGE };
  // Bornes du calcul des jours de travail (relecture D-333) : hors de 2000 à 2999, le recalcul ne saurait pas placer la tâche.
  if (p.actualStart !== null && !inRange(p.actualStart)) return { ok: false, field: 'actualStart', message: RANGE_MESSAGE };
  if (p.actualEnd !== null && !inRange(p.actualEnd)) return { ok: false, field: 'actualEnd', message: RANGE_MESSAGE };
  if (p.actualEnd !== null && p.actualStart === null) return { ok: false, field: 'actualStart', message: END_WITHOUT_START_MESSAGE };
  if (p.actualEnd !== null && p.actualStart !== null && p.actualEnd < p.actualStart) return { ok: false, field: 'actualEnd', message: END_BEFORE_START_MESSAGE };
  if (p.actualEnd !== null && p.percentComplete !== 100) return { ok: false, field: 'percentComplete', message: END_NOT_FULL_MESSAGE };
  if (p.percentComplete === 100 && p.actualEnd === null) return { ok: false, field: 'actualEnd', message: FULL_WITHOUT_END_MESSAGE };
  if (p.percentComplete > 0 && p.actualStart === null) return { ok: false, field: 'actualStart', message: PERCENT_WITHOUT_START_MESSAGE };
  if (p.actualStart !== null && p.actualStart > today) return { ok: false, field: 'actualStart', message: FUTURE_MESSAGE };
  if (p.actualEnd !== null && p.actualEnd > today) return { ok: false, field: 'actualEnd', message: FUTURE_MESSAGE };
  return { ok: true };
}

/** Avancement saisi d'un élément (champs absents : rien de saisi). */
export function progressOf(item: { percentComplete?: number | undefined; actualStart?: string | undefined; actualEnd?: string | undefined }): ActualProgress {
  return { percentComplete: item.percentComplete ?? 0, actualStart: item.actualStart ?? null, actualEnd: item.actualEnd ?? null };
}

/** Élément dans un état « terminé » de sa méthode. */
export const isDone = (def: MethodDefinition, item: Pick<Item, 'typeKey' | 'state'>): boolean => stateCategory(def, item.typeKey, item.state) === 'done';

/**
 * Pourcentage montré, cumulé et exporté : un élément terminé vaut 100 %, quoi qu'on ait saisi avant (l'arbre, l'avancement du projet et le portefeuille le
 * comptent déjà ainsi : l'état fait foi) ; sinon, la valeur saisie. Lu à chaque affichage, jamais écrit : rouvrir l'élément rend sa valeur saisie.
 */
export const shownPercent = (def: MethodDefinition, item: Pick<Item, 'typeKey' | 'state' | 'percentComplete'>): number => (isDone(def, item) ? 100 : progressOf(item).percentComplete);

/** Rien de saisi (0 %, ni début ni fin réels) : l'élément ne garde aucune valeur. */
export const isEmptyProgress = (p: ActualProgress): boolean => p.percentComplete === 0 && p.actualStart === null && p.actualEnd === null;

/**
 * Valeurs que Microsoft Project met d'office quand on saisit un pourcentage (la vue les **propose**, la personne les garde ou les change) : au-dessus de
 * 0 % sans début réel, le début prévu ; à 100 % sans fin réelle, la fin prévue (jamais après `today` : alors aujourd'hui) ; une fin réelle saisie sans
 * pourcentage (0 %) met 100 %. Une valeur déjà saisie n'est jamais remplacée.
 */
export function suggestProgress(p: ActualProgress, planned: { start: string; end: string } | null, today: string): ActualProgress {
  const out = { ...p };
  // Seulement sans pourcentage (0) : un pourcentage tapé n'est jamais remplacé, la règle le refuse au bon champ (relecture D-333).
  if (out.actualEnd !== null && out.percentComplete === 0) out.percentComplete = 100;
  if (out.percentComplete > 0 && out.actualStart === null && planned) out.actualStart = planned.start <= today ? planned.start : today;
  if (out.percentComplete === 100 && out.actualEnd === null && planned) {
    const end = planned.end <= today ? planned.end : today;
    out.actualEnd = out.actualStart !== null && end < out.actualStart ? out.actualStart : end;
  }
  return out;
}

/**
 * Pourcentage achevé d'une tâche récapitulative (Microsoft Project) : somme des durées achevées de ses sous-tâches divisée par la somme de leurs durées,
 * arrondie à l'entier ; `null` : aucune sous-tâche qui compte (sans durée connue).
 */
export function rollupPercent(children: readonly { percentComplete: number; duration: number }[]): number | null {
  let total = 0;
  let done = 0;
  for (const c of children) {
    if (!(c.duration > 0)) continue;
    total += c.duration;
    done += (c.duration * Math.min(100, Math.max(0, c.percentComplete))) / 100;
  }
  return total === 0 ? null : Math.round((done / total) * 100);
}
