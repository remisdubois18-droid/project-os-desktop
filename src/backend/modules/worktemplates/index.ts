/**
 * Module backend « worktemplates » (D-714 ; UC-16, UC-26). Migrations : `worktemplates.NNNN_nom`. Méthodes d'API : `worktemplate.*`
 * (contrat : src/core/contracts/api/worktemplates.ts).
 */
import type { WorkTemplateApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { workTemplatesMigrations } from './migrations';
import { WorkTemplateService } from './service';

function createWorkTemplateHandlers(ctx: ModuleContext): Handlers<keyof WorkTemplateApi & string> {
  const svc = () => ctx.requireSession().service('work-templates', (s) => new WorkTemplateService(s));
  return {
    'worktemplate.list': (p) => svc().list(p.kind, p.includeArchived ?? false),
    'worktemplate.read': (p) => svc().read(p.id),
    'worktemplate.create': (p) => svc().create(p.title, p.content),
    'worktemplate.update': (p) => svc().update(p.id, p, p.rev),
    'worktemplate.archive': (p) => svc().archive(p.id, p.archived),
    'worktemplate.share': (p) => svc().share(p.id),
  };
}

export const workTemplatesModule: BackendModule = {
  id: 'worktemplates',
  migrations: workTemplatesMigrations,
  createHandlers: createWorkTemplateHandlers,
  replication: { replicatedTables: ['work_templates'] },
  tableScopes: { work_templates: { kind: 'workspace' } },
};
