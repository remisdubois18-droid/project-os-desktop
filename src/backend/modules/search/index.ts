/**
 * Module backend « search » — responsable : chantier T10-RECHERCHE-GLOBALE (recherche globale en lecture seule). Aucune migration,
 * aucune table, aucune réplication, aucune écriture. Méthode d'API : `search.run` (contrat : src/core/contracts/api/search.ts).
 *
 * Le service rend les lignes brutes ; `rank.ts` les classe et les coupe (audit du 2026-12-11, D-312 : la V1 n'a pas de droits).
 */
import type { SearchApi } from '../../../core/contracts/api';
import type { SearchResult } from '../../../core/contracts/api/search';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { shapeSearch } from './rank';
import { SearchService } from './service';

function createSearchHandlers(ctx: ModuleContext): Handlers<keyof SearchApi & string> {
  return {
    'search.run': async (p): Promise<SearchResult> => shapeSearch(await ctx.requireSession().service('search', (s) => new SearchService(s)).run(p), p),
  };
}

export const searchModule: BackendModule = {
  id: 'search',
  migrations: [],
  createHandlers: createSearchHandlers,
};
