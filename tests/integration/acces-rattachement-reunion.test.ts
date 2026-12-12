/**
 * Rattachement à une réunion (UC-08), garde du mode individuel : `links.create` de genre `produced_by` est accepté,
 * le lien se retire, et une proposition à la source inconnue est « introuvable ». (Les règles des comptes d'équipe ont
 * été retirées avec le mode équipe, D-313.)
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

/** Refus d'un appel (code, message, détails). */
async function failure(call: Promise<unknown>): Promise<{ code: unknown; message: unknown; details: unknown }> {
  try {
    await call;
  } catch (e) {
    const x = e as { code?: unknown; message?: unknown; details?: unknown };
    return { code: x.code, message: x.message, details: x.details };
  }
  throw new Error('Appel accepté : un refus était attendu.');
}

describe('règle 1 : mode individuel', () => {
  it('mode individuel inchangé : links.create de genre produced_by accepté, source inconnue d’une proposition « introuvable » (garde)', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'solo'), name: 'Solo' });
    const alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const copil = (await app.call('meetings.schedule', { projectId: alpha, title: 'Copil', date: '2026-10-10' })).meeting;
    const a = await app.call('items.create', { projectId: alpha, typeKey: 'action', title: 'A' });
    expect(await app.call('links.create', { projectId: alpha, fromId: a.id, toId: copil.id, kind: 'produced_by' })).toMatchObject({ kind: 'produced_by' });
    const link = (await app.call('links.list', { projectId: alpha, itemId: a.id, kind: 'produced_by' }))[0]!;
    expect(await app.call('links.delete', { id: link.id })).toBeNull();
    expect((await failure(app.call('proposals.create', { projectId: alpha, sourceKind: 'bidon', sourceId: newId(), targetTypeKey: 'action', payload: { title: 'X' } }))).code).toBe('NOT_FOUND');
    expect(await app.call('proposals.create', { projectId: alpha, sourceKind: 'meeting', sourceId: copil.id, targetTypeKey: 'action', payload: { title: 'Y' } })).toMatchObject({ sourceId: copil.id });
  }, 60_000);
});
