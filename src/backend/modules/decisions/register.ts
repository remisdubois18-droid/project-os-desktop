/**
 * Calcul du registre unique des décisions (D-317) : périmètre des projets, lecture des sources, tri. Projets supprimés et copies
 * partielles exclus (une copie partielle ne porte pas de décision réelle) ; un projet demandé qui est l'un ou l'autre rend un
 * registre vide, jamais une erreur.
 */
import { sortDecisions, type DecisionEntry, type DecisionRegister } from '../../../core/decisions';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule } from '../types';

export function buildRegister(s: WorkspaceSession, modules: readonly BackendModule[], projectId: string | null): DecisionRegister {
  const live = s.projects.list().filter((p) => !p.copy);
  if (projectId !== null) s.projects.get(projectId); // NOT_FOUND pour un projet inconnu
  const scope = projectId === null ? live : live.filter((p) => p.id === projectId);
  const projectIds = scope.map((p) => p.id);
  const known = new Set(projectIds);
  const active = new Set(scope.filter((p) => p.status === 'active').map((p) => p.id));
  const entries: DecisionEntry[] = [];
  const seen = new Set<string>();
  for (const m of modules) {
    // Sans aucun projet ici, l'espace garde les décisions du portefeuille (demande refusée, arbitrage reçu d'un autre administrateur).
    if (!m.readDecisions || (projectId !== null && projectIds.length === 0)) continue;
    for (const e of m.readDecisions(s, { projectIds, wholeWorkspace: projectId === null })) {
      if (seen.has(e.key)) continue;
      // Une décision entre dans le registre d'un projet si elle le cite ; dans celui de l'espace, toujours. Les projets hors périmètre
      // (supprimés, copies) ne sont pas nommés.
      const ids = e.projectIds.filter((id) => known.has(id));
      if (projectId !== null && ids.length === 0) continue;
      if (projectId === null && ids.length === 0 && e.projectIds.length > 0) continue;
      seen.add(e.key);
      entries.push({ ...e, projectIds: ids, ...(ids.length > 0 && !ids.some((id) => active.has(id)) ? { closed: true as const } : {}) });
    }
  }
  return {
    projectId,
    projects: scope.map((p) => ({ id: p.id, name: p.name, ...(p.code ? { code: p.code } : {}), ...(p.status === 'active' ? {} : { status: p.status }) })),
    entries: sortDecisions(entries),
  };
}
