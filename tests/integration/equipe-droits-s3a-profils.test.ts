/**
 * EQUIPE-DROITS, S3a-2a, point 1 — les profils par les méthodes existantes (`access.createRole`, `access.updateRole`,
 * `access.deleteRole`, `access.shareProject`) : créer, changer, copier, donner, supprimer ; refus croisés du contrat ; rôles
 * système verrouillés ; pas d'élévation ; trace au Journal en mots de rubriques et de droits. Un poste, mode équipe, API réelles.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { BASE_PROFILES, DELETE_SHARING_ROLE_ID, SHARING_ROLE_IDS } from '../../src/core/access';
import type { AccessPermission, AccessProfile } from '../../src/core/contracts/api/access';
import { alphaOf, insertProfileRole, refused, rubricsOf, team, type Team } from './equipe-droits-s3a-monde';

let t: Team | undefined;
afterEach(() => {
  t?.env.cleanup();
  t = undefined;
});

const profile = (cells: AccessProfile['cells']): AccessProfile => ({ format: 'project-os/access-profile', version: 1, cells });
const CONTRIBUTEUR = profile({ taches: 'edit', risques: 'edit' });
const WS = { kind: 'workspace' } as const;
const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
const nature = (n: 'read' | 'write'): AccessPermission => ({ grant: { kind: 'nature', nature: n }, scope: WS });
const onProject = (projectId: string) => ({ kind: 'project', projectId }) as const;
const rolesTable = (team: Team): string => JSON.stringify(team.db().all('SELECT * FROM access_roles ORDER BY id'));
const assignmentsOf = (team: Team): string => JSON.stringify(team.db().all('SELECT * FROM access_assignments ORDER BY id'));
/** Traces du Journal sur les rôles et les attributions : action, résumé et changements, dans l'ordre. */
const traces = (team: Team, action: string): { summary: string; changes: string }[] =>
  team
    .db()
    .all<{ data: string; changes: string | null }>('SELECT data, changes FROM events WHERE action = ? ORDER BY seq', action)
    .map((r) => ({ summary: (JSON.parse(r.data) as { summary: string }).summary, changes: r.changes ?? '' }));
/** Aucune clé de rubrique ni de droit dans un texte du Journal (« jamais en clés »). */
function expectWordsOnly(text: string): void {
  expect(text).not.toMatch(/\b(taches|risques|decisions|pilotage|reunions|edit|delete|cells|project-os\/access-profile)\b/);
}

async function update(team: Team, id: string, title: string) {
  const rev = team.db().get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', id)!.rev;
  return team.app.call('items.update', { id, rev, title });
}
async function remove(team: Team, id: string) {
  const rev = team.db().get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', id)!.rev;
  return team.app.call('items.delete', { id, rev });
}
const deleted = (team: Team, id: string) => team.db().get<{ deleted_at: string | null }>('SELECT deleted_at FROM items WHERE id = ?', id)!.deleted_at !== null;

