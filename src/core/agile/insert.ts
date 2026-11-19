/**
 * Insertion guidée du bloc `modules.agile` dans un brouillon de méthode (emplacement « Suivi agile » du Studio, BAO-19).
 * Fonctions pures : la personne CHOISIT les types et les champs ; les listes proposées ne dépendent que de la structure (rôles,
 * statuts, types de champs, cible des références), jamais d'un nom de clé. Le bloc s'écrit par `setModuleBlock` (aide du Studio).
 */
import type { Issue } from '../contracts/errors';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { findType } from '../domain/method-model';
import { validateMethodDefinition } from '../domain/method-validation';
import { setModuleBlock } from '../studio/module-blocks';
import { AGILE_MODULE_ID, validateAgileConfig, type AgileConfig } from './config';

export interface AgileChoices {
  /** Types qui peuvent servir de sprint : dates de début et de fin désignées, statuts. */
  sprintTypes: ObjectTypeDef[];
  /** Types qui peuvent porter des points (tout type autre que le sprint choisi). */
  itemTypes: ObjectTypeDef[];
  /** Champs `number` du type porteur. */
  pointsFields: FieldDef[];
  /** Champs `reference` du type porteur qui visent le type sprint choisi. */
  sprintFields: FieldDef[];
}

export function agileChoices(def: MethodDefinition, sprintType: string, itemType: string): AgileChoices {
  const item = findType(def, itemType);
  return {
    sprintTypes: def.objectTypes.filter((t) => !!t.roles?.start && !!t.roles?.due && !!t.workflow),
    itemTypes: def.objectTypes.filter((t) => t.key !== sprintType),
    pointsFields: item?.fields.filter((f) => f.type === 'number') ?? [],
    sprintFields: item?.fields.filter((f) => f.type === 'reference' && f.refType === sprintType) ?? [],
  };
}

/** Brouillon complet avec le bloc choisi, ou `null` et les problèmes (bloc incohérent, ou brouillon rendu invalide). */
export function insertAgileBlock(draft: MethodDefinition, config: AgileConfig): { definition: MethodDefinition | null; issues: Issue[] } {
  const next = setModuleBlock(draft, AGILE_MODULE_ID, config);
  const block = validateAgileConfig(config, next);
  if (block.issues.length) return { definition: null, issues: block.issues };
  const v = validateMethodDefinition(next);
  return v.ok ? { definition: next, issues: [] } : { definition: null, issues: v.issues };
}

/** Brouillon sans bloc `modules.agile` ; les autres blocs sont conservés. */
export function removeAgileBlock(draft: MethodDefinition): MethodDefinition {
  return setModuleBlock(draft, AGILE_MODULE_ID, undefined);
}
