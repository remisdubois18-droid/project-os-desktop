/**
 * T11b (L1, D-60 (14)) — compte à lecture partielle : il ne lit ni la répétition, ni l'occurrence rangée, ni le titre de la carte, ni l'exécution —
 * ni par `automation.list` (cible projet : refusé, voulu), ni par l'historique du projet, ni par la « dernière activité » du portefeuille ; il ne peut
 * pas régler, réclamer, clore ni annuler une avance sur une carte qu'il ne lit pas. Les résumés écrits par les méthodes neuves ne citent ni titre ni
 * nombre. Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { TestEnv } from '../helpers/backend';
import { setupSort } from './t6-tri-montage';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let ownerId: string;
let openId: string;
let secretId: string;
let nextId: string;
let runId: string;
const WS = { kind: 'workspace' } as const;
const SECRET_CARD = 'Carte cachée 7731';
const readObject = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
const writeObject = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'object', objectId } });
const readHistory: AccessPermission = { grant: { kind: 'group', group: 'history', nature: 'read' }, scope: WS };
const readPortfolio: AccessPermission = { grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: WS };

async function member(name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}

beforeEach(async () => {
  const w = await setupSort();
  env = w.env;
  app = w.app;
  projectId = w.one.project.id;
  openId = w.alice.id;
  const secret = await app.call('items.create', { projectId, typeKey: 'action', title: SECRET_CARD, fields: { echeance: '2026-03-10' } });
  secretId = secret.id;
  await app.call('automation.setDueRepeat', { projectId, itemId: secretId, rule: { unit: 'month', every: 1, anchorDay: 10 } });
  const series = (await app.call('automation.list', { projectId })).dueRepeats[0]!.series;
  await app.call('board.setDone', { itemId: secretId, done: true });
  const run = await app.call('automation.beginRun', { projectId, sourceKind: 'due', sourceId: series, cardId: secretId, occurrenceOn: '2026-03-10', today: '2026-03-10', station: 'p' });
  runId = run.id;
  nextId = (await app.call('items.create', { projectId, typeKey: 'action', title: SECRET_CARD, fields: { echeance: '2026-04-10' } })).id;
  await app.call('board.archiveCards', { projectId, viewKey: 'kanban', itemIds: [secretId] });
  await app.call('automation.finishRun', { projectId, runId, status: 'done', effects: JSON.stringify({ cards: [{ id: nextId, created: true, changes: [] }, { id: secretId, changes: [{ kind: 'archive', before: false, after: true }] }] }), nextCard: nextId });
  await app.call('automation.setDueRepeat', { projectId, itemId: openId, rule: { unit: 'week', every: 1, anchorDay: 1 } });
  await app.call('automation.setDueRepeat', { projectId, itemId: openId, rule: null });
  ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
});
afterEach(() => env.cleanup());

describe('T11b : lecture partielle (L1)', () => {
  it('compte qui lit une seule carte : ni répétition, ni occurrence, ni exécution (refusé, rien ne fuit)', async () => {
    await member('Léa', [readObject(openId), readHistory]);
    await expect(app.call('automation.list', { projectId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('historique du projet et portefeuille : ni le titre de la carte cachée, ni les lignes d’avance', async () => {
    await member('Léa', [readObject(openId), readHistory, readPortfolio]);
    const events = await app.call('history.list', { projectId, limit: 500 });
    const lines = JSON.stringify(events);
    expect(lines).not.toContain(SECRET_CARD);
    // Les lignes d'avance de la carte cachée ne se voient pas ; celles de la carte lue (réglage, mise de côté) se voient.
    expect(events.filter((e) => e.entityId === secretId || e.entityId === nextId)).toEqual([]);
    expect(events.some((e) => e.action === 'automation.due_set' && e.entityId === openId)).toBe(true);
    const dump = JSON.stringify(await app.call('portfolio.overview', { today: '2026-03-15' }));
    expect(dump).not.toContain(SECRET_CARD);
  });

  it('écriture partielle : régler, réclamer, clore ou annuler une avance sur une carte qu’on ne lit pas est refusé, rien n’est inscrit', async () => {
    await member('Éva', [readObject(openId), writeObject(openId)]);
    const events = () => app.requireSession().db.all(`SELECT seq FROM events WHERE action LIKE 'automation.%'`).length;
    const before = events();
    const series = app.requireSession().db.get<{ series: string }>('SELECT series FROM automation_due_repeats')!.series;
    await expect(app.call('automation.setDueRepeat', { projectId, itemId: secretId, rule: { unit: 'week', every: 1, anchorDay: 1 } })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('automation.setDueRepeat', { projectId, itemId: secretId, rule: null })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('automation.beginRun', { projectId, sourceKind: 'due', sourceId: series, cardId: secretId, occurrenceOn: '2026-04-10', today: '2026-04-10', station: 'p' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('automation.finishRun', { projectId, runId, status: 'done', effects: '{"cards":[]}' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('automation.markUndone', { projectId, runId, status: 'undone', restored: 0 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(events()).toBe(before);
  });

  it('le propriétaire lit tout, et les résumés des méthodes d’écriture neuves ne portent ni titre ni nombre', async () => {
    await app.call('access.selectAccount', { accountId: ownerId });
    const all = await app.call('history.list', { projectId, limit: 500 });
    const mine = all.filter((e) => e.action.startsWith('automation.due_'));
    expect([...new Set(mine.map((e) => e.action))].sort()).toEqual(['automation.due_finished', 'automation.due_removed', 'automation.due_set', 'automation.due_started']);
    for (const e of mine) {
      const summary = String((e.data as { summary?: string }).summary);
      expect(summary, e.action).not.toContain(SECRET_CARD);
      expect(summary, e.action).not.toMatch(/\d{2,}/);
    }
    const st = await app.call('automation.list', { projectId });
    expect(st.dueRepeats[0]!.cardId).toBe(nextId);
    expect(st.dueOccurrences[0]).toMatchObject({ cardId: secretId, nextCardId: nextId });
  });
});
