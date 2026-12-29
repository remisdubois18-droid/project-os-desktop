/**
 * D-783 : ajouter une rubrique à un projet en cours. L'aperçu n'écrit rien ; l'ajout prépare la méthode, la publie et y fait passer le
 * projet en une fois ; le retour en arrière est celui d'un changement de version ; un refus ne laisse aucune méthode derrière lui.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { PROJECT_TRASHED_PHRASE } from '../../src/core/domain/project-trash';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function workspace(): Promise<BackendApp> {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  return app;
}
const projectOf = async (app: BackendApp, id: string) => (await app.call('projects.get', { id })).project;
const methodsOf = async (app: BackendApp) => (await app.call('methods.list', { includeDrafts: true })).map((m) => `${m.key}@${m.version}:${m.status}`).sort();

/** Une méthode de l'espace, copiée de la Méthode simple et publiée. */
async function ownMethod(app: BackendApp, key = 'user.maison') {
  const latest = (await app.call('methods.list', {})).find((m) => m.key === 'builtin.simple')!;
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: latest.version }, key, name: 'Méthode Maison' });
  return app.call('methods.publish', { key, version: draft.version });
}

describe('D-783 : ajouter une rubrique à un projet en cours', () => {
  it('Méthode simple : aperçu sans écriture, achats ajoutés à ce projet seul, éléments gardés, premier fournisseur créé', async () => {
    const app = await workspace();
    const project = await app.call('projects.create', { name: 'Réaménagement', methodKey: 'builtin.simple' });
    const other = await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
    const action = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Commander' });

    const overview = await app.call('projects.spaces', { id: project.id });
    expect(overview.scopes).toEqual(['project']);
    expect(overview.spaces.find((s) => s.id === 'budget')).toMatchObject({ present: true });
    expect(overview.spaces.find((s) => s.id === 'procurement')).toMatchObject({ present: false, refusal: null });

    const before = [await methodsOf(app), (await app.call('history.list', { projectId: project.id })).length];
    const preview = await app.call('projects.spacePlan', { id: project.id, spaces: ['procurement'], scope: 'project' });
    expect(preview).toMatchObject({ methodName: 'Méthode simple (Réaménagement)', methodVersion: '1.0.0', spaces: ['Marchés et achats'] });
    expect(preview.types).toEqual(expect.arrayContaining(['Fournisseurs', 'Commandes', 'Factures']));
    expect(preview.plan).toMatchObject({ blocking: [], dataLoss: [], stateMappings: [], leftBehind: [], ruleViolations: [] });
    expect([await methodsOf(app), (await app.call('history.list', { projectId: project.id })).length]).toEqual(before);

    const { project: moved, migration } = await app.call('projects.addSpaces', { id: project.id, rev: project.rev, spaces: ['procurement'], scope: 'project' });
    expect(moved.methodKey).toBe('user.methode_simple_reamenagement');
    expect(migration.revertible).toBe(true);
    expect((await projectOf(app, other.id)).methodKey).toBe('builtin.simple');
    expect(await app.call('items.get', { id: action.id })).toMatchObject({ title: 'Commander', state: action.state, fields: action.fields });
    expect(await app.call('procurement.summary', { projectId: project.id })).toBeTruthy();
    expect((await app.call('items.create', { projectId: project.id, typeKey: 'fournisseur', title: 'Menuiserie du Parc' })).ref).toBe('FO-1');

    // La méthode n'est qu'à ce projet : l'espace suivant est une nouvelle version, sans autre copie.
    expect((await app.call('projects.spaces', { id: project.id })).scopes).toEqual(['method']);
    const next = await app.call('projects.addSpaces', { id: project.id, rev: (await projectOf(app, project.id)).rev, spaces: ['quality', 'analyses'], scope: 'method' });
    expect([next.project.methodKey, next.project.methodVersion]).toEqual(['user.methode_simple_reamenagement', '1.1.0']);
    const version = await app.call('methods.get', { key: next.project.methodKey, version: '1.1.0' });
    expect(version.definition.modules).toHaveProperty('quality');
    expect(version.definition.modules).toHaveProperty('analyses');
    expect((await app.call('items.list', { projectId: project.id })).length).toBe(2);
  });

  it('retour en arrière : le projet reprend sa méthode d’avant', async () => {
    const app = await workspace();
    const project = await app.call('projects.create', { name: 'Essai', methodKey: 'builtin.simple' });
    const { project: moved, migration } = await app.call('projects.addSpaces', { id: project.id, rev: project.rev, spaces: ['changes'], scope: 'project' });
    const back = await app.call('projects.revertMigration', { id: project.id, rev: moved.rev, migrationId: migration.id });
    expect([back.methodKey, back.methodVersion]).toEqual([project.methodKey, project.methodVersion]);
    // Un second ajout ne se heurte pas à la première copie.
    const again = await app.call('projects.addSpaces', { id: project.id, rev: back.rev, spaces: ['changes'], scope: 'project' });
    expect(again.project.methodKey).toBe('user.methode_simple_essai_2');
  });

  it('méthode de l’espace partagée par deux projets : copie proposée d’abord, nouvelle version possible, l’autre projet ne bouge pas', async () => {
    const app = await workspace();
    const maison = await ownMethod(app);
    const a = await app.call('projects.create', { name: 'A', methodKey: maison.key });
    const b = await app.call('projects.create', { name: 'B', methodKey: maison.key });
    expect(await app.call('projects.spaces', { id: a.id })).toMatchObject({ scopes: ['project', 'method'], otherProjects: 1 });
    const viaMethod = await app.call('projects.addSpaces', { id: a.id, rev: a.rev, spaces: ['deliverables'], scope: 'method' });
    expect([viaMethod.project.methodKey, viaMethod.project.methodVersion]).toEqual(['user.maison', '1.1.0']);
    expect((await projectOf(app, b.id)).methodVersion).toBe('1.0.0');
    // B suit une version dépassée : il ne peut plus recevoir l'espace que dans sa propre copie.
    expect((await app.call('projects.spaces', { id: b.id })).scopes).toEqual(['project']);
    const viaCopy = await app.call('projects.addSpaces', { id: b.id, rev: b.rev, spaces: ['deliverables'], scope: 'project' });
    expect(viaCopy.project.methodKey).toBe('user.methode_maison_b');
    expect((await app.call('methods.get', { key: 'user.methode_maison_b', version: '1.0.0' })).derivedFromKey).toBe('user.maison');
  });

  it('un brouillon en cours n’est jamais dépassé par une version publiée au-dessus de lui', async () => {
    const app = await workspace();
    const maison = await ownMethod(app);
    const a = await app.call('projects.create', { name: 'A', methodKey: maison.key });
    await app.call('methods.createDraft', { from: { key: maison.key, version: maison.version } });
    expect((await app.call('projects.spaces', { id: a.id })).scopes).toEqual(['project']);
    await expect(app.call('projects.addSpaces', { id: a.id, rev: a.rev, spaces: ['changes'], scope: 'method' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('refus sans rien laisser : projet clôturé, révision dépassée, espace déjà là, espace inconnu', async () => {
    const app = await workspace();
    const project = await app.call('projects.create', { name: 'Fini', methodKey: 'builtin.simple' });
    const before = await methodsOf(app);
    const add = (rev: number, spaces: string[]) => app.call('projects.addSpaces', { id: project.id, rev, spaces, scope: 'project' });
    await expect(add(project.rev + 5, ['changes'])).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(add(project.rev, ['budget'])).rejects.toMatchObject({ message: 'Le projet a déjà cette rubrique.' });
    await expect(add(project.rev, ['inconnu'])).rejects.toMatchObject({ code: 'VALIDATION' });
    const { rev } = await app.call('projects.close', { id: project.id, rev: project.rev, kind: 'approved', comment: 'Terminé' });
    expect((await app.call('projects.spacePlan', { id: project.id, spaces: ['changes'], scope: 'project' })).plan.blocking.length).toBe(1);
    await expect(add(rev, ['changes'])).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await methodsOf(app)).toEqual(before);
  });

  it('chaque méthode fournie passe la publication avec tous les espaces qu’elle peut recevoir, éléments de départ compris', async () => {
    const app = await workspace();
    for (const key of ['builtin.simple', 'builtin.phases', 'builtin.board']) {
      const project = await app.call('projects.create', { name: `Tout ${key}`, methodKey: key });
      const { spaces } = await app.call('projects.spaces', { id: project.id });
      const ids = spaces.filter((s) => !s.present && !s.refusal).map((s) => s.id);
      const { project: moved } = await app.call('projects.addSpaces', { id: project.id, rev: project.rev, spaces: ids, scope: 'project' });
      const def = (await app.call('methods.get', { key: moved.methodKey, version: moved.methodVersion })).definition as MethodDefinition;
      expect(def.formatVersion).toBe(2);
      expect((await app.call('projects.spaces', { id: project.id })).spaces.filter((s) => ids.includes(s.id) && !s.present)).toEqual([]);
    }
  });
});

it('projet à la corbeille : aucune rubrique ne s’ajoute, aucune méthode ne reste (VIT-10)', async () => {
  const app = await workspace();
  const project = await app.call('projects.create', { name: 'Jeté', methodKey: 'builtin.simple' });
  await app.call('projects.delete', { id: project.id, rev: project.rev });
  const { rev } = await projectOf(app, project.id);
  const before = await methodsOf(app);
  await expect(app.call('projects.addSpaces', { id: project.id, rev, spaces: ['procurement'], scope: 'project' })).rejects.toMatchObject({ code: 'FORBIDDEN', message: PROJECT_TRASHED_PHRASE });
  expect(await methodsOf(app)).toEqual(before);
});
