/**
 * SM-11 (critères (1) à (10) du plan) — versions des méthodes par l'API : archiver et restaurer, brouillon archivé, note de
 * version, auteur, identité et filiation, droits, Journal, export. Un bloc par critère. (Jamais d'import d'un module d'écran.)
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { buildAdminPack } from '../../src/backend/modules/providers/admin-context';
import { emptyDefinition } from '../../src/backend/modules/core/methods';
import { UUID_PATTERN } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const db = () => app.requireSession().db;
const sha = /^[0-9a-f]{64}$/;
const actions = () => db().all<{ action: string; entity_id: string; data: string | null }>(`SELECT action, entity_id, data FROM events WHERE entity_kind = 'method' ORDER BY seq`);
const archives = () => db().all<Record<string, unknown>>(`SELECT * FROM method_draft_archive ORDER BY archived_at, id`);
const rows = (key: string) => db().all<Record<string, unknown>>(`SELECT * FROM method_versions WHERE method_key = ? ORDER BY version`, key);

/** Méthode utilisateur : brouillon créé, publié. */
async function published(name = 'Ma méthode', opts: { releaseNote?: string } = {}) {
  const d = await app.call('methods.createDraft', { name });
  const p = await app.call('methods.publish', { key: d.key, version: d.version, ...(opts.releaseNote ? { releaseNote: opts.releaseNote } : {}) });
  return p;
}

describe('(1) archiver et restaurer une version ; nom figé', () => {
  it('archiver puis restaurer passent ; le nom est figé en base', async () => {
    const v = await published();
    await app.call('methods.deprecate', { key: v.key, version: '1.0.0', reason: 'Remplacée' });
    expect((await app.call('methods.get', { key: v.key, version: '1.0.0' })).status).toBe('deprecated');
    await app.call('methods.reinstate', { key: v.key, version: '1.0.0' });
    expect((await app.call('methods.get', { key: v.key, version: '1.0.0' })).status).toBe('published');
    expect(() => db().run(`UPDATE method_versions SET name = 'Autre' WHERE method_key = ?`, v.key)).toThrow(/IMMUTABLE/);
  });
});

describe('(2) même empreinte après archiver puis restaurer', () => {
  it('une version', async () => {
    const v = await published();
    const before = (await app.call('methods.get', { key: v.key, version: '1.0.0' })).checksum;
    await app.call('methods.deprecate', { key: v.key, version: '1.0.0', reason: 'x' });
    await app.call('methods.reinstate', { key: v.key, version: '1.0.0' });
    expect((await app.call('methods.get', { key: v.key, version: '1.0.0' })).checksum).toBe(before);
  });

  it('un brouillon gardé à sa version', async () => {
    const d = await app.call('methods.createDraft', { name: 'Brouillon' });
    const before = await app.call('methods.get', { key: d.key, version: d.version });
    const a = await app.call('methods.archiveDraft', { key: d.key, version: d.version, checksum: before.checksum });
    expect(a.restoreAs).toBe('1.0.0');
    const back = await app.call('methods.restoreDraft', { id: a.id, version: a.restoreAs });
    expect(back.version).toBe('1.0.0');
    expect(back.checksum).toBe(before.checksum);
    expect(back.status).toBe('draft');
    expect(archives()).toEqual([]);
  });
});

describe('(3) place libérée par l’archivage d’un brouillon', () => {
  it('1.1.0 archivé : « Nouvelle version » rend 1.1.0, import de clé@1.1.0 accepté', async () => {
    const v = await published();
    const d11 = await app.call('methods.createDraft', { from: { key: v.key, version: '1.0.0' } });
    expect(d11.version).toBe('1.1.0');
    await app.call('methods.archiveDraft', { key: v.key, version: '1.1.0', checksum: d11.checksum });
    expect(rows(v.key).map((r) => r.version)).toEqual(['1.0.0']);
    const again = await app.call('methods.createDraft', { from: { key: v.key, version: '1.0.0' } });
    expect(again.version).toBe('1.1.0');
    await app.call('methods.archiveDraft', { key: v.key, version: '1.1.0', checksum: again.checksum });
    const def = { ...emptyDefinition(v.key, '1.1.0', 'Ma méthode') };
    const imported = await app.call('methods.importDefinition', { definition: def });
    expect(imported.created).toBe(true);
    expect(archives()).toHaveLength(2); // plusieurs archives d’une même clé@version, identifiant propre
  });
});

