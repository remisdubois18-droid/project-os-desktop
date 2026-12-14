/**
 * Module backend « docreviews » — responsable : chantier BAO-21, étape 3 (circuit de visa d'un document ; UC-27, UC-36, UC-37,
 * UC-42). Migrations : identifiants `docreviews.NNNN_nom`. Méthodes d'API : `docReview.*` (contrat :
 * src/core/contracts/api/docReviews.ts).
 *
 * Le module n'importe pas `documents` : la version visée est lue par l'API (`ctx.app.call('documents.get', …)`), sous les droits
 * du compte de l'appel, à l'origine et au point. Aucun gestionnaire n'écrit dans un élément ni ne fait une transition.
 */
import type { DocReviewsApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { resolveDocReviewAccessTarget } from './access';
import { docReviewsMigrations } from './migrations';
import { DocReviewService } from './service';
import { visaDecisionEntry } from '../../../core/decisions';
import { deleteRowsWhere, owned } from '../../util/purge-rows';

function createDocReviewHandlers(ctx: ModuleContext): Handlers<keyof DocReviewsApi & string> {
  const c = () => ctx.requireSession().service('docreviews', (s) => new DocReviewService(s));
  return {
    'docReview.list': (p) => c().list(p.documentId),
    'docReview.open': async (p) => {
      const service = c();
      // Version et nature de l'élément : lues par l'API des documents (droits de l'appel), jamais au rejeu d'une opération reçue.
      const detail = service.checkedHere ? await ctx.app.call('documents.get', { documentId: p.documentId }) : null;
      return service.open(p, detail);
    },
    'docReview.giveVisa': (p) => c().giveVisa(p),
    'docReview.changeVisa': (p) => c().changeVisa(p),
    'docReview.inscribeVisa': (p) => c().inscribeVisa(p),
    'docReview.close': (p) => c().close(p.circuitId),
    'docReview.withdraw': (p) => c().withdraw(p.circuitId),
  };
}

export const docReviewsModule: BackendModule = {
  id: 'docreviews',
  /** Suppression définitive (D-326) : circuits de visa d'un document effacé et leurs relecteurs. */
  purgeItemData: (session, { itemIds }) => {
    const db = session.db;
    const circuits = db.all<{ id: string }>(`SELECT id FROM doc_review_circuits WHERE document_id IN (${itemIds.map(() => '?').join(', ')})`, ...itemIds).map((r) => r.id);
    return owned(deleteRowsWhere(db, 'doc_review_reviewers', 'circuit_id', circuits), deleteRowsWhere(db, 'doc_review_circuits', 'document_id', itemIds));
  },
  migrations: docReviewsMigrations,
  createHandlers: createDocReviewHandlers,
  resolveAccessTarget: resolveDocReviewAccessTarget,
  // Registre unique des décisions (D-317) : chaque visa posé ou reçu est une décision sur une version du document.
  readDecisions: (session, scope) => session.service('docreviews', (s) => new DocReviewService(s)).visaFacts(scope.projectIds).map(visaDecisionEntry),
  /**
   * Réplication : les deux tables sont répliquées, de portée projet (colonne `project_id` de la ligne, comme `card_comments`).
   * Les écritures sont captées et rejouées ; les identifiants du circuit et de ses relecteurs sont créés par
   * `session.newEntityId()` (imposés au rejeu) ; chaque visa est posé en valeurs absolues. Aucune ligne n'est jamais effacée (un
   * circuit retiré garde ses lignes). Aucun fichier géré, aucune méthode non captée.
   */
  replication: { replicatedTables: ['doc_review_circuits', 'doc_review_reviewers'] },
  tableScopes: {
    doc_review_circuits: { kind: 'project', project: { column: 'project_id' } },
    doc_review_reviewers: { kind: 'project', project: { column: 'project_id' } },
  },
};
