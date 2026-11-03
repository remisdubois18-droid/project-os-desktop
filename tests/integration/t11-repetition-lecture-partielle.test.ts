/**
 * T11c (L1, D-60 (14)) — compte à lecture partielle : il ne lit ni la répétition, ni son modèle, ni l'exécution, ni la carte créée — ni par `automation.list`
 * (cible projet : refusé, voulu), ni par l'historique du projet, ni par la « dernière activité » du portefeuille ; il ne peut pas régler, réclamer, clore ni
 * annuler une répétition sans le droit. Les résumés écrits par les méthodes neuves ne citent ni titre de carte ou de modèle, ni nombre. Horloge réelle ; les dates
 * en découlent (rien d'affirmé qui dépende du jour). Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import type { TestEnv } from '../helpers/backend';
import { setupSort } from './t6-tri-montage';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let ownerId: string;
let openId: string;
let madeId: string;
let repeatId: string;
let runId: string;
const WS = { kind: 'workspace' } as const;
const SECRET = 'Modèle caché 7731';
const TODAY = toIsoDate(new Date());
const FIRST = addDays(TODAY, -14);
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
  const tpl = (await app.call('board.saveTemplate', { projectId, typeKey: 'action', title: SECRET, fields: {}, labelNames: [], entries: [] })).id;
  repeatId = (await app.call('automation.saveRepeat', { projectId, viewKey: 'kanban', templateId: tpl, column: w.one.b.id, unit: 'week', every: 1, firstOn: FIRST, dueOffset: null })).cardRepeats[0]!.id;
  const run = await app.call('automation.beginRun', { projectId, sourceKind: 'repeat', sourceId: repeatId, occurrenceOn: addDays(FIRST, 7), today: TODAY, station: 'p' });
  runId = run.id;
  madeId = (await app.call('items.create', { projectId, typeKey: 'action', title: SECRET, fields: {} })).id;
  await app.call('automation.finishRun', { projectId, runId, status: 'done', effects: JSON.stringify({ cards: [{ id: madeId, created: true, changes: [] }] }) });
  await app.call('automation.markUndone', { projectId, runId, status: 'undone', restored: 1 });
  await app.call('automation.archiveRepeat', { projectId, id: repeatId });
  await app.call('automation.restoreRepeat', { projectId, id: repeatId });
  ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
});
afterEach(() => env.cleanup());

describe('T11c : lecture partielle (L1)', () => {
  it('compte qui lit une seule carte : ni répétition, ni modèle, ni exécution (refusé, rien ne fuit)', async () => {
    await member('Léa', [readObject(openId), readHistory]);
    await expect(app.call('automation.list', { projectId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('historique du projet et portefeuille : ni le titre de la carte créée, ni les lignes de la répétition', async () => {
    await member('Léa', [readObject(openId), readHistory, readPortfolio]);
    const events = await app.call('history.list', { projectId, limit: 500 });
    expect(JSON.stringify(events)).not.toContain(SECRET);
    expect(events.filter((e) => e.entityId === madeId)).toEqual([]);
    expect(events.filter((e) => e.action.startsWith('automation.repeat_'))).toEqual([]);
    expect(JSON.stringify(await app.call('portfolio.overview', { today: TODAY }))).not.toContain(SECRET);
  });

  it('écriture partielle : régler, réclamer, clore ou annuler une répétition est refusé, rien n’est inscrit', async () => {
    await member('Éva', [readObject(openId), writeObject(openId)]);
    const events = () => app.requireSession().db.all(`SELECT seq FROM events WHERE action LIKE 'automation.%'`).length;
    const before = events();
    const tpl = app.requireSession().db.get<{ template_id: string }>('SELECT template_id FROM automation_card_repeats')!.template_id;
    const save = { projectId, viewKey: 'kanban', templateId: tpl, column: '', unit: 'week', every: 1, firstOn: FIRST, dueOffset: null } as never;
    await expect(app.call('automation.saveRepeat', save)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('automation.archiveRepeat', { projectId, id: repeatId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('automation.restoreRepeat', { projectId, id: repeatId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('automation.beginRun', { projectId, sourceKind: 'repeat', sourceId: repeatId, occurrenceOn: FIRST, today: TODAY, station: 'p' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('automation.finishRun', { projectId, runId, status: 'done', effects: '{"cards":[]}' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('automation.markUndone', { projectId, runId, status: 'undone', restored: 0 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(events()).toBe(before);
  });

  it('le propriétaire lit tout, et les résumés des méthodes d’écriture neuves ne portent ni titre ni nombre', async () => {
    await app.call('access.selectAccount', { accountId: ownerId });
    const all = await app.call('history.list', { projectId, limit: 500 });
    const mine = all.filter((e) => e.action.startsWith('automation.repeat_'));
    expect([...new Set(mine.map((e) => e.action))].sort()).toEqual(['automation.repeat_added', 'automation.repeat_archived', 'automation.repeat_finished', 'automation.repeat_restored', 'automation.repeat_started', 'automation.repeat_undone']);
    for (const e of mine) {
      const summary = String((e.data as { summary?: string }).summary);
      expect(summary, e.action).not.toContain(SECRET);
      expect(summary, e.action).not.toMatch(/\d{2,}/);
    }
    // Le bilan et l'annulation s'inscrivent sur la carte créée : un compte qui ne la lit pas ne les voit pas (testé plus haut).
    expect(mine.filter((e) => ['automation.repeat_finished', 'automation.repeat_undone'].includes(e.action)).every((e) => e.entityId === madeId)).toBe(true);
    const st = await app.call('automation.list', { projectId });
    expect(st.cardRepeats[0]).toMatchObject({ id: repeatId, lastOn: addDays(FIRST, 7), readable: true });
  });
});
