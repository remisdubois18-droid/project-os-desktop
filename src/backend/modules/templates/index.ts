/** Module backend « templates » (D-738, D-739) : versions précédentes et fichiers des modèles. Contrat : `src/core/contracts/api/templates.ts`. */
import type { TemplateApi } from '../../../core/contracts/api';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { templatesMigrations } from './migrations';
import { TemplateService } from './service';

function createTemplateHandlers(ctx: ModuleContext): Handlers<keyof TemplateApi & string> {
  const svc = () => ctx.requireSession().service('templates', (s) => new TemplateService(s));
  return {
    'template.versions': (p) => svc().versions(p.family, p.id),
    'template.readVersion': (p) => svc().readVersion(p.versionId),
    'template.forgetVersions': (p) => svc().forgetVersions(p.family, p.id),
    'template.exportFile': (p) => svc().exportFile(p),
    'template.readFile': (p) => svc().readFile(p.filePath),
  };
}

export const templatesModule: BackendModule = {
  id: 'templates',
  migrations: templatesMigrations,
  createHandlers: createTemplateHandlers,
  tableScopes: { template_versions: { kind: 'workspace' } },
};
