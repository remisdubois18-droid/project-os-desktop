/**
 * Textes saisis dans les champs, pour la recherche (audit du 2026-12-16, FUN-N22) : la règle unique lue par la recherche directe
 * (`service.ts`) et par l'index (`text-index.ts`), pour que l'index reste un sur-ensemble exact de ce que la recherche lit.
 *
 * Champs « texte » et « texte long » d'une fiche (projet ou élément), hors champs calculés et hors les champs déjà lus à part
 * (`skip` : description et responsable d'un élément) ; un texte long est lu sans ses marques.
 */
import type { FieldValues } from '../../../core/contracts/entities';
import type { FieldDef } from '../../../core/contracts/method';
import { renderPlain } from '../../../core/domain/rich-text';

export function fieldTexts(fields: readonly FieldDef[], values: FieldValues, skip: ReadonlySet<string> = new Set()): string[] {
  const out: string[] = [];
  for (const f of fields) {
    if (skip.has(f.key) || f.formula || (f.type !== 'text' && f.type !== 'longtext')) continue;
    const v = values[f.key];
    if (typeof v !== 'string' || v.trim() === '') continue;
    out.push(f.type === 'longtext' ? renderPlain(v) : v);
  }
  return out;
}

/** Valeurs d'une fiche lues depuis la colonne JSON `fields` ; `null` si illisible. */
export function parseFields(raw: string | null | undefined): FieldValues | null {
  if (!raw || raw === '{}') return raw === '{}' ? {} : null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as FieldValues) : null;
  } catch {
    return null;
  }
}

/** Clés des champs lus à part pour un élément (rôles description et responsable). */
export function itemSkip(roles: { description?: string | undefined; assignee?: string | undefined } | undefined): Set<string> {
  return new Set([roles?.description, roles?.assignee].filter((k): k is string => !!k));
}
