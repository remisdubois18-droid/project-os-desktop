/**
 * « Levée le » suit le statut de la réserve (D-1497) : la date se remplit quand la réserve passe à « Levée », par « Lever… », par sa fiche, par
 * une liste ou par le tableau, et se vide quand la réserve est reprise. Une date déjà écrite est gardée.
 */
import type { MethodDefinition, TransitionEffect } from '../contracts/method';
import { stateCategory } from '../domain/method-model';
import { resolveVisitsConfig } from './config';

export function liftedEffects(def: MethodDefinition, typeKey: string, from: string | null, to: string): TransitionEffect[] {
  if (def.modules?.visits === undefined) return [];
  const reserves = resolveVisitsConfig(def).config?.reserves;
  if (reserves?.typeKey !== typeKey || !reserves.liftedField) return [];
  const lifted = (state: string | null) => stateCategory(def, typeKey, state) === 'done';
  if (lifted(from) === lifted(to)) return [];
  return [lifted(to) ? { field: reserves.liftedField, to: 'today', onlyIfEmpty: true } : { field: reserves.liftedField, to: 'clear' }];
}
