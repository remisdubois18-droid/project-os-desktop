/**
 * Module backend « docreviews » (BAO-21, étape 3) : circuit de visa d'un document. Contrat : src/core/contracts/api/docReviews.ts.
 * La version visée est lue par `documents.get`, sans importer `documents` ; son numéro du moment, par le noyau (`versionNumberNow`).
 * Aucun gestionnaire n'écrit dans un élément.
 */
import type { DocReviewsApi } from '../../../core/contracts/api';
import { PERSON_NAME_HOLDERS_SERVICE, PersonNameHolders } from '../../../core/people/fields';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { docReviewsMigrations } from './migrations';
import { ReviewerNames } from './person-names';
import { DocReviewService } from './service';
import { visaDecisionEntry } from '../../../core/decisions';
import { deleteRowsWhere, owned } from '../../util/purge-rows';

function createDocReviewHandlers(ctx: ModuleContext): Handlers<keyof DocReviewsApi & string> {
  /** Version et nature de l'élément : lues par l'API des documents. */
  const detailOf = (documentId: string) => ctx.app.call('documents.get', { documentId });
  const c = () => ctx.requireSession().service('docreviews', (s) => new DocReviewService(s));
  return {
    'docReview.list': (p) => c().list(p.documentId),
    'docReview.open': async (p) => {
      const service = c();
      return service.open(p, await detailOf(p.documentId));
    },
    'docReview.changeVisa': (p) => c().changeVisa(p),
    'docReview.inscribeVisa': (p) => c().inscribeVisa(p),
    'docReview.giveVisa': (p) => c().giveVisa(p),
    'docReview.close': (p) => c().close(p.circuitId),
    'docReview.withdraw': (p) => c().withdraw(p.circuitId),
    'docReview.renew': async (p) => {
      const service = c();
      return service.renew(p, await detailOf(service.documentOf(p.circuitId)));
    },
    'docReview.pending': (p) => c().pending(p.projectId),
  };
}

export const docReviewsModule: BackendModule = {
  id: 'docreviews',
  onSessionOpen: (session) => session.service(PERSON_NAME_HOLDERS_SERVICE, () => new PersonNameHolders()).add('docreviews', new ReviewerNames(session)),
  /** Suppression définitive (D-326) : circuits de visa d'un document effacé et leurs relecteurs. */
  purgeItemData: (session, { itemIds }) => {
    const db = session.db;
    const circuits = db.all<{ id: string }>(`SELECT id FROM doc_review_circuits WHERE document_id IN (SELECT value FROM json_each(?))`, JSON.stringify(itemIds)).map((r) => r.id);
    return owned(deleteRowsWhere(db, 'doc_review_reviewers', 'circuit_id', circuits), deleteRowsWhere(db, 'doc_review_circuits', 'document_id', itemIds));
  },
  migrations: docReviewsMigrations,
  createHandlers: createDocReviewHandlers,
  // Registre unique des décisions (D-317) : chaque visa posé ou reçu est une décision sur une version du document.
  readDecisions: (session, scope) => session.service('docreviews', (s) => new DocReviewService(s)).visaFacts(scope.projectIds).map(visaDecisionEntry),
  /**
   * Réplication : les deux tables sont répliquées, de portée projet (colonne `project_id` de la ligne, comme `card_comments`).
   * Les écritures sont captées et rejouées ; les identifiants du circuit et de ses relecteurs sont créés par
   * `session.newEntityId()` (imposés au rejeu) ; chaque visa est posé en valeurs absolues. Un visa donné n'est jamais effacé (un
   * circuit retiré garde ses lignes). Aucun fichier géré, aucune méthode non captée.
   */
  replication: { replicatedTables: ['doc_review_circuits', 'doc_review_reviewers'] },
  tableScopes: {
    doc_review_circuits: { kind: 'project', project: { column: 'project_id' } },
    doc_review_reviewers: { kind: 'project', project: { column: 'project_id' } },
  },
};
