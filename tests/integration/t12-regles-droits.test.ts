/**
 * T12a (UC-36) — droits : qui lit, qui écrit, qui fait agir une règle (tableau « Droits » de la fiche, ligne par ligne) ; comptes à lecture limitée
 * (lecteur d'un seul objet, écrivain d'un seul objet, compte sans aucun droit) : **même refus** que le projet ait des règles, n'en ait pas ou
 * n'existe pas ; aucune écriture ; le résumé du Journal ne cite rien. La pause est `automation.setPaused` de T11 (son droit).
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
let emptyProjectId: string;
let colId: string;
let openId: string;
let ownerId: string;
let ruleId: string;
let cardId: string;
const WS = { kind: 'workspace' } as const;
const readObject = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
const writeObject = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'object', objectId } });
const group = (g: string, nature: 'read' | 'write'): AccessPermission => ({ grant: { kind: 'group', group: g as never, nature }, scope: WS });

async function member(name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}
const spec = () => ({ when: { kind: 'arrives', column: colId }, only: [], then: [{ kind: 'done', done: true }] });
const refusal = async (p: Promise<unknown>) => {
  try {
    await p;
    return null;
  } catch (e) {
    const x = e as { code?: string; message?: string };
    return `${x.code}|${x.message}`;
  }
};

beforeEach(async () => {
  const w = await setupSort();
  env = w.env;
  app = w.app;
  projectId = w.one.project.id;
  emptyProjectId = w.two.project.id;
  colId = w.one.a.id;
  openId = w.alice.id;
  cardId = w.charlie.id;
  ruleId = (await app.call('rule.create', { projectId, viewKey: VIEW, name: 'Règle confidentielle', spec: spec() as never })).rules[0]!.id;
  ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
});
afterEach(() => env.cleanup());

describe('T12a : droits des règles (équipe)', () => {
  it('le propriétaire lit, écrit, désactive, met de côté, restaure et fait agir', async () => {
    const st = await app.call('rule.list', { projectId });
    expect(st.rules).toHaveLength(1);
    await app.call('rule.update', { projectId, id: ruleId, enabled: false });
    await app.call('rule.update', { projectId, id: ruleId, enabled: true });
    await app.call('rule.archive', { projectId, id: ruleId });
    await app.call('rule.restore', { projectId, id: ruleId });
    const run = await app.call('rule.begin', { projectId, ruleId, cardId, station: 'p' });
    await app.call('rule.finish', { projectId, runId: run.id, status: 'done' });
    await app.call('rule.skip', { projectId, ruleId, cardId, reason: 'rights', station: 'p' });
  });

  it('lecteur d’un seul objet : ne lit ni ne règle ni ne fait agir ; même refus que le projet ait des règles, n’en ait pas ou n’existe pas', async () => {
    await member('Léa', [readObject(openId)]);
    const withRules = await refusal(app.call('rule.list', { projectId }));
    const without = await refusal(app.call('rule.list', { projectId: emptyProjectId }));
    const unknown = await refusal(app.call('rule.list', { projectId: newId() }));
    expect(withRules).toMatch(/^FORBIDDEN\|/);
    // Même refus (code et permission refusée) ; seul le nom du projet que le compte voit ou non diffère dans la phrase du noyau, comme pour toute méthode.
    const norm = (t: string | null) => (t ?? '').replace(/sur (le projet «[^»]*»|l’espace \([^)]*\))/, 'sur <cible>');
    expect(norm(without)).toBe(norm(withRules));
    expect(norm(unknown)).toBe(norm(withRules));
    for (const [m, p] of [
      ['rule.create', { projectId, viewKey: VIEW, spec: spec() }],
      ['rule.update', { projectId, id: ruleId, enabled: false }],
      ['rule.archive', { projectId, id: ruleId }],
      ['rule.restore', { projectId, id: ruleId }],
      ['rule.begin', { projectId, ruleId, cardId, station: 'p' }],
      ['rule.skip', { projectId, ruleId, cardId, reason: 'rights', station: 'p' }],
      ['rule.finish', { projectId, runId: newId(), status: 'done' }],
    ] as const) expect(await refusal((app.call as (m: string, p: unknown) => Promise<unknown>)(m, p)), m).toMatch(/^FORBIDDEN\|/);
    const mine = await app.call('access.myPermissions', { projectId });
    expect(mine.capabilities.find((c) => c.method === 'rule.list')?.decision).not.toMatch(/^(always|granted)$/);
  });

  it('écrivain d’un seul objet ou compte sans aucun droit : aucune écriture, aucune ligne', async () => {
    await member('Éva', [readObject(openId), writeObject(openId)]);
    const lines = () => app.requireSession().db.all(`SELECT seq FROM events WHERE action LIKE 'rules.%'`).length;
    const before = lines();
    await expect(app.call('rule.create', { projectId, viewKey: VIEW, spec: spec() as never })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('rule.begin', { projectId, ruleId, cardId: openId, station: 'p' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await member('Zoé', []);
    await expect(app.call('rule.list', { projectId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('rule.create', { projectId, viewKey: VIEW, spec: spec() as never })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await app.call('access.selectAccount', { accountId: ownerId });
    expect(lines()).toBe(before);
    expect((await app.call('rule.list', { projectId })).runs).toEqual([]);
  });

  it('contributeur (écrit les cartes) : lit les règles et les fait agir à l’occasion de son geste, mais ne les écrit pas', async () => {
    await member('Cédric', [group('items', 'read'), group('items', 'write')]);
    expect((await app.call('rule.list', { projectId })).rules).toHaveLength(1);
    const run = await app.call('rule.begin', { projectId, ruleId, cardId, station: 'p' });
    await app.call('rule.finish', { projectId, runId: run.id, status: 'done' });
    for (const call of [
      () => app.call('rule.create', { projectId, viewKey: VIEW, spec: spec() as never }),
      () => app.call('rule.update', { projectId, id: ruleId, enabled: false }),
      () => app.call('rule.archive', { projectId, id: ruleId }),
      () => app.call('rule.restore', { projectId, id: ruleId }),
      () => app.call('automation.setPaused', { projectId, paused: true }),
    ]) await expect(call()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('responsable de projet (droit de régler les colonnes) : écrit les règles', async () => {
    await member('Rita', [group('items', 'read'), group('projects', 'read'), group('projects', 'write')]);
    const st = await app.call('rule.create', { projectId, viewKey: VIEW, name: 'De Rita', spec: spec() as never });
    expect(st.rules).toHaveLength(2);
    await app.call('rule.archive', { projectId, id: st.rules[1]!.id });
  });
});
