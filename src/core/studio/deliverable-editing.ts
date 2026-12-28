/**
 * Édition des documents attendus dans le Studio (SM-17, UC-09, §7, §17) : fonctions pures sur la définition, sans React ni appel au
 * noyau. Identifiants neufs jamais tirés d'un libellé (ARB-I-12) ; le format 2 est écrit par le serveur à l'enregistrement
 * (`toFormat2`), avec ou sans document attendu (STU-05).
 *
 * Contrôles tenus ici, comme à la vérification : un document obligatoire ne dépend pas d'un point « pour information » (ARB-I-08), un
 * document ne cite qu'un point de son étape, une règle de la méthode qui cite un document en interdit le retrait (SM-22 les écrit).
 */
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import type { Deliverable, PointLevel } from '../contracts/method-v2';
import { METHOD_WRITE_LIMITS } from '../domain/method-validation';
import { newObjectType } from './editing';
import { methodElementIds, newMethodElementId } from './ids';

export interface DeliverablePatch {
  label?: string;
  description?: string | null;
  typeKey?: string;
  obligation?: 'required' | 'optional';
  /** Catégorie ; `null` : aucune. */
  category?: string | null;
  /** Point de la même étape qui le demande ; `null` : la sortie de l'étape (ou la clôture). */
  point?: string | null;
  /** Création d'office (D-767) ; `null` : à la main. */
  autoCreate?: Deliverable['autoCreate'] | null;
}

type Refusal = { refused: string };

const spaced = (n: number): string => n.toLocaleString('fr-FR').replace(/[  ]/g, ' ');
const LABEL_MAX = 120;

/** Sortes d'élément qui portent un document : celles qui ont le trait « document » ou « livrable », sinon toutes. */
export function documentTypes(def: MethodDefinition): ObjectTypeDef[] {
  const documents = def.objectTypes.filter((t) => t.traits.includes('document') || t.traits.includes('deliverable'));
  return documents.length > 0 ? documents : [...def.objectTypes];
}

/** Documents attendus d'une étape (`null` : fin du projet), dans l'ordre de la méthode. */
export function deliverablesAt(def: MethodDefinition, phaseKey: string | null): Deliverable[] {
  return (def.deliverables ?? []).filter((d) => d.phase === phaseKey);
}

/** Points qu'un document de l'étape peut citer : points de l'étape, puis sa sortie si elle porte un identifiant. */
export function pointChoices(def: MethodDefinition, phaseKey: string): { id: string; label: string; level: PointLevel }[] {
  const step = def.phases.find((p) => p.key === phaseKey);
  if (!step) return [];
  const points = (step.points ?? []).map((p) => ({ id: p.id, label: p.label, level: p.level }));
  const exit = step.exit?.id ? [{ id: step.exit.id, label: step.exit.label ?? 'Sortie de l’étape', level: 'required' as PointLevel }] : [];
  return [...points, ...exit];
}

const withDeliverables = (def: MethodDefinition, deliverables: Deliverable[]): MethodDefinition => ({ ...def, deliverables });

export function addDeliverable(def: MethodDefinition, phaseKey: string | null): { def: MethodDefinition; deliverableId: string } | Refusal {
  if (phaseKey !== null && !def.phases.some((p) => p.key === phaseKey)) return { refused: 'Cette étape n’existe plus.' };
  const existing = def.deliverables ?? [];
  if (existing.length >= METHOD_WRITE_LIMITS.deliverables) {
    return { refused: `Une méthode compte ${spaced(METHOD_WRITE_LIMITS.deliverables)} documents attendus au plus.` };
  }
  // D-753 : une méthode sans sorte de document reçoit la sienne ; la personne n'a rien à préparer ailleurs.
  const known = def.objectTypes.find((t) => t.traits.includes('document') || t.traits.includes('deliverable'));
  const type: ObjectTypeDef = known ?? { ...newObjectType(def, 'Document'), traits: ['document'] };
  let n = existing.length + 1;
  while (existing.some((d) => d.label === `Document ${n}`)) n += 1;
  const id = newMethodElementId('deliverable', methodElementIds(def));
  const entry: Deliverable = { id, label: `Document ${n}`, phase: phaseKey, typeKey: type.key, obligation: 'optional' };
  return { def: withDeliverables(known ? def : { ...def, objectTypes: [...def.objectTypes, type] }, [...existing, entry]), deliverableId: id };
}

