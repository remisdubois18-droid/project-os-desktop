/**
 * EQUIPE-DROITS, S3a-1b — la bascule sur le produit assemblé (un poste, mode équipe, API réelles) : les droits des trois
 * rôles système viennent de leur profil de base ; un profil illisible n'accorde rien ; une ligne système qui porte encore
 * des permissions larges n'accorde que son profil ; le Propriétaire ne change pas ; la réception ne change pas ; le N+1 ne
 * lit jamais plus que son subordonné ; un type qui change de rubrique change les droits sans aucune écriture d'accès.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { accessService } from '../../src/backend/modules/access';
import { BASE_PROFILES, DELETE_SHARING_ROLE_ID, PROFILE_ASSISTANT_HISTORY_READS, PROFILE_DELETE_METHODS, PROFILE_WHOLE_PROJECT_METHODS, SHARING_ROLE_IDS, SHARING_ROLE_PERMISSIONS } from '../../src/core/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { alphaOf, insertProfileRole, refused, team, type Team } from './equipe-droits-s3a-monde';

let t: Team | undefined;
afterEach(() => {
  t?.env.cleanup();
  t = undefined;
});

/** Les sept lectures de l'assistant que la Lecture ne donne plus (conception § 3, cas 1). */
const ASSISTANT_READS = ['providers.preview', 'providers.runs', 'providers.askPreview', 'providers.askRuns', 'assistantFill.preview', 'assistantFill.marks', 'assistantSettings.dataClasses'];
const profileText = (cells: Record<string, string>) => JSON.stringify({ format: 'project-os/access-profile', version: 1, cells });

