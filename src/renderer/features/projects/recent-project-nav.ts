/**
 * Chantier U3 de l'audit du 18/12/2026 (TRV-01) — hors d'un projet (« Mon travail », Portefeuille…), la fenêtre « Rechercher ou
 * demander » propose quand même les gestes d'un projet : celui affiché en dernier pendant la session, sinon le premier des projets
 * récents (préférences `projects`, écrites à l'ouverture d'un projet). Ses espaces sont calculés par la règle unique du menu du
 * projet (`projectNavGroups`) : un geste dont la page n'existe pas dans ce projet n'est jamais proposé.
 *
 * Lecture seule, sans trace : `ui.getPreferences`, puis `projects.get` pour trois projets au plus (le premier proposable). Un projet supprimé ou une copie
 * partielle reçue n'est pas proposé (aucun geste à y faire). Toute erreur rend `null` : la recherche garde ses autres réponses.
 */
import type { ProjectDetail } from '../../../core/contracts/entities';
import { call } from '../../api/client';
import { projectTabs } from '../registry';
import type { ProjectContext } from '../types';
import { forgetLastProjectNav, lastProjectNav, type ShownProjectNav } from './current-project-nav';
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
    // D6 (D-479) : mêmes rubriques que le menu, outils avancés éteints (le réglage n'est pas relu ici).
    advanced: { on: false, moduleData: detail.moduleData },
  });
  return { projectId: detail.project.id, projectName: detail.project.name, groups };
}

/** Projets candidats, dans l'ordre : le dernier affiché dans la session, puis les récents de l'espace ouvert. */
async function candidateIds(): Promise<string[]> {
  const shown = lastProjectNav()?.projectId;
  let recent: readonly string[] = [];
  try {
    const prefs = await call('ui.getPreferences', undefined);
    const entry = prefs?.entries.find((e) => e.scope === 'projects');
    if (entry && entry.scope === 'projects') recent = entry.data.recent;
  } catch {
    recent = [];
  }
  return [...new Set([...(shown ? [shown] : []), ...recent])];
}

/** Lus au plus : un projet supprimé, une copie ou un projet d'un autre espace laisse la place au suivant. */
const TRIES = 3;

/** Projet récent et ses espaces, ou `null` (aucun, supprimés, copies, lecture impossible). */
export async function loadRecentProjectNav(): Promise<ShownProjectNav | null> {
  for (const id of (await candidateIds()).slice(0, TRIES)) {
    try {
      const nav = navOfDetail(await call('projects.get', { id }));
      if (nav) return nav;
    } catch {
      // Projet introuvable ici (autre espace ouvert depuis) : le suivant.
    }
    if (lastProjectNav()?.projectId === id) forgetLastProjectNav();
  }
  return null;
}
