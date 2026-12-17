/**
 * stu-T4 — Changement de méthode vers une copie (REV-ST-1, UC-14 ; contrat stu-C2). Un projet « Travaux » (Méthode simple)
 * passe à « Méthode Structure », copie modifiée de sa méthode : états à faire correspondre, valeurs perdues confirmées, plan et
 * historique qui nomment les deux méthodes ; annulation qui rend clé, version et phase ; refus vers une méthode sans
 * filiation, vers un ancêtre, et d'annuler après modification ; copies successives permises ; filiation portée par toutes
 * les versions d'une clé. (Le partage en équipe et le droit de voir tout le projet pour migrer ont été retirés avec le
 * mode équipe, D-313.)
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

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
    expect(migrated.migration).toMatchObject({ fromKey: 'builtin.simple', toKey: 'user.structure', fromVersion: '1.11.0', toVersion: structure.version, revertible: true });
    expect((await app.call('items.get', { id: blocked.id })).state).toBe('en_cours');
    const event = (await app.call('history.list', { entityId: project.id })).find((e) => e.action === 'migrated');
    expect(event?.changes).toEqual(expect.arrayContaining([{ field: 'methodKey', before: 'builtin.simple', after: 'user.structure' }]));

    const reverted = await app.call('projects.revertMigration', { id: project.id, rev: migrated.project.rev, migrationId: migrated.migration.id });
    expect([reverted.methodKey, reverted.methodVersion]).toEqual(['builtin.simple', '1.11.0']);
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
