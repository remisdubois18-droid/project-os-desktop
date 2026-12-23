/** Aides communes aux vues génériques pilotées par la configuration de la méthode. */
import type { FieldValue, Item } from '../../../../core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef, RoleKey } from '../../../../core/contracts/method';
import { findType, roleDate, roleValue } from '../../../../core/domain/method-model';

/** Valeur du champ qui tient un rôle : règle du noyau (`roleValue`). */
export function roleOf(def: MethodDefinition, item: Item, role: RoleKey): FieldValue | undefined {
  return roleValue(findType(def, item.typeKey), role, item.fields) as FieldValue | undefined;
}

/** Date de l'objet selon les rôles donnés : règle unique du noyau (`roleDate`, CH-25). */
export function dateOf(def: MethodDefinition, item: Item, ...roles: RoleKey[]): string | null {
  return roleDate(findType(def, item.typeKey), item.fields, ...roles);
}

/** Numéro d'une référence : règle unique du noyau (`src/core/domain/view-table.ts`). */
export { refNumber } from '../../../../core/domain/view-table';

const PALETTE = ['#2563eb', '#7c3aed', '#0d9488', '#c2410c', '#be185d', '#4d7c0f', '#0369a1', '#a16207', '#86198f', '#475569', '#166534', '#9f1239'];
export function typeColor(def: MethodDefinition, typeKey: string): string {
  const i = def.objectTypes.findIndex((t) => t.key === typeKey);
  return PALETTE[(i < 0 ? 0 : i) % PALETTE.length]!;
}

export function typesOf(def: MethodDefinition, keys: string[]): ObjectTypeDef[] {
  return keys.map((k) => findType(def, k)).filter((t): t is ObjectTypeDef => !!t);
}
