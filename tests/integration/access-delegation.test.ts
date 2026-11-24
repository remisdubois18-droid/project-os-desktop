/**
 * Relance 1 du chantier K sur les API réelles : pas d'élévation de privilèges (essais E1, E2 de la revue du moment C
 * et cas voisins), cible fournie par un module (`resolveAccessTarget`, K-3), liste des projets filtrée
 * (`filterApiResult`, K-4), portée des fichiers ouverts, limites affichées dans l'aperçu (K-5).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const cap = (method: string, scope: AccessPermission['scope'] = WS): AccessPermission => ({ grant: { kind: 'capability', method }, scope });

async function setup(extra: BackendModule[] = []) {
  env = testEnv();
  const app = env.makeApp({
    settingsDir: env.settingsDir,
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: env.workspacesDir,
    defaultUserName: 'Testeur',
    modules: [...BACKEND_MODULES, ...extra],
  });
  const dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const [adminRole] = await app.call('access.roles');
  /** Crée un compte avec un rôle (attribué sur la portée donnée) et le choisit. */
  const member = async (name: string, permissions: AccessPermission[], scope: { kind: 'workspace' } | { kind: 'project'; projectId: string } = WS) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
    await app.call('access.selectAccount', { accountId: acc.id });
    return { acc, role };
  };
  return { app, dir, alpha, beta, owner, adminRole: adminRole!, member };
}

async function forbidden(p: Promise<unknown>): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect((e as PosError).code).toBe('FORBIDDEN');
    return e as PosError;
  }
  throw new Error('Refus attendu');
}

