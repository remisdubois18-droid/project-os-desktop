/**
 * BAO-2 (D-259) — parent d'un élément, API réelle (UC-16, UC-42) : `items.create` avec `parentId`, `items.setParent` ;
 * refus en VALIDATION (phrase en français, rien d'écrit), cycle, profondeur (`WBS_MAX_DEPTH`), suppression et restauration,
 * historique, droits, compte partiel, copie partielle, extensions.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { registerExtensionHost } from '../../src/backend/modules/extensions/host-port';
import { partialWriteRule, type PartialWriteCall } from '../../src/core/access/partial-write';
import type { AccessPermission, AccessScope } from '../../src/core/contracts/api/access';
import type { Item } from '../../src/core/contracts/entities';
import { WBS_MAX_DEPTH } from '../../src/core/domain/wbs-tree';
import { buildCodeExtension } from '../fixtures/extensions/builder';
import { FakeHost } from '../fixtures/extensions/fake-host';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet', code: 'PT', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const action = (title: string, extra: { parentId?: string; pid?: string } = {}) =>
  app.call('items.create', { projectId: extra.pid ?? projectId, typeKey: 'action', title, ...(extra.parentId ? { parentId: extra.parentId } : {}) });
const get = (id: string) => app.call('items.get', { id });
const events = (id: string) => app.call('history.list', { entityId: id });
const parentRow = (id: string) => app.requireSession().db.get<{ parent_id: string | null }>('SELECT parent_id FROM items WHERE id = ?', id)!.parent_id;
const allParents = () => JSON.stringify(app.requireSession().db.all('SELECT id, parent_id FROM items ORDER BY id'));
/** Événements des éléments (un refus de droit peut inscrire sa propre trace au Journal, hors de l'élément). */
const eventCount = () => app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'item'")!.n;

/** Refus attendu : code, phrase en français (sans identifiant), rien d'écrit (parents et événements inchangés). */
async function refused(p: Promise<unknown>, code: string, message?: RegExp): Promise<{ code: string; message: string }> {
  const before = allParents();
  const n = eventCount();
  const e = (await p.catch((x) => x)) as { code: string; message: string };
  expect(e, 'appel accepté à tort').toMatchObject({ code });
  if (message) expect(e.message).toMatch(message);
  expect(allParents()).toBe(before);
  expect(eventCount()).toBe(n);
  return e;
}

/** Chaîne de `n` éléments, chacun sous le précédent ; rend la chaîne (racine d'abord). */
async function chain(n: number, prefix = 'N'): Promise<Item[]> {
  const out: Item[] = [];
  for (let i = 0; i < n; i++) out.push(await action(`${prefix}${i + 1}`, out.length ? { parentId: out[out.length - 1]!.id } : {}));
  return out;
}

