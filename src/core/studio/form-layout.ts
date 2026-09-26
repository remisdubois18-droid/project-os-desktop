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
import type { FormLayoutDef } from '../contracts/method';

/** Place un champ en fin de section (`sectionKey`), ou le retire de toutes les sections (`null`). */
export function moveFieldToSection(layout: FormLayoutDef, fieldKey: string, sectionKey: string | null): FormLayoutDef {
  return {
    sections: layout.sections.map((s) => {
      const without = s.fields.filter((k) => k !== fieldKey);
      return s.key === sectionKey ? { ...s, fields: [...without, fieldKey] } : { ...s, fields: without };
    }),
  };
}

/** Retire un champ supprimé de toutes les sections. */
export function forgetField(layout: FormLayoutDef, fieldKey: string): FormLayoutDef {
  return moveFieldToSection(layout, fieldKey, null);
}
