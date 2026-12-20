/**
 * Chantier U3 de l'audit du 18/12/2026 (TRV-01) — hors d'un projet (« Mon travail », Portefeuille…), la fenêtre « Rechercher ou
 * demander » propose quand même les gestes d'un projet : celui affiché en dernier pendant la session, sinon le premier des projets
 * récents (préférences `projects`, écrites à l'ouverture d'un projet). Ses espaces sont calculés par la règle unique du menu du
 * projet (`projectNavGroups`) : un geste dont la page n'existe pas dans ce projet n'est jamais proposé.
 *
 * Lecture seule, sans trace : `ui.getPreferences`, puis `projects.get` pour un projet au plus. Un projet supprimé ou une copie
 * partielle reçue n'est pas proposé (aucun geste à y faire). Toute erreur rend `null` : la recherche garde ses autres réponses.
 */
import type { ProjectDetail } from '../../../core/contracts/entities';
import { call } from '../../api/client';
import { projectTabs } from '../registry';
import type { ProjectContext } from '../types';
import { lastProjectNav, type ShownProjectNav } from './current-project-nav';
import { projectNavGroups } from './projectNavAdapter';

/** Espaces du menu d'un projet lu (hors copie partielle, aucune proposition comptée). */
export function navOfDetail(detail: ProjectDetail): ShownProjectNav | null {
  if (detail.project.deletedAt || detail.project.copy === true) return null;
  // Contexte réduit : les règles `isAvailable` ne lisent que le projet, la méthode et les données des modules.
  const noop = () => undefined;
  const ctx = { project: detail.project, method: detail.method, items: [], moduleData: detail.moduleData, openItem: noop, createItem: noop, showTab: noop, showView: noop } as ProjectContext;
  const def = detail.method.definition;
  const groups = projectNavGroups({
    def,
    items: [],
    moduleTabs: projectTabs().filter((t) => t.isAvailable(ctx)),
    baselines: def.objectTypes.some((t) => t.traits.includes('change')),
    proposals: false,
    copy: false,
  });
  return { projectId: detail.project.id, projectName: detail.project.name, groups };
}

/** Identifiant du projet à proposer : le dernier affiché dans la session, sinon le premier des récents. */
async function recentProjectId(): Promise<string | null> {
  const shown = lastProjectNav();
  if (shown) return shown.projectId;
  const prefs = await call('ui.getPreferences', undefined);
  const entry = prefs?.entries.find((e) => e.scope === 'projects');
  return entry && entry.scope === 'projects' ? (entry.data.recent[0] ?? null) : null;
}

/** Projet récent et ses espaces, ou `null` (aucun, supprimé, copie, lecture impossible). */
export async function loadRecentProjectNav(): Promise<ShownProjectNav | null> {
  try {
    const id = await recentProjectId();
    if (!id) return null;
    return navOfDetail(await call('projects.get', { id }));
  } catch {
    return null;
  }
}
