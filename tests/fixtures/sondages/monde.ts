/**
 * Assistants d'essai des sondages : lecture brute des tables d'un espace (dump, recherche d'une
 * valeur). Fichier sans essai. (Le montage en équipe — deux postes et un point — a été retiré
 * avec le mode équipe, D-313.)
 */
import type { BackendApp } from '../../../src/backend/app/backend-app';

/** Contenu de toutes les tables d'un espace, lignes triées (indépendant de l'ordre physique), hors `except`. */
export function dump(x: BackendApp, except: readonly string[] = []): Record<string, string[]> {
  const db = x.requireSession().db;
  const out: Record<string, string[]> = {};
  for (const { name } of db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")) {
    if (except.includes(name)) continue;
    out[name] = db.all<unknown>(`SELECT * FROM "${name}"`).map((r) => JSON.stringify(r)).sort();
  }
  return out;
}

/** Tables d'un espace dont au moins une ligne contient `needle` (ligne lue en JSON). */
export function tablesWith(x: BackendApp, needle: string): string[] {
  return Object.entries(dump(x))
    .filter(([, rows]) => rows.some((r) => r.includes(needle)))
    .map(([table]) => table);
}

/** Lignes d'une table qui contiennent `needle`. */
export function rowsWith(x: BackendApp, table: string, needle: string): string[] {
  return (dump(x)[table] ?? []).filter((r) => r.includes(needle));
}