describe('S3a-1b : bascule des rôles système sur leur profil de base', () => {
  it('Paul en Modification change une tâche et ne supprime plus rien ; en Suppression (access.assign), il supprime ; Marc, propriétaire, fait tout comme avant', async () => {
    t = await team();
    const { alpha, action } = await alphaOf(t);
    const second = await t.app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Seconde action' });
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'write' });

    // Paul, « Partage : Modification » : il lit, crée, change ; il ne supprime, n'archive ni ne restaure rien.
    await t.as(t.paul.id);
    const changed = await t.app.call('items.update', { id: action.id, rev: action.rev, title: 'Action changée par Paul' });
    expect(changed.title).toBe('Action changée par Paul');
    const created = await t.app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action de Paul' });
    let e = await refused(t.app.call('items.delete', { id: created.id, rev: created.rev }));
    expect(e.message).toContain('Paul');
    await refused(t.app.call('board.archiveCards', { projectId: alpha.id, viewKey: 'tableau', itemIds: [created.id] }));
    await refused(t.app.call('projects.archive', { id: alpha.id, rev: alpha.rev }));
    expect((await t.app.call('items.list', { projectId: alpha.id })).map((i) => i.title).sort()).toEqual(['Action changée par Paul', 'Action de Paul', 'Seconde action']);
    // La liste des personnes reste lue par une Modification.
    await t.app.call('people.list');
    // Les quatre lectures d'historique de l'assistant ne le sont plus (demande 3 de S2a).
    await refused(t.app.call('providers.runs', { projectId: alpha.id }));
    let paul = await t.effective(t.paul.id, alpha.id);
    for (const m of PROFILE_ASSISTANT_HISTORY_READS) expect(paul.get(m), m).toBe('denied');
    for (const m of [...PROFILE_DELETE_METHODS, ...PROFILE_WHOLE_PROJECT_METHODS]) expect(paul.get(m), m).toBe('denied');
    for (const m of ['items.update', 'items.create', 'items.list', 'projects.get', 'people.list']) expect(paul.get(m), m).toBe('granted');

    // Marc, propriétaire : le même geste passe, comme avant la bascule.
    await t.as(t.marc.id);
    const gone = await t.app.call('items.delete', { id: second.id, rev: second.rev });
    await t.app.call('items.restore', { id: gone.id, rev: gone.rev });
    const marc = await t.effective(t.marc.id, alpha.id);
    for (const m of [...PROFILE_DELETE_METHODS, ...PROFILE_WHOLE_PROJECT_METHODS, ...PROFILE_ASSISTANT_HISTORY_READS, ...ASSISTANT_READS, 'access.shareProject', 'access.projectShares', 'access.transferProjectOwner']) {
      expect(marc.get(m), `Marc : ${m}`).not.toBe('denied');
    }

    // « Partage : Suppression », posée par `access.assign` (l'administratrice) : Paul supprime et restaure ; pas le projet entier.
    await t.as(t.admin.id);
    await t.app.call('access.assign', { accountId: t.paul.id, roleId: DELETE_SHARING_ROLE_ID, scope: { kind: 'project', projectId: alpha.id } });
    await t.as(t.paul.id);
    const deleted = await t.app.call('items.delete', { id: created.id, rev: created.rev });
    await t.app.call('items.restore', { id: deleted.id, rev: deleted.rev });
    e = await refused(t.app.call('projects.archive', { id: alpha.id, rev: alpha.rev }));
    paul = await t.effective(t.paul.id, alpha.id);
    for (const m of PROFILE_DELETE_METHODS) expect(paul.get(m), m).not.toBe('denied');
    for (const m of [...PROFILE_WHOLE_PROJECT_METHODS, ...PROFILE_ASSISTANT_HISTORY_READS]) expect(paul.get(m), m).toBe('denied');
    // Avant S3a-2a (limite connue) : la liste des accès ne montrait que le niveau Modification de Paul, `profileShares` absent.
    // Depuis S3a-2a (point 3) : Paul, qui tient la Modification et la Suppression, figure dans `profileShares` (une ligne par
    // profil), plus dans `shares`.
    await t.as(t.marc.id);
    const shares = await t.app.call('access.projectShares', { projectId: alpha.id });
    expect(shares.shares.find((s) => s.accountId === t!.paul.id)).toBeUndefined();
    expect(shares.profileShares!.filter((s) => s.accountId === t!.paul.id).map((s) => s.profileId)).toEqual([SHARING_ROLE_IDS.write, DELETE_SHARING_ROLE_ID]);
  }, 120_000);

  it('Tom en Lecture lit le projet ; il ne lit plus la liste des personnes ni les sept lectures de l’assistant ; aucune écriture', async () => {
    t = await team();
    const { alpha, action } = await alphaOf(t);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.tom.id, level: 'read' });
    await t.as(t.tom.id);
    expect((await t.app.call('projects.list')).map((p) => p.name)).toEqual(['Alpha']);
    expect((await t.app.call('items.list', { projectId: alpha.id })).map((i) => i.title)).toEqual(['Action d’Alpha']);
    await t.app.call('history.list', { projectId: alpha.id, limit: 10 });
    await refused(t.app.call('people.list'));
    await refused(t.app.call('providers.runs', { projectId: alpha.id }));
    await refused(t.app.call('assistantFill.marks', { projectId: alpha.id }));
    await refused(t.app.call('items.update', { id: action.id, rev: action.rev, title: 'Non' }));
    await refused(t.app.call('items.delete', { id: action.id, rev: action.rev }));
    const tom = await t.effective(t.tom.id, alpha.id);
    for (const m of [...ASSISTANT_READS, 'people.list', 'items.update', 'items.create', ...PROFILE_DELETE_METHODS]) expect(tom.get(m), m).toBe('denied');
    for (const m of ['projects.get', 'items.list', 'items.get', 'history.list', 'providers.list']) expect(tom.get(m), m).toBe('granted');
    // Le même geste par le propriétaire passe.
    await t.as(t.marc.id);
    await t.app.call('people.list');
    await t.app.call('providers.runs', { projectId: alpha.id });
    await t.app.call('assistantFill.marks', { projectId: alpha.id });
  }, 120_000);

  it('réception : Paul (Modification) et Tom (Lecture) reçoivent toujours Alpha en entier ; Zoé, sans accès, rien', async () => {
    t = await team();
    const { alpha } = await alphaOf(t);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'write' });
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.tom.id, level: 'read' });
    const access = accessService(t.app.requireSession());
    expect(access.accountReach(t.marc.id, alpha.id)).toBe('entire');
    expect(access.accountReach(t.paul.id, alpha.id)).toBe('entire');
    expect(access.accountReach(t.tom.id, alpha.id)).toBe('entire');
    expect(access.accountReach(t.zoe.id, alpha.id)).toBe('none');
  }, 120_000);

  it('profil illisible posé en base : rien, pas même la Lecture, malgré des permissions larges sur la ligne ; l’attribuer demande « toutes les capacités »', async () => {
    t = await team();
    const { alpha } = await alphaOf(t);
    const all = JSON.stringify([{ grant: { kind: 'all' }, scope: { kind: 'workspace' } }]);
    insertProfileRole(t, 'profil-illisible', 'Profil d’une version plus récente', '{"format":"project-os/access-profile","version":2,"cells":{"taches":"edit"}}', all);
    insertProfileRole(t, 'profil-casse', 'Profil cassé', 'pas du JSON', all);
    await t.reopen();
    const roles = await t.app.call('access.roles', {});
    for (const id of ['profil-illisible', 'profil-casse']) {
      const role = roles.find((r) => r.id === id)!;
      expect(role.profile, id).toBeNull();
      // Les permissions de la ligne ne sont pas servies : aucun lecteur ne peut les lire.
      expect(role.permissions, id).toEqual([]);
      await t.app.call('access.assign', { accountId: t.zoe.id, roleId: id, scope: { kind: 'project', projectId: alpha.id } });
      await t.app.call('access.assign', { accountId: t.zoe.id, roleId: id, scope: { kind: 'workspace' } });
    }
    await t.as(t.zoe.id);
    expect(await t.app.call('projects.list')).toEqual([]);
    await refused(t.app.call('projects.get', { id: alpha.id }));
    await refused(t.app.call('items.list', { projectId: alpha.id }));
    await refused(t.app.call('access.roles', {}));
    const zoe = await t.effective(t.zoe.id, alpha.id);
    expect([...zoe].filter(([, d]) => d === 'granted' || d === 'partial')).toEqual([]);
    expect(accessService(t.app.requireSession()).accountReach(t.zoe.id, alpha.id)).toBe('none');
    // Sophie n'est pas sa responsable ; et la responsable d'un compte à profil illisible ne lit rien non plus (essai du N+1).
  }, 120_000);

  it('ligne système portant en base des permissions larges (point d’avant, S0-D6) : seul le profil de base compte', async () => {
    t = await team();
    const { alpha, action } = await alphaOf(t);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'write' });
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.tom.id, level: 'read' });
    // Zoé devient la responsable (N+1) de Tom, qui est en Lecture.
    await t.as(t.admin.id);
    await t.app.call('access.updateAccount', { id: t.tom.id, rev: t.tom.rev, managerId: t.zoe.id });
    const all = JSON.stringify([{ grant: { kind: 'all' }, scope: { kind: 'workspace' } }]);
    // Trois formes : permissions d'avant avec la colonne vide (copie servie par un point d'avant) ; « tout » avec le profil
    // rempli ; « tout » avec une colonne illisible.
    t.db().run('UPDATE access_roles SET permissions = ?, profile = NULL WHERE id = ?', JSON.stringify(SHARING_ROLE_PERMISSIONS[SHARING_ROLE_IDS.write]), SHARING_ROLE_IDS.write);
    t.db().run('UPDATE access_roles SET permissions = ? WHERE id = ?', all, SHARING_ROLE_IDS.read);
    await t.reopen();
    const check = async () => {
      await t!.as(t!.paul.id);
      await refused(t!.app.call('items.delete', { id: action.id, rev: action.rev }));
      await refused(t!.app.call('access.roles', {}));
      await t!.as(t!.tom.id);
      await refused(t!.app.call('items.update', { id: action.id, rev: action.rev, title: 'Non' }));
      await refused(t!.app.call('people.list'));
      await refused(t!.app.call('access.roles', {}));
      // Le N+1 de Tom lit Alpha, jamais plus que Tom : pas la liste des personnes, même par une ligne système d'avant.
      await t!.as(t!.zoe.id);
      await t!.app.call('items.list', { projectId: alpha.id });
      await refused(t!.app.call('people.list'));
      await refused(t!.app.call('items.update', { id: action.id, rev: action.rev, title: 'Non' }));
      const roles = await (await t!.as(t!.admin.id), t!.app.call('access.roles', {}));
      for (const id of [SHARING_ROLE_IDS.read, SHARING_ROLE_IDS.write, DELETE_SHARING_ROLE_ID]) expect(roles.find((r) => r.id === id)!.permissions, id).toEqual([]);
      // Le réglage servi est celui du code, quoi que porte la colonne (vide, illisible, autre réglage).
      expect(roles.find((r) => r.id === SHARING_ROLE_IDS.read)!.profile).toEqual(BASE_PROFILES.read);
      expect(roles.find((r) => r.id === SHARING_ROLE_IDS.write)!.profile).toEqual(BASE_PROFILES.write);
      expect(roles.find((r) => r.id === DELETE_SHARING_ROLE_ID)!.profile).toEqual(BASE_PROFILES.delete);
    };
    await check();
    t.db().run('UPDATE access_roles SET permissions = ?, profile = ? WHERE id = ?', all, 'illisible', SHARING_ROLE_IDS.write);
    t.db().run('UPDATE access_roles SET permissions = ?, profile = ? WHERE id = ?', all, profileText({ taches: 'delete' }), SHARING_ROLE_IDS.read);
    t.db().run('UPDATE access_roles SET permissions = ? WHERE id = ?', all, DELETE_SHARING_ROLE_ID);
    await t.reopen();
    await check();
    // Paul change toujours une tâche : la ligne illisible d'un rôle système ne retire rien non plus.
    await t.as(t.paul.id);
    await t.app.call('items.update', { id: action.id, rev: action.rev, title: 'Toujours modifiable' });
  }, 120_000);

  it('N+1 : Sophie lit Alpha par Paul, jamais plus que lui — en Lecture sans la liste des personnes ; profil illisible : rien ; propriétaire : tout', async () => {
    t = await team();
    const { alpha } = await alphaOf(t);
    const sophieReads = async () => {
      await t!.as(t!.sophie.id);
      return (await t!.app.call('projects.list')).map((p) => p.name);
    };
    expect(await sophieReads()).toEqual([]);
    // Paul en Lecture : Sophie lit Alpha, pas la liste des personnes, ni l'assistant ; aucune écriture.
    await t.as(t.marc.id);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'read' });
    expect(await sophieReads()).toEqual(['Alpha']);
    await t.app.call('items.list', { projectId: alpha.id });
    await t.app.call('history.list', { projectId: alpha.id, limit: 10 });
    await refused(t.app.call('people.list'));
    let sophie = await t.effective(t.sophie.id, alpha.id);
    for (const m of ['people.list', ...ASSISTANT_READS, 'items.update', 'items.delete']) expect(sophie.get(m), m).toBe('denied');
    // Paul en Modification : Sophie lit aussi la liste des personnes (comme avant), toujours sans l'assistant ni écriture.
    await t.as(t.marc.id);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'write' });
    await t.as(t.sophie.id);
    await t.app.call('people.list');
    sophie = await t.effective(t.sophie.id, alpha.id);
    expect(sophie.get('people.list')).toBe('granted');
    for (const m of [...ASSISTANT_READS, 'items.update', 'items.delete']) expect(sophie.get(m), m).toBe('denied');
    await t.as(t.marc.id);
    expect((await t.app.call('access.projectShares', { projectId: alpha.id })).managerReaders).toEqual([{ accountId: t.sophie.id, name: 'Sophie', viaName: 'Paul' }]);
    // Paul n'a plus qu'un profil illisible : Sophie ne lit plus rien.
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'none' });
    insertProfileRole(t, 'profil-illisible', 'Profil illisible', '{"version":99}');
    await t.reopen();
    await t.app.call('access.assign', { accountId: t.paul.id, roleId: 'profil-illisible', scope: { kind: 'project', projectId: alpha.id } });
    expect(await sophieReads()).toEqual([]);
    await refused(t.app.call('projects.get', { id: alpha.id }));
  }, 120_000);

  it('un type qui change de rubrique entre deux appels, sans aucune écriture d’accès : les droits suivent au calcul suivant', async () => {
    t = await team();
    // Une méthode où le type « action » porte le trait des risques : il passe de la rubrique Tâches à la rubrique Risques.
    const draft = await t.app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.rubriques', name: 'Méthode où l’action est un risque' });
    const def: MethodDefinition = { ...draft.definition, objectTypes: draft.definition.objectTypes.map((o) => (o.key === 'action' ? { ...o, traits: ['risk'] } : o)) };
    await t.app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await t.app.call('methods.publish', { key: draft.key, version: draft.version });
    await t.as(t.marc.id);
    const alpha = await t.app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0' });
    const action = await t.app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action d’Alpha' });
    // Zoé : profil « Tâches en Modification », posé en base (aucun profil ordinaire n'est créable avant S3a-2a).
    insertProfileRole(t, 'profil-taches', 'Tâches', profileText({ taches: 'edit' }));
    await t.reopen();
    await t.app.call('access.assign', { accountId: t.zoe.id, roleId: 'profil-taches', scope: { kind: 'project', projectId: alpha.id } });
    await t.as(t.zoe.id);
    let current = await t.app.call('items.update', { id: action.id, rev: action.rev, title: 'Changée par Zoé' });
    const accessWrites = () => t!.db().get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind IN ('access_role', 'access_assignment', 'access_account')")!.n;
    const before = accessWrites();
    // La méthode du projet change (ce qu'écrit `projects.migrate` sur le projet), sans aucun appel au module des droits.
    t.db().run('UPDATE projects SET method_key = ?, method_version = ? WHERE id = ?', draft.key, draft.version, alpha.id);
    await refused(t.app.call('items.update', { id: current.id, rev: current.rev, title: 'Refusé : l’action est maintenant un risque' }));
    expect(await t.app.call('items.list', { projectId: alpha.id })).toHaveLength(1);
    // Retour à la méthode d'origine : le droit revient, toujours sans écriture d'accès.
    t.db().run('UPDATE projects SET method_key = ?, method_version = ? WHERE id = ?', 'builtin.simple', '1.3.0', alpha.id);
    current = await t.app.call('items.update', { id: current.id, rev: current.rev, title: 'De nouveau une tâche' });
    expect(current.title).toBe('De nouveau une tâche');
    expect(accessWrites()).toBe(before);
    // Un projet créé après l'attribution d'espace d'un profil y entre au calcul suivant.
    await t.as(t.admin.id);
    await t.app.call('access.assign', { accountId: t.tom.id, roleId: SHARING_ROLE_IDS.read, scope: { kind: 'workspace' } });
    await t.as(t.marc.id);
    const beta = await t.app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
    await t.as(t.tom.id);
    expect((await t.app.call('projects.list')).map((p) => p.name).sort()).toEqual(['Alpha', 'Bêta']);
    await t.app.call('items.list', { projectId: beta.id });
  }, 120_000);
});
