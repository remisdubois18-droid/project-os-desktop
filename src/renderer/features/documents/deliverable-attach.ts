/**
 * Après « Créer un livrable… » (rubrique Documents) : l'élément « Livrable » qui porte le document généré (audit du 16/12/2026,
 * FUN-N15, D-366). Règle : `core/documents/deliverable-item.ts` (`planDeliverableItem`). Création et lien en un lot (D-314) : tout ou
 * rien. Geste « sans React » (essais d'intégration), qui ne lève jamais : il rend ce qui a été fait, ou pourquoi rien ne l'a été.
 */
import type { Item, Link } from '../../../core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { DELIVERABLE_LINK_KIND, documentDeliverableType, isBacklogType, planDeliverableItem } from '../../../core/documents/deliverable-item';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { atomicWhy, notSavedSentence, runAtomically, type Atomic } from '../../api/atomic';

/** Appels du geste (sans le client de l'écran, pour les essais d'intégration). */
export type AttachCall = {
  (method: 'items.list', params: { projectId: string }): Promise<Item[]>;
  (method: 'links.list', params: { projectId: string; kind: string }): Promise<Link[]>;
  (method: 'items.create', params: { projectId: string; typeKey: string; title: string; phase?: string }): Promise<Item>;
  (method: 'links.create', params: { projectId: string; fromId: string; toId: string; kind: string }): Promise<Link>;
};

/** Mots de la méthode pour le type relié : son nom, celui de sa rubrique, son statut « terminé ». */
interface TypeWords {
  label: string;
  plural: string;
  done: string;
}

export type AttachResult =
  | { kind: 'none' }
  | { kind: 'linked' | 'link' | 'create'; item: Item; type: TypeWords }
  | { kind: 'backlog'; type: TypeWords }
  | { kind: 'failed'; message: string; type?: TypeWords };

/** Nom du premier statut « terminé » d'un type dans sa méthode (« Validé », « Fourni »…). */
export const doneStateLabel = (def: MethodDefinition, typeKey: string): string => findWorkflow(def, typeKey)?.states.find((s) => s.category === 'done')?.label ?? 'Terminé';

const wordsOf = (def: MethodDefinition, type: ObjectTypeDef): TypeWords => ({ label: type.label, plural: type.pluralLabel, done: doneStateLabel(def, type.key) });
const wordsOfItem = (def: MethodDefinition, item: Item): TypeWords => {
  const type = findType(def, item.typeKey);
  return type ? wordsOf(def, type) : { label: item.typeKey, plural: item.typeKey, done: 'Terminé' };
};
const backlogSentence = (type: TypeWords) => `Aucun élément n’est créé dans « ${type.plural} » pour ce document : cette rubrique sert au travail à planifier, pas aux documents.`;

/** Ce que « Créer ce livrable » fera en plus du document, dit d'avance ; `null` : la méthode n'a aucun type « Livrable ». */
export function deliverablePromise(def: MethodDefinition, docTypeKey: string): string | null {
  const type = documentDeliverableType(def);
  if (!type) return null;
  const words = wordsOf(def, type);
  if (isBacklogType(def, type)) return backlogSentence(words);
  return `Un élément « ${words.label} » du même nom est créé dans la rubrique « ${words.plural} » et relié au document, ou retrouvé s’il est encore ouvert. Passer le document à « ${doneStateLabel(def, docTypeKey)} » fait aussi passer cet élément à « ${words.done} » pour le jalon.`;
}

/** Phrase de l'écran pour le résultat (bandeau du document généré) ; `null` quand il n'y a rien à dire. */
export function attachSentence(r: AttachResult, documentState: string): string | null {
  switch (r.kind) {
    case 'none':
      return null;
    case 'failed':
      return `Aucun élément n’a pu être relié à ce document : ${r.message}${r.type ? ` Créez-le dans la rubrique « ${r.type.plural} » et reliez-le au document depuis sa fiche.` : ''}`;
    case 'backlog':
      return backlogSentence(r.type);
    default: {
      const what = `l’élément ${r.item.ref} « ${r.item.title} »`;
      const head = r.kind === 'create' ? `L${what.slice(1)} est créé dans la rubrique « ${r.type.plural} » et relié à ce document.` : `Ce document est relié à ${what} de la rubrique « ${r.type.plural} ».`;
      return `${head} Passer ce document à « ${documentState} » fait aussi passer cet élément à « ${r.type.done} » pour le jalon, sans autre saisie.`;
    }
  }
}

export async function attachDeliverable(
  call: AttachCall,
  atomic: Atomic<AttachCall> | undefined,
  p: { def: MethodDefinition; projectId: string; documentId: string; title: string },
): Promise<AttachResult> {
  const type = documentDeliverableType(p.def);
  const failed = (message: string): AttachResult => ({ kind: 'failed', message, ...(type ? { type: wordsOf(p.def, type) } : {}) });
  try {
    const [items, links] = await Promise.all([call('items.list', { projectId: p.projectId }), call('links.list', { projectId: p.projectId, kind: DELIVERABLE_LINK_KIND })]);
    const plan = planDeliverableItem(p.def, items, links, p.documentId, p.title);
    if (plan.kind === 'none') return { kind: 'none' };
    if (plan.kind === 'backlog') return { kind: 'backlog', type: wordsOf(p.def, plan.type) };
    if (plan.kind === 'linked') return { kind: 'linked', item: plan.item, type: wordsOfItem(p.def, plan.item) };
    const run = async (c: AttachCall): Promise<{ item: Item | null; linked: boolean }> => {
      const item = plan.kind === 'link' ? plan.item : await c('items.create', { projectId: p.projectId, typeKey: plan.type.key, title: plan.title, ...(plan.phase !== null ? { phase: plan.phase } : {}) });
      await c('links.create', { projectId: p.projectId, fromId: item.id, toId: p.documentId, kind: DELIVERABLE_LINK_KIND });
      return { item, linked: true };
    };
    const { result, rolledBack, why } = await runAtomically(atomic, call, run, (r) => r.linked);
    if (rolledBack || !result.item) return failed(notSavedSentence(why ?? 'échec inattendu'));
    return { kind: plan.kind, item: result.item, type: wordsOfItem(p.def, result.item) };
  } catch (e) {
    return failed(notSavedSentence(atomicWhy(e)));
  }
}
