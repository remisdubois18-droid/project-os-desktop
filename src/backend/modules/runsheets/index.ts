/**
 * Module backend « runsheets » (D-789, D-790 ; UC-16, UC-18) : déroulé heure par heure d'une opération. Méthodes `runsheet.*`
 * (contrat : src/core/contracts/api/runsheets.ts). Les deux tables suivent le projet : fichier du projet et équipe.
 */
import type { RunsheetsApi } from '../../../core/contracts/api';
import { PERSON_NAME_HOLDERS_SERVICE, PersonNameHolders } from '../../../core/people/fields';
import { validateRunsheetsBlock } from '../../../core/runsheets/model';
import { clearColumnWhere, owned } from '../../util/purge-rows';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { runsheetsMigrations } from './migrations';
import { RunsheetAssigneeNames, RunsheetsService } from './service';

const serviceOf = (session: WorkspaceSession): RunsheetsService => session.service('runsheets', (s) => new RunsheetsService(s));

function createRunsheetHandlers(ctx: ModuleContext): Handlers<keyof RunsheetsApi & string> {
  const r = () => serviceOf(ctx.requireSession());
  return {
    'runsheet.list': (p) => r().list(p.projectId, p.itemId),
    'runsheet.upcoming': (p) => r().upcoming(p.from, p.until),
    'runsheet.takeMoved': () => r().takeMoved(),
    'runsheet.create': (p) => r().create(p),
    'runsheet.update': (p) => r().update(p),
    'runsheet.remove': (p) => r().remove(p.id),
    'runsheet.duplicate': (p) => r().duplicate(p),
    'runsheet.addStep': (p) => r().addStep(p),
    'runsheet.updateStep': (p) => r().updateStep(p),
    'runsheet.removeStep': (p) => r().removeStep(p.id, p.stepId),
    'runsheet.shift': (p) => r().shift(p.id, p.stepId, p.minutes),
    'runsheet.start': (p) => r().start(p.id),
    'runsheet.startStep': (p) => r().startStep(p.id, p.stepId),
    'runsheet.endStep': (p) => r().endStep(p.id, p.stepId),
    'runsheet.skipStep': (p) => r().skipStep(p.id, p.stepId, p.note),
    'runsheet.reopenStep': (p) => r().reopenStep(p.id, p.stepId),
    'runsheet.correctStep': (p) => r().correctStep(p),
    'runsheet.decide': (p) => r().decide(p),
    'runsheet.goBack': (p) => r().goBack(p.id),
    'runsheet.close': (p) => r().close(p.id),
    'runsheet.reopen': (p) => r().reopen(p.id),
  };
}

export const runsheetsModule: BackendModule = {
  id: 'runsheets',
  migrations: runsheetsMigrations,
  createHandlers: createRunsheetHandlers,
  replication: { replicatedTables: ['runsheets', 'runsheet_steps'] },
  tableScopes: {
    runsheets: { kind: 'project', project: { column: 'project_id' } },
    runsheet_steps: { kind: 'project', project: { column: 'project_id' } },
  },
  hasProjectData: (session, projectId) => !!session.db.get('SELECT 1 FROM runsheets WHERE project_id = ? LIMIT 1', projectId),
  validateMethodBlock: (block) => validateRunsheetsBlock(block),
  // Un changement de statut peut poser la date de l’élément (D-596).
  afterItemUpdate: (session, { item, before, undo }) => serviceOf(session).followItem(item, before, undo === true),
  afterItemTransition: (session, { item, before, undo }) => serviceOf(session).followItem(item, before, undo === true),
  /** Suppression définitive (D-326) : le déroulé reste, il ne cite plus l'élément effacé. */
  purgeItemData: (session, { itemIds }) => {
    clearColumnWhere(session.db, 'runsheets', 'item_id', itemIds);
    return owned();
  },
  onSessionOpen(session) {
    session.service(PERSON_NAME_HOLDERS_SERVICE, () => new PersonNameHolders()).add('runsheets.assignee', new RunsheetAssigneeNames(session));
  },
};
