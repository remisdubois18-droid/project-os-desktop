/**
 * Écritures de la vue Gantt et leur annulation (BAO-3), par les méthodes existantes seulement : `items.get`, `items.update` (avec `rev`), `links.create`,
 * `links.delete`. Aucune méthode nouvelle, aucun contrat modifié ; l'historique du projet inscrit déjà chaque écriture. Sans React, `call` injecté,
 * ne lève jamais : un échec revient en texte.
 *
 * Annulation (modèle de `views/automation-undo.ts`) : relire l'élément, comparer chaque champ à la valeur écrite, et réécrire l'ancienne valeur avec le
 * `rev` frais ; si un champ a changé depuis, rien n'est réécrit et la raison est dite. Un lien créé s'annule en le retirant ; un lien retiré s'annule en
 * le recréant (le serveur refuse toujours un cycle).
 */
import type { Item, Link } from '../../../../core/contracts/entities';
import { DEPENDENCY_KIND } from '../../../../core/portfolio/dependencies';
import { CHANGED_SINCE, LINK_EXISTS, LINK_GONE, LINK_SAME } from './gantt-messages';

/** Sous-ensemble de `call` employé ici (essais : un faux). */
export type GanttCall = {
  (method: 'items.get', params: { id: string }): Promise<Item>;
  (method: 'items.update', params: { id: string; rev: number; fields: Record<string, string | null> }): Promise<Item>;
  (method: 'links.create', params: { projectId: string; fromId: string; toId: string; kind: string }): Promise<Link>;
  (method: 'links.delete', params: { id: string }): Promise<null>;
};

export type Outcome<T> = { ok: true; value: T } | { ok: false; why: string };

const why = (e: unknown): string => (typeof (e as { message?: unknown })?.message === 'string' ? (e as { message: string }).message : 'échec inattendu.');

/** Ce qu'il faut pour annuler un changement de dates. */
export interface DatesUndo {
  kind: 'dates';
  itemId: string;
  written: Record<string, string>;
  before: Record<string, string | null>;
}
export interface LinkCreatedUndo {
  kind: 'link-created';
  linkId: string;
}
export interface LinkDeletedUndo {
  kind: 'link-deleted';
  projectId: string;
  pred: string;
  succ: string;
}
export type GanttUndo = DatesUndo | LinkCreatedUndo | LinkDeletedUndo;

/**
 * Écrit les dates d'un élément avec son `rev` (le serveur refuse un `rev` dépassé). `onSaved` reçoit l'élément rendu par `items.update` (son `rev` neuf) :
 * la vue le garde pour qu'un second geste rapide parte du bon `rev` avant que la liste des éléments soit relue (I1, relance 1).
 */
export async function writeDates(
  call: GanttCall,
  item: Pick<Item, 'id' | 'rev'>,
  fields: Record<string, string>,
  before: Record<string, string | null>,
  onSaved?: (saved: Item) => void,
): Promise<Outcome<DatesUndo>> {
  try {
    const saved = await call('items.update', { id: item.id, rev: item.rev, fields });
    if (saved && onSaved) onSaved(saved);
    return { ok: true, value: { kind: 'dates', itemId: item.id, written: { ...fields }, before: { ...before } } };
  } catch (e) {
    return { ok: false, why: why(e) };
  }
}

/** Crée le lien « `succ` dépend de `pred` » (fin → début). */
export async function createLink(call: GanttCall, a: { projectId: string; pred: string; succ: string; existing: readonly { pred: string; succ: string }[] }): Promise<Outcome<LinkCreatedUndo & { link: Link }>> {
  if (a.pred === a.succ) return { ok: false, why: LINK_SAME };
  if (a.existing.some((l) => l.pred === a.pred && l.succ === a.succ)) return { ok: false, why: LINK_EXISTS };
  try {
    const link = await call('links.create', { projectId: a.projectId, fromId: a.succ, toId: a.pred, kind: DEPENDENCY_KIND });
    return { ok: true, value: { kind: 'link-created', linkId: link.id, link } };
  } catch (e) {
    return { ok: false, why: why(e) };
  }
}

/** Retire un lien de dépendance. */
export async function deleteLink(call: GanttCall, a: { projectId: string; linkId: string; pred: string; succ: string }): Promise<Outcome<LinkDeletedUndo>> {
  try {
    await call('links.delete', { id: a.linkId });
    return { ok: true, value: { kind: 'link-deleted', projectId: a.projectId, pred: a.pred, succ: a.succ } };
  } catch (e) {
    return { ok: false, why: why(e) };
  }
}

/** Annule le dernier changement ; `ok: false` avec la raison si l'annulation n'est pas possible ou échoue. `onSaved` : comme pour `writeDates`. */
export async function undoChange(call: GanttCall, undo: GanttUndo, onSaved?: (saved: Item) => void): Promise<Outcome<null>> {
  try {
    if (undo.kind === 'dates') {
      const fresh = await call('items.get', { id: undo.itemId });
      if (fresh.deletedAt) return { ok: false, why: 'l’élément est supprimé' };
      for (const [key, value] of Object.entries(undo.written)) {
        const now = fresh.fields[key];
        if ((typeof now === 'string' ? now : null) !== value) return { ok: false, why: CHANGED_SINCE };
      }
      const saved = await call('items.update', { id: undo.itemId, rev: fresh.rev, fields: { ...undo.before } });
      if (saved && onSaved) onSaved(saved);
      return { ok: true, value: null };
    }
    if (undo.kind === 'link-created') {
      await call('links.delete', { id: undo.linkId });
      return { ok: true, value: null };
    }
    await call('links.create', { projectId: undo.projectId, fromId: undo.succ, toId: undo.pred, kind: DEPENDENCY_KIND });
    return { ok: true, value: null };
  } catch (e) {
    const message = why(e);
    return { ok: false, why: undo.kind === 'link-created' && /introuvable|not.?found/i.test(message) ? LINK_GONE : message };
  }
}
