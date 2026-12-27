/**
 * Module backend « projecttemplates » (D-695 ; UC-04, UC-05). Migrations : `projecttemplates.NNNN_nom`. Méthodes d'API : `projecttemplate.*`
 * (contrat : src/core/contracts/api/projecttemplates.ts).
 */
import type { ProjectTemplateApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { projectTemplatesMigrations } from './migrations';
import { ProjectTemplateService } from './service';

function createProjectTemplateHandlers(ctx: ModuleContext): Handlers<keyof ProjectTemplateApi & string> {
  const svc = () => ctx.requireSession().service('project-templates', (s) => new ProjectTemplateService(s));
  return {
    'projecttemplate.list': (p) => svc().list(p.includeArchived ?? false),
    'projecttemplate.read': (p) => svc().read(p.id),
    'projecttemplate.create': (p) => svc().create(p.title, p.content),
    'projecttemplate.update': (p) => svc().update(p.id, p, p.rev),
    'projecttemplate.archive': (p) => svc().archive(p.id, p.archived),
    'projecttemplate.share': (p) => svc().share(p.id),
  };
}

export const projectTemplatesModule: BackendModule = {
  id: 'projecttemplates',
  migrations: projectTemplatesMigrations,
  createHandlers: createProjectTemplateHandlers,
  replication: { replicatedTables: ['project_templates'] },
  tableScopes: { project_templates: { kind: 'workspace' } },
};
