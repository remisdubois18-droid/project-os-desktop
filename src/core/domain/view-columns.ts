/**
 * Colonnes calculées par un module dans les vues génériques (écarts EC-09, EC-16) : chaque module définit sa règle
 * (niveau de risque, document à examiner) ; les vues l'affichent. Catalogue pur, déduit de la définition de méthode :
 * utilisé par la validation, le Studio et les vues ; les valeurs sont calculées par le module (`projects.columnValues`).
 */
import type { ModuleColumnDef } from '../contracts/entities';
import { MODULE_COLUMN_PATTERN, type MethodDefinition } from '../contracts/method';
import { documentViewColumns } from '../documents/columns';
import { riskViewColumns } from '../risks/columns';
import { rollupViewColumns } from './rollups';

/** Vrai pour une clé de colonne calculée par un module (`<module>.<colonne>`). */
export function isModuleColumn(key: string): boolean {
  return MODULE_COLUMN_PATTERN.test(key);
}

/** Colonnes que les modules savent calculer pour cette méthode, puis ses totaux (D-611). */
export function moduleColumns(def: MethodDefinition): ModuleColumnDef[] {
  return [...riskViewColumns(def), ...documentViewColumns(def), ...rollupViewColumns(def)];
}

/** Colonnes qui concernent au moins un des types donnés (types affichés par une vue). */
export function moduleColumnsFor(def: MethodDefinition, typeKeys: readonly string[]): ModuleColumnDef[] {
  return moduleColumns(def).filter((c) => c.typeKeys.some((t) => typeKeys.includes(t)));
}
