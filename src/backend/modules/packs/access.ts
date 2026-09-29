/**
 * Cible d'un appel `packs.*` pour le contrôle d'accès (crochet `resolveAccessTarget`, K-3) : la bibliothèque des
 * packs d'éléments est un contenu de l'**espace**, rattaché à aucun projet ; toutes les méthodes du module visent donc
 * l'espace (`projectId: null`). Précisions d'accès demandées à K (lecture : `list`, `get`, `read`,
 * `resolveTemplates` ; écriture : `create`, `import`, `export` qui trace un événement).
 */
import type { AccessTarget } from '../types';

export function resolvePacksAccessTarget(call: { method: string; params: unknown }): AccessTarget | undefined {
  return call.method.startsWith('packs.') ? { projectId: null } : undefined;
}
