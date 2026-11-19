/**
 * Module Communications via l'API réelle (SQLite temporaire) : cycle de vie (créer, copier un standard, modifier,
 * archiver, restaurer), isolement par projet, conflit de révision, historique, persistance après réouverture et droits
 * Lecture / Modification du projet en mode équipe. La copie native n'existe que dans l'application de bureau.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { STANDARD_COMMUNICATIONS } from '../../src/core/communications';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let alpha: string;
let beta: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp({ settingsDir: join(env.root, 'settings'), defaultWorkspacesDir: join(env.root, 'ws'), defaultUserName: 'Responsable', secrets: new MemorySecretStore() });
  wsDir = join(env.root, 'ws', 'espace');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  beta = (await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const verdict = (p: Promise<unknown>) =>
  p.then(
    () => 'permis',
    (e: { code?: string }) => (e.code === 'FORBIDDEN' ? 'refusé' : `autre : ${e.code ?? ''}`),
  );

describe('cycle de vie', () => {
  it('crée, copie un standard, modifie, archive et restaure ; l’historique du projet en garde la trace', async () => {
    const mine = await app.call('communications.create', { projectId: alpha, title: 'Ma relance', subject: 'Relance {{projet}}', body: 'Bonjour {{responsable}}' });
    expect(mine).toMatchObject({ projectId: alpha, title: 'Ma relance', standardKey: null, archived: false, rev: 1 });

    const copy = await app.call('communications.copyStandard', { projectId: alpha, standardKey: 'avancement' });
    const standard = STANDARD_COMMUNICATIONS.find((s) => s.key === 'avancement')!;
    expect(copy).toMatchObject({ title: standard.title, subject: standard.subject, body: standard.body, standardKey: 'avancement' });

    const edited = await app.call('communications.update', { projectId: alpha, id: copy.id, title: 'Point hebdo', subject: copy.subject, body: copy.body + '\nPS', rev: copy.rev });
    expect(edited).toMatchObject({ title: 'Point hebdo', rev: 2, standardKey: 'avancement' });
    // Le standard de la bibliothèque n'est jamais modifié par la copie.
    expect(STANDARD_COMMUNICATIONS.find((s) => s.key === 'avancement')!.title).toBe('Point d’avancement');

    // Enregistrer sans rien changer ne crée ni révision ni événement.
    const same = await app.call('communications.update', { projectId: alpha, id: copy.id, title: edited.title, subject: edited.subject, body: edited.body, rev: edited.rev });
    expect(same.rev).toBe(2);

    const archived = await app.call('communications.archive', { projectId: alpha, id: mine.id, archived: true });
    expect(archived.archived).toBe(true);
    expect((await app.call('communications.list', { projectId: alpha })).map((c) => c.id)).toEqual([copy.id]);
    expect((await app.call('communications.list', { projectId: alpha, includeArchived: true })).map((c) => c.id).sort()).toEqual([copy.id, mine.id].sort());
    expect((await app.call('communications.archive', { projectId: alpha, id: mine.id, archived: false })).archived).toBe(false);

    const events = (await app.call('history.list', { projectId: alpha })) as unknown as { items?: { action: string }[] } | { action: string }[];
    const actions = (Array.isArray(events) ? events : (events.items ?? [])).map((e) => e.action).filter((a) => a.startsWith('communications.'));
    expect(actions).toEqual(expect.arrayContaining(['communications.created', 'communications.updated', 'communications.archived', 'communications.restored']));
  });

  it('refuse un standard inconnu, un titre vide, une communication d’un autre projet et une révision périmée', async () => {
    await expect(app.call('communications.copyStandard', { projectId: alpha, standardKey: 'inconnu' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(app.call('communications.create', { projectId: alpha, title: '  ', subject: '', body: '' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const c = await app.call('communications.create', { projectId: alpha, title: 'A', subject: 's', body: 'b' });
    await expect(app.call('communications.update', { projectId: beta, id: c.id, title: 'X', subject: 's', body: 'b' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(app.call('communications.archive', { projectId: beta, id: c.id, archived: true })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await app.call('communications.update', { projectId: alpha, id: c.id, title: 'A2', subject: 's', body: 'b', rev: 1 });
    await expect(app.call('communications.update', { projectId: alpha, id: c.id, title: 'A3', subject: 's', body: 'b', rev: 1 })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await app.call('communications.list', { projectId: beta })).toEqual([]);
  });

  it('persiste après fermeture et réouverture de l’espace', async () => {
    const c = await app.call('communications.create', { projectId: alpha, title: 'Durable', subject: 's', body: 'b' });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect((await app.call('communications.list', { projectId: alpha })).map((x) => [x.id, x.title])).toEqual([[c.id, 'Durable']]);
  });

  it('la copie dans le presse-papiers exige l’application de bureau (le processus principal fournit le gestionnaire)', async () => {
    await expect(app.call('communications.copy', { projectId: alpha, text: 'x' })).rejects.toMatchObject({ code: 'UNSUPPORTED' });
  });
});

describe('droits (mode équipe) : lecture et modification du projet', () => {
  it('lire ≠ modifier ; chaque projet son droit ; la copie suit la lecture', async () => {
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const seeded = await app.call('communications.create', { projectId: alpha, title: 'Existante', subject: 's', body: 'b' });
    const account = async (name: string, nature: 'read' | 'write') => {
      await app.call('access.selectAccount', { accountId: owner.id });
      const acc = await app.call('access.createAccount', { name });
      const permissions: AccessPermission[] = [{ grant: { kind: 'nature', nature }, scope: { kind: 'workspace' } }];
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId: alpha } });
      return acc;
    };
    const reader = await account('Lecteur', 'read');
    const writer = await account('Rédacteur', 'write');

    await app.call('access.selectAccount', { accountId: reader.id });
    expect(await verdict(app.call('communications.list', { projectId: alpha }))).toBe('permis');
    expect(await verdict(app.call('communications.list', { projectId: beta }))).toBe('refusé');
    expect(await verdict(app.call('communications.create', { projectId: alpha, title: 'T', subject: '', body: '' }))).toBe('refusé');
    expect(await verdict(app.call('communications.copyStandard', { projectId: alpha, standardKey: 'relance' }))).toBe('refusé');
    expect(await verdict(app.call('communications.update', { projectId: alpha, id: seeded.id, title: 'T', subject: '', body: '' }))).toBe('refusé');
    expect(await verdict(app.call('communications.archive', { projectId: alpha, id: seeded.id, archived: true }))).toBe('refusé');
    // Le lecteur peut copier le texte qu'il peut lire : passé le contrôle d'accès, seule l'absence du bureau répond.
    expect(await verdict(app.call('communications.copy', { projectId: alpha, text: 'x' }))).toBe('autre : UNSUPPORTED');
    expect(await verdict(app.call('communications.copy', { projectId: beta, text: 'x' }))).toBe('refusé');

    await app.call('access.selectAccount', { accountId: writer.id });
    expect(await verdict(app.call('communications.create', { projectId: alpha, title: 'T', subject: '', body: '' }))).toBe('permis');
    expect(await verdict(app.call('communications.copyStandard', { projectId: alpha, standardKey: 'relance' }))).toBe('permis');
    expect(await verdict(app.call('communications.update', { projectId: alpha, id: seeded.id, title: 'T', subject: '', body: '' }))).toBe('permis');
    expect(await verdict(app.call('communications.create', { projectId: beta, title: 'T', subject: '', body: '' }))).toBe('refusé');
    expect(await verdict(app.call('communications.archive', { projectId: alpha, id: seeded.id, archived: true }))).toBe('permis');
  });
});

describe('COM-1b : les dix-sept standards (seize de COM-1, un de BAO-7)', () => {
  it('chacun se copie dans le projet à l’identique, sans jamais modifier la bibliothèque', async () => {
    const before = JSON.stringify(STANDARD_COMMUNICATIONS);
    expect(STANDARD_COMMUNICATIONS).toHaveLength(17);
    for (const s of STANDARD_COMMUNICATIONS) {
      const copy = await app.call('communications.copyStandard', { projectId: alpha, standardKey: s.key });
      expect(copy).toMatchObject({ title: s.title, subject: s.subject, body: s.body, standardKey: s.key, projectId: alpha });
      await app.call('communications.update', { projectId: alpha, id: copy.id, title: `${s.title} (modifié)`, subject: s.subject, body: `${s.body}\nPS`, rev: copy.rev });
    }
    expect(JSON.stringify(STANDARD_COMMUNICATIONS)).toBe(before);
    expect(await app.call('communications.list', { projectId: alpha })).toHaveLength(17);
    expect(await app.call('communications.list', { projectId: beta })).toHaveLength(0);
  });
});

