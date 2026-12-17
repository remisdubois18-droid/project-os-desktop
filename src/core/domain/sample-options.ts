/**
 * Valeurs d'exemple d'une liste de choix (FUN-N25, audit du 16/12/2026) : une méthode fournie propose parfois des options
 * neutres numérotées d'après le nom du champ (« Procédure 1 », « Procédure 2 »…), à renommer selon les règles de
 * l'organisation (aucune règle métier n'est inventée dans le noyau). Tant que les options sont exactement celles-là, l'écran
 * le signale. Une option renommée dans le Studio fait disparaître la remarque. Aucune méthode n'est modifiée.
 */
import type { FieldDef } from '../contracts/method';

/** Phrase affichée près d'un champ dont les options sont encore les valeurs d'exemple. */
export const SAMPLE_OPTIONS_NOTE = 'Valeurs d’exemple : renommez-les dans le Studio, rubrique Méthodes.';

/** Vrai si le champ est une liste dont les options sont « <libellé du champ> 1 », « … 2 »… dans l'ordre (deux au moins). */
export function hasSampleOptions(def: Pick<FieldDef, 'type' | 'label' | 'options'>): boolean {
  if (def.type !== 'enum' && def.type !== 'multienum') return false;
  const options = def.options ?? [];
  if (options.length < 2) return false;
  const base = def.label.trim().toLocaleLowerCase('fr');
  return options.every((o, i) => o.label.trim().toLocaleLowerCase('fr') === `${base} ${i + 1}`);
}

/** Aide d'un champ : sa description, suivie de la remarque sur les valeurs d'exemple quand elle s'applique. */
export function fieldHint(def: Pick<FieldDef, 'type' | 'label' | 'options' | 'description'>): string | undefined {
  if (!hasSampleOptions(def)) return def.description;
  return def.description ? `${def.description} ${SAMPLE_OPTIONS_NOTE}` : SAMPLE_OPTIONS_NOTE;
}
