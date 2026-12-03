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

const WS = { kind: 'workspace' } as const;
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
    expect(roles.filter((r) => r.id.startsWith('systeme-')).map((r) => r.name).sort()).toEqual(['Partage : Lecture', 'Partage : Modification', 'Partage : Propriétaire', 'Partage : Suppression']); // S3a-1b : quatrième rôle système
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

/* ------------------------------------------------------------ Responsable (N+1), lecture seule (P1b ; RC-21, RC-23) */

describe('responsable (N+1) : lecture seule des projets de son équipe', () => {
  /** Dir > Chef > Anne (propriétaire de « Projet d'Anne ») ; Zoé, hors équipe, a « Projet de Zoé ». */
  async function team() {
    const w = await setup();
    const dir = await w.account('Dir');
    const chef = await w.account('Chef');
    const anne = await w.account('Anne');
    const zoe = await w.account('Zoé');
    await w.as(w.admin.id);
    await w.app.call('access.updateAccount', { id: chef.id, rev: chef.rev, managerId: dir.id });
    await w.app.call('access.updateAccount', { id: anne.id, rev: anne.rev, managerId: chef.id });
    await w.as(anne.id);
    const annes = await w.app.call('projects.create', { name: 'Projet d’Anne', methodKey: 'builtin.simple' });
    const item = await w.app.call('items.create', { projectId: annes.id, typeKey: 'action', title: 'Tâche d’Anne' });
    await w.as(zoe.id);
    const zoes = await w.app.call('projects.create', { name: 'Projet de Zoé', methodKey: 'builtin.simple' });
    await w.as(w.admin.id);
    return { ...w, dir, chef, anne, zoe, annes, zoes, item };
  }

  it('le N+1 (direct ou plus haut dans la chaîne) voit et ouvre le projet de son équipe, et seulement celui-là', async () => {
    const t = await team();
    for (const lead of [t.chef, t.dir]) {
      await t.as(lead.id);
      expect((await t.app.call('projects.list')).map((p) => p.name)).toEqual(['Projet d’Anne']);
      expect((await t.app.call('projects.get', { id: t.annes.id })).project.name).toBe('Projet d’Anne');
      expect((await t.app.call('items.list', { projectId: t.annes.id })).map((i) => i.title)).toEqual(['Tâche d’Anne']);
      await refused(t.app.call('projects.get', { id: t.zoes.id }));
      await refused(t.app.call('items.list', { projectId: t.zoes.id }));
    }
    // Sens unique : Anne ne lit rien de son responsable ; un projet de l'équipe reste fermé à l'autre branche.
    await t.as(t.zoe.id);
    await refused(t.app.call('projects.get', { id: t.annes.id }));
  });

  it('le N+1 n’écrit rien : ni objets, ni projet, ni partage, ni transfert, ni liste des accès, ni droits', async () => {
    const t = await team();
    await t.as(t.dir.id);
    await refused(t.app.call('items.create', { projectId: t.annes.id, typeKey: 'action', title: 'Intrus' }));
    await refused(t.app.call('items.update', { id: t.item.id, rev: t.item.rev, title: 'Modifié' }));
    const project = (await t.app.call('projects.get', { id: t.annes.id })).project;
    await refused(t.app.call('projects.update', { id: t.annes.id, rev: project.rev, description: 'Réécrit' }));
    await refused(t.app.call('access.shareProject', { projectId: t.annes.id, accountId: t.dir.id, level: 'write' }));
    await refused(t.app.call('access.transferProjectOwner', { projectId: t.annes.id, newOwnerId: t.dir.id, formerAccess: 'none', motif: 'Prise en main' }));
    await refused(t.app.call('access.projectShares', { projectId: t.annes.id }));
    await refused(t.app.call('access.assign', { accountId: t.dir.id, roleId: SHARING_ROLE_IDS.write, scope: { kind: 'project', projectId: t.annes.id } }));
    await refused(t.app.call('access.updateAccount', { id: t.anne.id, rev: t.anne.rev, managerId: t.dir.id }));
    // Rien n'a bougé.
    await t.as(t.anne.id);
    expect((await t.app.call('items.list', { projectId: t.annes.id })).map((i) => [i.title, i.rev])).toEqual([['Tâche d’Anne', t.item.rev]]);
    expect((await t.app.call('projects.get', { id: t.annes.id })).project.description).not.toBe('Réécrit');
  });

  it('aucune ligne d’attribution n’est écrite : rien à retirer à la main, rien dans la liste des attributions', async () => {
    const t = await team();
    const rows = await t.app.call('access.assignments');
    expect(rows.filter((a) => a.accountId === t.dir.id || a.accountId === t.chef.id)).toEqual([]);
    const db = t.app.requireSession().db;
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM access_assignments WHERE account_id IN (?, ?)', t.dir.id, t.chef.id)?.n).toBe(0);
    // Le propriétaire voit qui lit son projet par la hiérarchie (information, sans bouton).
    await t.as(t.anne.id);
    const view = await t.app.call('access.projectShares', { projectId: t.annes.id });
    expect(view.managerReaders).toEqual([
      { accountId: t.chef.id, name: 'Chef', viaName: 'Anne' },
      { accountId: t.dir.id, name: 'Dir', viaName: 'Anne' },
    ]);
    expect(view.shares.map((s) => s.name)).toEqual(['Anne']);
  });

  it('aperçu des permissions : lecture accordée par « Responsable (N+1) », écriture refusée', async () => {
    const t = await team();
    const eff = await t.app.call('access.effective', { accountId: t.dir.id, projectId: t.annes.id });
    const by = (m: string) => eff.capabilities.find((c) => c.method === m)!;
    expect(by('items.list')).toMatchObject({ decision: 'granted' });
    expect(by('items.list').reasons[0]?.roleName).toBe('Responsable (N+1) : lecture seule');
    expect(by('items.create').decision).toBe('denied');
    expect((await t.app.call('access.projectReaderCount', { projectId: t.annes.id })).count).toBe(4); // Anne, Chef, Dir, administrateur
  });

  it('retiré du N+1 (ou chaîne coupée) : la lecture disparaît aussitôt ; remis : elle revient', async () => {
    const t = await team();
    await t.as(t.dir.id);
    await t.app.call('projects.get', { id: t.annes.id });
    await t.as(t.admin.id);
    const chef = (await t.app.call('access.accounts')).find((a) => a.id === t.chef.id)!;
    await t.app.call('access.updateAccount', { id: chef.id, rev: chef.rev, managerId: null });
    await t.as(t.dir.id);
    expect(await t.app.call('projects.list')).toEqual([]);
    await refused(t.app.call('projects.get', { id: t.annes.id }));
    await t.as(t.chef.id);
    expect((await t.app.call('projects.get', { id: t.annes.id })).project.name).toBe('Projet d’Anne');
    await t.as(t.admin.id);
    const again = (await t.app.call('access.accounts')).find((a) => a.id === t.chef.id)!;
    await t.app.call('access.updateAccount', { id: again.id, rev: again.rev, managerId: t.dir.id });
    await t.as(t.dir.id);
    expect((await t.app.call('projects.get', { id: t.annes.id })).project.name).toBe('Projet d’Anne');
    // Compte du responsable désactivé : plus aucune décision accordée.
    await t.as(t.admin.id);
    const dir = (await t.app.call('access.accounts')).find((a) => a.id === t.dir.id)!;
    await t.app.call('access.updateAccount', { id: dir.id, rev: dir.rev, active: false });
    const off = await t.app.call('access.effective', { accountId: t.dir.id, projectId: t.annes.id });
    expect(off.capabilities.filter((c) => c.decision === 'granted')).toEqual([]);
  });

  it('un nouveau projet de l’équipe est lu aussitôt, et un subordonné qui s’y ajoute en Lecture en fait un projet de l’équipe', async () => {
    const t = await team();
    await t.as(t.anne.id);
    const second = await t.app.call('projects.create', { name: 'Deuxième d’Anne', methodKey: 'builtin.simple' });
    await t.as(t.dir.id);
    expect((await t.app.call('projects.list')).map((p) => p.name).sort()).toEqual(['Deuxième d’Anne', 'Projet d’Anne']);
    expect((await t.app.call('projects.get', { id: second.id })).project.name).toBe('Deuxième d’Anne');
    // Zoé donne à Anne la Lecture de son projet : « projet dont un subordonné a un accès » → Chef et Dir le lisent.
    await t.as(t.zoe.id);
    await t.app.call('access.shareProject', { projectId: t.zoes.id, accountId: t.anne.id, level: 'read' });
    await t.as(t.dir.id);
    expect((await t.app.call('projects.get', { id: t.zoes.id })).project.name).toBe('Projet de Zoé');
    await refused(t.app.call('items.create', { projectId: t.zoes.id, typeKey: 'action', title: 'Non' }));
    // Le propriétaire retire l'accès d'Anne : la lecture du N+1 disparaît avec lui.
    await t.as(t.zoe.id);
    await t.app.call('access.shareProject', { projectId: t.zoes.id, accountId: t.anne.id, level: 'none' });
    await t.as(t.dir.id);
    await refused(t.app.call('projects.get', { id: t.zoes.id }));
  });

  it('le relais en modification se donne projet par projet par le propriétaire (inchangé) ; le N+1 garde sa lecture', async () => {
    const t = await team();
    await t.as(t.anne.id);
    await t.app.call('access.shareProject', { projectId: t.annes.id, accountId: t.dir.id, level: 'write' });
    await t.as(t.dir.id);
    expect((await t.app.call('items.create', { projectId: t.annes.id, typeKey: 'action', title: 'Reprise par Dir' })).title).toBe('Reprise par Dir');
    await t.as(t.anne.id);
    await t.app.call('access.shareProject', { projectId: t.annes.id, accountId: t.dir.id, level: 'none' });
    await t.as(t.dir.id);
    await refused(t.app.call('items.create', { projectId: t.annes.id, typeKey: 'action', title: 'Plus permis' }));
    expect((await t.app.call('items.list', { projectId: t.annes.id })).length).toBe(2);
  });

  it('cycle, soi-même, compte inconnu ou désactivé : refusés ; l’administrateur seul (ou qui lit tout) renseigne le N+1', async () => {
    const t = await team();
    const fresh = async (id: string) => (await t.app.call('access.accounts')).find((a) => a.id === id)!;
    const set = async (id: string, managerId: string | null) => t.app.call('access.updateAccount', { id, rev: (await fresh(id)).rev, managerId });
    const e1 = await refused(set(t.dir.id, t.anne.id), 'VALIDATION');
    expect(e1.message).toMatch(/son propre supérieur/);
    await refused(set(t.dir.id, t.chef.id), 'VALIDATION');
    await refused(set(t.chef.id, t.chef.id), 'VALIDATION');
    await refused(set(t.chef.id, 'inconnu'), 'NOT_FOUND');
    const off = await t.account('Ancien');
    await t.as(t.admin.id);
    await t.app.call('access.updateAccount', { id: off.id, rev: off.rev, active: false });
    await refused(set(t.anne.id, off.id), 'VALIDATION');
    // Aucun lien n'a été écrit par ces refus.
    expect((await fresh(t.dir.id)).managerId ?? null).toBeNull();
    expect((await fresh(t.chef.id)).managerId).toBe(t.dir.id);
    // Un compte qui peut modifier les comptes mais ne lit pas tout l'espace ne peut pas se faire N+1 de tout le monde.
    const role = await t.app.call('access.createRole', { name: 'Comptes', permissions: [{ grant: { kind: 'capability', method: 'access.updateAccount' }, scope: { kind: 'workspace' } }, { grant: { kind: 'capability', method: 'access.accounts' }, scope: { kind: 'workspace' } }] });
    const rh = await t.account('Rita');
    await t.as(t.admin.id);
    await t.app.call('access.assign', { accountId: rh.id, roleId: role.id, scope: { kind: 'workspace' } });
    await t.as(rh.id);
    const err = await refused(set(rh.id, null).then(() => set(t.zoe.id, rh.id)));
    expect(err.message).toMatch(/élévation de privilèges/);
    await t.as(t.admin.id);
    expect((await fresh(t.zoe.id)).managerId ?? null).toBeNull();
    // Le journal garde le lien et son auteur.
    const events = await t.app.call('history.list', { limit: 100 });
    expect(events.some((e) => e.action === 'access.account_updated' && /responsable \(N\+1\) : Dir/.test(String((e.data as { summary?: string }).summary)))).toBe(true);
  });
});

