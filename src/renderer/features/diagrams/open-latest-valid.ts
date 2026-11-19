/**
 * Ouverture d'un schéma dans l'éditeur (chantier SCHEMAS, relance 1), sans React. La dernière version d'un schéma peut ne pas
 * être un schéma valide (copie de travail modifiée hors de l'application, version venue d'un autre poste) : le service la refuse
 * (`VALIDATION`). L'éditeur ouvre alors la **dernière version valide**, **en lecture seule**, et dit lesquelles ont été écartées.
 * Relance 2 : rien n'est « modifié » à l'ouverture. Pour une version simplement non valide, enregistrer depuis la version ancienne
 * demande un geste explicite (« Repartir de cette version ») ; pour une version d'un **format plus récent** (écrite par une version
 * plus récente de l'application, `newerFormat`), rien n'est enregistré : cela masquerait le travail de l'autre poste.
 *
 * Seules deux lectures existantes, de même droit : `documents.readDiagram` et `documents.get` (liste des versions). Tout autre
 * refus (droit, fichier altéré sur le disque, introuvable) n'est jamais contourné : il est rendu tel quel. La recherche est bornée.
 */
import type { ApiResult } from '../../../core/contracts/api';
import { newerDiagramFormat } from '../../../core/diagrams';

export type OpenCall = (method: string, params: unknown) => Promise<unknown>;
type Reading = ApiResult<'documents.readDiagram'>;

/** Nombre de versions plus anciennes relues au plus, après le refus de la dernière. */
export const OLDER_TRIES = 20;

const codeOf = (e: unknown): unknown => (typeof e === 'object' && e !== null ? (e as { code?: unknown }).code : undefined);
const newerOf = (e: unknown): number | null => newerDiagramFormat(typeof e === 'object' && e !== null ? (e as { details?: unknown }).details : undefined);

export interface OpenedDiagram {
  read: Reading;
  /** Versions plus récentes écartées (non valides), de la plus récente à la plus ancienne. */
  skipped: number[];
  /** Format le plus récent parmi les versions écartées, si l'une a été écrite par une version plus récente de l'application. */
  newerFormat: number | null;
}

export async function openLatestValid(call: OpenCall, documentId: string): Promise<OpenedDiagram> {
  let first: unknown;
  try {
    return { read: (await call('documents.readDiagram', { documentId })) as Reading, skipped: [], newerFormat: null };
  } catch (e) {
    if (codeOf(e) !== 'VALIDATION') throw e;
    first = e;
  }
  let newerFormat = newerOf(first);
  const detail = (await call('documents.get', { documentId })) as { versions: { id: string; version: number }[] };
  const versions = [...detail.versions].sort((a, b) => b.version - a.version);
  const latest = versions[0];
  if (!latest) throw first;
  const skipped = [latest.version];
  for (const v of versions.slice(1, 1 + OLDER_TRIES)) {
    try {
      return { read: (await call('documents.readDiagram', { documentId, versionId: v.id })) as Reading, skipped, newerFormat };
    } catch (e) {
      if (codeOf(e) !== 'VALIDATION') throw e;
      skipped.push(v.version);
      const newer = newerOf(e);
      if (newer !== null) newerFormat = Math.max(newerFormat ?? newer, newer);
    }
  }
  throw first;
}

/** Geste explicite qui permet d'enregistrer depuis une version ancienne (version simplement non valide écartée). */
export const RESTART_LABEL = 'Repartir de cette version';

/**
 * Phrase dite à l'ouverture quand des versions ont été écartées. Format plus récent : lecture seule, rien n'est enregistré.
 * Sinon : lecture seule jusqu'au geste « Repartir de cette version », qui enregistrera la version suivante.
 */
export function olderOpenSentence(opened: number, skipped: readonly number[], latest: number, newerFormat: number | null): string {
  const which = skipped.length === 1 ? `la version ${skipped[0]}` : `les versions ${skipped.join(', ')}`;
  if (newerFormat !== null) {
    return `Ce schéma a été écrit par une version plus récente de l’application (${which}) : ce poste ne sait pas le lire. La version ${opened}, la dernière qu’il sait lire, est ouverte en lecture seule ; rien ne sera enregistré ici. Mettez l’application à jour pour modifier ce schéma.`;
  }
  const list = skipped.length === 1 ? `La version ${skipped[0]} n’est pas un schéma valide` : `Les versions ${skipped.join(', ')} ne sont pas des schémas valides`;
  return `${list} : la version ${opened}, la dernière valide, est ouverte en lecture seule. « ${RESTART_LABEL} » permet de l’enregistrer comme version ${latest + 1} ; rien n’a été modifié.`;
}
