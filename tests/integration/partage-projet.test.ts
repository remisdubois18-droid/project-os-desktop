/**
 * Partage simple d'un projet sur les API réelles (fiche P1a ; RC-4, RC-16, RC-17) : un compte sans rôle crée et ouvre son
 * projet ; le propriétaire non administrateur partage seul ; Modification ne gère pas la liste ; l'administrateur
 * transfère ; jamais zéro propriétaire ; rôles système non modifiables.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { SHARING_ROLE_IDS } from '../../src/core/access';
import { PosError } from '../../src/core/contracts/errors';
import { encodeWindows1252 } from '../../src/core/imports';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function setup(opts: { projectsBeforeTeam?: boolean } = {}) {
  env = testEnv();
  const app = env.makeApp({
    settingsDir: env.settingsDir,
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: env.workspacesDir,
    defaultUserName: 'Camille',
    modules: BACKEND_MODULES,
  });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const early = opts.projectsBeforeTeam ? await app.call('projects.create', { name: 'Ancien', methodKey: 'builtin.simple' }) : null;
  const admin = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const account = async (name: string) => {
    await app.call('access.selectAccount', { accountId: admin.id });
    return app.call('access.createAccount', { name });
  };
  const as = (accountId: string) => app.call('access.selectAccount', { accountId });
  return { app, admin, early, account, as };
}

async function refused(p: Promise<unknown>, code = 'FORBIDDEN'): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect((e as PosError).code).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

describe('création : tout compte crée son projet et en est propriétaire', () => {
  it('un compte sans aucun rôle liste les méthodes, crée un projet, le voit, l’ouvre et y travaille ; pas les autres', async () => {
    const { app, admin, account, as } = await setup();
    await app.call('projects.create', { name: 'Confidentiel', methodKey: 'builtin.simple' });
    const nina = await account('Nina');
    await as(nina.id);
    expect(await app.call('projects.list')).toEqual([]);
    expect((await app.call('methods.list')).length).toBeGreaterThan(0);
    const mine = await app.call('projects.create', { name: 'Mon projet', methodKey: 'builtin.simple' });
    expect((await app.call('projects.list')).map((p) => p.name)).toEqual(['Mon projet']);
    expect((await app.call('projects.get', { id: mine.id })).project.name).toBe('Mon projet');
    await app.call('items.create', { projectId: mine.id, typeKey: 'action', title: 'Première tâche' });
    expect((await app.call('projects.update', { id: mine.id, rev: mine.rev, description: 'Précisée' })).description).toBe('Précisée');
    // Le projet d'un autre reste fermé.
    const other = (await app.call('access.status')).currentAccount!;
    expect(other.id).toBe(nina.id);
    await as(admin.id);
    const confidential = (await app.call('projects.list')).find((p) => p.name === 'Confidentiel')!;
    await as(nina.id);
    await refused(app.call('projects.get', { id: confidential.id }));
    await refused(app.call('access.accounts'));
    // Propriétaire par le rôle système, journal du projet.
    await as(admin.id);
    const view = await app.call('access.projectShares', { projectId: mine.id });
    expect(view).toMatchObject({ ownerId: nina.id, shares: [{ name: 'Nina', level: 'owner' }] });
    const events = await app.call('history.list', { projectId: mine.id, limit: 50 });
    expect(events.some((e) => e.action === 'access.assigned' && /Partage : Propriétaire/.test(String((e.data as { summary?: string }).summary)))).toBe(true);
  });

  it('projets existants d’un espace passé en équipe : l’administrateur en est le propriétaire', async () => {
    const { app, admin, early } = await setup({ projectsBeforeTeam: true });
    expect(await app.call('access.projectShares', { projectId: early!.id })).toMatchObject({ ownerId: admin.id });
  });
});

describe('partage par le propriétaire non administrateur', () => {
  it('Nina partage seule en Lecture puis Modification ; Modification ne gère pas la liste ni le propriétaire', async () => {
    const { app, account, as } = await setup();
    const nina = await account('Nina');
    const max = await account('Max');
    const lou = await account('Lou');
    await as(nina.id);
    const p = await app.call('projects.create', { name: 'Équipe projet', methodKey: 'builtin.simple' });
    const before = await app.call('access.projectShares', { projectId: p.id });
    expect(before.candidates.map((c) => c.name)).toEqual(expect.arrayContaining(['Camille', 'Lou', 'Max']));
    expect(before.candidates.some((c) => c.name === 'Nina')).toBe(false);

    await app.call('access.shareProject', { projectId: p.id, accountId: max.id, level: 'write' });
    const view = await app.call('access.shareProject', { projectId: p.id, accountId: lou.id, level: 'read' });
    expect(view.shares.map((s) => [s.name, s.level])).toEqual([['Nina', 'owner'], ['Max', 'write'], ['Lou', 'read']]);

    await as(max.id);
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Par Max' });
    await refused(app.call('access.projectShares', { projectId: p.id }));
    await refused(app.call('access.shareProject', { projectId: p.id, accountId: lou.id, level: 'write' }));
    await refused(app.call('access.transferProjectOwner', { projectId: p.id, newOwnerId: max.id, formerAccess: 'read', motif: 'Prise de pouvoir' }));
    await refused(app.call('access.assign', { accountId: max.id, roleId: SHARING_ROLE_IDS.owner, scope: { kind: 'project', projectId: p.id } }));

    await as(lou.id);
    expect((await app.call('projects.get', { id: p.id })).project.name).toBe('Équipe projet');
    await refused(app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Par Lou' }));

    // Changements de niveau et retrait, par la propriétaire.
    await as(nina.id);
    expect((await app.call('access.shareProject', { projectId: p.id, accountId: lou.id, level: 'write' })).shares.find((s) => s.name === 'Lou')?.level).toBe('write');
    expect((await app.call('access.shareProject', { projectId: p.id, accountId: lou.id, level: 'read' })).shares.find((s) => s.name === 'Lou')?.level).toBe('read');
    expect((await app.call('access.shareProject', { projectId: p.id, accountId: lou.id, level: 'none' })).shares.map((s) => s.name)).toEqual(['Nina', 'Max']);
    await as(lou.id);
    expect(await app.call('projects.list')).toEqual([]);
    await as(nina.id);
    await refused(app.call('access.shareProject', { projectId: p.id, accountId: nina.id, level: 'read' }), 'CONFLICT');
  });

  it('la propriétaire d’un projet ne gère pas celui d’un autre ; aucune méthode générique d’administration', async () => {
    const { app, account, as } = await setup();
    const nina = await account('Nina');
    const max = await account('Max');
    await as(max.id);
    const maxProject = await app.call('projects.create', { name: 'Chez Max', methodKey: 'builtin.simple' });
    await as(nina.id);
    await app.call('projects.create', { name: 'Chez Nina', methodKey: 'builtin.simple' });
    await refused(app.call('access.projectShares', { projectId: maxProject.id }));
    await refused(app.call('access.roles'));
    await refused(app.call('access.assignments'));
    await refused(app.call('access.unassign', { id: 'inconnu' }));
  });

  it('mode individuel : le partage demande un espace d’équipe', async () => {
    env = testEnv();
    const app = env.makeApp({ settingsDir: env.settingsDir, appName: 'Project OS', appVersion: '0.0.0-test', platform: process.platform, desktop: false, defaultWorkspacesDir: env.workspacesDir, defaultUserName: 'Solo', modules: BACKEND_MODULES });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'solo'), name: 'Solo' });
    const p = await app.call('projects.create', { name: 'Perso', methodKey: 'builtin.simple' });
    await refused(app.call('access.projectShares', { projectId: p.id }), 'VALIDATION');
    expect(await app.call('access.assignments')).toEqual([]);
  });
});

describe('changement de propriétaire et jamais zéro propriétaire', () => {
  it('l’administrateur transfère ; l’ancienne propriétaire garde Lecture ; motif obligatoire ; historique au journal', async () => {
    const { app, admin, account, as } = await setup();
    const nina = await account('Nina');
    const max = await account('Max');
    await as(nina.id);
    const p = await app.call('projects.create', { name: 'À transférer', methodKey: 'builtin.simple' });
    await app.call('access.shareProject', { projectId: p.id, accountId: max.id, level: 'write' });
    await as(admin.id);
    await refused(app.call('access.transferProjectOwner', { projectId: p.id, newOwnerId: max.id, formerAccess: 'read', motif: '   ' }), 'VALIDATION');
    await refused(app.call('access.transferProjectOwner', { projectId: p.id, newOwnerId: nina.id, formerAccess: 'read', motif: 'Déjà' }), 'CONFLICT');
    const view = await app.call('access.transferProjectOwner', { projectId: p.id, newOwnerId: max.id, formerAccess: 'read', motif: 'Départ de Nina en congé' });
    expect(view.ownerId).toBe(max.id);
    expect(view.shares.map((s) => [s.name, s.level])).toEqual([['Max', 'owner'], ['Nina', 'read']]);
    const events = await app.call('history.list', { projectId: p.id, limit: 50 });
    const changed = events.find((e) => e.action === 'access.owner_changed')!;
    expect((changed.data as { summary: string }).summary).toMatch(/« Nina » → « Max ».*Lecture.*Départ de Nina en congé/);

    // Nina n'est plus propriétaire : elle lit, ne gère plus ; Max gère.
    await as(nina.id);
    expect((await app.call('projects.get', { id: p.id })).project.name).toBe('À transférer');
    await refused(app.call('access.shareProject', { projectId: p.id, accountId: nina.id, level: 'write' }));
    await as(max.id);
    // Le nouveau propriétaire peut à son tour transférer, ici en retirant tout accès à l'ancien.
    const back = await app.call('access.transferProjectOwner', { projectId: p.id, newOwnerId: nina.id, formerAccess: 'none', motif: 'Retour de Nina' });
    expect(back.shares.map((s) => [s.name, s.level])).toEqual([['Nina', 'owner']]);
  });

  it('jamais zéro propriétaire : retrait refusé même à l’administrateur ; Propriétaire non attribuable ; compte désactivé : propriété conservée', async () => {
    const { app, admin, account, as } = await setup();
    const nina = await account('Nina');
    const zoe = await account('Zoé');
    await as(nina.id);
    const p = await app.call('projects.create', { name: 'Garde', methodKey: 'builtin.simple' });
    await as(admin.id);
    const ownerAsg = (await app.call('access.assignments')).find((a) => a.roleId === SHARING_ROLE_IDS.owner && a.accountId === nina.id)!;
    await refused(app.call('access.unassign', { id: ownerAsg.id }), 'VALIDATION');
    await refused(app.call('access.assign', { accountId: zoe.id, roleId: SHARING_ROLE_IDS.owner, scope: { kind: 'project', projectId: p.id } }));
    await refused(app.call('access.assign', { accountId: zoe.id, roleId: SHARING_ROLE_IDS.owner, scope: { kind: 'workspace' } }));
    // Désactiver le compte propriétaire n'enlève pas la propriété : l'administrateur transfère ensuite.
    const current = (await app.call('access.accounts')).find((a) => a.id === nina.id)!;
    await app.call('access.updateAccount', { id: nina.id, rev: current.rev, active: false });
    expect((await app.call('access.projectShares', { projectId: p.id })).ownerId).toBe(nina.id);
    await app.call('access.transferProjectOwner', { projectId: p.id, newOwnerId: zoe.id, formerAccess: 'none', motif: 'Compte de Nina fermé' });
    expect((await app.call('access.projectShares', { projectId: p.id })).ownerId).toBe(zoe.id);
    // Compte désactivé : ni propriétaire ni partage.
    await refused(app.call('access.transferProjectOwner', { projectId: p.id, newOwnerId: nina.id, formerAccess: 'none', motif: 'Non' }), 'VALIDATION');
    await refused(app.call('access.shareProject', { projectId: p.id, accountId: nina.id, level: 'read' }), 'VALIDATION');
    // Attribution générique de Lecture : permise à l'administrateur (case « Lit tout l'espace »), jamais le propriétaire.
    const lire = await app.call('access.assign', { accountId: zoe.id, roleId: SHARING_ROLE_IDS.read, scope: { kind: 'workspace' } });
    expect(lire.roleId).toBe(SHARING_ROLE_IDS.read);
  });

  it('rôles système : non modifiables ni supprimables', async () => {
    const { app } = await setup();
    const roles = await app.call('access.roles');
    expect(roles.filter((r) => r.id.startsWith('systeme-')).map((r) => r.name).sort()).toEqual(['Partage : Lecture', 'Partage : Modification', 'Partage : Propriétaire']);
    const owner = roles.find((r) => r.id === SHARING_ROLE_IDS.owner)!;
    await refused(app.call('access.updateRole', { id: owner.id, rev: owner.rev, permissions: [] }));
    await refused(app.call('access.updateRole', { id: owner.id, rev: owner.rev, name: 'Autre' }));
    await refused(app.call('access.deleteRole', { id: owner.id, rev: owner.rev }));
  });
});

describe('projet créé par un import', () => {
  it('l’import qui crée un projet donne Propriétaire à son auteur ; un compte sans droit d’import reste refusé', async () => {
    const { app, admin, account, as } = await setup();
    const csv = join(env.root, 'reprise.csv');
    writeFileSync(csv, encodeWindows1252(['N°;Intitulé;Statut', 'T-1;Recenser les besoins;À faire', 'T-2;Rédiger le cahier;À faire'].join('\r\n')));
    const target = { newProject: { name: 'Projet repris', methodKey: 'builtin.simple' } };
    const ines = await account('Inès');
    const role = await app.call('access.createRole', {
      name: 'Imports',
      permissions: [{ grant: { kind: 'group', group: 'imports' }, scope: { kind: 'workspace' } }, { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }],
    });
    await app.call('access.assign', { accountId: ines.id, roleId: role.id, scope: { kind: 'workspace' } });
    await as(ines.id);
    const preview = await app.call('imports.preview', { target, sourcePath: csv, typeKey: 'action' });
    const batch = await app.call('imports.execute', { target, sourcePath: csv, typeKey: 'action', fingerprint: preview.fingerprint });
    expect(await app.call('access.status').then((st) => st.currentAccount!.id)).toBe(ines.id);
    await as(admin.id);
    expect(await app.call('access.projectShares', { projectId: batch.projectId })).toMatchObject({ ownerId: ines.id });
    // Inès, propriétaire, y travaille et le partage ; la lecture de l'espace entier ne vient que de son rôle d'import.
    await as(ines.id);
    expect((await app.call('items.list', { projectId: batch.projectId })).length).toBe(2);
    // Un compte sans aucun droit d'import ne peut pas créer de projet par cette voie.
    const nina = await account('Nina');
    await as(nina.id);
    await refused(app.call('imports.preview', { target, sourcePath: csv, typeKey: 'action' }));
  });
});
