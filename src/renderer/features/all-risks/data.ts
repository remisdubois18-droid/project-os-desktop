/** Lecture des risques et des problèmes de tous les projets actifs (D-638) : chaque projet est gardé, seul celui qui change est relu. */
import { useEffect, useState } from 'react';
import type { ProjectSummary } from '../../../core/contracts/entities';
import { riskLines, type RiskLine } from '../../../core/raid/all-projects';
import { call, onAppEvent } from '../../api/client';
import { useQuery, type QueryState } from '../../api/hooks';
import { ProjectCache } from '../../api/project-cache';

export interface ProjectRisks {
  project: ProjectSummary;
  lines: RiskLine[];
}
export interface AllRisks {
  projects: ProjectRisks[];
  failed: string[];
}

async function readProject(projectId: string): Promise<RiskLine[]> {
  const [detail, items, first] = await Promise.all([call('projects.get', { id: projectId }), call('items.list', { projectId }), call('risks.register', { projectId, scope: 'all' })]);
  const others = first.configured ? await Promise.all(first.types.filter((t) => t.typeKey !== first.typeKey).map((t) => call('risks.register', { projectId, scope: 'all', typeKey: t.typeKey }))) : [];
  return riskLines(detail.method.definition, items, first.configured ? [first, ...others] : []);
}

export function useAllRisks(): QueryState<AllRisks> {
  const [cache] = useState(() => new ProjectCache<RiskLine[]>());
  // Inscrit avant `useQuery` : même après une lecture en échec, un changement périme ce qui était gardé.
  useEffect(() => onAppEvent('data.changed', (notices) => cache.changed(notices)), [cache]);
  return useQuery(async () => {
    const list = (await call('projects.list', { status: ['active'] })).filter((p) => p.handedBack === undefined);
    const failed: string[] = [];
    const read = await Promise.all(
      list.map(async (project): Promise<ProjectRisks | null> => {
        try {
          return { project, lines: await cache.get(project.id, () => readProject(project.id)) };
        } catch {
          failed.push(project.name);
          return null;
        }
      }),
    );
    return { projects: read.filter((p) => p !== null).sort((a, b) => a.project.name.localeCompare(b.project.name, 'fr')), failed };
  }, []);
}
