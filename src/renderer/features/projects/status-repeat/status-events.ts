/**
 * Petit canal propre à BAO-18 (étape A), côté écran, sans React : « action passée à un statut terminé ». Même forme que `views/automation-events.ts`
 * (`publishCardEvent`), mais **à part** : aucun genre n'est ajouté à `CARD_EVENTS` (contrat de T11). Publié par la fiche, la liste et le Kanban juste après un
 * changement de statut fait par la personne ; jamais pour ce qu'un poste reçoit d'un autre, ni par une écriture de la suite elle-même (appels directs).
 * La forme est vérifiée (une forme hostile n'est remise à personne). L'abonné décide si le statut atteint est de catégorie « terminé ».
 */
import type { StatusUndoInfo } from './status-repeat-run';

export interface StatusReachedEvent {
  projectId: string;
  itemId: string;
  /** Statut atteint (clé de la méthode). */
  state: string;
}

export type StatusReachedListener = (event: StatusReachedEvent) => void;

const listeners = new Set<StatusReachedListener>();

const text = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 200;

/** Lit une forme reçue : `null` si elle est refusée. */
export function parseStatusReached(raw: unknown): StatusReachedEvent | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (Object.keys(r).some((k) => k !== 'projectId' && k !== 'itemId' && k !== 'state')) return null;
  if (!text(r.projectId) || !text(r.itemId) || !text(r.state)) return null;
  return { projectId: r.projectId, itemId: r.itemId, state: r.state };
}

/** Publie ; rend `false` si la forme est refusée (rien n'est remis). Un abonné qui lève n'empêche pas les autres ni le changement de statut. */
export function publishStatusReached(raw: unknown): boolean {
  const event = parseStatusReached(raw);
  if (event === null) return false;
  for (const l of [...listeners]) {
    try {
      l(event);
    } catch {
      /* un abonné défaillant ne bloque rien */
    }
  }
  return true;
}

export function subscribeStatusReached(listener: StatusReachedListener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Actions dont la fiche ouverte s'occupe elle-même : elle montre le résultat à sa place (D-564). */
const inSheet = new Map<string, number>();
export function claimRepeat(itemId: string): () => void {
  inSheet.set(itemId, (inSheet.get(itemId) ?? 0) + 1);
  return () => {
    const left = (inSheet.get(itemId) ?? 1) - 1;
    if (left > 0) inSheet.set(itemId, left);
    else inSheet.delete(itemId);
  };
}
export const isRepeatClaimed = (itemId: string): boolean => inSheet.has(itemId);

/**
 * Publie pour un geste qui porte déjà son « Annuler » (liste, Kanban) et rend l'action suivante que ce geste a fait créer, pour la défaire avec
 * lui. Le lien est celui du geste, pas de l'action : décocher puis annuler ne défait pas l'avance d'un geste d'avant.
 */
let publishing: { itemId: string; made: Promise<StatusUndoInfo | null> } | null = null;
export function publishUndoable(event: StatusReachedEvent): Promise<StatusUndoInfo | null> {
  const mine = { itemId: event.itemId, made: Promise.resolve<StatusUndoInfo | null>(null) };
  publishing = mine;
  publishStatusReached(event);
  publishing = null;
  return mine.made;
}
/** Range la création en cours, pendant la publication ; rend `false` si aucun geste ne la porte (elle a alors son propre « Annuler »). */
export function keepAdvance(itemId: string, made: Promise<StatusUndoInfo | null>): boolean {
  if (publishing?.itemId !== itemId) return false;
  publishing.made = made;
  return true;
}

/** Nombre d'abonnés (essais). */
export const statusReachedSubscribers = (): number => listeners.size;