describe('projets sans propriétaire actif (administrateur)', () => {
  it('liste le projet dont le propriétaire est désactivé ; le transfert existant l’en retire ; refusée à un autre compte', async () => {
    const { app, admin, account, as } = await setup({ projectsBeforeTeam: true });
    expect(await app.call('access.ownerlessProjects')).toEqual([]);
    const nina = await account('Nina');
    await as(nina.id);
    const mine = await app.call('projects.create', { name: 'Projet de Nina', methodKey: 'builtin.simple' });
    await as(admin.id);
    expect(await app.call('access.ownerlessProjects')).toEqual([]);
    await app.call('access.updateAccount', { id: nina.id, rev: nina.rev, active: false });
    expect(await app.call('access.ownerlessProjects')).toEqual([{ projectId: mine.id, projectName: 'Projet de Nina', reason: 'inactive', ownerId: nina.id, ownerName: 'Nina' }]);
    // Propriétaire inconnu de l'espace (ligne d'attribution orpheline) et projet sans propriétaire.
    const db = app.requireSession().db;
    db.exec('PRAGMA foreign_keys = OFF');
    db.run('UPDATE access_assignments SET account_id = ? WHERE project_id = ? AND role_id = ?', 'fantome', mine.id, SHARING_ROLE_IDS.owner);
    await app.call('access.createAccount', { name: 'Sonde' }); // relit l'état d'accès après l'écriture directe
    expect(await app.call('access.ownerlessProjects')).toEqual([{ projectId: mine.id, projectName: 'Projet de Nina', reason: 'missing', ownerId: 'fantome', ownerName: null }]);
    db.run('DELETE FROM access_assignments WHERE project_id = ? AND role_id = ?', mine.id, SHARING_ROLE_IDS.owner);
    await app.call('access.createAccount', { name: 'Sonde 2' });
    expect((await app.call('access.ownerlessProjects')).map((x) => x.reason)).toEqual(['none']);
    // Action de transfert existante, appelée par l'administrateur.
    const ines = await account('Inès');
    await as(admin.id);
    await app.call('access.transferProjectOwner', { projectId: mine.id, newOwnerId: ines.id, formerAccess: 'none', motif: 'Départ de Nina' });
    expect(await app.call('access.ownerlessProjects')).toEqual([]);
    // Réservée à qui gère l'espace.
    await as(ines.id);
    await refused(app.call('access.ownerlessProjects'));
    // Elle ne donne pas les noms : un compte qui n'a que cette capacité ne liste aucun projet, donc n'en voit aucun.
    await as(admin.id);
    const lone = await app.call('access.createAccount', { name: 'Seule' });
    const only = await app.call('access.createRole', { name: 'Liste seule', permissions: [{ grant: { kind: 'capability', method: 'access.ownerlessProjects' }, scope: WS }] });
    await app.call('access.assign', { accountId: lone.id, roleId: only.id, scope: WS });
    const gone = (await app.call('access.accounts')).find((a) => a.id === ines.id)!;
    await app.call('access.updateAccount', { id: gone.id, rev: gone.rev, active: false });
    expect((await app.call('access.ownerlessProjects')).map((x) => x.projectName)).toEqual(['Projet de Nina']);
    await as(lone.id);
    expect(await app.call('access.ownerlessProjects')).toEqual([]);
  });
});
