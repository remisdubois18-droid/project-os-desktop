/** V2-5 : le résumé du Journal d’un rôle créé accorde « permission » avec le nombre, sans « (s) ». */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const read = (group: string): AccessPermission => ({ grant: { kind: 'group', group: group as never, nature: 'read' }, scope: { kind: 'workspace' } });

describe('V2-5 : Journal, rôle créé', () => {
  it('« 1 permission » au singulier, « 2 permissions » au pluriel (rendus exacts)', async () => {
    env = testEnv();
    const app = env.makeApp({});
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await app.call('access.enableTeam', { confirm: true });
    const one = await app.call('access.createRole', { name: 'Un seul droit', permissions: [read('projects')] });
    const two = await app.call('access.createRole', { name: 'Deux droits', permissions: [read('projects'), read('items')] });
    const summary = async (id: string) => {
      const ev = (await app.call('history.list', { entityId: id, limit: 50 })).find((e) => String((e.data as { summary?: string } | null)?.summary ?? '').startsWith('Rôle « '));
      return (ev?.data as { summary: string } | undefined)?.summary;
    };
    expect(await summary(one.id)).toBe('Rôle « Un seul droit » créé : 1 permission');
    expect(await summary(two.id)).toBe('Rôle « Deux droits » créé : 2 permissions');
  });
});