describe('pas d’élévation de privilèges', () => {
  it('E1 : « Modifier un rôle » ne permet pas de s’ajouter l’administration ; refus tracé, rôle inchangé', async () => {
    const { app, owner, member } = await setup();
    const { role } = await member('Mia', [cap('access.updateRole'), cap('access.roles')]);
    const e = await forbidden(app.call('access.updateRole', { id: role.id, rev: role.rev, permissions: [...role.permissions, { grant: { kind: 'all' }, scope: WS }] }));
    expect(e.message).toMatch(/Opération refusée : le compte « Mia » ne peut pas .*« toutes les capacités ».*Pas d’élévation de privilèges/);
    expect(e.details).toMatchObject({ capability: 'access.updateRole', reason: 'delegation' });
    // Ni une capacité d'administration qu'elle ne détient pas.
    await forbidden(app.call('access.updateRole', { id: role.id, rev: role.rev, permissions: [...role.permissions, cap('access.assign')] }));
    // Retirer ce qu'elle détient, ou renommer : permis.
    const renamed = await app.call('access.updateRole', { id: role.id, rev: role.rev, name: 'Rôle renommé' });
    expect(renamed.permissions).toHaveLength(2);
    await app.call('access.selectAccount', { accountId: owner.id });
    const events = await app.call('history.list', { limit: 100 });
    expect(events.filter((ev) => ev.action === 'access.denied' && ev.entityId === 'access.updateRole').length).toBeGreaterThanOrEqual(1);
    expect((await app.call('access.roles')).find((r) => r.id === role.id)!.permissions.some((p) => p.grant.kind === 'all')).toBe(false);
  });

  it('E2 : « Attribuer un rôle » ne permet pas de s’attribuer le rôle administrateur', async () => {
    const { app, alpha, adminRole, member } = await setup();
    const { acc } = await member('Noé', [cap('access.assign'), cap('access.roles'), cap('access.accounts')]);
    const e = await forbidden(app.call('access.assign', { accountId: acc.id, roleId: adminRole.id, scope: WS }));
    expect(e.message).toContain('attribuer le rôle « Administrateur »');
    expect(e.message).toContain('« toutes les capacités » (et donc un rôle administrateur) ne s’accorde que par un compte qui les détient sur tout l’espace');
    // Même limité à un projet.
    await forbidden(app.call('access.assign', { accountId: acc.id, roleId: adminRole.id, scope: { kind: 'project', projectId: alpha.id } }));
    await app.call('access.selectAccount', { accountId: (await app.call('access.status')).selectableAccounts.find((a) => a.name === 'Testeur')!.id });
    expect((await app.call('access.assignments')).filter((a) => a.accountId === acc.id)).toHaveLength(1);
  });

  it('cas voisins : créer un rôle, attribuer à portée plus étroite, retirer, désactiver, revenir au mode individuel', async () => {
    const { app, alpha, beta, owner, adminRole, member } = await setup();
    // Léo gère les droits du projet Alpha et y contribue.
    const perms: AccessPermission[] = [cap('access.createRole'), cap('access.assign'), cap('access.unassign'), cap('access.updateAccount'), cap('access.disableTeam'), cap('access.roles'), cap('access.accounts'), cap('access.assignments'), cap('items.create'), cap('items.update')];
    const { acc: leo } = await member('Léo', perms);
    // Rôle qui n'accorde que ce qu'il détient : permis ; « toutes les capacités » ou une capacité non détenue : refusés.
    const contrib = await app.call('access.createRole', { name: 'Contribution', permissions: [cap('items.create'), cap('items.update', { kind: 'project', projectId: alpha.id })] });
    await forbidden(app.call('access.createRole', { name: 'Tout', permissions: [{ grant: { kind: 'all' }, scope: WS }] }));
    await forbidden(app.call('access.createRole', { name: 'Suppr', permissions: [cap('items.delete')] }));
    await forbidden(app.call('access.createRole', { name: 'Lectures', fromPreset: 'observateur' }));
    const zoe = await app.call('access.createAccount', { name: 'Zoé' }).catch(() => null);
    expect(zoe).toBeNull(); // « Créer un compte » n'est pas dans ses permissions (refus ordinaire).
    await app.call('access.selectAccount', { accountId: owner.id });
    const zoeAcc = await app.call('access.createAccount', { name: 'Zoé' });
    await app.call('access.selectAccount', { accountId: leo.id });
    await app.call('access.assign', { accountId: zoeAcc.id, roleId: contrib.id, scope: { kind: 'project', projectId: beta.id } });
    // Retirer l'attribution administrateur du propriétaire, le désactiver, revenir au mode individuel : refusés.
    const ownerAsg = (await app.call('access.assignments')).find((a) => a.accountId === owner.id && a.roleId === adminRole.id)!;
    await forbidden(app.call('access.unassign', { id: ownerAsg.id }));
    const ownerAcc = (await app.call('access.accounts')).find((a) => a.id === owner.id)!;
    await forbidden(app.call('access.updateAccount', { id: owner.id, rev: ownerAcc.rev, active: false }));
    const e = await forbidden(app.call('access.disableTeam', { reason: 'Contournement' }));
    expect(e.message).toContain('revenir au mode individuel');
    expect((await app.call('access.status')).team).toBe(true);
    // Désactiver Zoé (permissions qu'il détient) : permis ; retirer son attribution : permis.
    const z = (await app.call('access.accounts')).find((a) => a.id === zoeAcc.id)!;
    await app.call('access.updateAccount', { id: z.id, rev: z.rev, active: false });
    const zAsg = (await app.call('access.assignments')).find((a) => a.accountId === zoeAcc.id)!;
    await app.call('access.unassign', { id: zAsg.id });
  });

  it('portée plus étroite seulement : un gestionnaire limité à Alpha attribue sur Alpha, pas sur Bêta ni sur l’espace', async () => {
    const { app, alpha, beta, owner, member } = await setup();
    const { acc: ines } = await member('Inès', [cap('access.assign'), cap('access.roles'), cap('access.accounts'), cap('items.create')], { kind: 'project', projectId: alpha.id });
    await app.call('access.selectAccount', { accountId: owner.id });
    const role = await app.call('access.createRole', { name: 'Créateur', permissions: [cap('items.create')] });
    const tom = await app.call('access.createAccount', { name: 'Tom' });
    await app.call('access.selectAccount', { accountId: ines.id });
    // Ses capacités d'administration sont limitées au projet : la liste des rôles (espace) lui est refusée par le contrôle ordinaire.
    await forbidden(app.call('access.roles'));
    // Attribuer « Créateur » à Tom : sa permission d'attribuer ne vaut que sur Alpha (portée de l'attribution demandée).
    await forbidden(app.call('access.assign', { accountId: tom.id, roleId: role.id, scope: WS }));
    await forbidden(app.call('access.assign', { accountId: tom.id, roleId: role.id, scope: { kind: 'project', projectId: beta.id } }));
    // Sur Alpha, le contrôle ordinaire accepte et la délégation aussi (« Créer un objet » détenu sur Alpha).
    await app.call('access.assign', { accountId: tom.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
  });
});

describe('cible fournie par un module (K-3), liste filtrée (K-4), fichiers, limites de l’aperçu', () => {
  it('resolveAccessTarget : un identifiant secondaire connu d’un module prend la portée de son projet', async () => {
    const known = new Map<string, string>();
    const probe: BackendModule = {
      id: 'essai',
      migrations: [],
      resolveAccessTarget: (call) => {
        const id = (call.params as { id?: string } | null)?.id;
        return call.method === 'meetings.removeAgendaPoint' && id && known.has(id) ? { projectId: known.get(id)! } : undefined;
      },
    };
    const { app, alpha, beta, member } = await setup([probe]);
    known.set('01990000-0000-7000-8000-00000000000a', alpha.id);
    known.set('01990000-0000-7000-8000-00000000000b', beta.id);
    await member('Ana', [{ grant: { kind: 'group', group: 'meetings' }, scope: WS }], { kind: 'project', projectId: alpha.id });
    // Point de l'ordre du jour d'Alpha : le contrôle accepte (le gestionnaire dit ensuite qu'il n'existe pas).
    await expect(app.call('meetings.removeAgendaPoint', { id: '01990000-0000-7000-8000-00000000000a' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    // Bêta : refusé ; identifiant inconnu de tout module : règle prudente (espace), refusé.
    const e = await forbidden(app.call('meetings.removeAgendaPoint', { id: '01990000-0000-7000-8000-00000000000b' }));
    // COORD-FUITES-D268, fuite 4 : écriture refusée sur une cible non lue (Bêta) ou introuvable — le même refus « LIRE ».
    const lire = 'Modification refusée : le compte « Ana » ne peut pas lire cet élément ; pour modifier, il faut voir. Demandez la lecture à une personne qui gère les droits de l’espace.';
    expect(e.message).toBe(lire);
    expect(e.message).not.toContain('Bêta');
    const u = await forbidden(app.call('meetings.removeAgendaPoint', { id: '01990000-0000-7000-8000-00000000000c' }));
    expect(u.message).toBe(lire);
  });

  it('projects.list filtrée ; fichiers ouverts à la portée de leur élément ; limites dans l’aperçu', async () => {
    const { app, dir, alpha, beta, owner, member } = await setup();
    const a = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'A' });
    const b = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'B' });
    await member('Lou', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }], { kind: 'project', projectId: alpha.id });
    expect((await app.call('projects.list')).map((p) => p.id)).toEqual([alpha.id]);
    // Hors Electron, le gestionnaire du shell répond UNSUPPORTED : ce code prouve que le contrôle a laissé passer.
    await expect(app.call('shell.openPath', { path: join(dir, 'files', 'documents', a.id, 'a.docx') })).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    await forbidden(app.call('shell.openPath', { path: join(dir, 'files', 'documents', b.id, 'b.docx') }));
    await forbidden(app.call('shell.showItemInFolder', { path: join(dir, 'files', 'meetings', b.id, 'x.pdf') }));
    // Fichier de l'espace sans élément connu : refus prudent (revue R1-K-3) ; fichier hors de l'espace : refusé aussi.
    await forbidden(app.call('shell.openPath', { path: join(dir, 'files', 'documents', 'modeles', 'modele.docx') }));
    await forbidden(app.call('shell.openPath', { path: join(env.root, 'ailleurs.docx') }));
    const mine = await app.call('access.myPermissions');
    expect(mine.notices.join(' ')).toMatch(/Pas d’élévation de privilèges/);
    expect(mine.notices.join(' ')).toMatch(/Écritures indirectes : .*connecteur, un import, une extension ou un assistant.*EC-44/);
    expect(mine.notices.join(' ')).toMatch(/ne protège pas contre une personne qui accède directement aux fichiers/);
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('projects.list')).map((p) => p.name).sort()).toEqual(['Alpha', 'Bêta']);
  });
});
