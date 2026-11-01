/**
 * F3B — leçon 1 (résumé d'événement) : le résumé de la trace d'un accord est fixe ; après passage en équipe, un compte à lecture
 * partielle ne lit, ni par le portefeuille ni par l'historique ni par le Journal, aucun nom ni aucune date saisie ; le nom de l'autre
 * personne ne se lit que dans `changes`. Écrit dans la même passe que la trace.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { call, relayKit, type RelayKit } from './f3-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

const WS = { kind: 'workspace' } as const;
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const NAME = 'Destinataire-CANARI-31';
const DATE = '2026-12-24';

describe('F3B — résumé de la trace d’un accord', () => {
  it('fixe, sans nom ni date ; un compte limité ne lit rien de saisi après le passage en équipe', async () => {
    kit = await relayKit();
    const s = kit.paul;
    await call(s.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: NAME, until: DATE });
    const it = await call(s.app, 'items.get', { id: kit.seed.items.a1 });
    const params = { id: kit.seed.items.a1, rev: it.rev, title: 'Titre' };
    const err: any = await call(s.app, 'items.update', params).catch((e) => e);
    await call(s.app, 'projectfile.confirmLentWrite', { projectId: kit.seed.projectId, token: err.details.token });
    await call(s.app, 'items.update', params);
    const ev = s.app.requireSession().db.all<any>("SELECT * FROM events WHERE action = 'relay_write_confirmed'");
    expect(JSON.parse(ev[0].data).summary).toBe('Modification confirmée sur un projet prêté');
    expect(ev[0].changes).toContain(NAME);

    const owner = (await call(s.app, 'access.enableTeam', { confirm: true })).currentAccount;
    const acc = await call(s.app, 'access.createAccount', { name: 'Tia' });
    const role = await call(s.app, 'access.createRole', { name: 'Rôle de Tia', permissions: [group('portfolio')] });
    await call(s.app, 'access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await call(s.app, 'access.selectAccount', { accountId: acc.id });
    for (const [m, p] of [['portfolio.overview', { today: '2026-11-05' }], ['history.list', { projectId: kit.seed.projectId, includeIncomingLinks: true }], ['backup.auditQuery', { limit: 200 }]] as const) {
      const text = await call(s.app, m, p).then((r) => JSON.stringify(r), (e) => `refusé:${(e as Error).message.length}`);
      expect(text, m).not.toContain(NAME);
      expect(text, m).not.toContain(DATE);
    }
    await call(s.app, 'access.selectAccount', { accountId: owner.id });
    // Le propriétaire lit un libellé français au journal, jamais le nom dans un résumé.
    const journal = JSON.stringify(await call(s.app, 'backup.auditQuery', { limit: 200 }));
    expect(journal).toContain('Modification confirmée sur un projet');
  });
});
