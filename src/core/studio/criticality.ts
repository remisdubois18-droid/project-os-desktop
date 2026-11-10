/**
 * Criticité du projet (SM-15, §7). Une méthode peut n'avoir aucune criticité ; sinon elle désigne UNE question de la fiche du projet,
 * en liste à choix unique (`projectCriticality.field`, contrat de SM-13) : les options de la liste, dans l'ordre, sont les niveaux.
 * Aucun niveau n'est stocké ni imposé : ce module ne nomme aucun niveau, il lit ceux de la méthode.
 *
 * Sens de l'ordre [proposition de SM-15, à confirmer avant SM-22] : la première option est le niveau le plus bas, la dernière le plus
 * haut. « Au moins N » vaut pour N et pour tous les niveaux qui le suivent dans la liste (rang de l'option, ARB-I-13, jamais une
 * liste de valeurs). Un niveau renommé garde sa clé, donc son rang et toutes les règles qui le citent.
 *
 * Module pur : ni React, ni client d'API. Les règles de la méthode qui lisent « au moins » (SM-22) réutiliseront `levelAtLeast`.
 */
import type { FieldDef, MethodDefinition } from '../contracts/method';

export interface CriticalityLevel {
  /** Clé de l'option : ce que les règles citent, jamais montrée. */
  key: string;
  label: string;
  /** Rang dans la liste, 0 pour le niveau le plus bas. */
  rank: number;
}
export interface Criticality {
  /** La question de la fiche du projet qui porte la criticité. */
  field: FieldDef;
  levels: CriticalityLevel[];
  /** La question est calculée par une formule existante (grille, correspondance, calcul) au lieu d'être saisie. */
  computed: boolean;
}
/** `none` : aucune criticité ; `ready` : question désignée et utilisable ; `dangling` : désignée, mais absente ou plus en liste à choix unique. */
export type CriticalityState = 'none' | 'ready' | 'dangling';

/** Une liste à choix unique du projet peut porter la criticité ; un choix multiple, un texte ou un nombre non. */
const isSingleChoice = (field: FieldDef | undefined): field is FieldDef => field?.type === 'enum';

/** Les niveaux d'une question en liste : ses options, dans l'ordre (écran et noyau lisent la même chose). */
export function levelsOfField(field: FieldDef): CriticalityLevel[] {
  return (field.options ?? []).map((o, rank) => ({ key: o.key, label: o.label, rank }));
}

export function criticalityOf(def: MethodDefinition): Criticality | null {
  const designated = def.projectCriticality;
  if (!designated) return null;
  const field = def.projectFields.find((f) => f.key === designated.field);
  if (!isSingleChoice(field)) return null;
  return { field, levels: levelsOfField(field), computed: field.formula !== undefined };
}

export function criticalityState(def: MethodDefinition): CriticalityState {
  if (!def.projectCriticality) return 'none';
  return criticalityOf(def) ? 'ready' : 'dangling';
}

const rankOf = (levels: readonly CriticalityLevel[], key: string | null | undefined): number | null => {
  if (key === null || key === undefined) return null;
  const level = levels.find((l) => l.key === key);
  return level ? level.rank : null;
};

/** « Au moins `threshold` » : vrai si `value` est `threshold` ou un niveau plus haut. Valeur vide ou inconnue, seuil inconnu : faux. */
export function levelAtLeast(levels: readonly CriticalityLevel[], value: string | null | undefined, threshold: string): boolean {
  const v = rankOf(levels, value);
  const t = rankOf(levels, threshold);
  return v !== null && t !== null && v >= t;
}

/** Les niveaux qui satisfont « au moins `threshold` », dans l'ordre de la liste (vide si le seuil est inconnu). */
export function levelsAtLeast(levels: readonly CriticalityLevel[], threshold: string): CriticalityLevel[] {
  const t = rankOf(levels, threshold);
  return t === null ? [] : levels.filter((l) => l.rank >= t);
}

/** « au moins N : N, puis chaque niveau plus haut » : la lecture en clair, avec les libellés de la méthode (vide si le seuil est inconnu). */
export function describeAtLeast(levels: readonly CriticalityLevel[], threshold: string): string {
  const from = levels.find((l) => l.key === threshold);
  if (!from) return '';
  return `au moins ${from.label} : ${levelsAtLeast(levels, threshold).map((l) => l.label).join(', ')}`;
}

/**
 * Désigne la question qui porte la criticité (une seule : la nouvelle remplace l'ancienne), ou retire la criticité (`null` : le membre
 * disparaît, il n'est pas mis à `undefined`, pour qu'une méthode sans autre membre neuf redevienne ce qu'elle était). Une question
 * absente ou qui n'est pas une liste à choix unique est refusée : la définition est rendue telle quelle (même objet). L'entrée n'est
 * jamais modifiée.
 */
export function setCriticality(def: MethodDefinition, fieldKey: string | null): MethodDefinition {
  if (fieldKey === null) {
    if (!('projectCriticality' in def)) return def;
    const { projectCriticality: _retire, ...reste } = def;
    return reste;
  }
  if (!isSingleChoice(def.projectFields.find((f) => f.key === fieldKey))) return def;
  if (def.projectCriticality?.field === fieldKey) return def;
  return { ...def, projectCriticality: { field: fieldKey } };
}

/**
 * Après une retouche des questions du projet : si la question désignée a disparu ou n'est plus une liste à choix unique, la
 * criticité est retirée avec elle (jamais de référence cassée créée par un écran). Désignation valide ou absente : même objet.
 */
export function reconcileCriticality(def: MethodDefinition): MethodDefinition {
  return criticalityState(def) === 'dangling' ? setCriticality(def, null) : def;
}
