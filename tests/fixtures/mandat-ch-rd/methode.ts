/**
 * Méthode d'essai de la tranche CH-RD (mandat D-288, D-293 Q27) : `methodeRecette()` de BAO-14 (importée en lecture), plus le rôle
 * `description` sur le type « Réserve » (champ où s'écrit la provenance) et un point de validation « Go MEP » sur la première
 * étape, sans prérequis (validable avec réserves). Le type « Action » de la méthode (trait `action`, vue « Kanban ») reçoit les
 * actions qui lèvent les réserves.
 */
import type { MethodDefinition } from '../../../src/core/contracts/method';
import { methodeRecette } from '../bao14/methode';

export function methodeSuivi(key = 'test.chrd', opts: { description?: boolean; point?: boolean } = {}): MethodDefinition {
  const def = methodeRecette(key);
  def.name = 'Méthode de test réserves suivies';
  const reserve = def.objectTypes.find((t) => t.key === 'reserve')!;
  if (opts.description !== false) reserve.roles = { ...(reserve.roles ?? {}), description: 'description' };
  if (opts.point !== false) {
    const first = def.phases[0]!;
    first.points = [{ id: 'go_mep', label: 'Go MEP', level: 'info', checks: [] }];
  }
  return def;
}