describe('items.create avec parentId', () => {
  it('pose le parent ; l’élément le rend ; l’événement de création le porte ; sans parentId : aucune clé', async () => {
    const p = await action('Parent');
    const c = await action('Enfant', { parentId: p.id });
    expect(c.parentId).toBe(p.id);
    expect((await get(c.id)).parentId).toBe(p.id);
    expect((await app.call('items.list', { projectId })).find((i) => i.id === c.id)!.parentId).toBe(p.id);
    expect((await events(c.id))[0]).toMatchObject({ action: 'created', data: { parentId: p.id } });
    expect('parentId' in p).toBe(false);
    expect('parentId' in ((await events(p.id))[0]!.data as object)).toBe(false);
  });

  it('refus en VALIDATION, rien d’écrit : parent introuvable, d’un autre projet, supprimé ; 11ᵉ niveau', async () => {
    const autre = (await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' })).id;
    const ailleurs = await action('Ailleurs', { pid: autre });
    const gone = await action('Parti');
    await app.call('items.delete', { id: gone.id, rev: gone.rev });
    const count = async () => (await app.call('items.list', { projectId, includeDeleted: true })).length;
    const n = await count();
    await refused(action('x', { parentId: '11111111-1111-4111-8111-111111111111' }), 'VALIDATION', /introuvable/);
    await refused(action('x', { parentId: ailleurs.id }), 'VALIDATION', /même projet/);
    await refused(action('x', { parentId: gone.id }), 'VALIDATION', /supprimé/);
    const c = await chain(WBS_MAX_DEPTH);
    expect(c[WBS_MAX_DEPTH - 1]!.parentId).toBe(c[WBS_MAX_DEPTH - 2]!.id); // 10ᵉ niveau permis
    const m = await count();
    expect(m).toBe(n + WBS_MAX_DEPTH);
    await refused(action('onzième', { parentId: c[WBS_MAX_DEPTH - 1]!.id }), 'VALIDATION', /^Certaines|Trop de niveaux : 10 au plus\./);
    const e = (await action('onzième', { parentId: c[WBS_MAX_DEPTH - 1]!.id }).catch((x) => x)) as { message: string; details: unknown };
    expect(e.message).toBe('Trop de niveaux : 10 au plus.');
    expect(await count()).toBe(m);
  });

  it('projet clôturé : refusé (FORBIDDEN), rien d’écrit', async () => {
    const p = await action('Parent');
    const project = (await app.call('projects.get', { id: projectId })).project;
    await app.call('projects.close', { id: projectId, rev: project.rev, kind: 'approved', comment: 'Fin' });
    await refused(action('x', { parentId: p.id }), 'FORBIDDEN');
  });

  it('paramètre mal formé : refusé par le schéma', async () => {
    await expect(app.call('items.create', { projectId, typeKey: 'action', title: 'x', parentId: 'pas un identifiant' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('items.setParent', () => {
  it('change le parent sans toucher rev, updated_at, updated_by ; null remet à la racine ; historique avec références', async () => {
    const [a, b, c] = [await action('Alpha'), await action('Bravo'), await action('Charlie')];
    const before = await get(c.id);
    const out = await app.call('items.setParent', { id: c.id, parentId: a.id });
    expect(out).toMatchObject({ parentId: a.id, rev: before.rev, updatedAt: before.updatedAt, updatedBy: before.updatedBy });
    expect({ ...(await get(c.id)), parentId: undefined }).toEqual({ ...before, parentId: undefined });
    // Une fiche ouverte ailleurs (rev d'avant) s'enregistre encore.
    await app.call('items.update', { id: c.id, rev: before.rev, title: 'Charlie bis' });
    await app.call('items.setParent', { id: c.id, parentId: b.id });
    const back = await app.call('items.setParent', { id: c.id, parentId: null });
    expect('parentId' in back).toBe(false);
    expect(parentRow(c.id)).toBeNull();
    const ev = (await events(c.id)).filter((x) => x.changes.some((ch) => ch.field === 'parentId'));
    expect(ev.map((x) => [x.action, x.changes, x.data])).toEqual([
      ['updated', [{ field: 'parentId', before: b.id, after: null }], { ref: 'A-3', parentRefs: { before: 'A-2', after: null } }],
      ['updated', [{ field: 'parentId', before: a.id, after: b.id }], { ref: 'A-3', parentRefs: { before: 'A-1', after: 'A-2' } }],
      ['updated', [{ field: 'parentId', before: null, after: a.id }], { ref: 'A-3', parentRefs: { before: null, after: 'A-1' } }],
    ]);
    expect(JSON.stringify(ev.map((x) => x.data))).not.toMatch(/Alpha|Bravo|Charlie/);
  });

  it('même parent (ou racine déjà) : rien d’écrit, rien d’inscrit', async () => {
    const [a, c] = [await action('A'), await action('C')];
    const n0 = eventCount();
    await app.call('items.setParent', { id: c.id, parentId: null });
    expect(eventCount()).toBe(n0);
    await app.call('items.setParent', { id: c.id, parentId: a.id });
    const n1 = eventCount();
    const same = await app.call('items.setParent', { id: c.id, parentId: a.id });
    expect(same.parentId).toBe(a.id);
    expect(eventCount()).toBe(n1);
  });

  it('refus en VALIDATION, phrase en français, rien d’écrit : soi-même, cycle direct et profond, introuvable, autre projet, supprimé', async () => {
    const [a, b, c] = await chain(3);
    const autre = (await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' })).id;
    const ailleurs = await action('Ailleurs', { pid: autre });
    const gone = await action('Parti');
    await app.call('items.delete', { id: gone.id, rev: gone.rev });
    expect((await refused(app.call('items.setParent', { id: a!.id, parentId: a!.id }), 'VALIDATION')).message).toBe('Un élément ne peut pas être son propre parent.');
    expect((await refused(app.call('items.setParent', { id: a!.id, parentId: b!.id }), 'VALIDATION')).message).toBe('Boucle : A-2 est déjà un sous-élément de A-1.');
    expect((await refused(app.call('items.setParent', { id: a!.id, parentId: c!.id }), 'VALIDATION')).message).toBe('Boucle : A-3 est déjà un sous-élément de A-1.');
    await refused(app.call('items.setParent', { id: a!.id, parentId: '11111111-1111-4111-8111-111111111111' }), 'VALIDATION', /introuvable/);
    await refused(app.call('items.setParent', { id: a!.id, parentId: ailleurs.id }), 'VALIDATION', /même projet/);
    await refused(app.call('items.setParent', { id: a!.id, parentId: gone.id }), 'VALIDATION', /A-\d+\) est supprimé/);
    // Élément lui-même supprimé ou introuvable.
    await refused(app.call('items.setParent', { id: gone.id, parentId: a!.id }), 'IMMUTABLE');
    await refused(app.call('items.setParent', { id: '11111111-1111-4111-8111-111111111111', parentId: a!.id }), 'NOT_FOUND');
    await expect(app.call('items.setParent', { id: a!.id } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('profondeur : la branche déplacée compte (4 niveaux sous un 7ᵉ refusé, sous un 6ᵉ permis)', async () => {
    const tronc = await chain(7, 'T');
    const branche = await chain(4, 'B');
    expect((await refused(app.call('items.setParent', { id: branche[0]!.id, parentId: tronc[6]!.id }), 'VALIDATION')).message).toBe('Trop de niveaux : 10 au plus.');
    const ok = await app.call('items.setParent', { id: branche[0]!.id, parentId: tronc[5]!.id });
    expect(ok.parentId).toBe(tronc[5]!.id);
    // Le bas de la branche est au 10ᵉ niveau : rien de plus dessous.
    await refused(action('x', { parentId: branche[3]!.id }), 'VALIDATION', /Trop de niveaux/);
  });

  it('supprimer, déplacer, restaurer ne crée ni cycle ni 11ᵉ niveau (les lignes supprimées comptent)', async () => {
    const [a, b] = await chain(2);
    const db = (await get(b!.id));
    // Supprimer l'enfant, puis tenter de mettre son parent dessous : refusé à la restauration ? Non : la ligne supprimée compte.
    await app.call('items.delete', { id: b!.id, rev: db.rev });
    await refused(app.call('items.setParent', { id: a!.id, parentId: b!.id }), 'VALIDATION', /supprimé/);
    // Supprimer le parent : l'enfant garde parentId ; on ne peut pas glisser le parent sous un descendant restauré.
    const [x, y, z] = await chain(3, 'X');
    const xr = await get(x!.id);
    await app.call('items.delete', { id: y!.id, rev: (await get(y!.id)).rev });
    expect(parentRow(z!.id)).toBe(y!.id);
    // z (dont le parent supprimé y est sous x) ne peut pas devenir parent de x : la remontée passe par la ligne supprimée.
    await refused(app.call('items.setParent', { id: x!.id, parentId: z!.id }), 'VALIDATION', /Boucle/);
    await app.call('items.restore', { id: y!.id, rev: (await get(y!.id)).rev });
    expect(parentRow(z!.id)).toBe(y!.id);
    expect((await get(x!.id)).rev).toBe(xr.rev);
    // Profondeur : une branche de 9 niveaux dont un niveau est supprimé compte encore 9 niveaux.
    const longue = await chain(9, 'L');
    await app.call('items.delete', { id: longue[4]!.id, rev: (await get(longue[4]!.id)).rev });
    const tete = await chain(2, 'H');
    await refused(app.call('items.setParent', { id: longue[0]!.id, parentId: tete[1]!.id }), 'VALIDATION', /Trop de niveaux/);
  });

  it('projet clôturé puis archivé : FORBIDDEN, rien d’écrit', async () => {
    const [a, c] = [await action('A'), await action('C')];
    const project = (await app.call('projects.get', { id: projectId })).project;
    const closed = await app.call('projects.close', { id: projectId, rev: project.rev, kind: 'approved', comment: 'Fin' });
    await refused(app.call('items.setParent', { id: c.id, parentId: a.id }), 'FORBIDDEN', /clôturé ou archivé/);
    await app.call('projects.archive', { id: projectId, rev: closed.rev });
    await refused(app.call('items.setParent', { id: c.id, parentId: a.id }), 'FORBIDDEN', /clôturé ou archivé/);
  });

  it('copie partielle : l’élément copié ne se range pas ; il ne sert pas de parent à un élément réel', async () => {
    const db = app.requireSession().db;
    const put = (kind: string, id: string, doc: unknown) =>
      db.run('INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, 1, ?, ?)', kind, id, JSON.stringify(doc), '2026-10-09T10:00:00Z');
    put('project', 'p-copie', { projectId: 'p-copie', name: 'Projet copié', methodPart: { key: 'builtin.simple' } });
    put('item', 'itm-c1', { id: 'itm-c1', projectId: 'p-copie', ref: 'C-1', typeKey: 'action', title: 'Copié', fields: {}, rev: 1, updatedAt: '2026-10-09T08:00:00Z' });
    put('item', 'itm-c2', { id: 'itm-c2', projectId: 'p-copie', ref: 'C-2', typeKey: 'action', title: 'Copié 2', fields: {}, rev: 1, updatedAt: '2026-10-09T08:00:00Z' });
    expect((await get('itm-c1')).copy).toBe(true);
    const e = await refused(app.call('items.setParent', { id: 'itm-c1', parentId: 'itm-c2' }), 'FORBIDDEN');
    expect(e.message).not.toMatch(/itm-c/);
    await refused(app.call('items.create', { projectId: 'p-copie', typeKey: 'action', title: 'x', parentId: 'itm-c1' }), 'FORBIDDEN');
    await refused(action('x', { parentId: 'itm-c1' }), 'VALIDATION', /introuvable/);
  });
});

describe('droits (UC-37) et compte partiel', () => {
  const WS: AccessScope = { kind: 'workspace' };
  async function team() {
    const status = await app.call('access.enableTeam', { confirm: true });
    const scoped = async (name: string, permissions: AccessPermission[]) => {
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      return acc.id;
    };
    return { scoped, owner: status.currentAccount! };
  }

  it('compte sans le droit : FORBIDDEN, rien d’écrit ; compte qui n’a que items.update : setParent refusé (limite écrite) ; la nature « écriture » le donne', async () => {
    const [a, c] = [await action('A'), await action('C')];
    const { scoped, owner } = await team();
    const lecteur = await scoped('Lecteur', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }]);
    const modifie = await scoped('Modifie', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }, { grant: { kind: 'capability', method: 'items.update' }, scope: WS }]);
    const ecrit = await scoped('Écrit', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }, { grant: { kind: 'nature', nature: 'write' }, scope: WS }]);
    for (const acc of [lecteur, modifie]) {
      await app.call('access.selectAccount', { accountId: acc });
      await refused(app.call('items.setParent', { id: c.id, parentId: a.id }), 'FORBIDDEN');
    }
    await app.call('access.selectAccount', { accountId: ecrit });
    expect((await app.call('items.setParent', { id: c.id, parentId: a.id })).parentId).toBe(a.id);
    const caps = (await app.call('access.myPermissions', { projectId })).capabilities;
    expect(caps.find((x) => x.method === 'items.setParent')).toMatchObject({ label: 'Changer le parent d’un objet' });
    await app.call('access.selectAccount', { accountId: owner.id });
  });

  it('compte partiel : items.setParent refusé même dans sa réunion (règle 8) ; items.create avec parentId permis dans sa réunion (limite écrite)', () => {
    const base: PartialWriteCall = { method: 'items.setParent', nature: 'write', always: false, designatedAction: false, targetIsMeeting: true, nested: false, serviceWrite: false } as PartialWriteCall;
    expect(partialWriteRule(base)).toMatchObject({ refusal: expect.anything() });
    expect('pass' in partialWriteRule({ ...base, designatedAction: true })).toBe(false);
    expect(partialWriteRule({ ...base, method: 'items.create' })).toEqual({ pass: 'meeting' });
  });
});

describe('extensions', () => {
  /**
   * Limite écrite (journal de la fiche, demande au titulaire du courtier) : le motif des capacités du courtier n'admet que
   * des minuscules (`CAPABILITY_NAME_PATTERN`) ; `items.setParent` est donc refusé plus tôt, en « malformed », avant la
   * liste `REFUSED_WRITE_CAPABILITIES` (où il est inscrit). Refus constaté, rien d'écrit ; le message diffère de items.update.
   */
  it('une extension qui appelle items.setParent est refusée ; rien d’écrit', async () => {
    const [a, c] = [await action('A'), await action('C')];
    const host = new FakeHost();
    registerExtensionHost(app, host);
    const path = buildCodeExtension(join(env.root, 'w.posext'), 'return 1;', { permissions: ['data.write', 'data.read'] });
    const i = await app.call('extensions.inspect', { path });
    await app.call('extensions.install', { path, checksum: i.checksum, acceptUnsigned: true, grants: [
      { permission: 'data.write', scope: { kind: 'project', projectId } },
      { permission: 'data.read', scope: { kind: 'project', projectId } },
    ] });
    host.program = async (ctx) => ({
      setParent: await ctx.call('items.setParent', { id: c.id, parentId: a.id }),
      update: await ctx.call('items.update', { id: c.id, rev: 1, title: 'x' }),
    });
    const r = (await app.call('extensions.run', { id: 'exemple.lecture' })).result as Record<string, { ok: boolean; error?: { code: string; message: string } }>;
    expect(r.update).toMatchObject({ ok: false, error: { code: 'write_refused' } });
    expect(r.setParent).toMatchObject({ ok: false, error: { code: 'malformed' } });
    expect(parentRow(c.id)).toBeNull();
  });
});
