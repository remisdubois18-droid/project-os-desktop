/**
 * Matériel reçu suivi dans un déploiement (D-782). La grille désigne un champ « lien » vers le matériel des achats ; le matériel lui-même,
 * sa remise et son numéro de série restent aux achats. Fonctions pures : rien n'est écrit, et rien ne se déduit d'une clé de type.
 */
import type { FieldValues, Item } from '../contracts/entities';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { formatDateFr, isIsoDate } from '../domain/dates';
import { isLinkField, linkedIds } from '../domain/link-fields';
import { findState, findType, findWorkflow } from '../domain/method-model';
import { resolveProcurementConfig } from '../procurement/config';
import { equipmentTypeKeys, quantityText } from '../procurement/follow-up';
import type { RolloutGrid } from './config';

/** Types du matériel que la méthode suit dans ses achats ; vide sans ce réglage. */
export const equipmentTypesOf = (def: MethodDefinition): string[] => equipmentTypeKeys(resolveProcurementConfig(def).config);

export const isEquipmentField = (field: FieldDef, types: readonly string[]): boolean => isLinkField(field) && field.refType !== undefined && types.includes(field.refType);

export interface LinkedEquipment {
  id: string;
  /** « Écran 24 pouces, ABC123 ». */
  name: string;
  /** Où il en est : en stock, remis, retiré. */
  words: string;
}

const textIn = (item: Item, key: string | undefined): string => {
  const v = key === undefined ? null : item.fields[key];
  return typeof v === 'string' ? v.trim() : '';
};

/** Lecture du matériel d'une méthode, préparée une fois pour toute la grille. */
export function equipmentReader(def: MethodDefinition): (item: Item) => LinkedEquipment & { status: 'stock' | 'handed' | 'retired' } {
  const configs = new Map((resolveProcurementConfig(def).config?.equipment ?? []).map((c) => [c.typeKey, c]));
  return (item) => {
    const cfg = configs.get(item.typeKey);
    const category = findState(findWorkflow(def, item.typeKey), item.state)?.category;
    const status = category === 'done' ? 'handed' : category === 'cancelled' ? 'retired' : 'stock';
    const day = textIn(item, cfg?.handoverField);
    const words = status === 'handed' ? (isIsoDate(day) ? `remis le ${formatDateFr(day)}` : 'remis') : status === 'retired' ? 'retiré' : 'reçu, pas encore remis';
    const quantity = cfg?.quantityField === undefined ? null : item.fields[cfg.quantityField];
    const title = typeof quantity === 'number' && quantity !== 1 ? `${item.title} × ${quantityText(quantity)}` : item.title;
    return { id: item.id, name: [title, textIn(item, cfg?.serialField)].filter(Boolean).join(', '), words, status };
  };
}

/** Matériel de chaque ligne de la grille, par ligne ; un matériel à la corbeille n'y est pas. */
export function equipmentByRow(def: MethodDefinition, grid: RolloutGrid, items: readonly Item[]): Map<string, LinkedEquipment[]> {
  const out = new Map<string, LinkedEquipment[]>();
  if (grid.equipmentField === undefined) return out;
  const read = equipmentReader(def);
  const known = new Map(items.filter((i) => !i.deletedAt).map((i) => [i.id, i]));
  for (const row of items) {
    if (row.typeKey !== grid.typeKey || row.deletedAt) continue;
    const linked = linkedIds(row.fields[grid.equipmentField]).flatMap((id) => (known.has(id) ? [read(known.get(id)!)] : []));
    if (linked.length > 0) out.set(row.id, linked);
  }
  return out;
}

/** Matériel en stock qu'aucune ligne de la grille ne suit encore, dans l'ordre des références. */
export function equipmentToFollow(def: MethodDefinition, grid: RolloutGrid, items: readonly Item[]): LinkedEquipment[] {
  const field = findType(def, grid.typeKey)?.fields.find((f) => f.key === grid.equipmentField);
  if (!field) return [];
  const read = equipmentReader(def);
  const followed = new Set(items.filter((i) => i.typeKey === grid.typeKey && !i.deletedAt).flatMap((i) => linkedIds(i.fields[field.key])));
  return items
    .filter((i) => i.typeKey === field.refType && !i.deletedAt && !followed.has(i.id))
    .sort((a, b) => a.ref.localeCompare(b.ref, 'fr', { numeric: true }))
    .map(read)
    .filter((e) => e.status === 'stock');
}

/** Ce qu'une ligne nouvelle écrit pour désigner ce matériel. */
export function equipmentValue(def: MethodDefinition, grid: RolloutGrid, id: string): FieldValues {
  const field = findType(def, grid.typeKey)?.fields.find((f) => f.key === grid.equipmentField);
  return field ? { [field.key]: field.type === 'references' ? [id] : id } : {};
}
