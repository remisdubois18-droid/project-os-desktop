/**
 * T11a (leçon L1, D-60 (14)) — compte à lecture partielle : il ne lit ni nom de bouton, ni bilan, ni exécution d'une carte qu'il ne lit pas —
 * ni par `automation.list` (cible projet : refusé, voulu), ni par l'historique du projet, ni par la « dernière activité » du portefeuille ;
 * il ne peut pas non plus créer, presser ni annuler un bouton. Pour chaque méthode d'écriture neuve, le résumé écrit ne cite ni titre, ni nom
 * de bouton, ni nombre. Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { newId } from '../../src/core/domain/ids';
import type { TestEnv } from '../helpers/backend';
import { setupSort, VIEW } from './t6-tri-montage';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let ownerId: string;
let openId: string;
let secretId: string;
let buttonCard: string;
let buttonBoard: string;
let runId: string;
const WS = { kind: 'workspace' } as const;
const SECRET = 'BOUTON-CONFIDENTIEL-7731';
const SECRET_CARD = 'Carte cachée 7731';

const readObject = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
const readHistory: AccessPermission = { grant: { kind: 'group', group: 'history', nature: 'read' }, scope: WS };
const readPortfolio: AccessPermission = { grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: WS };
const writeObject = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'object', objectId } });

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
  secretId = (await app.call('items.create', { projectId, typeKey: 'action', title: SECRET_CARD, fields: {} })).id;
  const mk = async (scope: 'card' | 'board', title: string, spec: { target: Record<string, unknown>; steps: Record<string, unknown>[] }) =>
    (await app.call('automation.saveButton', { projectId, viewKey: VIEW, scope, title, spec })).buttons.find((b) => b.title === title)!.id;
  buttonCard = await mk('card', SECRET, { target: { kind: 'card' }, steps: [{ kind: 'done', done: true }] });
  buttonBoard = await mk('board', `${SECRET} tableau`, { target: { kind: 'column', column: w.one.a.id, doneOnly: false }, steps: [{ kind: 'move', column: w.one.b.id }] });
  const run = await app.call('automation.beginRun', { projectId, sourceKind: 'button', sourceId: buttonCard, cardId: secretId, occurrenceOn: newId(), today: '2026-03-10', station: 'p' });
  runId = run.id;
  await app.call('automation.finishRun', { projectId, runId, status: 'done', effects: JSON.stringify({ cards: [{ id: secretId, changes: [{ kind: 'done', before: false, after: true }] }] }) });
  await app.call('automation.beginRun', { projectId, sourceKind: 'button', sourceId: buttonBoard, occurrenceOn: newId(), today: '2026-03-10', station: 'p' });
  ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
});
afterEach(() => env.cleanup());

describe('T11a : lecture partielle (L1)', () => {
  it('compte qui lit une seule carte : ni la liste, ni les exécutions, ni le bilan (refusé, aucun nom de bouton rendu)', async () => {
    await member('Léa', [readObject(openId), readHistory]);
    await expect(app.call('automation.list', { projectId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const mine = await app.call('access.myPermissions', { projectId });
    expect(mine.capabilities.find((c) => c.method === 'automation.list')?.decision).not.toMatch(/^(always|granted)$/);
  });

  it('historique du projet : aucun nom de bouton, aucun événement de la carte cachée, aucun bouton de tableau', async () => {
    await member('Léa', [readObject(openId), readHistory]);
    const lines = JSON.stringify(await app.call('history.list', { projectId, limit: 500 }));
    expect(lines).not.toContain(SECRET);
    expect(lines).not.toContain(SECRET_CARD);
    expect(lines).not.toContain('automation.run_');
    expect(lines).not.toContain('automation.button_');
  });

  it('portefeuille : la dernière activité et la synthèse ne citent ni nom de bouton ni titre de carte', async () => {
    await member('Léa', [readObject(openId), readHistory, readPortfolio]);
    const dump = JSON.stringify(await app.call('portfolio.overview', { today: '2026-03-15' }));
    expect(dump).not.toContain(SECRET);
    expect(dump).not.toContain(SECRET_CARD);
  });

  it('un compte à écriture partielle ne crée, ne presse ni n’annule rien (aucune écriture)', async () => {
    await member('Éva', [readObject(openId), writeObject(openId)]);
    const events = () => app.requireSession().db.all(`SELECT seq FROM events WHERE action LIKE 'automation.%'`).length;
    const before = events();
    await expect(app.call('automation.saveButton', { projectId, viewKey: VIEW, scope: 'card', title: 'X', spec: { target: { kind: 'card' }, steps: [{ kind: 'done', done: true }] } })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('automation.beginRun', { projectId, sourceKind: 'button', sourceId: buttonCard, cardId: secretId, occurrenceOn: newId(), today: '2026-03-10', station: 'p' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('automation.markUndone', { projectId, runId, status: 'undone', restored: 0 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('automation.setPaused', { projectId, paused: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(events()).toBe(before);
  });

  it('le propriétaire lit tout, et les résumés des méthodes d’écriture ne portent ni titre, ni nom de bouton, ni nombre', async () => {
    await app.call('access.selectAccount', { accountId: ownerId });
    const all = await app.call('history.list', { projectId, limit: 500 });
    const mine = all.filter((e) => e.action.startsWith('automation.'));
    expect(mine.length).toBeGreaterThanOrEqual(5);
    for (const e of mine) {
      const summary = String((e.data as { summary?: string }).summary);
      expect(summary, e.action).not.toContain(SECRET);
      expect(summary, e.action).not.toContain(SECRET_CARD);
      expect(summary, e.action).not.toMatch(/\d{2,}/);
    }
    expect(JSON.stringify(await app.call('automation.list', { projectId }))).toContain(SECRET);
  });
});
