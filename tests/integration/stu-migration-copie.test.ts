/**
 * stu-T4 — Changement de méthode vers une copie (REV-ST-1, UC-14 ; contrat stu-C2). Un projet « Travaux » (Méthode simple)
 * passe à « Méthode Structure », copie modifiée de sa méthode : états à faire correspondre, valeurs perdues confirmées, plan et
 * historique qui nomment les deux méthodes ; annulation qui rend clé, version et phase ; refus vers une méthode sans
 * filiation, vers un ancêtre, et d'annuler après modification ; copies successives permises ; filiation portée par toutes
 * les versions d'une clé ; partage en équipe (migration et filiation reçues par l'autre poste).
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});

async function workspace(): Promise<BackendApp> {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  return app;
}

/**
 * Copie publiée de `from` sous `key`, modifiée : l'état « Bloquée » des actions disparaît (correspondance requise) et un champ
 * « Commentaire de suivi » s'ajoute.
 */
async function publishedCopy(app: BackendApp, from: { key: string; version: string }, key: string, name: string, modify = true) {
  const draft = await app.call('methods.createDraft', { from, key, name });
  if (!modify) return app.call('methods.publish', { key, version: draft.version });
  const def = structuredClone(draft.definition) as MethodDefinition;
  const wf = def.workflows.find((w) => w.key === 'action');
  if (wf) {
    wf.states = wf.states.filter((st) => st.key !== 'bloquee');
    wf.transitions = wf.transitions?.filter((t) => t.to !== 'bloquee' && !t.from.includes('bloquee'));
  }
  const action = def.objectTypes.find((t) => t.key === 'action');
  if (action && !action.fields.some((f) => f.key === 'commentaire_suivi')) action.fields.push({ key: 'commentaire_suivi', label: 'Commentaire de suivi', type: 'text' });
  await app.call('methods.updateDraft', { key, version: draft.version, definition: def });
  return app.call('methods.publish', { key, version: draft.version });
}