describe('(4) restauration : version prise ou plus ancienne que la dernière diffusée', () => {
  it('version prise → mineure suivante ; restoreAs lu avant ; version autre → CONFLICT sans écriture', async () => {
    const v = await published();
    const d11 = await app.call('methods.createDraft', { from: { key: v.key, version: '1.0.0' } });
    const a = await app.call('methods.archiveDraft', { key: v.key, version: '1.1.0', checksum: d11.checksum });
    expect(a.restoreAs).toBe('1.1.0');
    const taken = await app.call('methods.createDraft', { from: { key: v.key, version: '1.0.0' } });
    expect(taken.version).toBe('1.1.0');
    const listed = (await app.call('methods.archivedDrafts', { key: v.key }))[0]!;
    expect(listed.restoreAs).toBe('1.2.0');
    await expect(app.call('methods.restoreDraft', { id: a.id, version: '1.1.0' })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(archives()).toHaveLength(1);
    const back = await app.call('methods.restoreDraft', { id: a.id, version: '1.2.0' });
    expect(back.version).toBe('1.2.0');
    expect(archives()).toEqual([]);
  });

  it('version libre mais au-dessous de la dernière diffusée → mineure suivante', async () => {
    const v = await published();
    const d11 = await app.call('methods.createDraft', { from: { key: v.key, version: '1.0.0' } });
    const a = await app.call('methods.archiveDraft', { key: v.key, version: '1.1.0', checksum: d11.checksum });
    const d12 = await app.call('methods.createDraft', { from: { key: v.key, version: '1.0.0' }, version: '1.2.0' });
    await app.call('methods.publish', { key: v.key, version: d12.version });
    const [listed] = await app.call('methods.archivedDrafts', { key: v.key });
    expect(listed!.id).toBe(a.id);
    expect(listed!.restoreAs).toBe('1.3.0');
  });
});

describe('(5) createDraft avec définition initiale, en une transaction', () => {
  it('définition invalide : ni ligne, ni archive, ni événement', async () => {
    const before = actions().length;
    await expect(app.call('methods.createDraft', { name: 'X', definition: { format: 'faux' } as never })).rejects.toMatchObject({ code: 'VALIDATION' });
    const reserved = emptyDefinition('user.x', '1.0.0', 'X');
    reserved.projectFields = [{ key: 'constructor', label: 'Réservé', type: 'text' }] as never;
    await expect(app.call('methods.createDraft', { name: 'X', definition: reserved })).rejects.toMatchObject({ code: 'VALIDATION' });
    const tooLong = emptyDefinition('user.x', '1.0.0', 'X');
    tooLong.description = 'x'.repeat(200_000);
    await expect(app.call('methods.createDraft', { name: 'X', definition: tooLong })).rejects.toBeDefined();
    expect(rows('user.x')).toEqual([]);
    expect(archives()).toEqual([]);
    expect(actions().length).toBe(before);
  });

  it('définition valide : une seule ligne, un seul draft_created, clé/version/nom imposés par l’appel', async () => {
    const def = emptyDefinition('autre.cle', '9.9.9', 'Autre nom');
    def.description = 'Texte';
    const rec = await app.call('methods.createDraft', { name: 'Mon nom', definition: def });
    expect(rec.name).toBe('Mon nom');
    expect(rec.definition.key).toBe(rec.key);
    expect(rec.definition.version).toBe('1.0.0');
    expect(rec.description).toBe('Texte');
    expect(actions().filter((a) => a.action === 'draft_created')).toHaveLength(1);
    expect(actions().filter((a) => a.action === 'draft_updated')).toEqual([]);
  });
});

describe('(6) note de version, auteur, motif', () => {
  it('releaseNote, createdBy et publishedBy relus ; note trop longue refusée', async () => {
    const v = await published('Notée', { releaseNote: 'Ce qui change.' });
    const got = await app.call('methods.get', { key: v.key, version: '1.0.0' });
    expect(got.releaseNote).toBe('Ce qui change.');
    expect(got.createdBy).toBeTruthy();
    expect(got.publishedBy).toBeTruthy();
    const list = (await app.call('methods.list')).find((m) => m.key === v.key)!;
    expect(list.releaseNote).toBe('Ce qui change.');
    const d = await app.call('methods.createDraft', { name: 'Trop' });
    await expect(app.call('methods.publish', { key: d.key, version: d.version, releaseNote: 'x'.repeat(2001) })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('methods.get', { key: d.key, version: d.version })).status).toBe('draft');
    expect(() => db().run(`UPDATE method_versions SET release_note = 'autre' WHERE method_key = ?`, v.key)).toThrow(/IMMUTABLE/);
  });

  it('motif vide ou blanc refusé pour une version, facultatif pour un brouillon', async () => {
    const v = await published();
    await expect(app.call('methods.deprecate', { key: v.key, version: '1.0.0', reason: '' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('methods.deprecate', { key: v.key, version: '1.0.0', reason: '   ' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const d = await app.call('methods.createDraft', { name: 'Sans motif' });
    const a = await app.call('methods.archiveDraft', { key: d.key, version: d.version, checksum: d.checksum });
    expect(a.reason).toBeNull();
    const d2 = await app.call('methods.createDraft', { name: 'Avec motif' });
    const a2 = await app.call('methods.archiveDraft', { key: d2.key, version: d2.version, checksum: d2.checksum, reason: 'Fausse piste' });
    expect(a2.reason).toBe('Fausse piste');
    expect(a2.createdBy).toBeTruthy();
    expect(a2.archivedBy).toBeTruthy();
  });
});

describe('(7) version archivée : hors des choix, projets conservés', () => {
  it('projects.create et migrationPlan refusés, latestPublished l’ignore, ses projets continuent', async () => {
    const base = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.0.0' } });
    const v1 = await app.call('methods.publish', { key: base.key, version: base.version });
    const project = await app.call('projects.create', { name: 'Projet A', methodKey: v1.key, methodVersion: '1.0.0' });
    const d2 = await app.call('methods.createDraft', { from: { key: v1.key, version: '1.0.0' } });
    await app.call('methods.publish', { key: v1.key, version: d2.version });
    await app.call('methods.deprecate', { key: v1.key, version: '1.0.0', reason: 'Plus utile' });
    await expect(app.call('projects.create', { name: 'B', methodKey: v1.key, methodVersion: '1.0.0' })).rejects.toThrow(/archivée/);
    const p2 = await app.call('projects.create', { name: 'C', methodKey: v1.key });
    expect(p2.methodVersion).toBe('1.1.0');
    await app.call('methods.deprecate', { key: v1.key, version: '1.1.0', reason: 'Aussi' });
    await expect(app.call('projects.migrationPlan', { id: project.id, toVersion: '1.1.0' })).rejects.toThrow(/archivée/);
    const still = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Continue' }).catch((e) => e);
    expect(still).not.toBeInstanceOf(Error);
    expect((await app.call('projects.get', { id: project.id })).project.methodVersion).toBe('1.0.0');
  });
});

describe('(8) identité et filiation', () => {
  it('copie d’une v1 : identique hors key, version, name ; uid neuf et différent ; filiation posée', async () => {
    const src = await app.call('methods.get', { key: 'builtin.simple', version: '1.0.0' });
    const copy = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.0.0' } });
    const strip = (d: Record<string, unknown>) => ({ ...d, key: 0, version: 0, name: 0 });
    expect(strip(copy.definition as never)).toEqual(strip(src.definition as never));
    expect(copy.methodUid).toMatch(UUID_PATTERN);
    expect(src.methodUid).toBeUndefined();
    expect(copy.derivedFromKey).toBe('builtin.simple');
    expect(copy.derivedFromVersion).toBe('1.0.0');
    const other = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.0.0' }, key: 'user.autre' });
    expect(other.methodUid).toMatch(UUID_PATTERN);
    expect(other.methodUid).not.toBe(copy.methodUid);
  });

  it('méthode vide : uid ; nouvelle version : uid de la clé ; fournie et importée : sans uid', async () => {
    const empty = await app.call('methods.createDraft', { name: 'Vide' });
    expect(empty.methodUid).toMatch(UUID_PATTERN);
    await app.call('methods.publish', { key: empty.key, version: empty.version });
    const next = await app.call('methods.createDraft', { from: { key: empty.key, version: '1.0.0' } });
    expect(next.methodUid).toBe(empty.methodUid);
    const imported = await app.call('methods.importDefinition', { definition: emptyDefinition('import.x', '1.0.0', 'Importée') });
    expect(imported.record.methodUid).toBeUndefined();
    expect((await app.call('methods.get', { key: 'builtin.board', version: '1.0.0' })).methodUid).toBeUndefined();
  });

  it('un methodUid fourni par un appel local est refusé', async () => {
    await expect(app.call('methods.createDraft', { name: 'Forgé', methodUid: '0192f3b0-0000-7000-8000-000000000001' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('clé gardée par un brouillon archivé : uniqueKey la saute, la clé explicite est refusée sans clé technique', async () => {
    const d = await app.call('methods.createDraft', { name: 'Méthode X' });
    expect(d.key).toBe('user.methode_x');
    await app.call('methods.archiveDraft', { key: d.key, version: d.version, checksum: d.checksum });
    const second = await app.call('methods.createDraft', { name: 'Méthode X' });
    expect(second.key).toBe('user.methode_x_2');
    const err = await app.call('methods.createDraft', { name: 'Méthode X', key: 'user.methode_x' }).catch((e) => e as Error & { code: string });
    expect((err as { code: string }).code).toBe('CONFLICT');
    expect((err as Error).message).toBe('Ce nom court est déjà pris par un brouillon archivé : restaurez-le depuis « Brouillons archivés », ou choisissez un autre nom court.');
    expect((err as Error).message).not.toContain('user.methode_x');
  });
});

describe('(10) Journal : nouvelles actions, anciennes lignes inchangées', () => {
  it('archived, restored, draft_archived ; restauration d’un brouillon', async () => {
    const v = await published('Chantiers');
    await app.call('methods.deprecate', { key: v.key, version: '1.0.0', reason: 'Fini' });
    await app.call('methods.reinstate', { key: v.key, version: '1.0.0' });
    const d = await app.call('methods.createDraft', { from: { key: v.key, version: '1.0.0' } });
    const a = await app.call('methods.archiveDraft', { key: v.key, version: d.version, checksum: d.checksum, reason: 'Essai' });
    await app.call('methods.restoreDraft', { id: a.id, version: a.restoreAs });
    const names = actions().map((x) => x.action);
    expect(names).toEqual(expect.arrayContaining(['archived', 'restored', 'draft_archived']));
    expect(names).not.toContain('deprecated');
    expect(names).not.toContain('reinstated');
    const archived = actions().find((x) => x.action === 'archived')!;
    expect(JSON.parse(archived.data!)).toMatchObject({ reason: 'Fini', projectCount: 0, summary: 'Version 1.0.0 de « Chantiers » archivée — motif : « Fini »' });
    const draftArchived = actions().find((x) => x.action === 'draft_archived')!;
    expect(JSON.parse(draftArchived.data!)).toMatchObject({ archiveId: a.id, reason: 'Essai', summary: 'Brouillon 1.1.0 de « Chantiers » archivé' });
    const restoredDraft = actions().filter((x) => x.action === 'restored').pop()!;
    expect(JSON.parse(restoredDraft.data!)).toMatchObject({ archiveId: a.id, summary: 'Brouillon 1.1.0 de « Chantiers » restauré en version 1.1.0' });
  });

  it('les anciennes lignes gardent libellés et données', async () => {
    const { ACTION_LABELS } = await import('../../src/core/journal/action-labels');
    expect(ACTION_LABELS.deprecated).toBe('Dépréciation');
    expect(ACTION_LABELS.reinstated).toBe('Remise en service');
    expect(ACTION_LABELS.draft_deleted).toBe('Brouillon supprimé');
    expect(ACTION_LABELS.draft_archived).toBe('Brouillon archivé');
    expect(ACTION_LABELS.archived).toBe('Archivage');
    expect(ACTION_LABELS.restored).toBe('Restauration');
    db().run(`INSERT INTO events (id, at, entity_kind, entity_id, action, data) VALUES ('old1', '2026-10-01', 'method', 'user.o@1.0.0', 'deprecated', '{"reason":"Ancien"}')`);
    expect(db().get<{ data: string }>(`SELECT data FROM events WHERE id = 'old1'`)!.data).toBe('{"reason":"Ancien"}');
  });

  it('deleteDraft archive (rien n’est supprimé) et écrit draft_archived', async () => {
    const d = await app.call('methods.createDraft', { name: 'Ancien appel' });
    await app.call('methods.deleteDraft', { key: d.key, version: d.version });
    expect(rows(d.key)).toEqual([]);
    expect(archives()).toHaveLength(1);
    expect(actions().map((x) => x.action)).toContain('draft_archived');
    expect(actions().map((x) => x.action)).not.toContain('draft_deleted');
    expect(archives()[0]!.checksum).toBe(d.checksum);
  });

  it('archiveDraft avec une empreinte périmée → CONFLICT, rien d’écrit', async () => {
    const d = await app.call('methods.createDraft', { name: 'Périmé' });
    const def = structuredClone(d.definition);
    def.description = 'modifié ailleurs';
    await app.call('methods.updateDraft', { key: d.key, version: d.version, definition: def });
    await expect(app.call('methods.archiveDraft', { key: d.key, version: d.version, checksum: d.checksum })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(archives()).toEqual([]);
    expect(rows(d.key)).toHaveLength(1);
    await expect(app.call('methods.archiveDraft', { key: d.key, version: d.version, checksum: 'pas-une-empreinte' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('une version publiée ne s’archive pas comme un brouillon', async () => {
    const v = await published();
    const cs = (await app.call('methods.get', { key: v.key, version: '1.0.0' })).checksum;
    await expect(app.call('methods.archiveDraft', { key: v.key, version: '1.0.0', checksum: cs })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    expect(sha.test(cs)).toBe(true);
  });
});

describe('droits et pack d’administration', () => {
  it('methods.archivedDrafts : refusé à un compte sans attribution (jamais anyAccount)', async () => {
    const d = await app.call('methods.createDraft', { name: 'Secret' });
    await app.call('methods.archiveDraft', { key: d.key, version: d.version, checksum: d.checksum });
    const status = await app.call('access.enableTeam', { confirm: true });
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    await app.call('access.selectAccount', { accountId: lou.id });
    await expect(app.call('methods.archivedDrafts', {})).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await app.call('access.selectAccount', { accountId: status.currentAccount!.id });
    expect(await app.call('methods.archivedDrafts', {})).toHaveLength(1);
  });

  it('buildAdminPack n’envoie ni note, ni auteur, ni uid, ni « À quels projets »', async () => {
    const v = await published('Pack', { releaseNote: 'NOTE-SECRETE' });
    const got = await app.call('methods.get', { key: v.key, version: '1.0.0' });
    const pack = JSON.stringify(buildAdminPack({ versions: [got], question: 'Quelles méthodes ?', token: 'abcdef0123456789' } as never));
    expect(pack).toContain(v.key);
    expect(pack).not.toContain('NOTE-SECRETE');
    expect(pack).not.toContain(got.methodUid ?? 'jamais');
    expect(pack).not.toMatch(/createdBy|publishedBy|releaseNote|appliesTo|methodUid/);
  });

  it('methods.restoreDraft rend un brouillon sans projet (projectCount 0)', async () => {
    const d = await app.call('methods.createDraft', { name: 'Compte' });
    const a = await app.call('methods.archiveDraft', { key: d.key, version: d.version, checksum: d.checksum });
    expect((await app.call('methods.restoreDraft', { id: a.id, version: a.restoreAs })).projectCount).toBe(0);
  });

  it('export anonymisé : l’auteur d’une version et de son archive est pseudonymisé', async () => {
    const status = await app.call('access.enableTeam', { confirm: true });
    const bernard = await app.call('access.createAccount', { name: 'Bernard' });
    const admin = (await app.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
    await app.call('access.assign', { accountId: bernard.id, roleId: admin.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: bernard.id });
    const v = await published('Par Bernard');
    const d = await app.call('methods.createDraft', { name: 'Brouillon de Bernard' });
    await app.call('methods.archiveDraft', { key: d.key, version: d.version, checksum: d.checksum });
    await app.call('access.selectAccount', { accountId: status.currentAccount!.id });
    mkdirSync(join(env.root, 'sorties'), { recursive: true });
    const dest = join(env.root, 'sorties', 'export.json');
    await app.call('backup.exportData', { destination: dest, plain: true, privacy: { anonymizeOthers: true } });
    const text = readFileSync(dest, 'utf8');
    expect(text).not.toContain('Bernard');
    expect(text).toContain(v.key);
    // La table des brouillons archivés part ligne à ligne (rien n'est perdu à l'export), colonnes d'auteur pseudonymisées par leur nom.
    expect(text).toContain('method_draft_archive');
    expect(text).toContain('Personne ');
  });
});
