/**
 * Livrable porté par un document (audit du 16/12/2026, FUN-N15, D-366), en logique pure.
 *
 * « Créer un livrable… » (rubrique Documents) produit un document ; le jalon, lui, compte les éléments « Livrable » (trait
 * `deliverable`). Le lien entre les deux est un lien propre (`delivered_by`, du livrable vers le document, montré dans « Éléments reliés » des deux
 * fiches) :
 * - à la génération, l'écran relie le document à l'élément « Livrable » du même nom encore ouvert, ou en crée un (`planDeliverableItem`) ;
 * - quand un document passe à un état de catégorie « terminé » (sa validation), chaque livrable ouvert qui lui est relié et dont tous
 *   les documents reliés sont terminés passe au premier état « terminé » de son cycle (`deliverablesValidatedBy`), avec une trace qui
 *   nomme le document. Rien n'est fait à l'inverse : un document rouvert ne rouvre pas le livrable (décision humaine).
 */
import type { Item, Link } from '../contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { findState, findType, findWorkflow, stateCategory, typesWithTrait } from '../domain/method-model';

/**
 * Genre du lien livrable → document, propre à ce geste : un lien simple (`relates`) posé à la main ne valide jamais un livrable. Montré
 * par la fiche dans « Éléments reliés » (`ItemEditor.tsx`), nommé au Journal (`backup/audit.ts`).
 */
export const DELIVERABLE_LINK_KIND = 'delivered_by';

const hasTrait = (def: MethodDefinition, item: Item, trait: ObjectTypeDef['traits'][number]): boolean => !!findType(def, item.typeKey)?.traits.includes(trait);

/** Titre comparé sans casse, sans accents ni espaces en trop (« Note de cadrage » = « note  de cadrage »). */
export const sameTitle = (a: string, b: string): boolean => {
  const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('fr');
  return norm(a) === norm(b);
};

/** Éléments reliés à `itemId` par le lien livrable → document, dans les deux sens. */
function linkedIds(itemId: string, links: readonly Link[]): Set<string> {
  const ids = new Set<string>();
  for (const l of links) {
    if (l.kind !== DELIVERABLE_LINK_KIND) continue;
    if (l.fromId === itemId) ids.add(l.toId);
    else if (l.toId === itemId) ids.add(l.fromId);
  }
  ids.delete(itemId);
  return ids;
}

/**
 * Élément d'un carnet : il porte un nombre (points) et se range dans une période datée (sprint, itération). Il dit ce qui est à réaliser :
 * un document n'y a pas sa place (G-documents-5).
 */
export function isBacklogType(def: MethodDefinition, type: ObjectTypeDef): boolean {
  const dated = (key: string | undefined) => {
    const roles = key === undefined ? undefined : findType(def, key)?.roles;
    return !!roles?.start && !!roles.due;
  };
  return type.fields.some((f) => f.type === 'number') && type.fields.some((f) => f.type === 'reference' && dated(f.refType));
}

/** Type de l'élément qui porte un document : le premier type « Livrable » qui n'est pas un carnet ; à défaut, le premier. */
export function documentDeliverableType(def: MethodDefinition): ObjectTypeDef | undefined {
  const types = typesWithTrait(def, 'deliverable');
  return types.find((t) => !isBacklogType(def, t)) ?? types[0];
}

export type DeliverablePlan =
  /** La méthode n'a pas de type « Livrable » (trait `deliverable`) : rien à faire. */
  | { kind: 'none' }
  /** Le document est déjà relié à un livrable. */
  | { kind: 'linked'; item: Item }
  /** Livrable du même nom encore ouvert, pas encore relié à ce document : le relier. */
  | { kind: 'link'; item: Item }
  /** Aucun, et la méthode n'a qu'un carnet : rien n'y est créé pour un document. */
  | { kind: 'backlog'; type: ObjectTypeDef }
  /** Aucun : en créer un de ce type et ce titre, dans l'étape du document. */
  | { kind: 'create'; type: ObjectTypeDef; title: string; phase: string | null };

/**
 * Livrable à relier au document `documentId` généré par « Créer un livrable… » sous le nom `title` (nom du livrable choisi, pas le
 * titre du document que la personne a pu changer). Un livrable abandonné ou déjà validé n'est jamais repris : un nouveau est créé.
 */
export function planDeliverableItem(def: MethodDefinition, items: readonly Item[], links: readonly Link[], documentId: string, title: string): DeliverablePlan {
  const type = documentDeliverableType(def);
  const doc = items.find((i) => i.id === documentId);
  if (!type || !doc) return { kind: 'none' };
  const alive = items.filter((i) => !i.deletedAt && hasTrait(def, i, 'deliverable'));
  const already = linkedIds(documentId, links);
  const linked = alive.find((i) => already.has(i.id));
  if (linked) return { kind: 'linked', item: linked };
  const open = (i: Item) => {
    const c = stateCategory(def, i.typeKey, i.state);
    return c !== 'done' && c !== 'cancelled';
  };
  const same = alive.filter((i) => i.typeKey === type.key && open(i) && sameTitle(i.title, title)).sort((a, b) => a.ref.localeCompare(b.ref, 'fr', { numeric: true }))[0];
  if (same) return { kind: 'link', item: same };
  if (isBacklogType(def, type)) return { kind: 'backlog', type };
  return { kind: 'create', type, title, phase: doc.phase };
}

/**
 * Livrables que la validation du document `doc` valide : reliés par le lien `delivered_by`, ouverts (catégorie « à faire » ou « en
 * cours »), dont **tous** les documents reliés (non supprimés) sont terminés. `to` : premier état « terminé » du cycle du livrable ;
 * un cycle qui n'en a pas : livrable laissé tel quel.
 */
export function deliverablesValidatedBy(def: MethodDefinition, doc: Item, items: readonly Item[], links: readonly Link[]): { item: Item; to: string }[] {
  if (!hasTrait(def, doc, 'document') || stateCategory(def, doc.typeKey, doc.state) !== 'done') return [];
  const byId = new Map(items.map((i) => [i.id, i]));
  const out: { item: Item; to: string }[] = [];
  for (const id of linkedIds(doc.id, links)) {
    const item = byId.get(id);
    if (!item || item.deletedAt || !hasTrait(def, item, 'deliverable')) continue;
    const category = stateCategory(def, item.typeKey, item.state);
    if (category === 'done' || category === 'cancelled') continue;
    const docs = [...linkedIds(item.id, links)].map((d) => byId.get(d)).filter((d): d is Item => !!d && !d.deletedAt && hasTrait(def, d, 'document'));
    if (!docs.every((d) => stateCategory(def, d.typeKey, d.state) === 'done')) continue;
    const to = findWorkflow(def, item.typeKey)?.states.find((s) => s.category === 'done')?.key;
    if (to) out.push({ item, to });
  }
  return out.sort((a, b) => a.item.ref.localeCompare(b.item.ref, 'fr', { numeric: true }));
}

/** Trace laissée sur le livrable validé par son document. */
export function validatedByComment(def: MethodDefinition, doc: Item): string {
  const state = findState(findWorkflow(def, doc.typeKey), doc.state)?.label ?? doc.state ?? '';
  return `Validé par son document ${doc.ref} « ${doc.title} », passé à « ${state} ».`;
}
