/**
 * Ouverture d'un schéma dans l'éditeur (chantier SCHEMAS, relance 1), sans React. La dernière version d'un schéma peut ne pas
 * être un schéma valide (copie de travail modifiée hors de l'application, version venue d'un autre poste) : le service la refuse
 * (`VALIDATION`). L'éditeur ouvre alors la **dernière version valide** et dit lesquelles ont été écartées ; l'enregistrement part
 * de la dernière version rangée (`latestVersion`), il ne réécrit rien d'ancien.
 *
 * Seules deux lectures existantes, de même droit : `documents.readDiagram` et `documents.get` (liste des versions). Tout autre
 * refus (droit, fichier altéré sur le disque, introuvable) n'est jamais contourné : il est rendu tel quel. La recherche est bornée.
 */
import type { ApiResult } from '../../../core/contracts/api';

export type OpenCall = (method: string, params: unknown) => Promise<unknown>;
type Reading = ApiResult<'documents.readDiagram'>;

/** Nombre de versions plus anciennes relues au plus, après le refus de la dernière. */
export const OLDER_TRIES = 20;

const codeOf = (e: unknown): unknown => (typeof e === 'object' && e !== null ? (e as { code?: unknown }).code : undefined);

export async function openLatestValid(call: OpenCall, documentId: string): Promise<{ read: Reading; skipped: number[] }> {
  let first: unknown;
  try {
    return { read: (await call('documents.readDiagram', { documentId })) as Reading, skipped: [] };
  } catch (e) {
    if (codeOf(e) !== 'VALIDATION') throw e;
    first = e;
  }
  const detail = (await call('documents.get', { documentId })) as { versions: { id: string; version: number }[] };
  const versions = [...detail.versions].sort((a, b) => b.version - a.version);
  const latest = versions[0];
  if (!latest) throw first;
  const skipped = [latest.version];
  for (const v of versions.slice(1, 1 + OLDER_TRIES)) {
    try {
      return { read: (await call('documents.readDiagram', { documentId, versionId: v.id })) as Reading, skipped };
    } catch (e) {
      if (codeOf(e) !== 'VALIDATION') throw e;
      skipped.push(v.version);
    }
  }
  throw first;
}

/** Phrase dite à l'ouverture quand des versions ont été écartées. */
export function skippedSentence(opened: number, skipped: readonly number[], latest: number): string {
  const list = skipped.length === 1 ? `La version ${skipped[0]} n’est pas un schéma valide` : `Les versions ${skipped.join(', ')} ne sont pas des schémas valides`;
  return `${list} : la version ${opened}, la dernière valide, est ouverte. Enregistrer fera la version ${latest + 1} à partir d’elle ; rien d’autre n’a été modifié.`;
}
