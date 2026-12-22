/**
 * Module backend « search » — responsable : chantier T10-RECHERCHE-GLOBALE (recherche globale en lecture seule), index plein texte
 * ajouté par l'audit du 2026-12-11 (FUN-09). Aucune migration, aucune table de l'espace, aucune réplication, aucune écriture dans
 * l'espace : l'index vit dans la base temporaire **en mémoire** de la connexion (`text-index.ts`). Méthode d'API : `search.run`
 * (contrat : src/core/contracts/api/search.ts).
 *
 * Le service rend les lignes brutes ; `rank.ts` les classe et les coupe (audit du 2026-12-11, D-312 : la V1 n'a pas de droits).
 */
import type { SearchApi } from '../../../core/contracts/api';
import type { SearchResult } from '../../../core/contracts/api/search';
import { SEARCH_FILES_PORT, type SearchFiles } from '../../../core/search/port';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { shapeSearch } from './rank';
import type { WorkspaceSession } from '../../workspace/session';
import { SearchService } from './service';

const service = (s: WorkspaceSession): SearchService => s.service('search', (x) => new SearchService(x));

/** Délai avant la construction de l'index après l'ouverture d'un espace : l'ouverture et le premier écran passent d'abord. */
const WARM_DELAY_MS = 3000;

function createSearchHandlers(ctx: ModuleContext): Handlers<keyof SearchApi & string> {
  return {
    'search.run': async (p): Promise<SearchResult> => shapeSearch(await service(ctx.requireSession()).run(p), p),
  };
}

export const searchModule: BackendModule = {
  id: 'search',
  migrations: [],
  createHandlers: createSearchHandlers,
  /** Index construit peu après l'ouverture, par lots qui cèdent la main : la première recherche n'attend pas sa construction. */
  onSessionOpen(session) {
    session.service<SearchFiles>(SEARCH_FILES_PORT, (s) => ({ readAll: () => service(s).readAllFiles() }));
    setTimeout(() => {
      if (!session.isClosed) void service(session).warm();
    }, WARM_DELAY_MS).unref();
  },
};
