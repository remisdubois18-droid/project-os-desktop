/**
 * Mise en forme du résultat de la recherche globale (T10) : classement, extrait et coupe d'après les lignes brutes du module.
 * Audit du 2026-12-11 (D-312) : la V1 n'a ni comptes ni droits ; cette étape, faite jusque-là par le filtre du module des droits
 * retiré, est faite ici. Ordre : lignes archivées écartées sauf demande, score, extrait et ordre (`rankLines`), puis coupe.
 */
import { withProjectCode } from '../../../core/domain/qualified-ref';
import type { SearchHit, SearchRawResult, SearchRawRow, SearchResult } from '../../../core/contracts/api/search';
import { cutPage, rankLines, SEARCH_PAGE_DEFAULT, SEARCH_PAGE_MAX, SEARCH_SORTS, type RankInput, type SearchSort } from '../../../core/domain/search-rank';

export function shapeSearch(raw: SearchRawResult, params: { includeArchived?: boolean; sort?: string; offset?: number; limit?: number }): SearchResult {
  const sort: SearchSort = SEARCH_SORTS.includes(params.sort as SearchSort) ? (params.sort as SearchSort) : 'relevance';
  const offset = typeof params.offset === 'number' && Number.isInteger(params.offset) && params.offset >= 0 ? params.offset : 0;
  const limit = typeof params.limit === 'number' && Number.isInteger(params.limit) && params.limit >= 1 ? Math.min(params.limit, SEARCH_PAGE_MAX) : SEARCH_PAGE_DEFAULT;
  const lines: (RankInput & { row: SearchRawRow })[] = [];
  for (const row of raw.rows) {
    if (row.state === 'archived' && params.includeArchived !== true) continue;
    lines.push({ id: `${row.kind}:${row.id}`, updatedAt: row.updatedAt, projectName: row.projectName, title: row.title, fields: row.fields, due: row.facts?.due ?? null, row });
  }
  const { page, total, more } = cutPage(rankLines(lines, raw.wordCount, sort), offset, limit);
  const hits: SearchHit[] = page.map(({ line, snippet, snippetField }) => ({
    kind: line.row.kind,
    id: line.row.id,
    projectId: line.row.projectId,
    itemId: line.row.itemId,
    projectName: line.row.projectId === null ? null : line.row.projectName,
    ...withProjectCode({ code: line.row.projectCode }),
    title: line.row.title,
    ref: line.row.ref,
    typeLabel: line.row.typeLabel,
    state: line.row.state,
    ...(line.row.projectState ? { projectState: line.row.projectState } : {}),
    snippet: snippetField === 'title' || snippetField === 'name' ? '' : snippet,
    snippetField,
    ...(line.row.parent ? { parent: line.row.parent } : {}),
    ...(line.row.spoken ? { spoken: line.row.spoken } : {}),
    ...(line.row.day ? { day: line.row.day } : {}),
    ...(line.row.facts ? { facts: line.row.facts } : {}),
  }));
  return { hits, total, more, capped: raw.capped === true && total > 0, types: raw.types };
}
