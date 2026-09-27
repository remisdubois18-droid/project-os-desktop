/**
 * Composition des formulaires (UC-08) — aides d'ÉDITION du bloc `ObjectTypeDef.form` pour le Studio.
 *
 * Une seule implémentation du comportement : le rendu des sections (`formSections`,
 * `src/core/domain/method-model.ts`) et leur validation (`validateMethodDefinition`) appartiennent au noyau et
 * servent à la fois la fiche d'un élément et le Studio. Ce fichier ne contient que des transformations pures du
 * bloc, pour l'éditeur de sections.
 *
 * Présentation uniquement : une section regroupe et ordonne des champs ; ce n'est jamais une permission (un champ
 * reste lu, validé, historisé, exporté et affiché dans les vues quelle que soit sa section ; droits : UC-36).
 */
import type { FieldDef, FormLayoutDef, FormSectionDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { move, uniqueKey } from './editing';

/**
 * Place un champ en fin de section (`sectionKey`), ou le retire de toutes les sections (`null`). Une section vidée
 * est retirée (le contrat exige au moins un champ par section) ; si aucune section ne reste, `sections` est vide et
 * l'appelant retire le bloc `form` (voir `withSections`).
 */
export function moveFieldToSection(layout: FormLayoutDef, fieldKey: string, sectionKey: string | null): FormLayoutDef {
  return {
    sections: layout.sections
      .map((s) => {
        const without = s.fields.filter((k) => k !== fieldKey);
        return s.key === sectionKey ? { ...s, fields: [...without, fieldKey] } : { ...s, fields: without };
      })
      .filter((s) => s.fields.length > 0),
  };
}

/** Retire un champ supprimé de toutes les sections (une section vidée est retirée). */
export function forgetField(layout: FormLayoutDef, fieldKey: string): FormLayoutDef {
  return moveFieldToSection(layout, fieldKey, null);
}

/* ------------------------------------------------------------------------------------------------------------
 * Chantier G — opérations de l'éditeur de sections, bâties sur `moveFieldToSection`. Elles rendent un nouveau type
 * (propriétés inconnues conservées) et maintiennent le contrat : une section vidée est retirée (le contrat exige au
 * moins un champ par section), et sans section le bloc `form` disparaît (ordre des champs).
 * ------------------------------------------------------------------------------------------------------------ */

/** Libellé proposé pour la première section quand on organise le formulaire. */
export const DEFAULT_SECTION_LABEL = 'Informations générales';

function withSections(type: ObjectTypeDef, sections: FormSectionDef[]): ObjectTypeDef {
  const kept = sections.filter((s) => s.fields.length > 0);
  const next: ObjectTypeDef = { ...type };
  if (kept.length > 0) next.form = { ...(type.form ?? {}), sections: kept };
  else delete next.form;
  return next;
}

const sectionsOf = (type: ObjectTypeDef): FormSectionDef[] => type.form?.sections ?? [];

/** Champs cités par aucune section (affichés par `formSections` dans « Autres informations »). */
export function unplacedFields(type: ObjectTypeDef): string[] {
  const placed = new Set(sectionsOf(type).flatMap((s) => s.fields));
  return type.fields.filter((f) => !placed.has(f.key)).map((f) => f.key);
}

/** Organise le formulaire : une première section qui reprend tous les champs, dans leur ordre. */
export function enableForm(type: ObjectTypeDef, label = DEFAULT_SECTION_LABEL): ObjectTypeDef {
  if (type.form || type.fields.length === 0) return type;
  return withSections(type, [{ key: uniqueKey(label, []), label, fields: type.fields.map((f) => f.key) }]);
}

/** Retire la mise en page (retour à l'ordre des champs). */
export function disableForm(type: ObjectTypeDef): ObjectTypeDef {
  return withSections(type, []);
}

/** Ajoute une section en fin de formulaire avec au moins un champ ; les champs quittent leur section précédente. */
export function addSection(type: ObjectTypeDef, label: string, fieldKeys: string[]): ObjectTypeDef {
  const known = new Set(type.fields.map((f) => f.key));
  const fields = [...new Set(fieldKeys)].filter((k) => known.has(k));
  if (!label.trim() || fields.length === 0) return type;
  const current = sectionsOf(type);
  const section: FormSectionDef = { key: uniqueKey(label, current.map((s) => s.key)), label: label.trim(), fields: [] };
  let layout: FormLayoutDef = { sections: [...current, section] };
  for (const k of fields) layout = moveFieldToSection(layout, k, section.key);
  return withSections(type, layout.sections);
}

/** Modifie l'intitulé, la description ou le repli d'une section. */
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

export function moveSection(type: ObjectTypeDef, sectionKey: string, delta: number): ObjectTypeDef {
  const sections = sectionsOf(type);
  return withSections(type, move(sections, sections.findIndex((s) => s.key === sectionKey), delta));
}

/** Retire une section : ses champs deviennent non placés (toujours affichés). */
export function removeSection(type: ObjectTypeDef, sectionKey: string): ObjectTypeDef {
  return withSections(type, sectionsOf(type).filter((s) => s.key !== sectionKey));
}

/** Place un champ en fin de section (`null` : non placé) ; une section vidée est retirée. */
export function placeField(type: ObjectTypeDef, fieldKey: string, sectionKey: string | null): ObjectTypeDef {
  if (!type.form || !type.fields.some((f) => f.key === fieldKey)) return type;
  if (sectionKey !== null && !sectionsOf(type).some((s) => s.key === sectionKey)) return type;
  return withSections(type, moveFieldToSection(type.form, fieldKey, sectionKey).sections);
}

export function moveFieldInSection(type: ObjectTypeDef, sectionKey: string, fieldKey: string, delta: number): ObjectTypeDef {
  return withSections(
    type,
    sectionsOf(type).map((s) => (s.key === sectionKey ? { ...s, fields: move(s.fields, s.fields.indexOf(fieldKey), delta) } : s)),
  );
}

/* ------------------------------------------------------------------------------------------------------------
 * Fiche projet (écart EC-10) : mêmes opérations sur `MethodDefinition.projectForm`, par un type d'édition qui porte
 * les champs de projet. L'éditeur de sections reste unique.
 * ------------------------------------------------------------------------------------------------------------ */

/** Type d'édition de la fiche projet : champs de projet et leur mise en page, pour l'éditeur de sections. */
export function projectLayoutType(def: MethodDefinition): ObjectTypeDef {
  return {
    key: 'fiche_projet',
    label: 'Fiche projet',
    pluralLabel: 'Fiches projet',
    refPrefix: 'P',
    traits: [],
    fields: def.projectFields,
    ...(def.projectForm ? { form: def.projectForm } : {}),
  };
}

/** Reporte dans la méthode la mise en page éditée sur le type d'édition de la fiche projet. */
export function withProjectForm(def: MethodDefinition, edited: ObjectTypeDef): MethodDefinition {
  const next: MethodDefinition = { ...def };
  if (edited.form) next.projectForm = edited.form;
  else delete next.projectForm;
  return next;
}

/** Champs de projet modifiés : les champs retirés quittent les sections, une section vidée est retirée. */
export function withProjectFields(def: MethodDefinition, projectFields: FieldDef[]): MethodDefinition {
  const known = new Set(projectFields.map((f) => f.key));
  let layout = def.projectForm;
  for (const k of layout?.sections.flatMap((s) => s.fields) ?? []) if (!known.has(k) && layout) layout = forgetField(layout, k);
  const next: MethodDefinition = { ...def, projectFields };
  if (layout && layout.sections.length > 0) next.projectForm = layout;
  else delete next.projectForm;
  return next;
}
