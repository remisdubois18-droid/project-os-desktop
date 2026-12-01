/**
 * Comptes, rôles et permissions sur les API réelles (chantier K, UC-36 ; R-21) : mode individuel inchangé ; passage en
 * équipe ; comptes, rôles copiés des préréglages puis modifiés, attributions par espace ou par projet ; refus par
 * défaut expliqué et tracé ; aperçu des permissions effectives ; persistance après réouverture ; anti-blocage ; retour
 * au mode individuel ; migration additive ; aucun secret dans l'espace.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  const dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
  return { app, dir, alpha, beta };
}

async function forbidden(p: Promise<unknown>): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code).toBe('FORBIDDEN');
    return e as PosError;
  }
  throw new Error('Refus attendu');
}

describe('mode individuel', () => {
  it('aucun compte ni annuaire : tout est permis, aperçu complet, historique au nom du profil', async () => {
    const { app, alpha } = await setup();
    const status = await app.call('access.status');
    expect(status).toMatchObject({ team: false, currentAccount: null, selectableAccounts: [], canManage: true });
    expect(status.limitNotice).toMatch(/ne protège pas contre une personne qui accède directement aux fichiers/);
    await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Libre' });
    const mine = await app.call('access.myPermissions');
    expect(mine.counts.denied).toBe(0);
    expect(mine.account).toBeNull();
    const events = await app.call('history.list', { projectId: alpha.id });
    expect(events[0]!.actorName).toBe('Testeur');
  });

  it('migration additive : un espace créé sans le module access s’ouvre, reste individuel et intact', async () => {
    env = testEnv();
    const old = env.makeApp({ modules: BACKEND_MODULES.filter((m) => m.id !== 'access') });
    const dir = join(env.workspacesDir, 'ancien');
    await old.call('workspace.create', { directory: dir, name: 'Ancien' });
    const p = await old.call('projects.create', { name: 'Existant', methodKey: 'builtin.simple' });
    old.dispose();
    const app = env.makeApp();
    await app.call('workspace.open', { directory: dir });
    expect((await app.call('access.status')).team).toBe(false);
    expect((await app.call('projects.get', { id: p.id })).project.name).toBe('Existant');
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Après migration' });
  });
});

describe('espace d’équipe', () => {
  it('parcours complet : passage en équipe, compte, rôle copié puis modifié, attribution par projet, refus expliqué et tracé', async () => {
    const { app, alpha, beta } = await setup();
    const status = await app.call('access.enableTeam', { confirm: true });
    expect(status).toMatchObject({ team: true, currentAccount: { name: 'Testeur' }, canManage: true });
    const owner = status.currentAccount!;
    // Le propriétaire devient le premier compte administrateur (copie du préréglage).
    const roles = await app.call('access.roles');
    // Suivent les trois rôles système du partage de projet (P1a, migration `access.0003`, identifiants fixes) et celui de
    // l'accès personnalisé (G1b-1, migration `access.0005`).
    expect(roles.filter((r) => r.fromPreset === 'administrateur')).toEqual([expect.objectContaining({ name: 'Administrateur' })]);
    expect(roles.map((r) => r.id).filter((id) => id.startsWith('systeme-')).sort()).toEqual(['systeme-lecture', 'systeme-modification', 'systeme-personnalise', 'systeme-proprietaire']);
    expect(roles).toHaveLength(5);
    await expect(app.call('access.enableTeam', { confirm: true })).rejects.toMatchObject({ code: 'CONFLICT' });

    const bob = await app.call('access.createAccount', { name: 'Bob' });
    await expect(app.call('access.createAccount', { name: 'bob' })).rejects.toMatchObject({ code: 'CONFLICT' });
    // Préréglage copié, puis modifié : le contributeur perd la suppression des objets.
    const contrib = await app.call('access.createRole', { name: 'Contributeur Alpha', fromPreset: 'contributeur' });
    expect(contrib.fromPreset).toBe('contributeur');
    const permissions: AccessPermission[] = [...contrib.permissions.filter((p) => !(p.grant.kind === 'group' && p.grant.group === 'items' && p.grant.nature === 'write')), { grant: { kind: 'capability', method: 'items.create' }, scope: WS }, { grant: { kind: 'capability', method: 'items.update' }, scope: WS }];
    const edited = await app.call('access.updateRole', { id: contrib.id, rev: contrib.rev, permissions });
    expect(edited.rev).toBe(contrib.rev + 1);
    await expect(app.call('access.updateRole', { id: contrib.id, rev: contrib.rev, name: 'X' })).rejects.toMatchObject({ code: 'CONFLICT' });
    await app.call('access.assign', { accountId: bob.id, roleId: contrib.id, scope: { kind: 'project', projectId: alpha.id } });

    // Changement de compte : Bob agit dans Alpha, pas dans Bêta, ni sur l'espace.
    const asBob = await app.call('access.selectAccount', { accountId: bob.id });
    expect(asBob).toMatchObject({ currentAccount: { id: bob.id, name: 'Bob' }, canManage: false });
    const item = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Par Bob' });
    expect(item.createdBy).toBe('Bob');
    await app.call('items.update', { id: item.id, rev: item.rev, title: 'Par Bob (modifié)' });
    const refusedDelete = await forbidden(app.call('items.delete', { id: item.id, rev: item.rev + 1 }));
    expect(refusedDelete.message).toContain('« Supprimer un objet »');
    expect(refusedDelete.message).toContain('le projet « Alpha »');
    const refusedBeta = await forbidden(app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Refusé' }));
    expect(refusedBeta.message).toBe(
      // COORD-FUITES-D268, fuite 2 : le refus sur un projet absent de la liste du compte ne dit plus le type (cible fantôme).
      'Opération refusée : le compte « Bob » n’a pas la permission « Créer un objet » sur le projet « (projet non visible) » — accordée seulement sur le projet « Alpha ». Demandez-la à une personne qui gère les droits de l’espace.',
    );
    // K-10 (a) : Bob ne touche Bêta par aucune permission : ni son nom ni son identifiant (la trace garde le projet).
    expect(refusedBeta.details).toMatchObject({ capability: 'items.create', account: { name: 'Bob' }, projectId: null });
    expect(JSON.stringify(refusedBeta.details)).not.toContain(beta.id);
    // P1a (RC-16) : tout compte actif crée ses projets et en devient propriétaire ; cela n'ouvre ni Bêta ni l'espace.
    const gamma = await app.call('projects.create', { name: 'Gamma', methodKey: 'builtin.simple' });
    expect((await app.call('access.projectShares', { projectId: gamma.id })).ownerId).toBe(bob.id);
    await forbidden(app.call('access.accounts'));
    await forbidden(app.call('access.enableTeam', { confirm: true }));
    // Listes utiles à tous : accordées ; la liste des projets ne montre que ceux que Bob peut lire (K-4).
    expect((await app.call('projects.list')).map((p) => p.name).sort()).toEqual(['Alpha', 'Gamma']);
    await app.call('methods.list');
    await app.call('items.list', { projectId: alpha.id });
    await forbidden(app.call('items.list', { projectId: beta.id }));
    expect((await app.call('items.list', { projectId: beta.id }).catch(() => [])).length).toBe(0);

    // Aperçu de ses propres permissions : pourquoi.
    const mine = await app.call('access.myPermissions', { projectId: alpha.id });
    const create = mine.capabilities.find((c) => c.method === 'items.create')!;
    expect(create).toMatchObject({ decision: 'granted', reasons: [expect.objectContaining({ roleName: 'Contributeur Alpha', scopeText: 'le projet « Alpha »' })] });
    // Bob possède Gamma (RC-16) : la suppression n'est plus « refusée » partout, mais accordée sur Gamma seulement — jamais sur Alpha.
    const del = mine.capabilities.find((c) => c.method === 'items.delete')!;
    expect(del.decision).toBe('partial');
    expect(del.explanation).toContain('Gamma');
    expect(del.explanation).not.toContain('Alpha');

    // Retour au compte administrateur : refus tracés dans l'historique, aperçu d'un autre compte.
    await app.call('access.selectAccount', { accountId: owner.id });
    const journal = await app.call('history.list', { limit: 200 });
    const denials = journal.filter((e) => e.action === 'access.denied');
    expect(denials.length).toBeGreaterThanOrEqual(5);
    expect(denials.find((e) => e.entityId === 'items.create')).toMatchObject({ actorName: 'Bob', projectId: beta.id, data: { summary: expect.stringContaining('pour le compte « Bob »') } });
    const actions = journal.map((e) => e.action);
    for (const a of ['access.team_enabled', 'access.account_created', 'access.role_created', 'access.role_updated', 'access.assigned', 'access.account_selected']) expect(actions).toContain(a);
    const bobView = await app.call('access.effective', { accountId: bob.id });
    expect(bobView.capabilities.find((c) => c.method === 'items.create')).toMatchObject({ decision: 'partial', explanation: expect.stringContaining('le projet « Alpha »') });
  });

  it('refus par défaut : un compte sans attribution ne peut qu’ouvrir, choisir son compte et voir ses droits', async () => {
    const { app, alpha } = await setup();
    await app.call('access.enableTeam', { confirm: true });
    const eve = await app.call('access.createAccount', { name: 'Ève' });
    await app.call('access.selectAccount', { accountId: eve.id });
    // P1a (RC-16) : tout compte actif liste les projets et en crée ; la liste est filtrée, sans attribution elle est vide.
    // Le refus qui compte reste entier : ni fiche, ni historique, ni objets d'un projet qu'on ne lit pas.
    expect(await app.call('projects.list')).toEqual([]);
    await forbidden(app.call('projects.get', { id: alpha.id }));
    await forbidden(app.call('items.list', { projectId: alpha.id }));
    await forbidden(app.call('history.list'));
    await app.call('app.info');
    await app.call('access.status');
    const mine = await app.call('access.myPermissions');
    // Seules les douze méthodes `anyAccount` sont accordées sans attribution : créer et lister les projets (résultat filtré), lister
    // et lire les méthodes, chercher (résultat filtré) (RC-16, T10) ; les quatre modèles de tableau du compte (T9b) ; et, depuis
    // D-234 (point 17 (a) du propriétaire, « tout compte du poste » ; lecture d'ORCH, à confirmer), les trois réglages du poste des
    // disques montés sans lettre (voir, autoriser, retirer ; titres rendus au seul compte qui lit le dossier). Rien d'autre.
    expect(mine.capabilities.filter((c) => c.decision === 'granted').map((c) => c.method).sort()).toEqual([
      'boardmodel.archive',
      'boardmodel.list',
      'boardmodel.restore',
      'boardmodel.save',
      'methods.get',
      'methods.list',
      'projects.create',
      'projects.list',
      'search.run',
      'workspace.allowMount',
      'workspace.forgetMount',
      'workspace.mounts',
    ]);
    expect(mine.counts.always).toBeGreaterThan(0);
    // Aucun compte choisi : refus avec la marche à suivre.
    await app.call('access.leaveAccount');
    const e = await forbidden(app.call('projects.list'));
    await forbidden(app.call('projects.create', { name: 'Sans compte', methodKey: 'builtin.simple' }));
    expect(e.message).toMatch(/aucun compte n’est choisi sur ce poste.*« Membres et rôles »/);
  });

  it('chaque préréglage accepte et refuse ce qu’il doit, sur les API réelles', async () => {
    const { app, alpha } = await setup();
    const status = await app.call('access.enableTeam', { confirm: true });
    const owner = status.currentAccount!;
    const presets = await app.call('access.presets');
    const accounts: Record<string, string> = {};
    for (const p of presets) {
      const acc = await app.call('access.createAccount', { name: `Compte ${p.name}` });
      const role = await app.call('access.createRole', { name: `Rôle ${p.name}`, fromPreset: p.key });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: p.key === 'administrateur' ? WS : { kind: 'project', projectId: alpha.id } });
      accounts[p.key] = acc.id;
    }
    const seed = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Objet' });
    const as = async (key: string) => void (await app.call('access.selectAccount', { accountId: accounts[key]! }));
    const ok = (p: Promise<unknown>) => expect(p).resolves.toBeDefined();

    await as('administrateur');
    await ok(app.call('access.accounts'));
    await ok(app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'essai.admin', version: '1.0.0', name: 'Essai' }));

    await as('responsable-projet');
    await ok(app.call('projects.update', { id: alpha.id, rev: (await app.call('projects.get', { id: alpha.id })).project.rev, description: 'Mise à jour' }));
    await ok(app.call('phases.overview', { projectId: alpha.id }));
    await forbidden(app.call('methods.publish', { key: 'essai.admin', version: '1.0.0' }));
    await forbidden(app.call('access.roles'));

    await as('contributeur');
    const created = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Contribution' });
    await ok(app.call('items.update', { id: created.id, rev: created.rev, title: 'Contribution 2' }));
    await forbidden(app.call('phases.decide', { projectId: alpha.id, rev: 1, phaseKey: 'x', kind: 'approved' }));
    await forbidden(app.call('projects.close', { id: alpha.id, rev: 1, kind: 'approved', comment: 'Fin' }));

    await as('valideur');
    const fresh = await app.call('items.get', { id: seed.id });
    const target = (await app.call('items.availableTransitions', { id: seed.id }))[0]!;
    await ok(app.call('items.transition', { id: seed.id, rev: fresh.rev, to: target.to }));
    await forbidden(app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Refusé' }));

    await as('observateur');
    await ok(app.call('items.list', { projectId: alpha.id }));
    await ok(app.call('history.list', { projectId: alpha.id }));
    const again = await app.call('items.get', { id: seed.id });
    await forbidden(app.call('items.update', { id: seed.id, rev: again.rev, title: 'Refusé' }));

    await app.call('access.selectAccount', { accountId: owner.id });
  });

  it('portées type et objet, règle explicite @moi, sur les API réelles', async () => {
    const { app, alpha } = await setup();
    await app.call('access.enableTeam', { confirm: true });
    const owner = (await app.call('access.status')).currentAccount!;
    const mine = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'À Carla', fields: { responsable: 'Carla' } });
    const other = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'À Dan', fields: { responsable: 'Dan' } });
    const carla = await app.call('access.createAccount', { name: 'Carla' });
    const role = await app.call('access.createRole', {
      name: 'Actions de Carla',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: WS },
        { grant: { kind: 'capability', method: 'items.create' }, scope: { kind: 'type', typeKey: 'action' } },
        { grant: { kind: 'capability', method: 'items.update' }, scope: WS, rule: { op: 'eq', field: 'responsable', value: '@moi' } },
        { grant: { kind: 'capability', method: 'items.delete' }, scope: { kind: 'object', objectId: other.id } },
      ],
    });
    await app.call('access.assign', { accountId: carla.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: carla.id });
    await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action' });
    await forbidden(app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Décision' }));
    await app.call('items.update', { id: mine.id, rev: mine.rev, title: 'À Carla (modifié)' });
    const e = await forbidden(app.call('items.update', { id: other.id, rev: other.rev, title: 'Refusé' }));
    expect(e.message).toMatch(/règle du rôle « Actions de Carla » non remplie/);
    await app.call('items.delete', { id: other.id, rev: other.rev });
    await forbidden(app.call('items.delete', { id: mine.id, rev: mine.rev + 1 }));
    // Paramètres invalides : refusés avant le contrôle, sans trace de refus.
    await expect(app.call('access.createRole', { name: '', permissions: [] })).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('access.selectAccount', { accountId: owner.id });
    await expect(
      app.call('access.createRole', { name: 'Invalide', permissions: [{ grant: { kind: 'capability', method: 'nexiste.pas' }, scope: { kind: 'project', projectId: 'inconnu' } }] }),
    ).rejects.toMatchObject({ code: 'VALIDATION', details: [expect.objectContaining({ message: 'Capacité inconnue : « nexiste.pas ».' }), expect.objectContaining({ message: 'Projet introuvable : inconnu.' })] });
  });

  it('anti-blocage, rôle attribué non supprimable, compte désactivé non choisissable', async () => {
    const { app } = await setup();
    const status = await app.call('access.enableTeam', { confirm: true });
    const owner = status.currentAccount!;
    const admin = (await app.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
    const assignments = await app.call('access.assignments');
    // P1a : l'administrateur reçoit aussi Propriétaire des 2 projets existants (3 attributions en tout).
    expect(assignments).toHaveLength(3);
    const asg = assignments.find((a) => a.roleId === admin.id)!;
    const ownerAsg = assignments.find((a) => a.roleId === 'systeme-proprietaire')!;
    await expect(app.call('access.unassign', { id: ownerAsg.id })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/n’aurait plus de propriétaire/) });
    await expect(app.call('access.unassign', { id: asg.id })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/plus aucun compte actif ne détiendrait « toutes les capacités »/) });
    await expect(app.call('access.updateRole', { id: admin!.id, rev: admin!.rev, permissions: [] })).rejects.toMatchObject({ code: 'VALIDATION' });
    const ownerAccount = (await app.call('access.accounts')).find((a) => a.id === owner.id)!;
    await expect(app.call('access.updateAccount', { id: owner.id, rev: ownerAccount.rev, active: false })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('access.deleteRole', { id: admin!.id, rev: admin!.rev })).rejects.toMatchObject({ code: 'CONFLICT' });
    // Rien n'a changé.
    expect(await app.call('access.assignments')).toHaveLength(3);
    const zoe = await app.call('access.createAccount', { name: 'Zoé' });
    await app.call('access.updateAccount', { id: zoe.id, rev: zoe.rev, active: false });
    await expect(app.call('access.selectAccount', { accountId: zoe.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('access.status')).selectableAccounts.map((a) => a.name)).toEqual(['Testeur']);
  });

  it('persistance après réouverture ; retour au mode individuel sans perte, puis réactivation', async () => {
    const { app, dir, alpha } = await setup();
    await app.call('access.enableTeam', { confirm: true, accountName: 'Propriétaire' });
    const owner = (await app.call('access.status')).currentAccount!;
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const obs = await app.call('access.createRole', { name: 'Lecteur', fromPreset: 'observateur' });
    await app.call('access.assign', { accountId: bob.id, roleId: obs.id, scope: WS });
    await app.call('access.selectAccount', { accountId: bob.id });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: dir });
    // Même poste : le compte choisi, les rôles et le refus par défaut sont conservés ; l'historique porte le compte.
    expect(await app.call('access.status')).toMatchObject({ team: true, currentAccount: { name: 'Bob' } });
    await forbidden(app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Refusé' }));
    await app.call('items.list', { projectId: alpha.id });
    await app.call('access.selectAccount', { accountId: owner.id });
    const item = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Par le propriétaire' });
    expect(item.createdBy).toBe('Propriétaire');

    // Nouvelle instance (autre lancement) : même état.
    app.dispose();
    const app2 = env.makeApp();
    await app2.call('workspace.open', { directory: dir });
    expect(await app2.call('access.status')).toMatchObject({ team: true, currentAccount: { name: 'Propriétaire' } });

    const back = await app2.call('access.disableTeam', { reason: 'Travail seul pour un temps' });
    expect(back).toMatchObject({ team: false, currentAccount: null, canManage: true });
    await app2.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Individuel' });
    expect((await app2.call('history.list', { projectId: alpha.id }))[0]!.actorName).toBe('Testeur');
    expect(await app2.call('access.accounts')).toHaveLength(2);
    const again = await app2.call('access.enableTeam', { confirm: true });
    expect(again.currentAccount).toMatchObject({ id: owner.id });
    // Pas de second rôle administrateur : celui du propriétaire suffit.
    expect((await app2.call('access.roles')).filter((r) => r.fromPreset === 'administrateur')).toHaveLength(1);
  });

  it('appels imbriqués d’un module : contrôlés pour le compte courant', async () => {
    const { app, alpha } = await setup();
    await app.call('access.enableTeam', { confirm: true });
    const lea = await app.call('access.createAccount', { name: 'Léa' });
    const role = await app.call('access.createRole', { name: 'Extensions seulement', permissions: [{ grant: { kind: 'capability', method: 'extensions.list' }, scope: WS }] });
    await app.call('access.assign', { accountId: lea.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: lea.id });
    await app.call('extensions.list');
    // P1a (RC-16, cadrage) : lister et lire les méthodes est permis à tout compte (l'assistant de création en a besoin) ;
    // le reste reste contrôlé pour le compte courant : ni projet, ni historique, ni écriture de méthode.
    await app.call('methods.get', { key: 'builtin.simple', version: '1.3.0' });
    await forbidden(app.call('projects.get', { id: alpha.id }));
    await forbidden(app.call('history.list'));
    await forbidden(app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'essai.lea', version: '1.0.0', name: 'Essai' }));
  });

  it('aucun secret ni empreinte d’authentification dans l’espace (export et sauvegarde copient ses tables)', async () => {
    const { app } = await setup();
    await app.call('access.enableTeam', { confirm: true });
    await app.call('access.createAccount', { name: 'Bob' });
    const db = app.currentSession!.db;
    const columns = db
      .all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'access_%'`)
      .flatMap((t) => db.all<{ name: string }>(`PRAGMA table_info(${t.name})`).map((c) => `${t.name}.${c.name}`));
    expect(columns.length).toBeGreaterThan(10);
    expect(columns.filter((c) => /pass|hash|token|secret|salt|credential/i.test(c))).toEqual([]);
  });
});