export function updateDeliverable(def: MethodDefinition, id: string, patch: DeliverablePatch): { def: MethodDefinition } | Refusal {
  const current = (def.deliverables ?? []).find((d) => d.id === id);
  if (!current) return { refused: 'Ce document n’existe plus.' };
  const next: Deliverable = { ...current };
  if (patch.label !== undefined) next.label = patch.label.slice(0, LABEL_MAX);
  if (patch.description !== undefined) {
    if (patch.description === null || patch.description === '') delete next.description;
    else next.description = patch.description;
  }
  if (patch.typeKey !== undefined) {
    if (!def.objectTypes.some((t) => t.key === patch.typeKey)) return { refused: 'Cette sorte d’élément n’existe pas dans la méthode.' };
    next.typeKey = patch.typeKey;
  }
  if (patch.category !== undefined) {
    if (patch.category === null) delete next.category;
    else if (!(def.deliverableCategories ?? []).some((c) => c.id === patch.category)) return { refused: 'Cette catégorie n’existe pas.' };
    else next.category = patch.category;
  }
  if (patch.point !== undefined) {
    if (patch.point === null) delete next.point;
    else if (next.phase === null || !pointChoices(def, next.phase).some((p) => p.id === patch.point)) return { refused: 'Ce point de validation n’existe pas dans cette étape.' };
    else next.point = patch.point;
  }
  if (patch.obligation !== undefined) next.obligation = patch.obligation;
  if (patch.autoCreate === null) delete next.autoCreate;
  else if (patch.autoCreate !== undefined) next.autoCreate = patch.autoCreate;
  // ARB-I-08 : un point « pour information » n'arrête rien ; il ne peut pas demander un document obligatoire.
  if (next.obligation === 'required' && next.point !== undefined && next.phase !== null) {
    const asked = pointChoices(def, next.phase).find((p) => p.id === next.point);
    if (asked?.level === 'info') {
      return {
        refused: `Le document « ${next.label} » ne peut pas être obligatoire pour le point « ${asked.label} » : ce point est seulement pour information et n’arrête rien.`,
      };
    }
  }
  return { def: withDeliverables(def, (def.deliverables ?? []).map((d) => (d.id === id ? next : d))) };
}

export function removeDeliverable(def: MethodDefinition, id: string): { def: MethodDefinition } | Refusal {
  const rule = (def.conditionalRules ?? []).find((r) => r.then.some((e) => e.target.kind === 'deliverable' && e.target.id === id));
  if (rule) return { refused: `Ce document est cité par la règle de la méthode « ${rule.label} » : retirez d’abord cette règle.` };
  return { def: withDeliverables(def, (def.deliverables ?? []).filter((d) => d.id !== id)) };
}

export function addCategory(def: MethodDefinition, label: string): { def: MethodDefinition; categoryId: string } | Refusal {
  const name = label.trim().slice(0, LABEL_MAX);
  if (!name) return { refused: 'Donnez un nom à la catégorie.' };
  const existing = def.deliverableCategories ?? [];
  if (existing.some((c) => c.label.toLowerCase() === name.toLowerCase())) return { refused: `Une catégorie « ${name} » existe déjà.` };
  const categoryId = newMethodElementId('category', methodElementIds(def));
  return { def: { ...def, deliverableCategories: [...existing, { id: categoryId, label: name }] }, categoryId };
}

export function renameCategory(def: MethodDefinition, id: string, label: string): MethodDefinition {
  return { ...def, deliverableCategories: (def.deliverableCategories ?? []).map((c) => (c.id === id ? { ...c, label: label.slice(0, LABEL_MAX) } : c)) };
}

/** Retire une catégorie ; les documents qui l'avaient n'en ont plus (`released` : leurs libellés). */
export function removeCategory(def: MethodDefinition, id: string): { def: MethodDefinition; released: string[] } {
  const released: string[] = [];
  const deliverables = (def.deliverables ?? []).map((d) => {
    if (d.category !== id) return d;
    released.push(d.label);
    const { category: _c, ...rest } = d;
    return rest;
  });
  return { def: { ...def, deliverableCategories: (def.deliverableCategories ?? []).filter((c) => c.id !== id), ...(def.deliverables ? { deliverables } : {}) }, released };
}
