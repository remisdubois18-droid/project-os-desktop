/** Un projet et ses automatismes (D-603), sur l'API réelle. */
import { join } from 'node:path';
import type { FlowSpec } from '../../src/core/contracts/api/flows';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { readCalendarOf } from '../../src/backend/modules/workcal/read';
import { workdayFrom } from '../../src/core/domain/workdays';
import { testEnv, type TestEnv } from './backend';

let env: TestEnv | undefined;
export const nettoyer = () => {
  env?.cleanup();
  env = undefined;
};

/** Échéance qu'un automatisme pose pour ce jour (D-868) : lui, ou le premier jour de travail qui suit. */
export const jourTravaille = (app: BackendApp, day: string, person: string | null = null): string => workdayFrom(readCalendarOf(app.requireSession().db, person).calendar, day);

export async function monde(methodKey = 'builtin.simple') {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const p = await app.call('projects.create', { name: 'Refonte', code: 'REF', methodKey });
  const regle = (spec: Partial<FlowSpec> & Pick<FlowSpec, 'when' | 'then'>, name = 'Essai') => app.call('flow.save', { projectId: p.id, name, spec: { typeKey: 'action', only: [], ...spec } });
  const action = (title: string, fields: Record<string, unknown> = {}, more: object = {}) => app.call('items.create', { projectId: p.id, typeKey: 'action', title, fields, ...more } as never);
  const lire = (id: string) => app.call('items.get', { id });
  const vers = async (id: string, ...states: string[]) => {
    let it = await lire(id);
    for (const to of states) it = await app.call('items.transition', { id, rev: it.rev, to });
    return it;
  };
  const etat = () => app.call('flow.list', { projectId: p.id });
  const titres = async () => (await app.call('items.list', { projectId: p.id })).filter((i) => !i.deletedAt).map((i) => i.title).sort();
  return { app, p, regle, action, lire, vers, etat, titres };
}
