/**
 * Aides d'édition de la mise en page des formulaires (UC-08) : fonctions pures qui retournent un nouveau type
 * d'objet sans modifier l'entrée et sans perdre les propriétés qu'elles ne connaissent pas (spread systématique).
 *
 * Invariants maintenus, conformes au contrat (`FormLayoutSchema`) :
 * - une section contient au moins un champ : une section vidée est retirée (comme `removeTypeField`) ;
 * - un champ figure dans une seule section : placer un champ le retire de sa section précédente ;
 * - sans section, le bloc `form` est retiré (formulaire dans l'ordre des champs).
 * Les champs non placés restent affichés dans « Autres informations » (`formSections` du noyau) : rien n'est masqué.
 */
import type { FormSectionDef, ObjectTypeDef } from '../contracts/method';
import { move, uniqueKey } from './editing';

/** Libellé proposé pour la première section quand on active la mise en page. */
export const DEFAULT_SECTION_LABEL = 'Informations générales';

function withSections(type: ObjectTypeDef, sections: FormSectionDef[]): ObjectTypeDef {
  const kept = sections.filter((s) => s.fields.length > 0);
  const next: ObjectTypeDef = { ...type };
  if (kept.length > 0) next.form = { ...(type.form ?? {}), sections: kept };
  else delete next.form;
  return next;
}

function sectionsOf(type: ObjectTypeDef): FormSectionDef[] {
  return type.form?.sections ?? [];
}

/** Champs du type cités par aucune section (affichés dans « Autres informations »). */
export function unplacedFields(type: ObjectTypeDef): string[] {
  const placed = new Set(sectionsOf(type).flatMap((s) => s.fields));
  return type.fields.filter((f) => !placed.has(f.key)).map((f) => f.key);
}

/** Section qui contient un champ (clé), ou null s'il n'est pas placé. */
export function sectionOfField(type: ObjectTypeDef, fieldKey: string): string | null {
  return sectionsOf(type).find((s) => s.fields.includes(fieldKey))?.key ?? null;
}

/** Active la mise en page : une première section qui reprend tous les champs, dans leur ordre. */
export function enableForm(type: ObjectTypeDef, label = DEFAULT_SECTION_LABEL): ObjectTypeDef {
  if (type.form || type.fields.length === 0) return type;
  return withSections(type, [{ key: uniqueKey(label, []), label, fields: type.fields.map((f) => f.key) }]);
}

/** Retire la mise en page (retour à l'ordre des champs). */
export function disableForm(type: ObjectTypeDef): ObjectTypeDef {
  return withSections(type, []);
}

/**
 * Ajoute une section à la fin, avec les champs indiqués (au moins un : le contrat n'admet pas de section vide).
 * Les champs déjà placés quittent leur section précédente.
 */
export function addSection(type: ObjectTypeDef, label: string, fieldKeys: string[]): ObjectTypeDef {
  const known = new Set(type.fields.map((f) => f.key));
  const fields = [...new Set(fieldKeys)].filter((k) => known.has(k));
  if (!label.trim() || fields.length === 0) return type;
  const current = sectionsOf(type);
  const section: FormSectionDef = { key: uniqueKey(label, current.map((s) => s.key)), label: label.trim(), fields };
  const moved = new Set(fields);
  return withSections(type, [...current.map((s) => ({ ...s, fields: s.fields.filter((k) => !moved.has(k)) })), section]);
}

/** Modifie une section (libellé, description, repli) en conservant ses autres propriétés. */
export function updateSection(
  type: ObjectTypeDef,
  sectionKey: string,
  patch: { label?: string; description?: string | undefined; collapsed?: boolean | undefined },
): ObjectTypeDef {
  return withSections(
    type,
    sectionsOf(type).map((s) => {
      if (s.key !== sectionKey) return s;
      const next: FormSectionDef = { ...s };
      if (patch.label !== undefined) next.label = patch.label;
      if ('description' in patch) {
        if (patch.description) next.description = patch.description;
        else delete next.description;
      }
      if ('collapsed' in patch) {
        if (patch.collapsed) next.collapsed = true;
        else delete next.collapsed;
      }
      return next;
    }),
  );
}

/** Déplace une section (réordonnancement au clavier). */
export function moveSection(type: ObjectTypeDef, sectionKey: string, delta: number): ObjectTypeDef {
  const sections = sectionsOf(type);
  return withSections(type, move(sections, sections.findIndex((s) => s.key === sectionKey), delta));
}

/** Retire une section : ses champs deviennent non placés (toujours affichés dans « Autres informations »). */
export function removeSection(type: ObjectTypeDef, sectionKey: string): ObjectTypeDef {
  return withSections(type, sectionsOf(type).filter((s) => s.key !== sectionKey));
}

/**
 * Place un champ à la fin d'une section (`null` : le retire de toute section). Une section vidée par le
 * déplacement est retirée.
 */
export function placeField(type: ObjectTypeDef, fieldKey: string, sectionKey: string | null): ObjectTypeDef {
  if (!type.fields.some((f) => f.key === fieldKey)) return type;
  if (sectionKey !== null && !sectionsOf(type).some((s) => s.key === sectionKey)) return type;
  return withSections(
    type,
    sectionsOf(type).map((s) => {
      const fields = s.fields.filter((k) => k !== fieldKey);
      return s.key === sectionKey ? { ...s, fields: [...fields, fieldKey] } : { ...s, fields };
    }),
  );
}

/** Déplace un champ dans sa section. */
export function moveFieldInSection(type: ObjectTypeDef, sectionKey: string, fieldKey: string, delta: number): ObjectTypeDef {
  return withSections(
    type,
    sectionsOf(type).map((s) => (s.key === sectionKey ? { ...s, fields: move(s.fields, s.fields.indexOf(fieldKey), delta) } : s)),
  );
}
