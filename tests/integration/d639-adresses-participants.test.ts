/** D-639 : l'adresse d'un participant déjà écrite dans une réunion du projet n'est plus à retaper. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Adresses' });
});
afterEach(() => env.cleanup());
const project = async (name: string) => (await app.call('projects.create', { name, methodKey: 'builtin.simple' })).id;
const meeting = async (projectId: string) => (await app.call('items.create', { projectId, typeKey: 'reunion', title: 'Point', fields: { date_reunion: '2027-01-05' } })).id;
const add = (meetingId: string, name: string, email?: string) => app.call('meetings.addParticipant', { meetingId, name, ...(email === undefined ? {} : { email }) });

describe('adresse déjà connue (D-639)', () => {
  it('la dernière écrite dans le projet est reprise ; une autre saisie, ou un champ vidé, l’emporte', async () => {
    const p = await project('P');
    await add(await meeting(p), 'Jeanne Martin', 'ancienne@exemple-sa.fr');
    await add(await meeting(p), 'Jeanne Martin', 'jeanne@exemple-sa.fr');
    const next = await meeting(p);
    expect((await add(next, 'Jeanne Martin')).email).toBe('jeanne@exemple-sa.fr');
    expect((await add(next, 'Paul Durand')).email).toBeNull();
    const other = await meeting(p);
    expect((await add(other, 'Jeanne Martin', 'autre@exemple-sa.fr')).email).toBe('autre@exemple-sa.fr');
  });
  it('jamais d’un projet à l’autre', async () => {
    await add(await meeting(await project('P')), 'Jeanne Martin', 'jeanne@exemple-sa.fr');
    expect((await add(await meeting(await project('Q')), 'Jeanne Martin')).email).toBeNull();
  });
});
