/**
 * BAO-21, étape 2 (UC-16, UC-42) : « Pour vous » sur l'API réelle d'un poste seul : tous les gestes sont ceux de la personne
 * (acteur du poste, `profile.get`) : « Pour vous » est vide par construction ; la marque « vu » y est celle du poste (« local »).
 * (Les essais des lectures par compte d'équipe ont été retirés avec le mode équipe, D-313.)
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { computeForYou, type ActivityResult } from '../../src/core/activity';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const q = <T>(x: BackendApp, sql: string, ...args: unknown[]) => x.requireSession().db.all<T>(sql, ...args);

/**
 * Le chargeur de l'écran, sans écran, en mode individuel (D-313) : aucun compte, tout est permis ; les personnes sont le nom du
 * profil (même règle que `peopleFrom`, `src/renderer/components/people-context.tsx`).
 */
async function forYou(x: BackendApp): Promise<{ result: ActivityResult; skipped: number; read: number }> {
  const profile = await x.call('profile.get');
  const list = await x.call('projects.list', { status: ['active'] });
  const inputs = [];
  for (const p of list) {
    const detail = await x.call('projects.get', { id: p.id });
    inputs.push({ id: p.id, name: p.name, definition: detail.method.definition, events: await x.call('history.list', { projectId: p.id, kinds: ['item', 'comment'], limit: 200 }) });
  }
  const name = profile.name.trim();
  return { result: computeForYou(inputs, { team: false, accountId: null, actorId: profile.id, name: profile.name }, name ? [{ name, accountId: null }] : []), skipped: 0, read: inputs.length };
}

describe('poste seul', () => {
  it('tous les gestes sont ceux de la personne : « Pour vous » vide par construction ; marque du poste', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Seul' });
    const profile = await app.call('profile.get');
    const project = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const card = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Carte', fields: { responsable: profile.name } });
    await app.call('comment.add', { itemId: card.id, text: `@${profile.name} note pour moi` });
    // L'historique garde l'acteur du poste (identifiant du profil) : c'est lui que « Pour vous » reconnaît comme « moi ».
    const events = await app.call('history.list', { projectId: project.id, kinds: ['item', 'comment'] });
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((e) => e.actorId === profile.id)).toBe(true);
    const { result, skipped } = await forYou(app);
    expect(skipped).toBe(0);
    expect(result).toEqual({ lines: [], mentionsUnread: false });
    // Sans l'exclusion de ses propres gestes, la même lecture ferait deux lignes (la preuve n'est pas vide par accident).
    const other = computeForYou([{ id: project.id, name: 'Alpha', definition: (await app.call('projects.get', { id: project.id })).method.definition, events }], { team: false, accountId: null, actorId: 'un-autre-poste', name: profile.name }, [{ name: profile.name, accountId: null }]);
    expect(other.lines.map((l) => l.kind)).toEqual(['mention', 'assigned']);

    expect(await app.call('activity.seen')).toEqual({ available: true, seq: null });
    expect(await app.call('activity.markSeen', { seq: 7 })).toEqual({ available: true, seq: 7 });
    expect(q(app, 'SELECT account_key, seq FROM activity_seen')).toEqual([{ account_key: 'local', seq: 7 }]);
  });
});
