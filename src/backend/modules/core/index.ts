import type { BackendModule } from '../types';
import { createCoreHandlers } from './handlers';
import { coreMigrations } from './migrations';

export const coreModule: BackendModule = {
  id: 'core',
  migrations: coreMigrations,
  createHandlers: (ctx) => createCoreHandlers(ctx),
};