describe('S3a-2a, point 1 : un profil se crée, se donne, se change, se supprime', () => {
  it('Marc donne « Contributeur » à Paul sur Alpha : Paul change une tâche et un risque, pas le budget, ne supprime rien ; le profil changé, Paul change au calcul suivant ; supprimer un profil donné : CONFLICT', async () => {
    t = await team();
    const { alpha, task, risk, cost } = await rubricsOf(t);
    await t.as(t.admin.id);
    const created = await t.app.call('access.createRole', { name: 'Contributeur', description: 'Change les tâches et les risques.', profile: CONTRIBUTEUR });
    expect(created.profile).toEqual(CONTRIBUTEUR);
    expect(created.permissions).toEqual([]);
    // En base : permissions vides, réglage enregistré dans l'ordre des rubriques (mêmes octets sur tous les postes).
    expect(t.db().get('SELECT permissions, profile FROM access_roles WHERE id = ?', created.id)).toEqual({
      permissions: '[]',
      profile: '{"format":"project-os/access-profile","version":1,"cells":{"taches":"edit","risques":"edit"}}',
    });

    // Marc, propriétaire d'Alpha, le donne à Paul.
    await t.as(t.marc.id);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'profile', profileId: created.id });
    expect(t.db().all('SELECT role_id FROM access_assignments WHERE account_id = ? AND project_id = ?', t.paul.id, alpha.id)).toEqual([{ role_id: created.id }]);

    await t.as(t.paul.id);
    expect((await update(t, task.id, 'Tâche changée par Paul')).title).toBe('Tâche changée par Paul');
    expect((await update(t, risk.id, 'Risque changé par Paul')).title).toBe('Risque changé par Paul');
    await refused(update(t, cost.id, 'Refusé : le budget'));
    for (const id of [task.id, risk.id, cost.id]) {
      await refused(remove(t, id));
      expect(deleted(t, id)).toBe(false);
    }
    // Il lit tout le projet (la Lecture est comprise dans tout profil).
    expect(await t.app.call('items.list', { projectId: alpha.id })).toHaveLength(3);

    // L'administratrice change le profil : le budget passe en Modification. Paul change au calcul suivant, sans autre geste.
    await t.as(t.admin.id);
    const changed = await t.app.call('access.updateRole', { id: created.id, rev: created.rev, profile: profile({ taches: 'edit', risques: 'edit', budget: 'edit' }) });
    expect(changed.rev).toBe(created.rev + 1);
    expect(changed.profile?.cells).toEqual({ taches: 'edit', risques: 'edit', budget: 'edit' });
    await t.as(t.paul.id);
    expect((await update(t, cost.id, 'Dépense changée par Paul')).title).toBe('Dépense changée par Paul');
    await refused(remove(t, cost.id));
    // Retour : les tâches en Suppression, les risques en Lecture.
    await t.as(t.admin.id);
    const again = await t.app.call('access.updateRole', { id: created.id, rev: changed.rev, profile: profile({ taches: 'delete' }) });
    await t.as(t.paul.id);
    await refused(update(t, risk.id, 'Refusé : les risques sont en Lecture'));
    await refused(update(t, cost.id, 'Refusé : le budget est en Lecture'));
    await remove(t, task.id);
    expect(deleted(t, task.id)).toBe(true);

    // Supprimer un profil donné : CONFLICT, rien n'est supprimé ; retiré à Paul, il se supprime.
    await t.as(t.admin.id);
    const before = rolesTable(t);
    const e = await refused(t.app.call('access.deleteRole', { id: created.id, rev: again.rev }), 'CONFLICT');
    expect(e.message).toContain('« Contributeur »');
    expect(rolesTable(t)).toBe(before);
    // (Le retrait par l'onglet Partage — `level: 'none'` — est l'objet du point 2 : `equipe-droits-s3a-remplacement`.)
    const held = (await t.app.call('access.assignments')).find((a) => a.accountId === t!.paul.id && a.roleId === created.id)!;
    await t.app.call('access.unassign', { id: held.id });
    await t.app.call('access.deleteRole', { id: created.id, rev: again.rev });
    expect((await t.app.call('access.roles')).some((r) => r.id === created.id)).toBe(false);

    // Journal : qui a créé, changé, donné, retiré, supprimé — en mots de rubriques et de droits, avant et après, jamais en clés.
    const [made] = traces(t, 'access.role_created').filter((x) => x.summary.includes('Contributeur'));
    expect(made!.summary).toBe('Profil « Contributeur » créé : Lecture du projet entier ; Modification sur « Tâches », « Risques »');
    const updates = traces(t, 'access.role_updated').filter((x) => x.summary.includes('Contributeur'));
    expect(updates.map((u) => u.summary)).toEqual([
      'Profil « Contributeur » modifié ; avant : Lecture du projet entier ; Modification sur « Tâches », « Risques » ; après : Lecture du projet entier ; Modification sur « Tâches », « Risques », « Budget »',
      'Profil « Contributeur » modifié ; avant : Lecture du projet entier ; Modification sur « Tâches », « Risques », « Budget » ; après : Lecture du projet entier ; Suppression sur « Tâches »',
    ]);
    const given = traces(t, 'access.assigned').filter((x) => x.summary.includes('Contributeur'));
    expect(given.map((g) => g.summary)).toEqual(['Profil « Contributeur » donné à « Paul » sur le projet « Alpha » : Lecture du projet entier ; Modification sur « Tâches », « Risques »']);
    const taken = traces(t, 'access.unassigned').filter((x) => x.summary.includes('Contributeur'));
    expect(taken.map((g) => g.summary)).toEqual(['Profil « Contributeur » retiré à « Paul » sur le projet « Alpha » ; il donnait : Lecture du projet entier ; Suppression sur « Tâches »']);
    const [gone] = traces(t, 'access.role_deleted').filter((x) => x.summary.includes('Contributeur'));
    expect(gone!.summary).toBe('Profil « Contributeur » supprimé ; il donnait : Lecture du projet entier ; Suppression sur « Tâches »');
    for (const x of [made!, ...updates, ...given, ...taken, gone!]) {
      expectWordsOnly(x.summary);
      expectWordsOnly(x.changes);
    }
    // L'auteur de chaque trace est le compte qui a fait le geste.
    const actors = t.db().all<{ action: string; actor_name: string }>(`SELECT action, actor_name FROM events WHERE action IN ('access.role_created', 'access.assigned') AND data LIKE '%Contributeur%' ORDER BY seq`);
    expect(actors).toEqual([
      { action: 'access.role_created', actor_name: 'Nadia' },
      { action: 'access.assigned', actor_name: 'Marc' },
    ]);
  }, 120_000);

  it('refus croisés du contrat : `profile` sur un rôle d’avant, `permissions` sur un profil, profil et permissions ensemble ; rien n’est écrit', async () => {
    t = await team();
    await alphaOf(t);
    await t.as(t.admin.id);
    const legacy = await t.app.call('access.createRole', { name: 'Rôle d’avant', permissions: [nature('read')] });
    const contributeur = await t.app.call('access.createRole', { name: 'Contributeur', profile: CONTRIBUTEUR });
    const before = rolesTable(t);
    let e = await refused(t.app.call('access.updateRole', { id: legacy.id, rev: legacy.rev, profile: CONTRIBUTEUR }), 'VALIDATION');
    expect(e.message).toBe('Ce rôle n’est pas un profil : il porte des permissions, pas un réglage par rubrique.');
    e = await refused(t.app.call('access.updateRole', { id: contributeur.id, rev: contributeur.rev, permissions: [nature('write')] }), 'VALIDATION');
    expect(e.message).toBe('Ce rôle est un profil : il porte un réglage par rubrique, jamais des permissions.');
    await refused(t.app.call('access.updateRole', { id: contributeur.id, rev: contributeur.rev, permissions: [] }), 'VALIDATION');
    // Le schéma du contrat refuse avant le service.
    await refused(t.app.call('access.createRole', { name: 'Mélange', profile: CONTRIBUTEUR, permissions: [] } as never), 'VALIDATION');
    await refused(t.app.call('access.createRole', { name: 'Mélange', profile: CONTRIBUTEUR, fromPreset: 'observer' } as never), 'VALIDATION');
    await refused(t.app.call('access.createRole', { name: 'Mélange', profile: CONTRIBUTEUR, fromRole: legacy.id } as never), 'VALIDATION');
    await refused(t.app.call('access.updateRole', { id: contributeur.id, rev: contributeur.rev, profile: CONTRIBUTEUR, permissions: [] } as never), 'VALIDATION');
    await refused(t.app.call('access.createRole', { name: 'Inconnu', profile: { ...CONTRIBUTEUR, cells: { actions: 'edit' } } } as never), 'VALIDATION');
    // Un nom déjà pris : CONFLICT, pour un profil comme pour un rôle.
    await refused(t.app.call('access.createRole', { name: 'contributeur', profile: profile({}) }), 'CONFLICT');
    await refused(t.app.call('access.createRole', { name: 'Rôle d’avant', profile: profile({}) }), 'CONFLICT');
    expect(rolesTable(t)).toBe(before);
    // Changer le nom ou la description d'un profil ne touche pas son réglage ; un réglage identique n'écrit rien.
    const renamed = await t.app.call('access.updateRole', { id: contributeur.id, rev: contributeur.rev, name: 'Contributrice', description: 'Autre texte' });
    expect(renamed.profile).toEqual(CONTRIBUTEUR);
    const same = await t.app.call('access.updateRole', { id: contributeur.id, rev: renamed.rev, profile: profile({ risques: 'edit', taches: 'edit' }) });
    expect(same.rev).toBe(renamed.rev);
  }, 120_000);

  it('les rôles système restent verrouillés : ni réglage, ni nom, ni suppression', async () => {
    t = await team();
    await t.as(t.admin.id);
    const before = rolesTable(t);
    for (const id of [SHARING_ROLE_IDS.read, SHARING_ROLE_IDS.write, DELETE_SHARING_ROLE_ID, SHARING_ROLE_IDS.owner]) {
      const role = (await t.app.call('access.roles')).find((r) => r.id === id)!;
      const e = await refused(t.app.call('access.updateRole', { id, rev: role.rev, profile: BASE_PROFILES.delete }));
      expect(e.message).toBe('Ce rôle est un rôle système du partage de projet : il ne se modifie ni ne se supprime.');
      await refused(t.app.call('access.deleteRole', { id, rev: role.rev }));
    }
    expect(rolesTable(t)).toBe(before);
  }, 120_000);

  it('`shareProject` avec un profil : un `profileId` qui ne nomme pas un profil lisible est refusé (rôle d’avant, illisible, inconnu, propriétaire) ; rien n’est écrit', async () => {
    t = await team();
    const { alpha } = await alphaOf(t);
    await t.as(t.admin.id);
    const legacy = await t.app.call('access.createRole', { name: 'Rôle d’avant', permissions: [nature('read'), nature('write')] });
    insertProfileRole(t, 'profil-illisible', 'Venu de demain', '{"format":"project-os/access-profile","version":2,"cells":{}}');
    await t.reopen();
    await t.as(t.marc.id);
    const before = assignmentsOf(t);
    for (const profileId of [legacy.id, 'profil-illisible', '01999999-0000-7000-8000-000000000000', SHARING_ROLE_IDS.owner]) {
      const e = await refused(t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'profile', profileId }), 'VALIDATION');
      expect(e.message, profileId).toBe('Ce profil ne peut pas être donné : il est introuvable, illisible sur ce poste, ou ce n’est pas un profil.');
    }
    expect(assignmentsOf(t)).toBe(before);
    // Les trois profils de base se donnent aussi par leur identifiant.
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'profile', profileId: DELETE_SHARING_ROLE_ID });
    expect(t.db().all('SELECT role_id FROM access_assignments WHERE account_id = ? AND project_id = ?', t.paul.id, alpha.id)).toEqual([{ role_id: DELETE_SHARING_ROLE_ID }]);
    // Le propriétaire ne reçoit pas de profil ; un compte désactivé non plus.
    await refused(t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.marc.id, level: 'profile', profileId: DELETE_SHARING_ROLE_ID }), 'CONFLICT');
    await t.as(t.admin.id);
    const tom = (await t.app.call('access.accounts')).find((a) => a.id === t!.tom.id)!;
    await t.app.call('access.updateAccount', { id: tom.id, rev: tom.rev, active: false });
    await t.as(t.marc.id);
    await refused(t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.tom.id, level: 'profile', profileId: DELETE_SHARING_ROLE_ID }), 'VALIDATION');
  }, 120_000);
});

