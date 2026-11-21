/**
 * Module backend « mailsend » — titulaire : chantier BAO-9 (relance D-264/D-265, étape R-2 ; UC-25, UC-32). Réglages de la
 * phrase d'envoi du compte rendu, par l'espace et par le projet. Migrations : identifiants `mailsend.NNNN_nom`. Méthodes
 * d'API : `mailsend.*` (contrat : src/core/contracts/api/mailsend.ts).
 *
 * Réplication : la table `mailsend_phrases` suit l'équipe, comme les communications : portée du projet pour la ligne d'un
 * projet, portée de l'espace pour celle de l'espace (`project_id` nul). Les deux écritures sont captées et rejouées
 * telles quelles ; la ligne a un identifiant stable (projet, ou identifiant fixe de l'espace) : aucun identifiant imposé.
 * `mailsend.phrase` est une lecture.
 */
import type { MailsendApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { mailsendMigrations } from './migrations';
import { MailsendService } from './service';

function createMailsendHandlers(ctx: ModuleContext): Handlers<keyof MailsendApi & string> {
  const m = () => ctx.requireSession().service('mailsend', (s) => new MailsendService(s));
  return {
    'mailsend.phrase': (p) => m().phrase(p.projectId),
    'mailsend.setProjectPhrase': (p) => m().setProjectPhrase(p.projectId, p.body, p.rev),
    'mailsend.setWorkspacePhrase': (p) => m().setWorkspacePhrase(p.body, p.rev),
  };
}

export const mailsendModule: BackendModule = {
  id: 'mailsend',
  migrations: mailsendMigrations,
  createHandlers: createMailsendHandlers,
  replication: { replicatedTables: ['mailsend_phrases'] },
  tableScopes: { mailsend_phrases: { kind: 'project', project: { column: 'project_id' } } },
};
