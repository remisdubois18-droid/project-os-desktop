/**
 * Liens entre tâches d'un planning importé (D-411, constat DATA-N08 ; UC-06, UC-16) : création par le noyau (`links.create`, genre
 * `depends_on`, type et décalage), dans la transaction de l'import, après les lignes. Même chemin pour l'aperçu (transaction annulée :
 * le bilan dit ce qui sera créé) et pour l'exécution (le bilan dit ce qui a été créé). Chaque création est isolée (transaction
 * imbriquée) : un lien refusé par le noyau (dépendance circulaire…) est écarté et compté, jamais l'import entier.
 */
import { IMPORT_LINK_DETAILS_MAX, type ImportApplyParams, type ImportLinksSummary } from '../../../core/contracts/api/imports';
import { errorMessages } from '../../../core/contracts/errors';
import { isDependencyType } from '../../../core/domain/link-timing';
import type { WorkspaceSession } from '../../workspace/session';

export type ImportLinksParams = NonNullable<ImportApplyParams['links']>;

/** Bilan et identifiants des liens créés (gardés avec le lot : « Annuler le lot » les retire). */
export interface ImportLinksWritten {
  summary: ImportLinksSummary;
  createdIds: string[];
}

/** Ajoute une phrase au détail, dans la limite du contrat (le nombre reste juste au-delà). */
export function pushDetail(details: string[], message: string): void {
  if (details.length < IMPORT_LINK_DETAILS_MAX) details.push(message.slice(0, 500));
}

/**
 * Crée les liens prévus entre les éléments des lignes (`itemOf(index)` : élément écrit ou rapproché de la ligne, `null` si la ligne
 * n'a pas d'élément ici). À appeler dans la transaction de l'import (opération de service `import`).
 */
export function writeImportLinks(s: WorkspaceSession, projectId: string, links: ImportLinksParams, itemOf: (index: number) => string | null): ImportLinksWritten {
  const details = [...links.details];
  const summary: ImportLinksSummary = { created: 0, existing: 0, ignored: links.ignored, adjusted: 0, details };
  const createdIds: string[] = [];
  for (const c of links.create) {
    const fromId = itemOf(c.from);
    const toId = itemOf(c.to);
    if (!fromId || !toId) {
      summary.ignored++;
      pushDetail(details, `Ligne ${c.line} : une des deux tâches du lien n’est pas importée ; lien non créé.`);
      continue;
    }
    // Réimportation : la même paire déjà liée n'est pas recréée ; un autre type ou décalage est laissé tel quel (jamais changé en silence).
    const existing = s.db.get<{ dep_type: string | null; lag_days: number | null }>(
      'SELECT dep_type, lag_days FROM links WHERE from_id = ? AND to_id = ? AND kind = ?',
      fromId,
      toId,
      'depends_on',
    );
    if (existing) {
      const type = isDependencyType(existing.dep_type) ? existing.dep_type : 'fs';
      const lag = typeof existing.lag_days === 'number' ? existing.lag_days : 0;
      if (type === c.type && lag === c.lagDays) summary.existing++;
      else {
        summary.ignored++;
        pushDetail(details, `Ligne ${c.line} : ce lien existe déjà dans le projet avec un autre type ou un autre décalage ; il est laissé tel quel.`);
      }
      continue;
    }
    try {
      const link = s.tx(() =>
        s.links.create({ projectId, fromId, toId, kind: 'depends_on', ...(c.type !== 'fs' ? { dependencyType: c.type } : {}), ...(c.lagDays !== 0 ? { lagDays: c.lagDays } : {}) }),
      );
      summary.created++;
      createdIds.push(link.id);
      if (c.adjusted) {
        summary.adjusted++;
        pushDetail(details, c.adjusted);
      }
    } catch (e) {
      summary.ignored++;
      pushDetail(details, `Ligne ${c.line} : lien non créé (${errorMessages(e).join(' ; ')}).`);
    }
  }
  return { summary, createdIds };
}

/** « 3 liens créés, 1 ignoré » : texte de l'historique du lot. */
export function linksText(l: ImportLinksSummary): string {
  const n = (k: number, one: string, many: string) => `${k} ${k > 1 ? many : one}`;
  return [
    n(l.created, 'lien créé', 'liens créés'),
    ...(l.existing ? [n(l.existing, 'lien déjà présent', 'liens déjà présents')] : []),
    n(l.ignored, 'lien ignoré', 'liens ignorés'),
  ].join(', ');
}
