/**
 * Module « rollout » (D-779, D-864) : le bloc `modules.rollout` d'une méthode, et la suite d'une vague déplacée. Aucune table : les lignes et les
 * vagues sont des éléments du projet.
 */
import type { RolloutApi } from '../../../core/contracts/api';
import { validateRolloutBlock } from '../../../core/rollout/config';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers } from '../types';
import { RolloutService } from './service';

const serviceOf = (session: WorkspaceSession): RolloutService => session.service('rollout', (s) => new RolloutService(s));

export const rolloutModule: BackendModule = {
  id: 'rollout',
  migrations: [],
  createHandlers: (ctx): Handlers<keyof RolloutApi & string> => ({ 'rollout.takeMoved': () => serviceOf(ctx.requireSession()).takeMoved() }),
  validateMethodBlock: (block, definition) => validateRolloutBlock(block, definition),
  // Un changement de statut peut poser la date de la vague (D-596).
  afterItemUpdate: (session, { item, before }) => serviceOf(session).follow(item, before),
  afterItemTransition: (session, { item, before }) => serviceOf(session).follow(item, before),
};
