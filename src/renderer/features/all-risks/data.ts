/** Lecture des risques et des problèmes de tous les projets actifs (D-638) : chaque projet est gardé, seul celui qui change est relu. */
import { useEffect, useState } from 'react';
import type { Item, ProjectSummary } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { riskLines, type RiskLine } from '../../../core/raid/all-projects';
import { call, onAppEvent } from '../../api/client';
import { useQuery, type QueryState } from '../../api/hooks';
import { ProjectCache } from '../../api/project-cache';

interface ReadRisks {
  lines: RiskLine[];
  /** Méthode et éléments du projet, pour les gestes sur ses lignes (D-1541, D-1542). */
  def: MethodDefinition;
  items: readonly Item[];
}
export interface ProjectRisks extends ReadRisks {
  project: ProjectSummary;
}
export interface AllRisks {
  projects: ProjectRisks[];
  failed: string[];
}

async function readProject(projectId: string): Promise<ReadRisks> {
  const [detail, items, first] = await Promise.all([call('projects.get', { id: projectId }), call('items.list', { projectId }), call('risks.register', { projectId, scope: 'all' })]);
  const others = first.configured ? await Promise.all(first.types.filter((t) => t.typeKey !== first.typeKey).map((t) => call('risks.register', { projectId, scope: 'all', typeKey: t.typeKey }))) : [];
  const def = detail.method.definition;
  return { lines: riskLines(def, items, first.configured ? [first, ...others] : []), def, items };
}

export function useAllRisks(): QueryState<AllRisks> {
  const [cache] = useState(() => new ProjectCache<ReadRisks>());
  // Inscrit avant `useQuery` : même après une lecture en échec, un changement périme ce qui était gardé.
  useEffect(() => onAppEvent('data.changed', (notices) => cache.changed(notices)), [cache]);
  return useQuery(async () => {
    const list = (await call('projects.list', { status: ['active'] })).filter((p) => p.handedBack === undefined);
    const failed: string[] = [];
    const read = await Promise.all(
      list.map(async (project): Promise<ProjectRisks | null> => {
        try {
          return { project, ...(await cache.get(project.id, () => readProject(project.id))) };
        } catch {
          failed.push(project.name);
          return null;
        }
      }),
    );
    return { projects: read.filter((p) => p !== null).sort((a, b) => a.project.name.localeCompare(b.project.name, 'fr')), failed };
  }, []);
}
