/**
 * Aides d'édition du bloc `modules.raid` dans un brouillon de méthode (Studio, emplacement du module RAID). Fonctions
 * pures : les autres blocs de modules et les autres réglages du bloc sont conservés ; un bloc vidé est retiré.
 */
import type { MethodDefinition } from '../contracts/method';
import { setModuleBlock } from '../studio/module-blocks';
import { RAID_MODULE_ID, type RaidConfig } from './config';

/** Bloc brut du brouillon, lu comme un objet (un bloc qui n'en est pas un est traité comme vide par l'édition). */
export function raidBlockOf(def: MethodDefinition): RaidConfig {
  const b = def.modules?.[RAID_MODULE_ID];
  return typeof b === 'object' && b !== null && !Array.isArray(b) ? (b as RaidConfig) : {};
}

/** Remplace le bloc ; les listes vides sont retirées, un bloc vide est retiré de la définition. */
export function withRaidBlock(def: MethodDefinition, block: RaidConfig): MethodDefinition {
  const next: Record<string, unknown> = { ...block };
  for (const k of ['problems', 'riskReviews', 'decisions'] as const) if (Array.isArray(next[k]) && (next[k] as unknown[]).length === 0) delete next[k];
  return setModuleBlock(def, RAID_MODULE_ID, Object.keys(next).length ? next : undefined);
}

/** Désigne (ou retire) un type comme type de problème. */
export function setProblemType(def: MethodDefinition, typeKey: string, on: boolean): MethodDefinition {
  const block = raidBlockOf(def);
  const list = (block.problems ?? []).filter((p) => p.typeKey !== typeKey);
  return withRaidBlock(def, { ...block, problems: on ? [...list, { typeKey }] : list });
}