describe('S3a-2a, point 1 : le N+1 d’un compte à profil donné par l’onglet Partage', () => {
  it('Sophie lit Alpha dès que Paul y a « Contributeur », jamais plus que lui : aucune écriture ; le profil retiré, elle ne lit plus', async () => {
    t = await team();
    const { alpha, task } = await rubricsOf(t);
    await t.as(t.admin.id);
    const contributeur = await t.app.call('access.createRole', { name: 'Contributeur', profile: CONTRIBUTEUR });
    await t.as(t.sophie.id);
    await refused(t.app.call('items.list', { projectId: alpha.id }));
    await t.as(t.marc.id);
    const view = await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'profile', profileId: contributeur.id });
    expect(view.managerReaders).toEqual([{ accountId: t.sophie.id, name: 'Sophie', viaName: 'Paul' }]);
    await t.as(t.sophie.id);
    expect(await t.app.call('items.list', { projectId: alpha.id })).toHaveLength(3);
    await refused(update(t, task.id, 'Refusé : Sophie ne fait que lire'));
    await refused(remove(t, task.id));
    // Jamais plus que Paul : chaque capacité que Sophie tient sur Alpha, Paul la tient aussi.
    const sophie = await t.effective(t.sophie.id, alpha.id);
    const paul = await t.effective(t.paul.id, alpha.id);
    const more = [...sophie].filter(([method, decision]) => decision === 'granted' && paul.get(method) === 'denied').map(([method]) => method);
    expect(more).toEqual([]);
    await t.as(t.marc.id);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'none' });
    await t.as(t.sophie.id);
    await refused(t.app.call('items.list', { projectId: alpha.id }));
  }, 120_000);
});

