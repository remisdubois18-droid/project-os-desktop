/**
 * Criticité du projet (SM-15) — ÉBAUCHE INERTE du commit des essais rouges : les signatures existent pour que le typecheck reste
 * à 0 erreur, aucun comportement n'est écrit. Le corps vient au commit suivant.
 */
import type { FieldDef, MethodDefinition } from '../contracts/method';

export interface CriticalityLevel {
  key: string;
  label: string;
  /** 0 = niveau le plus bas. */
  rank: number;
}
export interface Criticality {
  field: FieldDef;
  levels: CriticalityLevel[];
  computed: boolean;
}
export type CriticalityState = 'none' | 'ready' | 'dangling';

export function criticalityOf(_def: MethodDefinition): Criticality | null {
  return null;
}
export function criticalityState(_def: MethodDefinition): CriticalityState {
  return 'none';
}
export function levelAtLeast(_levels: readonly CriticalityLevel[], _value: string | null | undefined, _threshold: string): boolean {
  return false;
}
export function levelsAtLeast(_levels: readonly CriticalityLevel[], _threshold: string): CriticalityLevel[] {
  return [];
}
export function describeAtLeast(_levels: readonly CriticalityLevel[], _threshold: string): string {
  return '';
}
export function setCriticality(def: MethodDefinition, _fieldKey: string | null): MethodDefinition {
  return def;
}
export function reconcileCriticality(def: MethodDefinition): MethodDefinition {
  return def;
}
