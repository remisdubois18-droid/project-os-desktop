/**
 * F3B — leçon 2 (identifiants forgés) : `projectfile.confirmLentWrite` reçoit un identifiant et un jeton ; chaque forme forgée est
 * refusée EN ENTIER (aucun accord, aucune trace, aucun réglage), au point et chez un second poste ; un accord est lié à son
 * projet, à son poste ; une opération de service ne peut pas s'accorder l'autorisation. Écrit dans la même passe que le code.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { runAsServiceOperation } from '../../src/backend/workspace/call-context';
import { confirmLentWrite } from '../../src/backend/modules/projectfile/lent-guard';
import { call, relayKit, spaceFingerprint, type RelayKit } from './f3-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());
const REASON = 'lent_confirmation_required';
const fail = async (p: Promise<unknown>): Promise<any> => {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('un refus était attendu');
};
const edit = async (title: string, id: string, app = kit.paul.app) => {
  const item = await call(app, 'items.get', { id });
  return call(app, 'items.update', { id, rev: item.rev, title });
};
const state = (s = kit.paul) => spaceFingerprint(s.app.requireSession().db);

describe('F3B — confirmLentWrite : formes forgées refusées en entier', () => {
  it('identifiant d’un autre projet, inconnu, hostile, très long, vide, champs en trop : rien n’est écrit', async () => {
    kit = await relayKit();
    await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    const err = await fail(edit('x', kit.seed.items.a1));
    const token = err.details.token as string;
    const before = state();
    const settings = JSON.stringify(kit.paul.app.settings.get());
    const forged: unknown[] = [
      { projectId: kit.seed.otherId, token },
      { projectId: '0192f000-0000-7000-8000-00000000dead', token },
      { projectId: 'x; DROP TABLE projects', token },
      { projectId: 'a'.repeat(5000), token },
      { projectId: '', token },
      { projectId: kit.seed.projectId, token: '' },
      { projectId: kit.seed.projectId, token: 'z'.repeat(500) },
      { projectId: kit.seed.projectId, token: 'inconnu' },
      { projectId: kit.seed.projectId, token, extra: true },
      { token },
      {},
      null,
    ];
    for (const params of forged) {
      const e = await fail(call(kit.paul.app, 'projectfile.confirmLentWrite', params));
      expect(['VALIDATION', 'FORBIDDEN', 'NOT_FOUND']).toContain(e.code);
    }
    expect(state()).toBe(before);
    expect(JSON.stringify(kit.paul.app.settings.get())).toBe(settings);
    // Le jeton intact reste utilisable : les essais forgés ne l'ont pas consommé.
    await call(kit.paul.app, 'projectfile.confirmLentWrite', { projectId: kit.seed.projectId, token });
    await edit('x', kit.seed.items.a1);
  });

  it('un accord de A est inutilisable pour B', async () => {
    kit = await relayKit();
    // Deuxième projet prêté à une autre personne.
    await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.otherId, plain: true, to: 'Léa', until: '2026-11-15' });
    const a = await fail(edit('A', kit.seed.items.a1));
    const b = await fail(edit('B', kit.seed.items.other));
    expect(a.details.counterpartName).toBe('Marie');
    expect(b.details.counterpartName).toBe('Léa');
    const cross = await fail(call(kit.paul.app, 'projectfile.confirmLentWrite', { projectId: kit.seed.otherId, token: a.details.token }));
    expect(cross.code).toBe('VALIDATION');
    await call(kit.paul.app, 'projectfile.confirmLentWrite', { projectId: kit.seed.projectId, token: a.details.token });
    // B reste refusé malgré l'accord de A.
    expect((await fail(edit('B', kit.seed.items.other))).details.reason).toBe(REASON);
  });

  it('l’accord de Paul est sans effet chez Marie, et le jeton de Paul ne se confirme pas chez Marie', async () => {
    kit = await relayKit();
    await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    const err = await fail(edit('P', kit.seed.items.a1));
    const before = state(kit.marie);
    const e = await fail(call(kit.marie.app, 'projectfile.confirmLentWrite', { projectId: kit.seed.projectId, token: err.details.token }));
    expect(e.code).toBe('VALIDATION');
    expect(state(kit.marie)).toBe(before);
  });

  it('une opération de service (import, connecteur, extension) ne peut ni se donner l’accord ni passer', async () => {
    kit = await relayKit();
    await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    const session = kit.paul.app.requireSession();
    const err = await fail(edit('S', kit.seed.items.a1));
    const op = { kind: 'import' as never, operationId: 'op-1', accountId: null, accountName: 'Paul' };
    const before = state();
    expect(() => runAsServiceOperation(op, () => confirmLentWrite(session, { projectId: kit.seed.projectId, token: err.details.token }))).toThrowError(/personne devant l’application/);
    let caught: any;
    try {
      runAsServiceOperation(op, () => session.projects.assertWritable(session.projects.get(kit.seed.projectId)));
    } catch (e) {
      caught = e;
    }
    expect(caught.details).toMatchObject({ reason: REASON, token: null });
    expect(state()).toBe(before);
  });

  it('confirmLentWrite est refusée en espace d’équipe, et le garde y est inactif', async () => {
    kit = await relayKit();
    await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    const err = await fail(edit('E', kit.seed.items.a1));
    await call(kit.paul.app, 'access.enableTeam', { confirm: true, accountName: 'Paul' });
    const e = await fail(call(kit.paul.app, 'projectfile.confirmLentWrite', { projectId: kit.seed.projectId, token: err.details.token }));
    expect(e.details?.reason).toBe('team_space');
    await edit('Libre en équipe', kit.seed.items.a1);
  });
});
