/**
 * T12a (leçon 1, D-60 (14), UC-37) — le Journal ne renseigne pas un compte à lecture partielle : portefeuille (`describeEvent`), historique du projet,
 * historique d'une carte, lecture brute de `data`. Aucune phrase de T12 ne cite titre, nom de colonne, d'étiquette ou de règle, ni nombre. Le compte qui lit
 * la carte voit « une règle automatique a agi sur cette carte » mais ni le nom ni l'identifiant de la règle ; le nom ne paraît que sur la ligne de la règle,
 * lue par qui lit le projet entier. Chaque action `rules.*` a son libellé.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { ACTION_LABELS } from '../../src/core/journal/action-labels';
import type { TestEnv } from '../helpers/backend';
import { setupSort, VIEW } from './t6-tri-montage';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let openId: string;
let secretId: string;
let ownerId: string;
const WS = { kind: 'workspace' } as const;
const RULE_NAME = 'RÈGLE-CONFIDENTIELLE-7731';
const SECRET_CARD = 'Carte cachée 7731';
const SECRET_COL = 'Colonne secrète 7731';
const readObject = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
const readGroup = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g as never, nature: 'read' }, scope: WS });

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
  const col = (await app.call('board.createColumn', { projectId, viewKey: VIEW, label: SECRET_COL, rank: '00000009V' })).columns.find((c) => c.label === SECRET_COL)!;
  const rule = (await app.call('rule.create', { projectId, viewKey: VIEW, name: RULE_NAME, spec: { when: { kind: 'arrives', column: col.id }, only: [], then: [{ kind: 'done', done: true }] } as never })).rules[0]!;
  for (const card of [secretId, openId]) {
    const run = await app.call('rule.begin', { projectId, ruleId: rule.id, cardId: card, station: 'p' });
    await app.call('rule.finish', { projectId, runId: run.id, status: 'partial', reason: 'rights' });
    await app.call('rule.skip', { projectId, ruleId: rule.id, cardId: card, reason: 'columnGone', station: 'p' });
  }
  await app.call('rule.skip', { projectId, ruleId: rule.id, cardId: openId, reason: 'cap', station: 'p' });
  await app.call('rule.update', { projectId, id: rule.id, enabled: false });
  ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
});
afterEach(() => env.cleanup());

const NEVER = [RULE_NAME, SECRET_CARD, SECRET_COL];

describe('T12a : Journal et lecture partielle (leçon 1)', () => {
  it('compte qui lit une seule carte (et l’historique) : l’historique du projet ne cite ni règle, ni colonne, ni carte cachée, ni identifiant de règle', async () => {
    await member('Léa', [readObject(openId), readGroup('history')]);
    const lines = await app.call('history.list', { projectId, limit: 500 });
    const dump = JSON.stringify(lines);
    for (const secret of NEVER) expect(dump).not.toContain(secret);
    // Les lignes de la règle (créée, changée, appliquée) sont réservées à qui lit le projet entier.
    expect(lines.filter((e) => e.action === 'rules.created' || e.action === 'rules.applied' || e.action === 'rules.disabled')).toEqual([]);
    // La carte qu'elle lit montre « une règle automatique a agi », sans nom ni identifiant de règle.
    const onCard = lines.filter((e) => e.entityId === openId && e.action.startsWith('rules.'));
    expect(onCard.map((e) => (e.data as { summary: string }).summary).sort()).toEqual([
      'Une règle automatique n’a pas pu agir : la colonne n’existe plus',
      'Une règle automatique n’a pas pu agir : vos droits ne le permettent pas',
    ].sort());
    for (const e of onCard) expect(Object.keys(e.data as object)).not.toContain('Règle');
    expect(JSON.stringify(onCard)).not.toMatch(/ruleId/);
    const rule = (await (async () => { await app.call('access.selectAccount', { accountId: ownerId }); return app.call('rule.list', { projectId }); })()).rules[0]!;
    expect(dump).not.toContain(rule.id);
  });

  it('portefeuille : la dernière activité et la synthèse ne citent ni nom de règle, ni titre, ni nom de colonne, ni nombre de T12', async () => {
    await member('Léa', [readObject(openId), readGroup('history'), readGroup('portfolio')]);
    const dump = JSON.stringify(await app.call('portfolio.overview', { today: '2026-03-15' }));
    for (const secret of NEVER) expect(dump).not.toContain(secret);
  });

  it('compte qui ne lit aucune carte du projet : aucune ligne de règle', async () => {
    await member('Max', [readGroup('history')]);
    const lines = JSON.stringify(await app.call('history.list', { projectId, limit: 500 }).catch(() => []));
    for (const secret of NEVER) expect(lines).not.toContain(secret);
    expect(lines).not.toContain('rules.');
  });

  it('le propriétaire lit tout : les résumés sont de la liste fermée (ni titre, ni nom, ni nombre) et le nom est sur la ligne de la règle', async () => {
    const all = await app.call('history.list', { projectId, limit: 500 });
    const mine = all.filter((e) => e.action.startsWith('rules.'));
    expect(new Set(mine.map((e) => e.action))).toEqual(new Set(['rules.created', 'rules.fired', 'rules.applied', 'rules.skipped', 'rules.cap', 'rules.disabled']));
    for (const e of mine) {
      const d = e.data as { summary: string; Règle?: string };
      expect(d.summary, e.action).not.toMatch(/\d/);
      for (const secret of NEVER) expect(d.summary, e.action).not.toContain(secret);
      expect(ACTION_LABELS[e.action], `libellé de ${e.action}`).toBeTruthy();
      // le nom n'est que sur les lignes de la règle (entité = la règle), jamais sur une ligne de carte
      if (d.Règle !== undefined) expect(e.entityId).toBe((await app.call('rule.list', { projectId })).rules[0]!.id);
    }
    expect(mine.filter((e) => e.action === 'rules.cap')).toHaveLength(1);
  });

  it('chaque action de T12 a son libellé du Journal, jamais le nom technique', () => {
    for (const a of ['rules.created', 'rules.changed', 'rules.enabled', 'rules.disabled', 'rules.archived', 'rules.restored', 'rules.fired', 'rules.skipped', 'rules.applied', 'rules.cap', 'rules.cap_set']) {
      expect(ACTION_LABELS[a], a).toBeTruthy();
      expect(ACTION_LABELS[a]).not.toContain('rules.');
    }
  });
});
