/**
 * Module backend « flows » (D-603) : automatismes d'un projet. Contrat : `api/flows.ts`. Ils agissent dans la transaction du geste qui les
 * réveille ; un automatisme n'en réveille jamais un autre (D-112).
 */
import type { FlowsApi } from '../../../core/contracts/api';
import { STOPPED_FLOWS_SERVICE, type StoppedFlows } from '../../../core/domain/flows';
import { validateFlowsBlock } from '../../../core/domain/method-flows';
import { PERSON_NAME_HOLDERS_SERVICE, PersonNameHolders } from '../../../core/people/fields';
import { deleteRowsWhere, owned } from '../../util/purge-rows';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { flowsMigrations } from './migrations';
import { FlowPersonNames, FlowService } from './service';

const flowsOf = (session: WorkspaceSession): FlowService => session.service('flows', (s) => new FlowService(s));

function createFlowHandlers(ctx: ModuleContext): Handlers<keyof FlowsApi & string> {
  const svc = () => flowsOf(ctx.requireSession());
  return {
    'flow.list': (p) => svc().list(p.projectId),
    'flow.save': (p) => svc().save(p),
    'flow.setEnabled': (p) => svc().setEnabled(p),
    'flow.remove': (p) => svc().remove(p),
    'flow.restore': (p) => svc().restore(p),
    'flow.takeOver': (p) => svc().takeOver(p),
    'flow.preview': (p) => svc().preview(p),
    'flow.runDue': () => svc().runDue(),
  };
}

const scope = { kind: 'project', project: { column: 'project_id' } } as const;

export const flowsModule: BackendModule = {
  id: 'flows',
  migrations: flowsMigrations,
  createHandlers: createFlowHandlers,
  validateMethodBlock: (block, definition) => validateFlowsBlock(block, definition),
  onSessionOpen: (session) => {
    session.service(PERSON_NAME_HOLDERS_SERVICE, () => new PersonNameHolders()).add('flows', new FlowPersonNames(session));
    flowsOf(session).memory.open();
    session.service<StoppedFlows>(STOPPED_FLOWS_SERVICE, (s) => flowsOf(s).stopped);
  },
  afterItemCreate: (session, e) => flowsOf(session).created(e.item),
  afterItemUpdate: (session, e) => (e.undo ? undefined : flowsOf(session).updated(e.item, e.before)),
  afterItemTransition: (session, e) => (e.undo ? undefined : flowsOf(session).moved(e.item, e.before, e.to)),
  afterItemMarked: (session, e) => flowsOf(session).marked(e.item, e.done),
  beforeItemUndo: (session, e) => flowsOf(session).undo(e.item, e.to),
  purgeItemData: (session, { itemIds }) => owned(deleteRowsWhere(session.db, 'flow_runs', 'item', itemIds), deleteRowsWhere(session.db, 'flow_due', 'item', itemIds)),
  replication: { replicatedTables: ['flows', 'flow_runs', 'flow_due', 'flow_times'] },
  tableScopes: { flows: scope, flow_runs: scope, flow_due: scope, flow_times: scope },
};
