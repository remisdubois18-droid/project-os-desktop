/**
 * Audit du 27/12/2026 (UX-01, D-640) — hors d'un projet, « Rechercher ou demander » propose les gestes d'un projet dans les
 * derniers projets ouverts : leurs espaces et rubriques, rangés par la même règle que le menu du projet (`projectNavGroups`).
 * Lecture seule, faite quand la fenêtre s'ouvre hors d'un projet ; un projet qui ne se lit pas est laissé de côté.
 */
import type { Project, ProjectSummary } from '../../../core/contracts/entities';
import { ownsProject, projectWritable } from '../../../core/domain/project-writable';
import { withProjectBoards } from '../../../core/domain/project-boards';
import { typesWithTrait } from '../../../core/domain/method-model';
import { missingRaidParts } from '../../../core/raid/config';
import { call } from '../../api/client';
import type { CurrentProjectNav } from './current-project-nav';
import { isCopy } from './copy-text';
import { projectNavGroups } from './projectNavAdapter';
import { getLook } from '../../shell/looks';
import { projectTabs } from '../registry';
import type { ProjectContext } from '../types';

/** Projets proposés, du dernier ouvert au plus ancien : au-delà, les mêmes gestes se répètent sans aider. */
export const RECENT_PROJECTS = 2;

/** Derniers projets ouverts encore actifs ; aucun ouvert jusque-là : les premiers de la liste. */
export function pickRecent(recent: readonly string[], active: readonly ProjectSummary[], max = RECENT_PROJECTS): ProjectSummary[] {
  const usable = active.filter((p) => p.status === 'active' && !p.deletedAt && !p.copy && p.handedBack === undefined);
  const opened = recent.flatMap((id) => usable.filter((p) => p.id === id));
  return (opened.length > 0 ? opened : usable).slice(0, max);
}

const nothing = () => undefined;
/** Une rubrique s'ajoute à un projet entier, ouvert, par la personne qui en change la méthode (D-783). */
export const canAddSpaceTo = (project: Project): boolean => !isCopy(project) && projectWritable(project) && ownsProject(project);

/** Espaces et rubriques d'un projet qui n'est pas à l'écran ; aucun pour un projet archivé ou à la corbeille. */
export async function navOf(projectId: string): Promise<CurrentProjectNav | null> {
  const detail = await call('projects.get', { id: projectId });
  if (detail.project.status === 'archived' || detail.project.deletedAt) return null;
  const method = { ...detail.method, definition: withProjectBoards(detail.method.definition, detail.boards) };
  const ctx: ProjectContext = { project: detail.project, method, boards: detail.boards, items: [], moduleData: detail.moduleData, openItem: nothing, createItem: nothing, showTab: nothing, showView: nothing };
  const groups = projectNavGroups({
    def: method.definition,
    items: [],
    moduleTabs: projectTabs().filter((t) => t.isAvailable(ctx)),
    baselines: typesWithTrait(method.definition, 'change').length > 0,
    proposals: false,
    copy: !!detail.project.copy,
    merged: getLook('menu') !== 'full',
  });
  return { projectId, projectName: detail.project.name, groups, raidMissing: missingRaidParts(method.definition), openTab: nothing, ...(canAddSpaceTo(detail.project) ? { addSpace: nothing } : {}), ...(!detail.project.copy && projectWritable(detail.project) ? { add: nothing } : {}) };
}

export async function readRecentNavs(): Promise<CurrentProjectNav[]> {
  const [prefs, projects] = await Promise.all([call('ui.getPreferences', undefined).catch(() => null), call('projects.list', { status: ['active'] })]);
  const entry = prefs?.entries.find((e) => e.scope === 'projects');
  const recent = entry && entry.scope === 'projects' ? entry.data.recent : [];
  const navs = await Promise.all(pickRecent(recent, projects).map((p) => navOf(p.id).catch(() => null)));
  return navs.filter((n) => n !== null);
}
