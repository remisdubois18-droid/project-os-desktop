/**
 * Le contrôle d'un champ (type, obligatoire, valeurs permises, bornes, valeur par défaut) dit en mots simples, tel que la
 * méthode le porte (UC-24, B2). Noyau pur, lecture seule : le réglage reste dans la méthode (Méthodes) ; l'espace des modèles
 * l'affiche et renvoie vers Méthodes.
 */
import type { FieldValue } from '../contracts/entities';
import { FIELD_TYPES, type FieldDef, type FieldType } from '../contracts/method';
import { displayValue } from '../domain/fields';

/**
 * Libellés de type : **copie acceptée** des dix libellés de `FIELD_TYPE_LABELS` (`renderer/features/studio/labels.ts`), que
 * l'isolement des modules interdit d'importer ici ; un essai les compare dix à dix (`tests/unit/b2-controle-champs.test.ts`).
 * La personne voit les mêmes mots dans Méthodes et dans les modèles. À déplacer en commun par le propriétaire du Studio.
 */
export const FIELD_TYPE_WORDS: Record<FieldType, string> = {
  text: 'Texte court',
  longtext: 'Texte long',
  number: 'Nombre',
  boolean: 'Oui / non',
  date: 'Date',
  enum: 'Liste (un choix)',
  multienum: 'Liste (plusieurs choix)',
  person: 'Personne',
  people: 'Plusieurs personnes',
  reference: 'Référence à un élément',
  references: 'Plusieurs éléments',
  file: 'Fichier ou image',
  url: 'Lien (URL)',
};

export interface FieldControl {
  key: string;
  label: string;
  typeLabel: string;
  required: boolean;
  /** Champ calculé : non saisissable. */
  computed: boolean;
  /** Valeurs permises (libellés des options d'une liste). */
  allowed: string[];
  /** Bornes d'un nombre : « de 0 à 1000 », « au moins 5 », « au plus 9 ». */
  bounds: string | null;
  /** Valeur par défaut, lisible. */
  defaultText: string | null;
  description: string | null;
}

const FIELD_TYPE_SET: readonly string[] = FIELD_TYPES;

export function describeField(def: FieldDef): FieldControl {
  const hasMin = def.min !== undefined;
  const hasMax = def.max !== undefined;
  const bounds = def.type !== 'number' ? null : hasMin && hasMax ? `de ${def.min} à ${def.max}` : hasMin ? `au moins ${def.min}` : hasMax ? `au plus ${def.max}` : null;
  const showsOptions = def.type === 'enum' || def.type === 'multienum';
  const defaultText = def.defaultValue === undefined || def.defaultValue === null ? null : displayValue(def, def.defaultValue as FieldValue) || null;
  return {
    key: def.key,
    label: def.label,
    typeLabel: FIELD_TYPE_SET.includes(def.type) ? FIELD_TYPE_WORDS[def.type] : def.type,
    required: def.required === true,
    computed: def.formula !== undefined,
    allowed: showsOptions ? (def.options ?? []).map((o) => o.label) : [],
    bounds,
    defaultText,
    description: def.description ?? null,
  };
}

/**
 * Une méthode fournie (`builtin.`) ou prête à l'emploi (`pret.`) ne reçoit pas de nouvelle version : pour en changer un champ,
 * il faut la copier (même règle que `methods.createDraft`). Une méthode de l'espace reçoit une nouvelle version.
 */
export function needsCopyToChange(methodKey: string): boolean {
  return methodKey.startsWith('builtin.') || methodKey.startsWith(LIBRARY_KEY_PREFIX);
}

/** Préfixe réservé aux méthodes prêtes à l'emploi (`METHOD_LIBRARY_PREFIX`, `core/methods/library` : non importé ici pour ne pas charger la bibliothèque). */
const LIBRARY_KEY_PREFIX = 'pret.';

/** Ligne de contrôle sous un champ relié : « Nature : Liste (un choix), obligatoire — valeurs permises : Information, Décision. » */
export function controlSummary(c: FieldControl): string {
  const kind = c.computed ? `${c.typeLabel}, calculé (non saisissable)` : `${c.typeLabel}, ${c.required ? 'obligatoire' : 'facultatif'}`;
  const limits = c.allowed.length ? ` — valeurs permises : ${c.allowed.join(', ')}` : c.bounds ? ` — ${c.bounds}` : '';
  return `${c.label} : ${kind}${limits}.`;
}
