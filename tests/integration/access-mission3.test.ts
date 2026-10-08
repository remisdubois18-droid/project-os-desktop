/**
 * Mission 3 de K, point 5 (suites de la mission 2) : conséquences propres à un compte affichées avec l'aperçu
 * (M2R2-K-6) — projets où il a des droits sans les voir dans sa liste, limite de l'extraction des actions (M2R3-K-1).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const WRITE: AccessPermission['grant'] = { kind: 'nature', nature: 'write' };

describe('M2R2-K-6 : conséquences pour un compte', () => {
  it('écriture seule, règle « @moi », réunion seule, lecture du projet, compte désactivé', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
    const meeting = (await app.call('meetings.schedule', { projectId: alpha.id, title: 'Comité', date: '2026-10-01' })).meeting;

    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const make = async (name: string, permissions: AccessPermission[], scope: { kind: 'workspace' } | { kind: 'project'; projectId: string }) => {
      await app.call('access.selectAccount', { accountId: owner.id });
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
      return acc;
    };
    const onAlpha = { kind: 'project', projectId: alpha.id } as const;
    const max = await make('Max', [{ grant: WRITE, scope: WS }], onAlpha);
    const moe = await make('Moé', [{ grant: READ, scope: WS }, { grant: WRITE, scope: WS }], onAlpha);
    await app.call('access.selectAccount', { accountId: owner.id });
    const moeBeta = await app.call('access.createRole', { name: 'Bêta @moi', permissions: [{ grant: READ, scope: { kind: 'project', projectId: beta.id }, rule: { op: 'eq', field: 'title', value: '@moi' } }] });
    await app.call('access.assign', { accountId: moe.id, roleId: moeBeta.id, scope: WS });
    const obe = await make('Obé', [{ grant: READ, scope: { kind: 'object', objectId: meeting.id } }, { grant: WRITE, scope: { kind: 'object', objectId: meeting.id } }], WS);
    const lou = await make('Lou', [{ grant: READ, scope: WS }, { grant: WRITE, scope: WS }], onAlpha);
    const des = await make('Dés', [{ grant: READ, scope: WS }], onAlpha);
    await app.call('access.selectAccount', { accountId: owner.id });
    const desRow = (await app.call('access.accounts')).find((a) => a.id === des.id)!;
    await app.call('access.updateAccount', { id: des.id, rev: desRow.rev, active: false });

    const of = async (id: string) => (await app.call('access.effective', { accountId: id })).consequences;
    const maxC = await of(max.id);
    expect(maxC).toHaveLength(1);
    expect(maxC[0]).toMatch(/^Aucun projet dans la liste de ce compte/);
    expect(maxC[0]).toContain('le projet où il a des droits');
    const moeC = await of(moe.id);
    // L3 : la lecture à règle « @moi » sur Bêta fait apparaître la réception partielle avant le droit masqué.
    expect(moeC).toEqual([
      expect.stringMatching(/^1 projet reçu en partie, en lecture seule/),
      expect.stringMatching(/^1 projet où ce compte a des droits sans le voir dans sa liste/),
    ]);
    const obeC = await of(obe.id);
    expect(obeC.some((c) => c.startsWith('Permissions limitées à un objet ou à un type'))).toBe(true);
    expect(await of(lou.id)).toEqual([]);
    expect(await of(des.id)).toEqual([expect.stringMatching(/^Compte désactivé/)]);
    // Aucun nom de projet dans les conséquences (nombres seulement).
    for (const c of [...maxC, ...moeC, ...obeC]) {
      expect(c).not.toContain('Alpha');
      expect(c).not.toContain('Bêta');
    }
    // Notices générales : règle de la liste et limite de l'extraction.
    const notices = (await app.call('access.effective', { accountId: max.id })).notices.join(' ');
    expect(notices).toContain('(projet non visible)');
    expect(notices).toContain('extraction des actions');
  });
});
