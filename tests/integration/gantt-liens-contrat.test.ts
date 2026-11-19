/**
 * GANTT-LIENS (D-258, contrat accordé CH-128 ; UC-16, UC-21) — contrat des liens typés : `Link.dependencyType` et `Link.lagDays` facultatifs, absents
 * quand ils valent le défaut (« fin → début, 0 jour ») ; migration `core.0018_link_timing` (colonnes nulles pour l'existant) ; `links.create` accepte
 * les quatre types et un décalage entier borné ; méthode nouvelle `links.update` (mêmes gardes que `links.create` et `links.delete`). Rouges d'abord.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { coreParams } from '../../src/core/contracts/api/core';
import { REFUSED_WRITE_CAPABILITIES } from '../../src/core/extensions/permissions';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let p1: string;
let p2: string;
const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  p1 = (await app.call('projects.create', { name: 'Infrastructure', methodKey: 'builtin.simple' })).id;
  p2 = (await app.call('projects.create', { name: 'Messagerie', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const item = async (projectId: string, title: string) => (await app.call('items.create', { projectId, typeKey: 'action', title })).id as string;
const rows = (x: BackendApp) => x.requireSession().db.all<{ id: string; dep_type: string | null; lag_days: number | null }>('SELECT id, dep_type, lag_days FROM links ORDER BY id');

describe('lien simple : lu exactement comme avant', () => {
  it('un lien créé sans type ni décalage n’a aucune clé dependencyType ni lagDays ; les colonnes valent NULL', async () => {
    const a = await item(p1, 'A');
    const b = await item(p1, 'B');
    const link = await app.call('links.create', { projectId: p1, fromId: b, toId: a, kind: 'depends_on' });
    const listed = (await app.call('links.list', { projectId: p1 }))[0]!;
    expect(Object.keys(listed).sort()).toEqual(['createdAt', 'createdBy', 'fromId', 'id', 'kind', 'projectId', 'toId']);
    expect(Object.keys(link).sort()).toEqual(['createdAt', 'createdBy', 'fromId', 'id', 'kind', 'projectId', 'toId']);
    expect(rows(app)).toEqual([{ id: link.id, dep_type: null, lag_days: null }]);
  });

  it('un type ou un décalage donnés égaux au défaut s’écrivent NULL (jamais « fs » ni 0)', async () => {
    const a = await item(p1, 'A');
    const b = await item(p1, 'B');
    const link = await app.call('links.create', { projectId: p1, fromId: b, toId: a, kind: 'depends_on', dependencyType: 'fs', lagDays: 0 });
    expect(link).not.toHaveProperty('dependencyType');
    expect(link).not.toHaveProperty('lagDays');
    expect(rows(app)).toEqual([{ id: link.id, dep_type: null, lag_days: null }]);
  });

  it('les paramètres d’un lien simple passent le schéma strict d’une version ancienne', () => {
    const ancien = z.strictObject({ projectId: z.string(), fromId: z.string(), toId: z.string(), kind: z.string().min(1).max(64) });
    const simple = { projectId: 'p', fromId: 'b', toId: 'a', kind: 'depends_on' };
    expect(ancien.safeParse(simple).success).toBe(true);
    expect(coreParams['links.create'].safeParse(simple).success).toBe(true);
    // Un lien typé, lui, n'est pas rejouable par une version ancienne (R-ANCIEN : mettre à jour le point d'abord, limite écrite).
    expect(ancien.safeParse({ ...simple, dependencyType: 'ss' }).success).toBe(false);
  });
});

describe('base d’avant la migration', () => {
  it('un lien posé avec les migrations jusqu’à core.0017, puis migré, se lit « fin → début, 0 jour »', async () => {
    const sans = BACKEND_MODULES.map((m) => (m.id === 'core' ? { ...m, migrations: m.migrations.filter((x) => !/^core\.0018_/.test(x.id)) } : m));
    const ancien = env.makeApp({ settingsDir: join(env.root, 'reglages-ancien'), modules: sans });
    const dir = join(env.root, 'ancien');
    await ancien.call('workspace.create', { directory: dir, name: 'Ancien' });
    const p = (await ancien.call('projects.create', { name: 'Avant', methodKey: 'builtin.simple' })).id;
    const a = (await ancien.call('items.create', { projectId: p, typeKey: 'action', title: 'A' })).id;
    const b = (await ancien.call('items.create', { projectId: p, typeKey: 'action', title: 'B' })).id;
    // Le lien est écrit comme l'écrivait une version d'avant (colonnes d'avant seulement) : le code de ce chantier écrirait `dep_type`.
    const oldDb = ancien.requireSession().db;
    expect(oldDb.all<{ name: string }>('PRAGMA table_info(links)').map((c) => c.name)).not.toContain('dep_type');
    oldDb.run('INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)', 'lien-ancien', p, b, a, 'depends_on', '2026-11-01T08:00:00.000Z', 'Ancien');
    const before = { id: 'lien-ancien', projectId: p, fromId: b, toId: a, kind: 'depends_on', createdAt: '2026-11-01T08:00:00.000Z', createdBy: 'Ancien' };
    await ancien.call('workspace.close');
    const neuf = env.makeApp({ settingsDir: join(env.root, 'reglages-neuf') });
    await neuf.call('workspace.open', { directory: dir });
    const db = neuf.requireSession().db;
    expect(db.all<{ id: string }>('SELECT id FROM _migrations').some((m) => m.id === 'core.0018_link_timing')).toBe(true);
    expect(db.all<{ id: string; dep_type: string | null; lag_days: number | null }>('SELECT id, dep_type, lag_days FROM links')).toEqual([{ id: before.id, dep_type: null, lag_days: null }]);
    const listed = await neuf.call('links.list', { projectId: p });
    expect(listed).toEqual([before]);
    // Puis le lien se change par la méthode nouvelle : l'avant inscrit est « fin → début, 0 jour ».
    await neuf.call('links.update', { id: before.id, dependencyType: 'ss', lagDays: 2 });
    const ev = (await neuf.call('history.list', { projectId: p })).find((e) => e.entityKind === 'link' && e.action === 'updated');
    expect(ev?.changes).toEqual([
      { field: 'dependencyType', before: 'fs', after: 'ss' },
      { field: 'lagDays', before: 0, after: 2 },
    ]);
  });
});

describe('links.create : quatre types, décalage borné, refus', () => {
  it('accepte les quatre types et un décalage entier de −365 à 365 ; le lien rendu porte ses deux champs seulement hors défaut', async () => {
    const ids = await Promise.all(['A', 'B', 'C', 'D', 'E'].map((t) => item(p1, t)));
    const [a, b, c, d, e] = ids as [string, string, string, string, string];
    const ss = await app.call('links.create', { projectId: p1, fromId: b, toId: a, kind: 'depends_on', dependencyType: 'ss', lagDays: 2 });
    expect(ss).toMatchObject({ dependencyType: 'ss', lagDays: 2 });
    const ff = await app.call('links.create', { projectId: p1, fromId: c, toId: a, kind: 'depends_on', dependencyType: 'ff' });
    expect(ff.dependencyType).toBe('ff');
    expect(ff).not.toHaveProperty('lagDays');
    const sf = await app.call('links.create', { projectId: p1, fromId: d, toId: a, kind: 'depends_on', dependencyType: 'sf', lagDays: -365 });
    expect(sf).toMatchObject({ dependencyType: 'sf', lagDays: -365 });
    const fs = await app.call('links.create', { projectId: p1, fromId: e, toId: a, kind: 'depends_on', lagDays: 365 });
    expect(fs).not.toHaveProperty('dependencyType');
    expect(fs.lagDays).toBe(365);
    const listed = await app.call('links.list', { projectId: p1 });
    expect(listed.map((l: { dependencyType?: string; lagDays?: number }) => [l.dependencyType ?? null, l.lagDays ?? null])).toEqual([
      ['ss', 2],
      ['ff', null],
      ['sf', -365],
      [null, 365],
    ]);
    const created = (await app.call('history.list', { projectId: p1 })).find((x) => x.entityKind === 'link' && x.entityId === ss.id);
    expect(created?.data).toMatchObject({ dependencyType: 'ss', lagDays: 2 });
  });

  it('refuse un type inconnu, un décalage non entier ou hors bornes, un type sur un autre genre, une dépendance vers un autre projet', async () => {
    const a = await item(p1, 'A');
    const b = await item(p1, 'B');
    const x = await item(p2, 'X');
    const base = { projectId: p1, fromId: b, toId: a, kind: 'depends_on' };
    await expect(call(app, 'links.create', { ...base, dependencyType: 'xx' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Type de lien inconnu/) });
    await expect(call(app, 'links.create', { ...base, lagDays: 1.5 })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Décalage invalide/) });
    await expect(call(app, 'links.create', { ...base, lagDays: 366 })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Décalage invalide/) });
    await expect(call(app, 'links.create', { ...base, lagDays: -366 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(call(app, 'links.create', { ...base, kind: 'relates', dependencyType: 'ss' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/dépendance/) });
    await expect(call(app, 'links.create', { ...base, kind: 'relates', lagDays: 1 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(call(app, 'links.create', { projectId: p2, fromId: x, toId: a, kind: 'depends_on', dependencyType: 'ss' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/autre projet/),
    });
    await expect(call(app, 'links.create', { projectId: p2, fromId: x, toId: a, kind: 'depends_on', lagDays: 2 })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(rows(app)).toEqual([]);
  });

  it('une paire déjà liée avec un autre type ou décalage est refusée ; avec les mêmes, le lien est rendu comme avant', async () => {
    const a = await item(p1, 'A');
    const b = await item(p1, 'B');
    const first = await app.call('links.create', { projectId: p1, fromId: b, toId: a, kind: 'depends_on' });
    await expect(call(app, 'links.create', { projectId: p1, fromId: b, toId: a, kind: 'depends_on', dependencyType: 'ss' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Ce lien existe déjà : changez son type par « Changer… ».',
    });
    expect(await app.call('links.create', { projectId: p1, fromId: b, toId: a, kind: 'depends_on' })).toEqual(first);
    await app.call('links.update', { id: first.id, dependencyType: 'ff', lagDays: 3 });
    expect(await app.call('links.create', { projectId: p1, fromId: b, toId: a, kind: 'depends_on', dependencyType: 'ff', lagDays: 3 })).toMatchObject({ id: first.id, dependencyType: 'ff', lagDays: 3 });
    await expect(call(app, 'links.create', { projectId: p1, fromId: b, toId: a, kind: 'depends_on' })).rejects.toMatchObject({ code: 'VALIDATION', message: /Ce lien existe déjà/ });
    expect(rows(app)).toHaveLength(1);
  });

  it('le cycle reste refusé quel que soit le type', async () => {
    const a = await item(p1, 'A');
    const b = await item(p1, 'B');
    await app.call('links.create', { projectId: p1, fromId: b, toId: a, kind: 'depends_on', dependencyType: 'ss', lagDays: -2 });
    for (const dependencyType of ['fs', 'ss', 'ff', 'sf']) {
      await expect(call(app, 'links.create', { projectId: p1, fromId: a, toId: b, kind: 'depends_on', dependencyType })).rejects.toMatchObject({
        code: 'VALIDATION',
        message: expect.stringMatching(/Dépendance circulaire/),
      });
    }
  });
});

describe('links.update', () => {
  it('change le type et le décalage, garde l’identifiant ; inscrit avant et après en valeurs effectives ; aucun changement : rien d’inscrit', async () => {
    const a = await item(p1, 'A');
    const b = await item(p1, 'B');
    const link = await app.call('links.create', { projectId: p1, fromId: b, toId: a, kind: 'depends_on' });
    const changed = await app.call('links.update', { id: link.id, dependencyType: 'ss', lagDays: 2 });
    expect(changed).toEqual({ ...link, dependencyType: 'ss', lagDays: 2 });
    const back = await app.call('links.update', { id: link.id, dependencyType: 'fs', lagDays: 0 });
    expect(back).toEqual(link);
    expect(rows(app)).toEqual([{ id: link.id, dep_type: null, lag_days: null }]);
    const updates = (await app.call('history.list', { projectId: p1 })).filter((e) => e.entityKind === 'link' && e.action === 'updated');
    expect(updates).toHaveLength(2);
    const [second, first] = updates; // plus récent d'abord
    expect(first!.data).toEqual({ fromId: b, toId: a, kind: 'depends_on' });
    expect(first!.changes).toEqual([
      { field: 'dependencyType', before: 'fs', after: 'ss' },
      { field: 'lagDays', before: 0, after: 2 },
    ]);
    expect(second!.changes).toEqual([
      { field: 'dependencyType', before: 'ss', after: 'fs' },
      { field: 'lagDays', before: 2, after: 0 },
    ]);
    // Le décalage seul : le type est gardé.
    await app.call('links.update', { id: link.id, dependencyType: 'ff' });
    expect(await app.call('links.update', { id: link.id, lagDays: -1 })).toMatchObject({ dependencyType: 'ff', lagDays: -1 });
    // Aucun changement : rien n'est inscrit.
    const count = (await app.call('history.list', { projectId: p1 })).length;
    expect(await app.call('links.update', { id: link.id, dependencyType: 'ff', lagDays: -1 })).toMatchObject({ dependencyType: 'ff', lagDays: -1 });
    expect((await app.call('history.list', { projectId: p1 })).length).toBe(count);
  });

  it('mêmes refus que links.create, plus lien introuvable et rien à changer', async () => {
    const a = await item(p1, 'A');
    const b = await item(p1, 'B');
    const x = await item(p2, 'X');
    const dep = await app.call('links.create', { projectId: p1, fromId: b, toId: a, kind: 'depends_on' });
    const rel = await app.call('links.create', { projectId: p1, fromId: a, toId: b, kind: 'relates' });
    const cross = await app.call('links.create', { projectId: p2, fromId: x, toId: a, kind: 'depends_on' });
    await expect(call(app, 'links.update', { id: dep.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(call(app, 'links.update', { id: dep.id, dependencyType: 'zz' })).rejects.toMatchObject({ code: 'VALIDATION', message: /Type de lien inconnu/ });
    await expect(call(app, 'links.update', { id: dep.id, lagDays: 0.5 })).rejects.toMatchObject({ code: 'VALIDATION', message: /Décalage invalide/ });
    await expect(call(app, 'links.update', { id: dep.id, lagDays: 400 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(call(app, 'links.update', { id: rel.id, dependencyType: 'ss' })).rejects.toMatchObject({ code: 'VALIDATION', message: /dépendance/ });
    await expect(call(app, 'links.update', { id: cross.id, dependencyType: 'ss' })).rejects.toMatchObject({ code: 'VALIDATION', message: /autre projet/ });
    await expect(call(app, 'links.update', { id: cross.id, lagDays: 1 })).rejects.toMatchObject({ code: 'VALIDATION', message: /autre projet/ });
    await expect(call(app, 'links.update', { id: 'lien-inconnu', dependencyType: 'ss' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(rows(app).every((r) => r.dep_type === null && r.lag_days === null)).toBe(true);
  });

  it('refuse dans un projet non modifiable (clos)', async () => {
    const a = await item(p1, 'A');
    const b = await item(p1, 'B');
    const link = await app.call('links.create', { projectId: p1, fromId: b, toId: a, kind: 'depends_on' });
    const project = (await app.call('projects.get', { id: p1 })).project;
    await app.call('projects.close', { id: p1, rev: project.rev, kind: 'approved', comment: 'Clôture' });
    const err = await call(app, 'links.update', { id: link.id, dependencyType: 'ss' }).then(() => null, (e) => e);
    expect(err).not.toBeNull();
    expect(['IMMUTABLE', 'VALIDATION', 'FORBIDDEN']).toContain(err.code);
    // Même garde que links.create sur ce projet.
    const errCreate = await call(app, 'links.create', { projectId: p1, fromId: a, toId: b, kind: 'relates' }).then(() => null, (e) => e);
    expect(errCreate?.code).toBe(err.code);
    expect(rows(app)).toEqual([{ id: link.id, dep_type: null, lag_days: null }]);
  });

  it('une extension ne peut pas appeler links.update (écriture directe refusée)', () => {
    expect(REFUSED_WRITE_CAPABILITIES.has('links.update')).toBe(true);
    expect(REFUSED_WRITE_CAPABILITIES.has('links.create')).toBe(true);
  });
});

describe('links.update : droits et copies', () => {
  it('refusé sans le droit (équipe, compte en lecture) et dans une copie, comme links.create', async () => {
    const a = await item(p1, 'A');
    const b = await item(p1, 'B');
    const link = await app.call('links.create', { projectId: p1, fromId: b, toId: a, kind: 'depends_on' });
    const camille = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!.id;
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });
    // Une copie détenue (projet et objets d'un autre poste), avant de passer au compte en lecture.
    const db = app.requireSession().db;
    const pose = (kind: 'item' | 'project', id: string, document: unknown) =>
      db.run('INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, ?, ?, ?)', kind, id, 1, JSON.stringify(document), '2026-11-19T10:00:00Z');
    pose('project', 'p-copie', { projectId: 'p-copie', name: 'Projet copié', methodPart: { key: 'builtin.simple' } });
    pose('item', 'itm-c1', { id: 'itm-c1', projectId: 'p-copie', ref: 'C-1', typeKey: 'action', title: 'Un', fields: {}, rev: 1, updatedAt: '2026-11-19T08:00:00Z' });
    await app.call('access.selectAccount', { accountId: lou.id });
    await expect(call(app, 'links.update', { id: link.id, dependencyType: 'ss' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(call(app, 'links.create', { projectId: p1, fromId: a, toId: b, kind: 'relates' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(rows(app)).toEqual([{ id: link.id, dep_type: null, lag_days: null }]);
    // Une copie détenue ne porte que des documents d'objets, de projets et de réunions (`sync_copy_documents`, aucun lien) : il n'y a pas de lien de la
    // copie à changer. Constat écrit tel quel (relance 1, point 3) : on ne peut pas y poser un lien, et `links.update` sur un identifiant absent rend NOT_FOUND.
    await app.call('access.selectAccount', { accountId: camille });
    await expect(call(app, 'links.create', { projectId: 'p-copie', fromId: 'itm-c1', toId: a, kind: 'depends_on' })).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('Ce projet n’existe sur ce poste') });
    expect(await app.call('links.list', { projectId: 'p-copie' })).toEqual([]);
    await expect(call(app, 'links.update', { id: 'aucun-lien-dans-une-copie', dependencyType: 'ss' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(rows(app)).toEqual([{ id: link.id, dep_type: null, lag_days: null }]);
  });
});

describe('links.update : relance 1 (point 5)', () => {
  it('refuse un lien dont une extrémité est supprimée (comme links.create), rien n’est écrit', async () => {
    const a = await item(p1, 'A');
    const b = await item(p1, 'B');
    const link = await app.call('links.create', { projectId: p1, fromId: b, toId: a, kind: 'depends_on' });
    const got = await app.call('items.get', { id: a });
    await app.call('items.delete', { id: a, rev: got.rev });
    await expect(call(app, 'links.update', { id: link.id, dependencyType: 'ss' })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Impossible de lier un élément supprimé.' });
    expect(rows(app)).toEqual([{ id: link.id, dep_type: null, lag_days: null }]);
  });

  it('applique la garde de links.delete sur un lien produced_by vers une réunion (même refus que le retrait, avant tout autre contrôle)', async () => {
    const copil = (await app.call('meetings.schedule', { projectId: p1, title: 'Copil', date: '2026-10-10' })).meeting;
    const prop = await app.call('meetings.createProposal', { meetingId: copil.id, targetTypeKey: 'action', title: 'Produite' });
    const { item: produced } = await app.call('meetings.acceptProposal', { id: prop.proposal.id });
    const link = (await app.call('links.list', { projectId: p1, itemId: produced.id, kind: 'produced_by' })).find((l: { toId: string }) => l.toId === copil.id)!;
    await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' });
    const lia = await app.call('access.createAccount', { name: 'Lia' });
    const role = await app.call('access.createRole', {
      name: 'Liens',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'reunion' } },
        { grant: { kind: 'group', group: 'links', nature: 'write' }, scope: { kind: 'workspace' } },
      ],
    });
    await app.call('access.assign', { accountId: lia.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: lia.id });
    const deleted = await call(app, 'links.delete', { id: link.id }).catch((e: { code: string; message: string }) => ({ code: e.code, message: e.message }));
    const updated = await call(app, 'links.update', { id: link.id, lagDays: 1 }).catch((e: { code: string; message: string }) => ({ code: e.code, message: e.message }));
    expect(deleted).toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('Retrait refusé : ce lien rattache') });
    expect(updated).toEqual(deleted);
  });

  it('un changement de lien émet un avis « link / updated » ; l’onglet Dépendances relit ses deux lectures à chaque avis (aucun filtre)', async () => {
    const a = await item(p1, 'A');
    const b = await item(p1, 'B');
    const link = await app.call('links.create', { projectId: p1, fromId: b, toId: a, kind: 'depends_on' });
    const seen: { entityKind: string; entityId: string; projectId: string | null; action: string }[] = [];
    const off = app.requireSession().onChange((n) => seen.push(...n));
    await app.call('links.update', { id: link.id, dependencyType: 'ss' });
    off();
    expect(seen).toContainEqual(expect.objectContaining({ entityKind: 'link', entityId: link.id, projectId: p1, action: 'updated' }));
    const dependenciesTabSource = readFileSync(join(__dirname, '../../src/renderer/features/portfolio/DependenciesTab.tsx'), 'utf8');
    // `useQuery` sans troisième argument relit à chaque avis `data.changed` (`api/hooks.ts`, défaut `() => true`).
    expect(dependenciesTabSource).toContain("useQuery<DependencyOverview>(() => call('portfolio.dependencies', { today, projectId: ctx.project.id }), [ctx.project.id, today]);");
    expect(dependenciesTabSource).toContain("useQuery(() => callIfAllowed('links.list', { projectId: ctx.project.id, kind: 'depends_on' }, ctx.project.id), [ctx.project.id]);");
  });
});
