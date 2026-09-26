/** Aides communes aux vues génériques pilotées par la configuration de la méthode. */
import type { FieldValue, Item } from '../../../../core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef, RoleKey } from '../../../../core/contracts/method';
import { isIsoDate } from '../../../../core/domain/dates';
import { findType } from '../../../../core/domain/method-model';

export function roleOf(def: MethodDefinition, item: Item, role: RoleKey): FieldValue | undefined {
  const type = findType(def, item.typeKey);
  const key = type?.roles?.[role];
  return key ? item.fields[key] : undefined;
}

export function dateOf(def: MethodDefinition, item: Item, ...roles: RoleKey[]): string | null {
  for (const r of roles) {
    const v = roleOf(def, item, r);
    if (isIsoDate(v)) return v;
  }
  return null;
}

export function refNumber(ref: string): number {
  const n = Number(ref.split('-').pop());
  return Number.isFinite(n) ? n : 0;
}

const PALETTE = ['#2563eb', '#7c3aed', '#0d9488', '#c2410c', '#be185d', '#4d7c0f'];
export function typeColor(def: MethodDefinition, typeKey: string): string {
  const i = def.objectTypes.findIndex((t) => t.key === typeKey);
  return PALETTE[(i < 0 ? 0 : i) % PALETTE.length]!;
}

export function typesOf(def: MethodDefinition, keys: string[]): ObjectTypeDef[] {
  return keys.map((k) => findType(def, k)).filter((t): t is ObjectTypeDef => !!t);
}
