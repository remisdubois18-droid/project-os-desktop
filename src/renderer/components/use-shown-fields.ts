/**
 * Champs à montrer dans un formulaire (D-595) : la règle est celle du noyau (`shownFields`). S'y ajoute ce que seul l'écran peut savoir :
 * un champ montré parce qu'il est rempli reste là quand la personne le vide, le temps de ce formulaire. Sans cela il disparaîtrait sous
 * ses doigts au moment de le corriger.
 */
import { useState } from 'react';
import type { FieldValues } from '../../core/contracts/entities';
import type { FieldDef } from '../../core/contracts/method';
import { isAsked, isShown, shownFields, type FieldContext } from '../../core/domain/field-rules';

/** `formKey` : ce qui change quand le formulaire passe à un autre objet (identifiant, type). */
export function useShownFields(defs: readonly FieldDef[], values: FieldValues, ctx: FieldContext, formKey: string): FieldDef[] {
  const [seen, setSeen] = useState<{ formKey: string; keys: ReadonlySet<string> }>({ formKey, keys: new Set() });
  const kept = seen.formKey === formKey ? seen.keys : new Set<string>();
  const filled = defs.filter((d) => d.visibleWhen && !d.formula && !kept.has(d.key) && isShown(d, defs, values, ctx) && !isAsked(d, defs, values, ctx)).map((d) => d.key);
  // Réglage pendant le rendu, comme le permet React pour un état tiré des valeurs reçues : pas d'image intermédiaire.
  if (filled.length > 0) setSeen({ formKey, keys: new Set([...kept, ...filled]) });
  const shown = new Map(shownFields(defs, values, ctx).map((d) => [d.key, d]));
  return defs.flatMap((d) => shown.get(d.key) ?? (kept.has(d.key) ? [{ ...d, required: false }] : []));
}
