/** Module backend « forms » (D-702 à D-704) : formulaires à faire remplir par quelqu'un qui n'a pas Project OS. Contrat : `api/forms.ts`. */
import type { FormsApi } from '../../../core/contracts/api';
import { deleteRowsWhere, owned } from '../../util/purge-rows';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { formsMigrations } from './migrations';
import { FormService } from './service';

function createFormHandlers(ctx: ModuleContext): Handlers<keyof FormsApi & string> {
  const svc = () => ctx.requireSession().service('forms', (s) => new FormService(s));
  return {
    'form.list': (p) => svc().list(p.projectId),
    'form.save': (p) => svc().save(p),
    'form.remove': (p) => svc().remove(p),
    'form.restore': (p) => svc().restore(p.id),
    'form.exportFile': (p) => svc().exportFile(p),
    'form.readResponse': (p) => svc().readResponse(p),
    'form.acceptResponse': (p) => svc().acceptResponse(p),
  };
}

const scope = { kind: 'project', project: { column: 'project_id' } } as const;

export const formsModule: BackendModule = {
  id: 'forms',
  migrations: formsMigrations,
  createHandlers: createFormHandlers,
  purgeItemData: (session, { itemIds }) => owned(deleteRowsWhere(session.db, 'form_receipts', 'entity', itemIds)),
  replication: { replicatedTables: ['form_defs', 'form_receipts'] },
  tableScopes: { form_defs: scope, form_receipts: scope },
};
