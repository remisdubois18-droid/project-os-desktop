/**
 * Après « Créer un livrable… » (rubrique Documents) : l'élément « Livrable » qui porte le document généré (audit du 16/12/2026,
 * FUN-N15, D-366). Règle : `core/documents/deliverable-item.ts` (`planDeliverableItem`). Création et lien en un lot (D-314) : tout ou
 * rien. Geste « sans React » (essais d'intégration), qui ne lève jamais : il rend ce qui a été fait, ou pourquoi rien ne l'a été.
 */
import type { Item, Link } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { DELIVERABLE_LINK_KIND, planDeliverableItem } from '../../../core/documents/deliverable-item';
import { findType } from '../../../core/domain/method-model';
import { atomicWhy, notSavedSentence, runAtomically, type Atomic } from '../../api/atomic';

/** Appels du geste (sans le client de l'écran, pour les essais d'intégration). */
export type AttachCall = {
  (method: 'items.list', params: { projectId: string }): Promise<Item[]>;
  (method: 'links.list', params: { projectId: string; kind: string }): Promise<Link[]>;
  (method: 'items.create', params: { projectId: string; typeKey: string; title: string; phase?: string }): Promise<Item>;
  (method: 'links.create', params: { projectId: string; fromId: string; toId: string; kind: string }): Promise<Link>;
};

export type AttachResult =
  | { kind: 'none' }
  | { kind: 'linked' | 'link' | 'create'; item: Item; typeLabel: string }
  | { kind: 'failed'; message: string };

/** Phrase de l'écran pour le résultat (bandeau du document généré) ; `null` quand il n'y a rien à dire. */
export function attachSentence(r: AttachResult, documentState: string): string | null {
  switch (r.kind) {
    case 'none':
      return null;
    case 'failed':
      return `Le livrable n’a pas pu être relié à ce document : ${r.message} Créez-le dans la rubrique « Livrables » et reliez-le au document depuis sa fiche.`;
    default: {
      const what = `${r.item.ref} « ${r.item.title} »`;
      const head = r.kind === 'create' ? `Le livrable ${what} est créé dans la rubrique « Livrables » et relié à ce document.` : `Ce document est relié au livrable ${what} de la rubrique « Livrables ».`;
      return `${head} Passer ce document à « ${documentState} » valide le livrable pour le jalon, sans autre saisie.`;
    }
  }
}

export async function attachDeliverable(
  call: AttachCall,
  atomic: Atomic<AttachCall> | undefined,
  p: { def: MethodDefinition; projectId: string; documentId: string; title: string },
): Promise<AttachResult> {
  try {
    const [items, links] = await Promise.all([call('items.list', { projectId: p.projectId }), call('links.list', { projectId: p.projectId, kind: DELIVERABLE_LINK_KIND })]);
    const plan = planDeliverableItem(p.def, items, links, p.documentId, p.title);
    if (plan.kind === 'none') return { kind: 'none' };
    if (plan.kind === 'linked') return { kind: 'linked', item: plan.item, typeLabel: findType(p.def, plan.item.typeKey)?.label ?? plan.item.typeKey };
    const run = async (c: AttachCall): Promise<{ item: Item | null; linked: boolean }> => {
      const item = plan.kind === 'link' ? plan.item : await c('items.create', { projectId: p.projectId, typeKey: plan.type.key, title: plan.title, ...(plan.phase !== null ? { phase: plan.phase } : {}) });
      await c('links.create', { projectId: p.projectId, fromId: item.id, toId: p.documentId, kind: DELIVERABLE_LINK_KIND });
      return { item, linked: true };
    };
    const { result, rolledBack, why } = await runAtomically(atomic, call, run, (r) => r.linked);
    if (rolledBack || !result.item) return { kind: 'failed', message: notSavedSentence(why ?? 'échec inattendu') };
    return { kind: plan.kind, item: result.item, typeLabel: findType(p.def, result.item.typeKey)?.label ?? result.item.typeKey };
  } catch (e) {
    return { kind: 'failed', message: notSavedSentence(atomicWhy(e)) };
  }
}
