/**
 * Composition des formulaires (UC-08) — aides d'ÉDITION du bloc `ObjectTypeDef.form` pour le Studio.
 *
 * Une seule implémentation du comportement : le rendu des sections (`formSections`,
 * `src/core/domain/method-model.ts`) et leur validation (`validateMethodDefinition`) appartiennent au noyau et
 * servent à la fois la fiche d'un élément et le Studio. Ce fichier ne contient que des transformations pures du
 * bloc, pour l'éditeur de sections.
 *
 * Présentation uniquement : une section regroupe et ordonne des champs ; ce n'est jamais une permission (un champ
 * reste lu, validé, historisé, exporté et affiché dans les vues quelle que soit sa section).
 */
import type { FieldDef, FieldType, FormLayoutDef, FormSectionDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { moveTo } from '../ui/drag-order';
import { copyLabel, move, newField, uniqueFieldKey, uniqueKey } from './editing';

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
 * Fiche composée à la souris (D-911) : mêmes règles que ci-dessus, à une place choisie.
 * ------------------------------------------------------------------------------------------------------------ */

const insertedAt = <T>(list: readonly T[], item: T, index: number): T[] => moveTo([...list, item], list.length, index);

/**
 * Pose un champ au rang `index` d'une section, ou parmi les champs non placés (`null`) ; sans section, c'est l'ordre des champs qui change.
 * Le rang se compte sans le champ lui-même. Une section vidée est retirée.
 */
export function placeFieldAt(type: ObjectTypeDef, fieldKey: string, sectionKey: string | null, index: number): ObjectTypeDef {
  const field = type.fields.find((f) => f.key === fieldKey);
  if (!field) return type;
  if (sectionKey !== null) {
    if (!sectionsOf(type).some((s) => s.key === sectionKey)) return type;
    return withSections(
      type,
      sectionsOf(type).map((s) => {
        const others = s.fields.filter((k) => k !== fieldKey);
        return { ...s, fields: s.key === sectionKey ? insertedAt(others, fieldKey, index) : others };
      }),
    );
  }
  const free = withSections(type, sectionsOf(type).map((s) => ({ ...s, fields: s.fields.filter((k) => k !== fieldKey) })));
  const others = free.fields.filter((f) => f.key !== fieldKey);
  // Le voisin qui suivra le champ : les champs placés dans une section ne comptent pas, ils se voient ailleurs.
  const next = unplacedFields(free).filter((k) => k !== fieldKey)[Math.max(0, index)];
  const at = next === undefined ? others.length : others.findIndex((f) => f.key === next);
  return { ...free, fields: insertedAt(others, field, at) };
}

/** Pose une section au rang `index`, compté sans elle. */
export function placeSectionAt(type: ObjectTypeDef, sectionKey: string, index: number): ObjectTypeDef {
  const sections = sectionsOf(type);
  return withSections(type, moveTo(sections, sections.findIndex((s) => s.key === sectionKey), index));
}

/** Champ neuf posé à une place de la fiche. */
export function addFieldAt(type: ObjectTypeDef, label: string, kind: FieldType, sectionKey: string | null, index: number): { type: ObjectTypeDef; fieldKey: string } {
  const field = newField(type.fields, label, kind);
  return { type: placeFieldAt({ ...type, fields: [...type.fields, field] }, field.key, sectionKey, index), fieldKey: field.key };
}

export const NEW_SECTION_LABEL = 'Nouvelle section';

/** Section neuve ouverte par le champ qu'on y dépose : un intitulé libre, à renommer sur place. */
export function sectionFromField(type: ObjectTypeDef, fieldKey: string): { type: ObjectTypeDef; sectionKey: string } | null {
  const labels = new Set(sectionsOf(type).map((s) => s.label));
  let label = NEW_SECTION_LABEL;
  for (let n = 2; labels.has(label); n += 1) label = `${NEW_SECTION_LABEL} ${n}`;
  const next = addSection(type, label, [fieldKey]);
  const section = next.form?.sections.at(-1);
  return next === type || !section ? null : { type: next, sectionKey: section.key };
}

/** Au clavier : le champ avance ou recule d'un cran ; au bord de sa section, il passe dans la voisine. */
export function stepField(type: ObjectTypeDef, fieldKey: string, delta: -1 | 1): ObjectTypeDef {
  const sections = sectionsOf(type);
  const at = sections.findIndex((s) => s.fields.includes(fieldKey));
  const list = at < 0 ? unplacedFields(type) : sections[at]!.fields;
  const to = list.indexOf(fieldKey) + delta;
  if (to >= 0 && to < list.length) return placeFieldAt(type, fieldKey, at < 0 ? null : sections[at]!.key, to);
  if (at < 0) {
    const last = sections.at(-1);
    return delta < 0 && last ? placeFieldAt(type, fieldKey, last.key, last.fields.length) : type;
  }
  const neighbour = sections[at + delta];
  if (neighbour) return placeFieldAt(type, fieldKey, neighbour.key, delta < 0 ? neighbour.fields.length : 0);
  return delta > 0 ? placeFieldAt(type, fieldKey, null, 0) : type;
}

/** Copie d'un champ, juste après lui, dans la même section. */
export function duplicateField(type: ObjectTypeDef, fieldKey: string): { type: ObjectTypeDef; fieldKey: string } | null {
  const at = type.fields.findIndex((f) => f.key === fieldKey);
  const source = type.fields[at];
  if (!source) return null;
  const label = copyLabel(source.label, type.fields.map((f) => f.label));
  const copy: FieldDef = { ...structuredClone(source), key: uniqueFieldKey(label, type.fields), label };
  const next: ObjectTypeDef = { ...type, fields: insertedAt(type.fields, copy, at + 1) };
  if (type.form) next.form = { ...type.form, sections: type.form.sections.map((s) => (s.fields.includes(fieldKey) ? { ...s, fields: insertedAt(s.fields, copy.key, s.fields.indexOf(fieldKey) + 1) } : s)) };
  return { type: next, fieldKey: copy.key };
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
