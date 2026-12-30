/** Module backend « whatif » (D-1050, D-1051 ; UC-16, UC-18) : études du planning, qui suivent le projet dans son fichier et dans l'équipe. */
import type { WhatifApi } from '../../../core/contracts/api';
import { owned } from '../../util/purge-rows';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers } from '../types';
import { whatifMigrations } from './migrations';
import { WhatifService } from './service';

const serviceOf = (session: WorkspaceSession): WhatifService => session.service('whatif', (s) => new WhatifService(s));

export const whatifModule: BackendModule = {
  id: 'whatif',
  migrations: whatifMigrations,
  createHandlers: (ctx): Handlers<keyof WhatifApi & string> => {
    const w = () => serviceOf(ctx.requireSession());
    return {
      'study.list': (p) => w().list(p.projectId, p.kind),
      'study.create': (p) => w().create(p),
      'study.update': (p) => w().update(p),
      'study.remove': (p) => w().remove(p.id),
    };
  },
  replication: { replicatedTables: ['plan_studies'] },
  tableScopes: { plan_studies: { kind: 'project', project: { column: 'project_id' } } },
  hasProjectData: (session, projectId) => !!session.db.get('SELECT 1 FROM plan_studies WHERE project_id = ? LIMIT 1', projectId),
  purgeItemData: (session, { itemIds }) => {
    serviceOf(session).forget(itemIds);
    return owned();
  },
};
