/**
 * F3B — deux postes : chaque poste a SA table de relais. Paul (a donné) est gardé ; Marie (tient le projet, `holds`) ne reçoit
 * aucune fenêtre ; l'accord de Paul n'existe pas chez Marie ; un second poste de Paul sans ligne n'est pas averti (limite écrite).
 * Écrit dans la même passe que le garde.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { call, relayKit, stationAt, type RelayKit } from './f3-montage';
import { inspectAt, pathIn, takeAt } from './f3-retour-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());
const REASON = 'lent_confirmation_required';
const tryEdit = async (app: any, id: string, title: string): Promise<any> => {
  const item = await call(app, 'items.get', { id });
  return call(app, 'items.update', { id, rev: item.rev, title }).catch((e: any) => e);
};

describe('F3B — deux postes', () => {
  it('Paul est gardé, Marie (qui tient) écrit librement', async () => {
    kit = await relayKit();
    const given = await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    await takeAt(pathIn(kit, given), kit.marie);
    const mp = (await call(kit.marie.app, 'projects.list', {}))[0];
    const items = await call(kit.marie.app, 'items.list', { projectId: mp.id });
    const first = items.find((i: any) => i.title === 'Réserver le camion');
    const marie = await tryEdit(kit.marie.app, first.id, 'Marie travaille');
    expect(marie.title).toBe('Marie travaille');
    const paul = await tryEdit(kit.paul.app, kit.seed.items.a1, 'Paul modifie');
    expect(paul.details?.reason).toBe(REASON);
    // Les deux tables sont distinctes.
    const rows = (s: any) => s.app.requireSession().db.all('SELECT role, state FROM project_relays');
    expect(rows(kit.paul)).toEqual([{ role: 'gave', state: 'open' }]);
    expect(rows(kit.marie)).toEqual([{ role: 'holds', state: 'open' }]);
    void inspectAt;
  });

  it('un second poste de Paul, sans ligne de relais, n’est pas averti', async () => {
    kit = await relayKit();
    await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    const second = await stationAt(kit.env, 'Paul2', '2026-10-30T09:00:00.000Z');
    const project = await call(second.app, 'projects.create', { name: 'Autre', methodKey: 'exemple.demenagement' });
    const item = await call(second.app, 'items.create', { projectId: project.id, typeKey: 'action', title: 'A', fields: {} });
    const done = await tryEdit(second.app, item.id, 'B');
    expect(done.title).toBe('B');
  });
});
