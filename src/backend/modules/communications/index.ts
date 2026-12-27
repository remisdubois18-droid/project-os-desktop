/**
 * Module backend « communications » — responsable : chantier COM-1a (UC-23 à UC-25, UC-32).
 * Migrations : identifiants `communications.NNNN_nom`. Méthodes d'API : `communications.*` (contrat :
 * src/core/contracts/api/communications.ts). La copie dans le presse-papiers (`communications.copy`) n'existe que dans
 * le processus principal, qui remplace ici le gestionnaire par l'implémentation native (src/main/shell-handlers.ts).
 * Réplication (COM-1b, décision de coordination RC-7) : la table `communications` suit le projet entre les postes, portée
 * projet ; `create`, `copyStandard`, `update` et `archive` sont captées et rejouées (identifiant imposé au rejeu par
 * `newEntityId()`, heure et auteur de l'opération). `communications.copy` (presse-papiers) est une lecture : jamais captée.
 */
import type { CommunicationsApi } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { communicationsMigrations } from './migrations';
import { CommunicationsService } from './service';

function createCommunicationsHandlers(ctx: ModuleContext): Handlers<keyof CommunicationsApi & string> {
  const c = () => ctx.requireSession().service('communications', (s) => new CommunicationsService(s));
  return {
    'communications.list': (p) => c().list(p.projectId, p.includeArchived ?? false),
    'communications.create': (p) => c().create(p.projectId, p),
    'communications.copyStandard': (p) => c().copyStandard(p.projectId, p.standardKey),
    'communications.update': (p) => c().update(p.projectId, p.id, p, p.rev),
    'communications.archive': (p) => c().archive(p.projectId, p.id, p.archived),
    'communications.listTemplates': (p) => c().listTemplates(p.includeArchived ?? false),
    'communications.createTemplate': (p) => c().createTemplate(p),
    'communications.updateTemplate': (p) => c().updateTemplate(p.id, p, p.rev),
    'communications.archiveTemplate': (p) => c().archiveTemplate(p.id, p.archived),
    'communications.shareTemplate': (p) => c().shareTemplate(p.id),
    'communications.copyTemplate': (p) => c().copyTemplate(p.projectId, p.templateId),
    'communications.copy': () => {
      throw new PosError('UNSUPPORTED', 'La copie dans le presse-papiers nécessite l’application desktop.');
    },
  };
}

export const communicationsModule: BackendModule = {
  id: 'communications',
  migrations: communicationsMigrations,
  createHandlers: createCommunicationsHandlers,
  replication: { replicatedTables: ['communications', 'message_templates'] },
  tableScopes: { communications: { kind: 'project', project: { column: 'project_id' } }, message_templates: { kind: 'workspace' } },
};
