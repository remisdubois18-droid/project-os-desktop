/**
 * Module backend « search » — responsable : chantier T10-RECHERCHE-GLOBALE (recherche globale en lecture seule). Aucune migration,
 * aucune table, aucune réplication, aucune écriture. Méthode d'API : `search.run` (contrat : src/core/contracts/api/search.ts).
 *
 * Le gestionnaire rend le résultat **brut** ; le filtre de droits du module `access` le réduit, trie et coupe avant toute sortie.
 */
import type { SearchApi } from '../../../core/contracts/api';
import type { SearchResult } from '../../../core/contracts/api/search';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { SearchService } from './service';

function createSearchHandlers(ctx: ModuleContext): Handlers<keyof SearchApi & string> {
  return {
    // Le type de retour du contrat est celui d'après le filtre ; le dispatcher applique le filtre avant de rendre quoi que ce soit.
    'search.run': async (p) => (await ctx.requireSession().service('search', (s) => new SearchService(s)).run(p)) as unknown as SearchResult,
  };
}

export const searchModule: BackendModule = {
  id: 'search',
  migrations: [],
  createHandlers: createSearchHandlers,
};
