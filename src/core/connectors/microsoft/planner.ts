/**
 * Tâches Microsoft Planner (D-358 ; US-039, constat INT-01) : lecture des plans, compartiments et tâches rendus par
 * Microsoft Graph, et valeurs proposées pour l'action créée dans un projet. Fonctions pures, sans réseau. Lecture seule :
 * rien n'est écrit dans Planner.
 */

import { receivedTitle } from '../../domain/text';

/** Origine d'un élément repris de Planner (`Provenance.externalSource`) : sert à ne jamais reproposer une tâche déjà reprise. */
export const PLANNER_SOURCE = 'microsoft-planner';
export const PLANNER_TOOL = 'Microsoft Planner';
/** Tâches lues au plus dans un plan, et plans rendus au plus. */
export const PLANNER_MAX_TASKS = 2_000;
export const PLANNER_MAX_PLANS = 200;

export interface PlannerPlan {
  id: string;
  title: string;
}

export interface PlannerTask {
  id: string;
  title: string;
  bucketId: string | null;
  /** 0 (non commencée), 1 à 99 (en cours), 100 (terminée). */
  percentComplete: number;
  /** Échéance : jour civil dans le fuseau du poste (`AAAA-MM-JJ`), `null` sans échéance. */
  due: string | null;
  start: string | null;
}

const text = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() !== '' && v.length <= max ? v : null);

export function readPlan(raw: unknown): PlannerPlan | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const id = text(o.id, 200);
  const title = receivedTitle(text(o.title, 500) ?? '');
  return id && title ? { id, title } : null;
}

/** Jour civil d'un instant de Graph dans un fuseau (Planner range une date choisie à minuit de ce fuseau, en UTC). */
export function plannerDay(v: unknown, timeZone: string): string | null {
  const raw = text(v, 64);
  if (!raw) return null;
  const t = Date.parse(raw);
  if (Number.isNaN(t)) return null;
  try {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(t));
    const get = (k: string) => parts.find((p) => p.type === k)?.value ?? '';
    return `${get('year')}-${get('month')}-${get('day')}`;
  } catch {
    return new Date(t).toISOString().slice(0, 10);
  }
}

/** Tâche lue ; `null` s'il manque son identifiant ou son titre. */
export function readTask(raw: unknown, timeZone: string): PlannerTask | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const id = text(o.id, 200);
  const title = receivedTitle(text(o.title, 500) ?? '');
  if (!id || !title) return null;
  const pc = typeof o.percentComplete === 'number' && Number.isFinite(o.percentComplete) ? Math.min(100, Math.max(0, Math.round(o.percentComplete))) : 0;
  return { id, title, bucketId: text(o.bucketId, 200), percentComplete: pc, due: plannerDay(o.dueDateTime, timeZone), start: plannerDay(o.startDateTime, timeZone) };
}

export const plannerProgress = (pc: number): string => (pc >= 100 ? 'terminée' : pc > 0 ? 'en cours' : 'non commencée');

/** Texte de description de l'action créée : d'où elle vient, sans rien inventer. */
export function plannerDescription(task: PlannerTask, planTitle: string, bucketName: string | null): string {
  return `Reprise de Microsoft Planner : plan « ${planTitle} »${bucketName ? `, compartiment « ${bucketName} »` : ''}. Avancement dans Planner au moment de la reprise : ${plannerProgress(task.percentComplete)}.`;
}
