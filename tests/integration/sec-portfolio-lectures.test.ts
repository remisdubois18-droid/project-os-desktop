/**
 * Chantier SEC — décideur de lecture « à blanc » du portefeuille (`portfolio/reads.ts`), fichier de référence des copies
 * d'`extensions` et d'`imports` (ces copies doivent s'y aligner) :
 * - aucun raccourci « lit tout l'espace » : une copie détenue n'accorde rien de plus à un compte partiel (la cible
 *   d'espace, elle, lui serait accordée par la permission dérivée « copie partielle ») ;
 * - `item` : décision égale à l'appel direct `items.get` (objet lu, objet non lu, identifiant inconnu, objet copié) ;
 * - un objet qui ne se relit plus (valeurs illisibles, ou valeurs qui ne sont pas un objet : `null`, tableau, nombre,
 *   texte) est non lu, sans exception ;
 * - aucune écriture pendant les décisions.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PORTFOLIO_READ, readDecider } from '../../src/backend/modules/portfolio/reads';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const mine = { grant: READ, scope: WS, rule: { op: 'eq', field: 'responsable', value: '@moi' } } as AccessPermission;

async function workspace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  return app;
}
async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  await app.call('access.status');
  return acc;
}
async function direct(app: BackendApp, method: 'items.get' | 'projects.get', id: string): Promise<boolean> {
  try {
    await app.call(method, { id });
    return true;
  } catch (e) {
    return (e as { code?: string }).code !== 'FORBIDDEN';
  }
}

describe('SEC — décideur de lecture à blanc du portefeuille', () => {
  it('copie détenue : aucun raccourci « lit tout », décisions égales à l’appel direct, sans écriture', async () => {
    const app = await workspace();
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const lou = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'A Lou', fields: { responsable: 'Lou' } });
    const zoe = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'A Zoé', fields: { responsable: 'Zoé' } });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(app, owner.id, 'Lou', [group('portfolio'), mine]);
    const s = app.requireSession();
    // Le poste détient la copie d'un projet et d'un objet (synchronisation partielle) : permission dérivée « copie partielle ».
    const copy = (kind: 'item' | 'project', id: string, document: unknown) =>
      s.db.run('INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, ?, ?, ?)', kind, id, 1, JSON.stringify(document), '2026-10-09T10:00:00Z');
    copy('project', 'p-copie', { projectId: 'p-copie', name: 'Projet copié', methodPart: { key: 'builtin.simple' } });
    copy('item', 'itm-copie', { id: 'itm-copie', projectId: 'p-copie', ref: 'C-1', typeKey: 'action', title: 'Copié', fields: {}, rev: 1, updatedAt: '2026-10-09T08:00:00Z' });
    await app.call('access.status');

    const stamp = () => `${s.db.get<{ n: number }>('SELECT total_changes() AS n')!.n}/${s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n}`;
    const before = stamp();
    const reads = readDecider(s, PORTFOLIO_READ);
    // SEC-2a : liste des projets (`lists`), lecture étroite (`narrow`) et `row` sans exception (`reads`) — aucun « lit tout ».
    expect(Object.keys(reads).sort()).toEqual(['allItems', 'allOfType', 'item', 'lists', 'narrow', 'project', 'reads', 'row']);
    const ids = [lou.id, zoe.id, 'absent-xyz', 'itm-copie'];
    const dry = ids.map((id) => reads.item(id));
    expect([reads.lists(), reads.narrow(zoe), reads.reads(zoe)]).toEqual([true, false, false]);
    const dryAll = reads.allItems(alpha.id);
    const dryProject = reads.project(alpha.id);
    expect(stamp()).toBe(before); // décisions à blanc : rien d'écrit, aucun refus inscrit
    expect(dry).toEqual([true, false, false, true]);
    expect([dryAll, dryProject]).toEqual([false, false]);
    const calls: boolean[] = [];
    for (const id of ids) calls.push(await direct(app, 'items.get', id));
    expect(dry).toEqual(calls);
    expect(dryProject).toBe(await direct(app, 'projects.get', alpha.id));
  }, 60_000);

  it('objet qui ne se relit plus (valeurs illisibles) : non lu, sans exception', async () => {
    const app = await workspace();
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const a = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'A', fields: { responsable: 'Lou' } });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(app, owner.id, 'Lou', [group('portfolio'), mine]);
    const s = app.requireSession();
    expect(readDecider(s, PORTFOLIO_READ).item(a.id)).toBe(true);
    s.db.run('UPDATE items SET fields = ? WHERE id = ?', '{illisible', a.id);
    const reads = readDecider(s, PORTFOLIO_READ);
    expect(() => reads.item(a.id)).not.toThrow();
    expect(reads.item(a.id)).toBe(false);
  }, 60_000);

  it('valeurs qui ne sont pas un objet (null, tableau, nombre, texte) : non lu, sans exception, pour un compte « @moi »', async () => {
    const app = await workspace();
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const a = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'A', fields: { responsable: 'Lou' } });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await member(app, owner.id, 'Lou', [group('portfolio'), mine]);
    const s = app.requireSession();
    expect(readDecider(s, PORTFOLIO_READ).item(a.id)).toBe(true);
    const out: [string, unknown][] = [];
    for (const raw of ['null', '[]', '42', '"texte"']) {
      s.db.run('UPDATE items SET fields = ? WHERE id = ?', raw, a.id);
      const reads = readDecider(s, PORTFOLIO_READ);
      try {
        out.push([raw, reads.item(a.id)]);
      } catch (e) {
        out.push([raw, `exception ${(e as Error).name}: ${(e as Error).message}`]);
      }
    }
    expect(out).toEqual([
      ['null', false],
      ['[]', false],
      ['42', false],
      ['"texte"', false],
    ]);
  }, 60_000);
});