describe('S3a-2a, point 1 : pas d’élévation à la création et au changement d’un profil', () => {
  it('Zoé ne tient que « Modifier un rôle » : elle ne passe pas « Contributeur » en Suppression, ni en rien d’autre ; refus inscrit, ligne inchangée', async () => {
    t = await team();
    await alphaOf(t);
    await t.as(t.admin.id);
    const contributeur = await t.app.call('access.createRole', { name: 'Contributeur', profile: CONTRIBUTEUR });
    const editor = await t.app.call('access.createRole', { name: 'Change les rôles', permissions: [cap('access.updateRole'), cap('access.createRole'), cap('access.roles')] });
    await t.app.call('access.assign', { accountId: t.zoe.id, roleId: editor.id, scope: WS });
    const before = rolesTable(t);
    await t.as(t.zoe.id);
    for (const cells of [{ taches: 'delete', risques: 'delete' }, { taches: 'edit', risques: 'edit', budget: 'edit' }, { taches: 'edit' }, {}] as AccessProfile['cells'][]) {
      const e = await refused(t.app.call('access.updateRole', { id: contributeur.id, rev: contributeur.rev, profile: profile(cells) }));
      expect((e.details as { reason?: string }).reason, JSON.stringify(cells)).toBe('delegation');
      expect(e.message).toContain('Pas d’élévation de privilèges');
    }
    // Créer un profil, même en Lecture seule : refusé aussi (elle ne lit pas l'espace).
    let e = await refused(t.app.call('access.createRole', { name: 'Lecteur', profile: profile({}) }));
    expect((e.details as { reason?: string }).reason).toBe('delegation');
    e = await refused(t.app.call('access.createRole', { name: 'Copie', fromRole: contributeur.id }));
    expect((e.details as { reason?: string }).reason).toBe('delegation');
    expect(rolesTable(t)).toBe(before);
    expect(t.db().get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied' AND entity_id = 'access.updateRole'`)!.n).toBeGreaterThanOrEqual(1);
    // Elle change toujours le nom (aucun droit n'est touché).
    expect((await t.app.call('access.updateRole', { id: contributeur.id, rev: contributeur.rev, name: 'Contributrice' })).name).toBe('Contributrice');
  }, 120_000);

  it('Zoé lit tout l’espace sans y écrire : elle crée un profil en Lecture, jamais un profil qui porte une case ; avec les écritures de l’espace, elle le peut', async () => {
    t = await team();
    await alphaOf(t);
    await t.as(t.admin.id);
    const reader = await t.app.call('access.createRole', { name: 'Lit et gère les rôles', permissions: [nature('read'), cap('access.updateRole'), cap('access.createRole'), cap('access.roles')] });
    const zoeReads = await t.app.call('access.assign', { accountId: t.zoe.id, roleId: reader.id, scope: WS });
    await t.as(t.zoe.id);
    const lecteur = await t.app.call('access.createRole', { name: 'Lecteur', profile: profile({}) });
    expect(lecteur.profile).toEqual(profile({}));
    const before = rolesTable(t);
    for (const cells of [{ taches: 'edit' }, { budget: 'delete' }] as AccessProfile['cells'][]) {
      let e = await refused(t.app.call('access.createRole', { name: 'Plus large que moi', profile: profile(cells) }));
      expect((e.details as { reason?: string }).reason).toBe('delegation');
      e = await refused(t.app.call('access.updateRole', { id: lecteur.id, rev: lecteur.rev, profile: profile(cells) }));
      expect((e.details as { reason?: string }).reason).toBe('delegation');
    }
    expect(rolesTable(t)).toBe(before);
    // La lecture limitée à un projet ne suffit pas : un profil se donne sur tout projet.
    await t.as(t.admin.id);
    await t.app.call('access.unassign', { id: zoeReads.id });
    const narrow = await t.app.call('access.createRole', { name: 'Gère les rôles', permissions: [cap('access.updateRole'), cap('access.createRole'), cap('access.roles')] });
    await t.app.call('access.assign', { accountId: t.zoe.id, roleId: narrow.id, scope: WS });
    const alphaId = t.db().get<{ id: string }>('SELECT id FROM projects')!.id;
    const wide = await t.app.call('access.createRole', { name: 'Lit et écrit', permissions: [nature('read'), nature('write')] });
    const onAlpha = await t.app.call('access.assign', { accountId: t.zoe.id, roleId: wide.id, scope: onProject(alphaId) });
    await t.as(t.zoe.id);
    await refused(t.app.call('access.createRole', { name: 'Seulement Alpha', profile: CONTRIBUTEUR }));
    await refused(t.app.call('access.createRole', { name: 'Seulement Alpha', profile: profile({}) }));
    // Avec les lectures et les écritures de tout l'espace (ce que donnait « Partage : Modification » d'avant), elle le peut.
    await t.as(t.admin.id);
    await t.app.call('access.unassign', { id: onAlpha.id });
    await t.app.call('access.assign', { accountId: t.zoe.id, roleId: wide.id, scope: WS });
    await t.as(t.zoe.id);
    const made = await t.app.call('access.createRole', { name: 'Contributeur', profile: CONTRIBUTEUR });
    expect((await t.app.call('access.updateRole', { id: made.id, rev: made.rev, profile: profile({ taches: 'delete' }) })).profile?.cells).toEqual({ taches: 'delete' });
  }, 120_000);
});

describe('S3a-2a, point 1 : copier un profil', () => {
  it('`fromRole` d’un profil copie son réglage ; copier un profil de base donne un profil ordinaire ; un profil illisible ne se copie pas ; jamais avec des permissions', async () => {
    t = await team();
    await alphaOf(t);
    await t.as(t.admin.id);
    const contributeur = await t.app.call('access.createRole', { name: 'Contributeur', description: 'Change les tâches et les risques.', profile: CONTRIBUTEUR });
    const copy = await t.app.call('access.createRole', { name: 'Contributeur (copie)', fromRole: contributeur.id });
    expect(copy.profile).toEqual(CONTRIBUTEUR);
    expect(copy.permissions).toEqual([]);
    expect(copy.description).toBe('Change les tâches et les risques.');
    expect(copy.id).not.toBe(contributeur.id);
    // La copie est indépendante : la changer ne change pas l'original.
    await t.app.call('access.updateRole', { id: copy.id, rev: copy.rev, profile: profile({ budget: 'edit' }) });
    expect((await t.app.call('access.roles')).find((r) => r.id === contributeur.id)!.profile).toEqual(CONTRIBUTEUR);

    // Copier un profil de base : un profil ordinaire, qui se change et se supprime.
    for (const [id, base] of [[SHARING_ROLE_IDS.read, BASE_PROFILES.read], [SHARING_ROLE_IDS.write, BASE_PROFILES.write], [DELETE_SHARING_ROLE_ID, BASE_PROFILES.delete]] as const) {
      const ordinary = await t.app.call('access.createRole', { name: `Copie de ${id}`, fromRole: id });
      expect(ordinary.profile).toEqual(base);
      expect(ordinary.permissions).toEqual([]);
      const renamed = await t.app.call('access.updateRole', { id: ordinary.id, rev: ordinary.rev, profile: profile({ taches: 'edit' }) });
      await t.app.call('access.deleteRole', { id: ordinary.id, rev: renamed.rev });
    }
    expect(traces(t, 'access.role_created').find((x) => x.summary.includes('Contributeur (copie)'))!.summary).toBe(
      'Profil « Contributeur (copie) » créé (copie du profil « Contributeur ») : Lecture du projet entier ; Modification sur « Tâches », « Risques »',
    );

    // Illisible : refus ; avec des permissions ou un préréglage : refus ; rien n'est écrit.
    insertProfileRole(t, 'profil-illisible', 'Venu de demain', 'pas du JSON');
    await t.reopen();
    const before = rolesTable(t);
    let e = await refused(t.app.call('access.createRole', { name: 'Copie illisible', fromRole: 'profil-illisible' }), 'VALIDATION');
    expect(e.message).toBe('Ce profil est illisible sur ce poste : il ne se copie pas.');
    e = await refused(t.app.call('access.createRole', { name: 'Copie élargie', fromRole: contributeur.id, permissions: [{ grant: { kind: 'all' }, scope: WS }] }), 'VALIDATION');
    expect(e.message).toBe('Un profil se copie avec son réglage seul, sans permissions ni préréglage.');
    await refused(t.app.call('access.createRole', { name: 'Copie élargie', fromRole: contributeur.id, permissions: [] }), 'VALIDATION');
    expect(rolesTable(t)).toBe(before);
    // Un rôle d'avant et « Partage : Propriétaire » se copient comme avant (permissions).
    const legacy = await t.app.call('access.createRole', { name: 'Rôle d’avant', permissions: [nature('read')] });
    const legacyCopy = await t.app.call('access.createRole', { name: 'Copie d’avant', fromRole: legacy.id });
    expect(legacyCopy.profile).toBeUndefined();
    expect(legacyCopy.permissions).toEqual([nature('read')]);
  }, 120_000);
});
