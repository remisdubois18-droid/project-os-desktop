/**
 * Module backend « search » — responsable : chantier T10-RECHERCHE-GLOBALE (recherche globale en lecture seule), index plein texte
 * ajouté par l'audit du 2026-12-11 (FUN-09). Une seule table de l'espace, propre au poste : le texte reconnu sur les scans (D-1084,
 * `scan-texts.ts`). L'index vit dans la base temporaire **en mémoire** de la connexion (`text-index.ts`). Méthode d'API : `search.run`
 * (contrat : src/core/contracts/api/search.ts).
 *
 * Le service rend les lignes brutes ; `rank.ts` les classe et les coupe (audit du 2026-12-11, D-312 : la V1 n'a pas de droits).
 */
import type { SearchApi } from '../../../core/contracts/api';
import type { SearchHit, SearchResult } from '../../../core/contracts/api/search';
import { PosError } from '../../../core/contracts/errors';
import { SEARCH_FILES_PORT, type SearchFiles } from '../../../core/search/port';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { shapeSearch } from './rank';
import type { WorkspaceSession } from '../../workspace/session';
import { SearchService } from './service';
import { searchMigrations } from './migrations';
import { dropUnusedScans } from './scan-texts';

const service = (s: WorkspaceSession): SearchService => s.service('search', (x) => new SearchService(x));

/** Pièces jointes qui portent les mots cherchés, toutes pages réunies, classées comme à l'écran (port `SEARCH_FILES_PORT`). */
async function findFiles(session: WorkspaceSession, query: string): Promise<{ hits: SearchHit[]; cut: boolean }> {
  const params = { query, kinds: ['file' as const], includeArchived: true, includeTrash: true, limit: 100, sort: 'recent' as const };
  const raw = await service(session)
    .run(params)
    .catch((e: unknown) => {
      // Nom d'une seule lettre par mot : la recherche le refuse ; aucune pièce ne peut être citée.
      if (PosError.is(e) && e.code === 'VALIDATION') return null;
      throw e;
    });
  const hits: SearchHit[] = [];
  if (raw === null) return { hits, cut: false };
  let cut = false;
  for (let more = true; more; ) {
    const page = shapeSearch(raw, { ...params, offset: hits.length });
    cut ||= page.capped;
    hits.push(...page.hits);
    more = page.more && page.hits.length > 0;
  }
  return { hits, cut };
}

/** Délai avant la construction de l'index après l'ouverture d'un espace : l'ouverture et le premier écran passent d'abord. */
const WARM_DELAY_MS = 3000;

function createSearchHandlers(ctx: ModuleContext): Handlers<keyof SearchApi & string> {
  return {
    'search.run': async (p): Promise<SearchResult> => shapeSearch(await service(ctx.requireSession()).run(p), p),
  };
}

export const searchModule: BackendModule = {
  id: 'search',
  migrations: searchMigrations,
  replication: { stationTables: ['search_scans'] },
  createHandlers: createSearchHandlers,
  /** Index construit peu après l'ouverture, par lots qui cèdent la main : la première recherche n'attend pas sa construction. */
  onSessionOpen(session) {
    session.service<SearchFiles>(SEARCH_FILES_PORT, (x) => ({ readAll: () => service(x).readAllFiles(), find: (query) => findFiles(x, query), texts: () => service(x).fileTexts() }));
    setTimeout(() => {
      if (session.isClosed) return;
      const search = service(session);
      void search.warm().then(() => {
        if (!session.isClosed) search.scans.watch();
      });
    }, WARM_DELAY_MS).unref();
  },
  // Texte reconnu d'un contenu effacé pour de bon : il part avec lui (D-1084).
  onTrashPurged: (session) => void dropUnusedScans(session.db),
  purgeProjectData: (session, projectId) => dropUnusedScans(session.db, projectId),
};