describe('stu-T4 : changement de méthode vers une copie', () => {
  it('Travaux (Méthode simple) → Méthode Structure : correspondance, historique, puis annulation qui rend clé et version', async () => {
    const app = await workspace();
    const project = await app.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
    const blocked = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Commander' });
    const it0 = await app.call('items.get', { id: blocked.id });
    await app.call('items.transition', { id: it0.id, rev: it0.rev, to: 'bloquee', comment: 'Attente devis' });
    const structure = await publishedCopy(app, { key: 'builtin.simple', version: '1.3.0' }, 'user.structure', 'Méthode Structure');
    expect(structure.derivedFromKey).toBe('builtin.simple');

    const plan = await app.call('projects.migrationPlan', { id: project.id, toVersion: structure.version, toKey: 'user.structure' });
    expect([plan.methodKey, plan.toKey]).toEqual(['builtin.simple', 'user.structure']);
    expect(plan.stateMappings.map((m) => [m.typeKey, m.fromState])).toEqual([['action', 'bloquee']]);
    const current = (await app.call('projects.get', { id: project.id })).project;
    await expect(app.call('projects.migrate', { id: project.id, rev: current.rev, toVersion: structure.version, toKey: 'user.structure' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const migrated = await app.call('projects.migrate', {
      id: project.id,
      rev: current.rev,
      toVersion: structure.version,
      toKey: 'user.structure',
      stateMappings: { action: { bloquee: 'en_cours' } },
    });
    expect([migrated.project.methodKey, migrated.project.methodVersion]).toEqual(['user.structure', structure.version]);
    expect(migrated.migration).toMatchObject({ fromKey: 'builtin.simple', toKey: 'user.structure', fromVersion: '1.7.0', toVersion: structure.version, revertible: true });
    expect((await app.call('items.get', { id: blocked.id })).state).toBe('en_cours');
    const event = (await app.call('history.list', { entityId: project.id })).find((e) => e.action === 'migrated');
    expect(event?.changes).toEqual(expect.arrayContaining([{ field: 'methodKey', before: 'builtin.simple', after: 'user.structure' }]));

    const reverted = await app.call('projects.revertMigration', { id: project.id, rev: migrated.project.rev, migrationId: migrated.migration.id });
    expect([reverted.methodKey, reverted.methodVersion]).toEqual(['builtin.simple', '1.7.0']);
    expect((await app.call('items.get', { id: blocked.id })).state).toBe('bloquee');
    const [record] = await app.call('projects.migrations', { id: project.id });
    expect(record).toMatchObject({ fromKey: 'builtin.simple', toKey: 'user.structure' });
    expect(record!.revertedAt).not.toBeNull();
  });

  it('refus : méthode sans filiation, ancêtre ; annulation refusée après modification ; copies successives permises', async () => {
    const app = await workspace();
    const project = await app.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
    await publishedCopy(app, { key: 'builtin.phases', version: '1.0.0' }, 'user.autre', 'Autre', false);
    await expect(app.call('projects.migrationPlan', { id: project.id, toVersion: '1.0.0', toKey: 'user.autre' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('n’est pas une copie') });

    const structure = await publishedCopy(app, { key: 'builtin.simple', version: '1.3.0' }, 'user.structure', 'Méthode Structure');
    const fille = await publishedCopy(app, { key: 'user.structure', version: structure.version }, 'user.structure_quartier', 'Structure de quartier');
    expect(fille.derivedFromKey).toBe('user.structure');
    // Copie d'une copie : permise depuis la méthode d'origine.
    const plan = await app.call('projects.migrationPlan', { id: project.id, toVersion: fille.version, toKey: 'user.structure_quartier' });
    expect(plan.toKey).toBe('user.structure_quartier');

    // Vers la copie, puis retour vers l'ancêtre refusé.
    const p0 = (await app.call('projects.get', { id: project.id })).project;
    const moved = await app.call('projects.migrate', { id: project.id, rev: p0.rev, toVersion: structure.version, toKey: 'user.structure' });
    await expect(app.call('projects.migrationPlan', { id: project.id, toVersion: '1.3.0', toKey: 'builtin.simple' })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Annulation refusée après une modification.
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Après la migration' });
    const p1 = (await app.call('projects.get', { id: project.id })).project;
    await expect(app.call('projects.revertMigration', { id: project.id, rev: p1.rev, migrationId: moved.migration.id })).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('valeurs perdues à confirmer ; version importée sous la clé d’une copie refusée comme cible (O-STU-7)', async () => {
    const app = await workspace();
    const project = await app.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Commander', fields: { description: 'Trois devis' } as never });
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'user.structure', name: 'Méthode Structure' });
    const def = structuredClone(draft.definition) as MethodDefinition;
    const action = def.objectTypes.find((t) => t.key === 'action')!;
    action.fields = action.fields.filter((f) => f.key !== 'description');
    if (action.roles?.description === 'description') delete action.roles.description;
    await app.call('methods.updateDraft', { key: 'user.structure', version: draft.version, definition: def });
    const structure = await app.call('methods.publish', { key: 'user.structure', version: draft.version });
    const plan = await app.call('projects.migrationPlan', { id: project.id, toVersion: structure.version, toKey: 'user.structure' });
    expect(plan.dataLoss.map((d) => d.value)).toEqual(['Trois devis']);
    const p0 = (await app.call('projects.get', { id: project.id })).project;
    await expect(app.call('projects.migrate', { id: project.id, rev: p0.rev, toVersion: structure.version, toKey: 'user.structure' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('confirmez') });
    await app.call('projects.migrate', { id: project.id, rev: p0.rev, toVersion: structure.version, toKey: 'user.structure', acceptDataLoss: true });

    // Version importée sous la même clé, sans filiation : jamais une cible.
    const other = await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
    const foreign = (await app.call('methods.get', { key: 'builtin.phases', version: '1.0.0' })).definition;
    const imported = await app.call('methods.importDefinition', { definition: { ...foreign, key: 'user.structure', version: '2.0.0', name: 'Venue d’ailleurs' } });
    expect(imported.record.derivedFromKey).toBeUndefined();
    await expect(app.call('projects.migrationPlan', { id: other.id, toVersion: '2.0.0', toKey: 'user.structure' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('projects.migrationPlan', { id: other.id, toVersion: structure.version, toKey: 'user.structure' })).toKey).toBe('user.structure');
  });

  it('phases : passage à une copie qui ajoute une phase en tête, annulation qui rend l’état des phases, nouveau passage cohérent', async () => {
    const app = await workspace();
    const project = await app.call('projects.create', { name: 'Chantier', methodKey: 'builtin.phases' });
    const phasesOf = async () => (await app.call('phases.overview', { projectId: project.id })).phases.map((ph) => [ph.key, ph.status]);
    const before = await phasesOf();
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.0.0' }, key: 'user.phases', name: 'Étapes maison' });
    const def = structuredClone(draft.definition) as MethodDefinition;
    def.phases = [{ key: 'preambule', label: 'Préambule' }, ...def.phases];
    await app.call('methods.updateDraft', { key: 'user.phases', version: draft.version, definition: def });
    const copy = await app.call('methods.publish', { key: 'user.phases', version: draft.version });
    const p0 = (await app.call('projects.get', { id: project.id })).project;
    // SM-26 : l'étape ajoutée avant l'étape en cours se tranche avant le changement (« À compléter » : elle reste à venir, rien n'est rouvert).
    const moved = await app.call('projects.migrate', { id: project.id, rev: p0.rev, toVersion: copy.version, toKey: 'user.phases', resolutions: { 'phase:preambule': 'complete' } });
    expect(moved.project.currentPhase).toBe('cadrage');
    expect((await phasesOf())[0]).toEqual(['preambule', 'pending']);
    const back = await app.call('projects.revertMigration', { id: project.id, rev: moved.project.rev, migrationId: moved.migration.id });
    expect(back.currentPhase).toBe('cadrage');
    expect(await phasesOf()).toEqual(before);
    const again = await app.call('projects.migrate', { id: project.id, rev: back.rev, toVersion: copy.version, toKey: 'user.phases', resolutions: { 'phase:preambule': 'complete' } });
    expect(again.project.currentPhase).toBe('cadrage');
    expect((await app.call('phases.overview', { projectId: project.id })).current).toBe('cadrage');
  });

  it('phases : méthode sans phases → copie qui en ajoute, annulation, nouveau passage : phase courante cohérente', async () => {
    const app = await workspace();
    const project = await app.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'user.etapes', name: 'Simple à étapes' });
    const def = structuredClone(draft.definition) as MethodDefinition;
    def.phases = [{ key: 'cadrage', label: 'Cadrage' }, { key: 'realisation', label: 'Réalisation' }];
    await app.call('methods.updateDraft', { key: 'user.etapes', version: draft.version, definition: def });
    const copy = await app.call('methods.publish', { key: 'user.etapes', version: draft.version });
    const p0 = (await app.call('projects.get', { id: project.id })).project;
    const moved = await app.call('projects.migrate', { id: project.id, rev: p0.rev, toVersion: copy.version, toKey: 'user.etapes' });
    expect((await app.call('projects.get', { id: project.id })).project.currentPhase).toBe('cadrage');
    const back = await app.call('projects.revertMigration', { id: project.id, rev: (await app.call('projects.get', { id: project.id })).project.rev, migrationId: moved.migration.id });
    expect(back.currentPhase).toBeNull();
    await app.call('projects.migrate', { id: project.id, rev: back.rev, toVersion: copy.version, toKey: 'user.etapes' });
    expect((await app.call('projects.get', { id: project.id })).project.currentPhase).toBe('cadrage');
    expect((await app.call('phases.overview', { projectId: project.id })).current).toBe('cadrage');
  });

  it('filiation portée par toutes les versions de la clé ; une copie de méthode fournie a pour parent la méthode fournie', async () => {
    const app = await workspace();
    const structure = await publishedCopy(app, { key: 'builtin.simple', version: '1.3.0' }, 'user.structure', 'Méthode Structure');
    const next = await app.call('methods.createDraft', { from: { key: 'user.structure', version: structure.version } });
    expect(next.key).toBe('user.structure');
    expect(next.derivedFromKey).toBe('builtin.simple');
    const blank = await app.call('methods.createDraft', { key: 'user.vierge', name: 'Vierge' });
    expect(blank.derivedFromKey).toBeUndefined();
    const listed = (await app.call('methods.list', { includeDrafts: true })).filter((m) => m.key === 'user.structure');
    expect(listed.every((m) => m.derivedFromKey === 'builtin.simple')).toBe(true);
  });
});

describe('stu-T4 : voir tout le projet pour migrer (PIL-V2, STU-19)', () => {
  it('changer de méthode ou l’annuler exige de voir tous les éléments : refus sans effet pour un lecteur partiel, accepté pour un lecteur de tout', async () => {
    const app = await workspace();
    const project = await app.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Commander' });
    await app.call('items.create', { projectId: project.id, typeKey: 'decision', title: 'Choisir le prestataire' });
    const structure = await publishedCopy(app, { key: 'builtin.simple', version: '1.3.0' }, 'user.structure', 'Méthode Structure', false);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const scope = { kind: 'project' as const, projectId: project.id };
    const cap = (method: string) => ({ kind: 'capability' as const, method });
    const rights = ['projects.migrate', 'projects.revertMigration', 'projects.get', 'items.get', 'items.list'];

    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const partial = await app.call('access.createRole', {
      name: 'Migration, actions seulement',
      permissions: rights.map((m) => ({ grant: cap(m), scope: m.startsWith('items.') ? ({ kind: 'type' as const, typeKey: 'action', projectId: project.id }) : scope })),
    });
    await app.call('access.assign', { accountId: lou.id, roleId: partial.id, scope: { kind: 'workspace' } });
    const zoe = await app.call('access.createAccount', { name: 'Zoé' });
    const full = await app.call('access.createRole', { name: 'Migration complète', permissions: rights.map((m) => ({ grant: cap(m), scope })) });
    await app.call('access.assign', { accountId: zoe.id, roleId: full.id, scope: { kind: 'workspace' } });

    // Lou ne lit pas la décision : le passage à la copie est refusé, nomme la règle, rien n'est écrit.
    await app.call('access.selectAccount', { accountId: lou.id });
    const p0 = (await app.call('projects.get', { id: project.id })).project;
    await expect(app.call('projects.migrate', { id: project.id, rev: p0.rev, toVersion: structure.version, toKey: 'user.structure' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: expect.stringContaining('demande de voir tous les éléments du projet'),
      details: expect.objectContaining({ capability: 'projects.migrate' }),
    });
    expect((await app.call('projects.get', { id: project.id })).project.methodKey).toBe('builtin.simple');

    // Zoé lit tout : passage et annulation acceptés. (Un refus tracé est un événement du projet : il rend l'annulation automatique
    // impossible ; l'essai du refus d'annulation se fait donc sur un second passage, en dernier.)
    await app.call('access.selectAccount', { accountId: zoe.id });
    const p1 = (await app.call('projects.get', { id: project.id })).project;
    const first = await app.call('projects.migrate', { id: project.id, rev: p1.rev, toVersion: structure.version, toKey: 'user.structure' });
    expect((await app.call('projects.revertMigration', { id: project.id, rev: first.project.rev, migrationId: first.migration.id })).methodKey).toBe('builtin.simple');
    const p2 = (await app.call('projects.get', { id: project.id })).project;
    const second = await app.call('projects.migrate', { id: project.id, rev: p2.rev, toVersion: structure.version, toKey: 'user.structure' });

    // Lou ne peut pas annuler ce second passage : refus nommant la règle, méthode inchangée.
    await app.call('access.selectAccount', { accountId: lou.id });
    await expect(app.call('projects.revertMigration', { id: project.id, rev: second.project.rev, migrationId: second.migration.id })).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: expect.stringContaining('demande de voir tous les éléments du projet'),
      details: expect.objectContaining({ capability: 'projects.revertMigration' }),
    });
    expect((await app.call('projects.get', { id: project.id })).project.methodKey).toBe('user.structure');
    expect(owner.id).toBeTruthy();
  });
});

describe('stu-T4 : en équipe', () => {
  const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

  it('copie, migration et filiation reçues par l’autre poste ; projet utilisable sur B', async () => {
    env = testEnv();
    const app = (name: string) => env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name });
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
    const project = await a.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const rw = await a.call('access.createRole', {
      name: 'Lecture et écriture',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
      ],
    });
    await a.call('access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
    const archive = join(env.root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    await openPointWorkspace(p, join(env.root, 'point'), archive);
    authority = new PointAuthority(p, join(env.root, 'point'));
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    const b = app('B');
    await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token, directory: join(env.root, 'espaces', 'B') });
    await b.call('access.selectAccount', { accountId: lou.id });

    const structure = await publishedCopy(a, { key: 'builtin.simple', version: '1.3.0' }, 'user.structure', 'Méthode Structure');
    const p0 = (await a.call('projects.get', { id: project.id })).project;
    await a.call('projects.migrate', { id: project.id, rev: p0.rev, toVersion: structure.version, toKey: 'user.structure' });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    expect((await b.call('methods.get', { key: 'user.structure', version: structure.version })).derivedFromKey).toBe('builtin.simple');
    expect((await b.call('projects.get', { id: project.id })).project.methodKey).toBe('user.structure');
    expect((await b.call('projects.migrations', { id: project.id }))[0]).toMatchObject({ fromKey: 'builtin.simple', toKey: 'user.structure' });
    // Annulation sur A, reçue par B : méthode d'origine rétablie partout.
    const pa = (await a.call('projects.get', { id: project.id })).project;
    const [mig] = await a.call('projects.migrations', { id: project.id });
    await a.call('projects.revertMigration', { id: project.id, rev: pa.rev, migrationId: mig!.id });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    expect((await b.call('projects.get', { id: project.id })).project.methodKey).toBe('builtin.simple');
    // Nouveau passage, puis B écrit avec un champ de la copie.
    const pa2 = (await a.call('projects.get', { id: project.id })).project;
    await a.call('projects.migrate', { id: project.id, rev: pa2.rev, toVersion: structure.version, toKey: 'user.structure' });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    await b.call('sync.syncNow');
    await b.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Sur B', fields: { commentaire_suivi: 'ok' } as never });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    await a.call('sync.syncNow');
    // Empreintes des tables répliquées du module `core` : identiques sur les trois bases.
    // Lignes répliquées du module `core` concernées, identiques sur les trois bases hors horodatages : l'heure d'une écriture
    // rejouée peut différer d'une milliseconde (écart antérieur à stu-T4, signalé à SD ; `replicatedFingerprints` le voit).
    const rows = (x: BackendApp) => {
      const db = x.requireSession().db;
      // `event_seq` : numéro local du journal de chaque base (antérieur à stu-T4) ; `at` : heure, comme ci-dessus.
      const strip = (r: Record<string, unknown>) => Object.fromEntries(Object.entries(r).filter(([k]) => !k.endsWith('_at') && k !== 'at' && k !== 'event_seq'));
      return {
        methods: db.all<Record<string, unknown>>(`SELECT * FROM method_versions WHERE method_key = 'user.structure'`).map(strip),
        migrations: db.all<Record<string, unknown>>('SELECT * FROM project_migrations WHERE project_id = ? ORDER BY id', project.id).map(strip),
        project: strip(db.get<Record<string, unknown>>('SELECT * FROM projects WHERE id = ?', project.id)!),
        phases: db.all('SELECT * FROM project_phases WHERE project_id = ? ORDER BY position', project.id),
      };
    };
    expect(rows(a).migrations).toHaveLength(2);
    expect(rows(b)).toEqual(rows(a));
    expect(rows(p)).toEqual(rows(a));
  });
});
