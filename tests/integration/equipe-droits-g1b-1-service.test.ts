/**
 * EQUIPE-DROITS, G1b-1 — la grille fine lue par le vrai service, sur un poste (D-274 ; fiche EQUIPE-DROITS, tranche G1b-1).
 * Rien n'écrit encore une grille (la garde `UNSUPPORTED` du contrat G0 reste) : elle est **posée par SQL** dans
 * `access_assignments`, puis l'état d'accès est relu (création d'un compte « Sonde », précédent de `partage-projet.test.ts`).
 *
 * Carla administre l'espace et tient Alpha et Bêta. Paul a un accès personnalisé à Alpha ; Sophie est sa N+1 ; Tom est en
 * Lecture sur Alpha ; Nadia lit tout l'espace ; Hugo est désactivé.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { accessService } from '../../src/backend/modules/access';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { CUSTOM_SHARING_ROLE_ID, CUSTOM_SHARING_ROLE_NAME, GRID_ELEMENT_LINES, SHARING_ROLE_IDS } from '../../src/core/access';
import { ACCESS_GRID_FORMAT, ACCESS_GRID_LINES, type AccessGrid, type AccessGridLineKey, type AccessLevel } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { RECOMMENDED_RISK_TYPE, withRecommendedRisks } from '../../src/core/risks';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function refused(p: Promise<unknown>, code = 'FORBIDDEN'): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect((e as PosError).code).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

const cellsOf = (cells: Partial<Record<AccessGridLineKey, AccessLevel>>): AccessGrid => ({ format: ACCESS_GRID_FORMAT, version: 1, cells });
const ALL_VIEW = Object.fromEntries(ACCESS_GRID_LINES.map((l) => [l.key, 'view'])) as AccessGrid['cells'];
const TEN_EDIT = Object.fromEntries(GRID_ELEMENT_LINES.map((l) => [l, 'edit'])) as AccessGrid['cells'];

async function team() {
  env = testEnv();
  const app = env.makeApp({ defaultUserName: 'Carla', modules: BACKEND_MODULES });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const carla = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const as = (accountId: string) => app.call('access.selectAccount', { accountId });
  // Méthode d'essai : la méthode simple, avec les risques et le budget recommandés (types `risque`, `ligne_budgetaire`).
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.g1b', name: 'Méthode de G1b' });
  const def: MethodDefinition = withRecommendedFinance(withRecommendedRisks(draft.definition));
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  const account = (name: string) => app.call('access.createAccount', { name });
  const sophie = await account('Sophie');
  const paul = await account('Paul');
  const tom = await account('Tom');
  const nadia = await account('Nadia');
  const hugo = await account('Hugo');
  await app.call('access.updateAccount', { id: paul.id, rev: paul.rev, managerId: sophie.id });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'test.g1b' });
  const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'test.g1b' });
  const item = (projectId: string, typeKey: string, title: string, fields: Record<string, string> = {}) => app.call('items.create', { projectId, typeKey, title, fields });
  const action = await item(alpha.id, 'action', 'Action d’Alpha');
  const risk = await item(alpha.id, 'risque', 'Risque d’Alpha', { probabilite: 'probable', impact: 'fort' });
  const meeting = await item(alpha.id, 'reunion', 'Réunion d’Alpha', { date_reunion: '2026-12-02' });
  const line = await item(alpha.id, 'ligne_budgetaire', 'Ligne d’Alpha');
  const betaAction = await item(beta.id, 'action', 'Action de Bêta');
  await app.call('access.shareProject', { projectId: alpha.id, accountId: tom.id, level: 'read' });
  const reader = await app.call('access.createRole', { name: 'Lecteur de l’espace', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await app.call('access.assign', { accountId: nadia.id, roleId: reader.id, scope: { kind: 'workspace' } });

  const db = () => app.requireSession().db;
  let probes = 0;
  /** Relit l'état d'accès après une écriture directe en base (aucune méthode ne le fait sans écrire). */
  const reload = async () => {
    await as(carla.id);
    await account(`Sonde ${++probes}`);
  };
  /** Pose (ou remplace) par SQL l'attribution à grille d'un compte ; `raw` : texte de la colonne tel quel. */
  const setGrid = async (accountId: string, projectId: string, raw: string | null, opts: { roleId?: string; scopeKind?: 'project' | 'workspace' } = {}) => {
    const roleId = opts.roleId ?? CUSTOM_SHARING_ROLE_ID;
    db().run('DELETE FROM access_assignments WHERE account_id = ? AND role_id = ?', accountId, roleId);
    db().run(
      `INSERT INTO access_assignments (id, account_id, role_id, scope_kind, project_id, created_at, created_by, grid) VALUES (?, ?, ?, ?, ?, '2026-12-01T00:00:00.000Z', 'essai', ?)`,
      `grille-${accountId}`,
      accountId,
      roleId,
      opts.scopeKind ?? 'project',
      opts.scopeKind === 'workspace' ? '' : projectId,
      raw,
    );
    await reload();
  };
  const grid = (accountId: string, cells: Partial<Record<AccessGridLineKey, AccessLevel>>, projectId = alpha.id) => setGrid(accountId, projectId, JSON.stringify(cellsOf(cells)));
  const assignmentOf = async (accountId: string) => {
    await as(carla.id);
    return (await app.call('access.assignments')).find((a) => a.accountId === accountId && a.roleId === CUSTOM_SHARING_ROLE_ID);
  };
  const access = () => accessService(app.requireSession());
  return { app, as, db, reload, setGrid, grid, assignmentOf, access, carla, sophie, paul, tom, nadia, hugo, alpha, beta, action, risk, meeting, line, betaAction, reader };
}

const can = async (p: Promise<unknown>) => {
  try {
    await p;
    return true;
  } catch (e) {
    if ((e as PosError).code === 'FORBIDDEN' || (e as PosError).code === 'NOT_FOUND') return false;
    throw e;
  }
};

describe('G1b-1 : migration `access.0005_custom_grid`', () => {
  it('colonne `grid` vide partout ; rôle système « Partage : Personnalisé », sans permission, à identifiant fixe ; quatre rôles système', async () => {
    const t = await team();
    expect(t.db().all<{ grid: string | null }>('SELECT grid FROM access_assignments').every((r) => r.grid === null)).toBe(true);
    const row = t.db().get<{ name: string; permissions: string; rev: number; created_by: string; from_preset: string | null }>('SELECT name, permissions, rev, created_by, from_preset FROM access_roles WHERE id = ?', CUSTOM_SHARING_ROLE_ID);
    expect(row).toEqual({ name: CUSTOM_SHARING_ROLE_NAME, permissions: '[]', rev: 1, created_by: 'système', from_preset: null });
    const roles = await t.app.call('access.roles');
    expect(roles.filter((r) => r.id.startsWith('systeme-')).map((r) => r.id).sort()).toEqual(['systeme-lecture', 'systeme-modification', 'systeme-personnalise', 'systeme-proprietaire']);
    expect(roles.find((r) => r.id === CUSTOM_SHARING_ROLE_ID)!.permissions).toEqual([]);
  });
});

describe('G1b-1 : lecture d’une attribution à grille (C6)', () => {
  it('grille comprise : rendue sur l’attribution du rôle personnalisé, de portée projet ; `null` partout ailleurs', async () => {
    const t = await team();
    await t.grid(t.paul.id, { actions: 'view', budget: 'edit', temps: 'validate' });
    expect((await t.assignmentOf(t.paul.id))!.grid).toEqual(cellsOf({ actions: 'view', budget: 'edit', temps: 'validate' }));
    for (const a of (await t.app.call('access.assignments')).filter((x) => x.roleId !== CUSTOM_SHARING_ROLE_ID)) expect(a.grid ?? null, a.id).toBeNull();
  });

  it('version 2, sujet inconnu, texte illisible, colonne vide : `grid` rendue `null`, aucun droit, réception `none`', async () => {
    const t = await team();
    const cases: [string, string | null][] = [
      ['version 2', JSON.stringify({ format: ACCESS_GRID_FORMAT, version: 2, cells: ALL_VIEW })],
      ['sujet inconnu', JSON.stringify({ format: ACCESS_GRID_FORMAT, version: 1, cells: { ...ALL_VIEW, inconnu: 'view' } })],
      ['texte illisible', '{"format":'],
      ['colonne vide', null],
    ];
    for (const [label, raw] of cases) {
      await t.setGrid(t.paul.id, t.alpha.id, raw);
      expect((await t.assignmentOf(t.paul.id))!.grid ?? null, label).toBeNull();
      await t.as(t.paul.id);
      expect(await t.app.call('projects.list'), label).toEqual([]);
      await refused(t.app.call('projects.get', { id: t.alpha.id }));
      await refused(t.app.call('items.get', { id: t.action.id }));
      expect(t.access().accountReach(t.paul.id, t.alpha.id), label).toBe('none');
      expect(t.access().accountReadsProject(t.paul.id, t.alpha.id), label).toBe(false);
    }
  });

  it('(m3) une grille écrite sur une attribution d’un autre rôle, ou de portée espace, n’est ni rendue ni compilée', async () => {
    const t = await team();
    // Tom garde sa Lecture ; une grille « tout sur Modifier » collée par SQL sur sa ligne de Lecture ne lui donne rien de plus.
    t.db().run('UPDATE access_assignments SET grid = ? WHERE account_id = ? AND role_id = ?', JSON.stringify(cellsOf({ ...TEN_EDIT, projet: 'edit' })), t.tom.id, SHARING_ROLE_IDS.read);
    await t.reload();
    expect((await t.app.call('access.assignments')).find((a) => a.accountId === t.tom.id)!.grid ?? null).toBeNull();
    await t.as(t.tom.id);
    expect((await t.app.call('items.get', { id: t.risk.id })).title).toBe('Risque d’Alpha');
    await refused(t.app.call('items.update', { id: t.action.id, rev: t.action.rev, title: 'Changée' }));
    // Rôle personnalisé de portée espace : rien.
    await t.setGrid(t.paul.id, t.alpha.id, JSON.stringify(cellsOf(ALL_VIEW)), { scopeKind: 'workspace' });
    expect((await t.assignmentOf(t.paul.id))!.grid ?? null).toBeNull();
    await t.as(t.paul.id);
    expect(await t.app.call('projects.list')).toEqual([]);
    await refused(t.app.call('projects.get', { id: t.alpha.id }));
  });
});

describe('G1b-1 : la grille décide, par le vrai service', () => {
  it('Paul (Actions : Voir ; Budget : Modifier ; Temps : Valider) : lit une action, pas un risque ni une réunion ; écrit une ligne de budget ; rien sur Bêta', async () => {
    const t = await team();
    await t.grid(t.paul.id, { actions: 'view', budget: 'edit', temps: 'validate' });
    await t.as(t.paul.id);
    expect((await t.app.call('items.get', { id: t.action.id })).title).toBe('Action d’Alpha');
    expect(await can(t.app.call('items.get', { id: t.risk.id }))).toBe(false);
    expect(await can(t.app.call('items.get', { id: t.meeting.id }))).toBe(false);
    expect(await can(t.app.call('meetings.get', { meetingId: t.meeting.id }))).toBe(false);
    expect((await t.app.call('items.update', { id: t.line.id, rev: t.line.rev, title: 'Ligne changée par Paul' })).title).toBe('Ligne changée par Paul');
    await refused(t.app.call('items.update', { id: t.action.id, rev: t.action.rev, title: 'Changée' }));
    await refused(t.app.call('items.create', { projectId: t.alpha.id, typeKey: 'action', title: 'Intruse' }));
    expect(await can(t.app.call('projects.get', { id: t.beta.id }))).toBe(false);
    expect(await can(t.app.call('items.get', { id: t.betaAction.id }))).toBe(false);
    await refused(t.app.call('portfolio.dependencies', { today: '2026-12-01' }));
    await refused(t.app.call('access.accounts'));
    // L'aperçu de ses permissions nomme le rôle système, jamais un rôle fabriqué.
    const mine = await t.app.call('access.myPermissions', { projectId: t.alpha.id });
    const get = mine.capabilities.find((c) => c.method === 'projects.columnValues')!;
    expect(get.reasons.map((r) => r.roleName)).toEqual([CUSTOM_SHARING_ROLE_NAME]);
  });

  it('C8 : Sophie, N+1 de Paul, ne lit pas Alpha, même avec tout sur Voir ; l’onglet Partage ne la nomme pas', async () => {
    const t = await team();
    await t.grid(t.paul.id, ALL_VIEW);
    await t.as(t.paul.id);
    expect((await t.app.call('items.get', { id: t.risk.id })).title).toBe('Risque d’Alpha');
    await t.as(t.sophie.id);
    expect(await t.app.call('projects.list')).toEqual([]);
    await refused(t.app.call('projects.get', { id: t.alpha.id }));
    expect(await can(t.app.call('items.get', { id: t.action.id }))).toBe(false);
    expect(t.access().accountReach(t.sophie.id, t.alpha.id)).toBe('none');
    await t.as(t.carla.id);
    expect((await t.app.call('access.projectShares', { projectId: t.alpha.id })).managerReaders).toEqual([]);
  });

  it('C7 : Nadia lit tout l’espace et a une grille sur Alpha → elle lit tout Alpha, et y modifie ce que la grille dit', async () => {
    const t = await team();
    await t.grid(t.nadia.id, { risques: 'edit' });
    await t.as(t.nadia.id);
    expect((await t.app.call('items.get', { id: t.meeting.id })).title).toBe('Réunion d’Alpha');
    expect((await t.app.call('items.get', { id: t.betaAction.id })).title).toBe('Action de Bêta');
    expect((await t.app.call('items.update', { id: t.risk.id, rev: t.risk.rev, title: 'Risque revu par Nadia' })).title).toBe('Risque revu par Nadia');
    await refused(t.app.call('items.update', { id: t.action.id, rev: t.action.rev, title: 'Changée' }));
    expect(t.access().accountReach(t.nadia.id, t.alpha.id)).toBe('entire');
    expect(t.access().accountReadsProject(t.nadia.id, t.alpha.id)).toBe(true);
  });

  it('rien d’écrit : après mille décisions, `access_roles.permissions` du rôle personnalisé vaut toujours `[]`, et aucune ligne n’est ajoutée', async () => {
    const t = await team();
    await t.grid(t.paul.id, { actions: 'view', budget: 'edit', temps: 'validate' });
    const count = () => [t.db().get<{ n: number }>('SELECT COUNT(*) AS n FROM access_roles')!.n, t.db().get<{ n: number }>('SELECT COUNT(*) AS n FROM access_assignments')!.n];
    const before = count();
    await t.as(t.paul.id);
    for (let i = 0; i < 250; i++) {
      await t.app.call('items.get', { id: t.action.id });
      await t.app.call('projects.get', { id: t.alpha.id });
      expect(t.access().accountReadsProject(t.paul.id, t.alpha.id)).toBe(false);
      expect(await can(t.app.call('items.get', { id: t.risk.id }))).toBe(false);
    }
    expect(t.db().get<{ permissions: string }>('SELECT permissions FROM access_roles WHERE id = ?', CUSTOM_SHARING_ROLE_ID)!.permissions).toBe('[]');
    expect(count()).toEqual(before);
    await t.as(t.carla.id);
    expect((await t.app.call('access.roles')).find((r) => r.id === CUSTOM_SHARING_ROLE_ID)!.permissions).toEqual([]);
  });
});

describe('G1b-1 : mémo de la grille compilée et méthode du projet', () => {
  it('Carla ajoute un type à trait `risk` à la méthode d’Alpha (nouvelle version, projet migré) : couvert, ou fermé, selon la grille, dans la même session', async () => {
    const t = await team();
    await t.grid(t.paul.id, { risques: 'view' });
    await t.as(t.paul.id);
    expect((await t.app.call('items.get', { id: t.risk.id })).title).toBe('Risque d’Alpha');
    // Nouvelle version de la méthode : un second type de risque (« Aléa »). Aucune écriture d'accès après ce changement de compte.
    await t.as(t.carla.id);
    expect(t.access().accountReadsItem(t.paul.id, t.risk.id)).toBe(true);
    const current = (await t.app.call('projects.get', { id: t.alpha.id })).project;
    const next = await t.app.call('methods.createDraft', { from: { key: 'test.g1b', version: current.methodVersion } });
    const definition: MethodDefinition = structuredClone(next.definition);
    definition.objectTypes.push({ ...structuredClone(RECOMMENDED_RISK_TYPE), key: 'alea', label: 'Aléa', pluralLabel: 'Aléas', refPrefix: 'AL' });
    await t.app.call('methods.updateDraft', { key: next.key, version: next.version, definition });
    await t.app.call('methods.publish', { key: next.key, version: next.version });
    await t.app.call('projects.migrate', { id: t.alpha.id, rev: current.rev, toVersion: next.version });
    const alea = await t.app.call('items.create', { projectId: t.alpha.id, typeKey: 'alea', title: 'Aléa d’Alpha', fields: { probabilite: 'probable', impact: 'fort' } });
    // « Risques : Voir » couvre le type ajouté, sans rouvrir l'espace et **sans aucune écriture d'accès** depuis le réglage
    // (changer de compte en serait une, qui relirait l'état) : décision du service pour le compte de Paul, Carla étant choisie.
    expect(t.access().accountReadsItem(t.paul.id, alea.id)).toBe(true);
    expect(t.access().accountReadsItem(t.paul.id, t.risk.id)).toBe(true);
    expect(t.access().accountReadsItem(t.paul.id, t.action.id)).toBe(false);
    await t.app.call('access.selectAccount', { accountId: t.paul.id });
    expect((await t.app.call('items.get', { id: alea.id })).title).toBe('Aléa d’Alpha');
    await refused(t.app.call('items.update', { id: alea.id, rev: alea.rev, title: 'Changé' }));
    // Fermé selon la grille : « Risques : Aucun » (grille reposée), le type ajouté reste fermé comme l'autre.
    await t.grid(t.paul.id, { actions: 'view' });
    await t.as(t.paul.id);
    expect(await can(t.app.call('items.get', { id: alea.id }))).toBe(false);
    expect(await can(t.app.call('items.get', { id: t.risk.id }))).toBe(false);
  });
});

describe('G1b-1 : verrous du rôle système « Partage : Personnalisé »', () => {
  it('modifier, supprimer ou attribuer par `access.assign` : refus, rien d’écrit', async () => {
    const t = await team();
    const role = (await t.app.call('access.roles')).find((r) => r.id === CUSTOM_SHARING_ROLE_ID)!;
    const rows = () => JSON.stringify([t.db().all('SELECT * FROM access_roles ORDER BY id'), t.db().all('SELECT * FROM access_assignments ORDER BY id')]);
    const before = rows();
    await refused(t.app.call('access.updateRole', { id: role.id, rev: role.rev, permissions: [{ grant: { kind: 'all' }, scope: { kind: 'workspace' } }] }));
    await refused(t.app.call('access.updateRole', { id: role.id, rev: role.rev, name: 'Autre nom' }));
    await refused(t.app.call('access.deleteRole', { id: role.id, rev: role.rev }));
    const e = await refused(t.app.call('access.assign', { accountId: t.paul.id, roleId: role.id, scope: { kind: 'project', projectId: t.alpha.id } }));
    expect(e.message).toMatch(/onglet Partage/);
    await refused(t.app.call('access.assign', { accountId: t.paul.id, roleId: role.id, scope: { kind: 'workspace' } }));
    expect(rows()).toBe(before);
    // Rien d'ouvert : la garde du contrat G0 reste.
    await refused(t.app.call('access.shareProject', { projectId: t.alpha.id, accountId: t.paul.id, level: 'custom', grid: cellsOf({ actions: 'view' }) }), 'UNSUPPORTED');
    expect(rows()).toBe(before);
  });
});

describe('G1b-1 : réception et point (`accountReach`, `accountReadsProject`)', () => {
  it('un sujet sur Aucun → `partial`, le point ne sert pas le projet entier ; seize sujets au moins sur Voir → `entire` ; Hugo, désactivé → `none`', async () => {
    const t = await team();
    await t.grid(t.paul.id, { ...ALL_VIEW, risques: 'none' });
    expect(t.access().accountReach(t.paul.id, t.alpha.id)).toBe('partial');
    expect(t.access().accountReadsProject(t.paul.id, t.alpha.id)).toBe(false);
    expect(t.access().accountReach(t.paul.id, t.beta.id)).toBe('none');
    await t.grid(t.paul.id, ALL_VIEW);
    expect(t.access().accountReach(t.paul.id, t.alpha.id)).toBe('entire');
    expect(t.access().accountReadsProject(t.paul.id, t.alpha.id)).toBe(true);
    expect(t.access().accountReadsProject(t.paul.id, t.beta.id)).toBe(false);
    await t.grid(t.hugo.id, ALL_VIEW);
    const hugo = (await t.app.call('access.accounts')).find((a) => a.id === t.hugo.id)!;
    await t.app.call('access.updateAccount', { id: hugo.id, rev: hugo.rev, active: false });
    expect(t.access().accountReach(t.hugo.id, t.alpha.id)).toBe('none');
    expect(t.access().accountReadsProject(t.hugo.id, t.alpha.id)).toBe(false);
    // Témoins : Tom en Lecture et Carla, propriétaire, gardent la règle d'aujourd'hui.
    expect(t.access().accountReadsProject(t.tom.id, t.alpha.id)).toBe(true);
    expect(t.access().accountReadsProject(t.carla.id, t.alpha.id)).toBe(true);
    expect(t.access().accountReadsProject(t.tom.id, t.beta.id)).toBe(false);
  });

  it('dépôt d’un contenu au point (`accountWritesInProject`, règle de l’essai 3 de `sync-depot-ecrivain-limite`) : Paul, grille vide, a ses propres heures sur Alpha', async () => {
    const t = await team();
    await t.grid(t.paul.id, {});
    // Résultat dit, rien d'élargi : la seule écriture d'une grille vide est « ses propres heures » (réponse 15), sur Alpha.
    expect(t.access().accountWritesInProject(t.paul.id, t.alpha.id)).toBe(true);
    expect(t.access().accountWritesInProject(t.paul.id, t.beta.id)).toBe(false);
    await t.setGrid(t.paul.id, t.alpha.id, '{"format":');
    expect(t.access().accountWritesInProject(t.paul.id, t.alpha.id)).toBe(false);
    expect(t.access().accountWritesInProject(t.tom.id, t.alpha.id)).toBe(false);
  });
});

describe('G1b-1, réponse 28 : la liste des personnes, noms seulement', () => {
  async function withPeople() {
    const t = await team();
    await t.as(t.carla.id);
    await t.app.call('people.add', { name: 'Paul' }); // liée au compte de Paul : lien, historique du lien
    await t.app.call('people.add', { name: 'Claire Martin' });
    await t.app.call('people.merge', { keep: 'Claire Martin', absorb: 'Claire Martin (ext.)', confirmed: true });
    await t.app.call('people.add', { name: 'Jean B.' });
    await t.app.call('people.markDistinct', { names: ['Jean B.', 'Jean B'] });
    const full = await t.app.call('people.list');
    return { ...t, full };
  }

  it('Paul, « Actions : Modifier » : identifiants, noms et alias seulement — ni compte lié, ni signatures, ni refus de fusion, ni historique des liens', async () => {
    const t = await withPeople();
    // La liste entière porte bien ce que Paul ne doit pas recevoir.
    expect(t.full.people.some((p) => p.accountId === t.paul.id)).toBe(true);
    expect(t.full.people.flatMap((p) => p.aliases).some((a) => a.confirmedBy === 'Carla' && a.confirmedAt !== '')).toBe(true);
    expect(t.full.distinct.length).toBe(1);
    expect(t.full.accountLinks!.length).toBeGreaterThan(0);
    await t.grid(t.paul.id, { actions: 'edit' });
    await t.as(t.paul.id);
    const got = await t.app.call('people.list');
    expect(got.people.map((p) => [p.id, p.name, p.aliases.map((a) => a.name)])).toEqual(t.full.people.map((p) => [p.id, p.name, p.aliases.map((a) => a.name)]));
    expect(got.people.map((p) => p.accountId)).toEqual(got.people.map(() => null));
    expect(got.people.flatMap((p) => p.aliases).map((a) => [a.confirmedAt, a.confirmedBy])).toEqual([['', '']]);
    expect(got.distinct).toEqual([]);
    expect('accountLinks' in got).toBe(false);
    const text = JSON.stringify(got);
    for (const secret of [t.paul.id, t.carla.id, 'Carla', '2026-']) expect(text, secret).not.toContain(secret);
    // Lecture seule : aucune écriture de la liste, ni la fiche d'une ressource.
    await refused(t.app.call('people.add', { name: 'Intrus' }));
    await refused(t.app.call('people.rename', { id: got.people[0]!.id, name: 'Autre' }));
    await refused(t.app.call('people.setAccount', { id: got.people[0]!.id, accountId: null }));
    await refused(t.app.call('resources.person', { personId: got.people[0]!.id }));
  });

  it('« Actions : Voir » seul : `people.list` refusé', async () => {
    const t = await withPeople();
    await t.grid(t.paul.id, { actions: 'view' });
    await t.as(t.paul.id);
    await refused(t.app.call('people.list'));
  });

  it('un autre droit sur la liste la rend entière, comme aujourd’hui : Tom en Lecture ; Nadia, lectrice de l’espace, même avec une grille « Actions : Modifier »', async () => {
    const t = await withPeople();
    const shown = (s: Awaited<ReturnType<typeof t.app.call<'people.list'>>>) => ({ people: s.people, distinct: s.distinct });
    await t.as(t.tom.id);
    expect(shown(await t.app.call('people.list'))).toEqual(shown(t.full));
    await t.grid(t.nadia.id, { actions: 'edit' });
    await t.as(t.nadia.id);
    expect(shown(await t.app.call('people.list'))).toEqual(shown(t.full));
  });
});

describe('G1b-1, réponse 17 par le vrai service (décision seule ; l’import réel est G1b-2)', () => {
  it('Paul, « Importer : Modifier » et « Risques : Aucun » : la liste des imports est lue, aucune écriture de la ligne n’est accordée ; dix lignes sur Modifier : accordée', async () => {
    const t = await team();
    const writes = (caps: { method: string; decision: string }[]) => caps.filter((c) => ['imports.execute', 'imports.apply', 'connectors.create'].includes(c.method)).map((c) => [c.method, c.decision]).sort();
    await t.grid(t.paul.id, { ...TEN_EDIT, risques: 'none', import: 'edit' });
    await t.as(t.paul.id);
    expect(writes((await t.app.call('access.myPermissions', { projectId: t.alpha.id })).capabilities)).toEqual([['connectors.create', 'denied'], ['imports.apply', 'denied'], ['imports.execute', 'denied']]);
    expect(await t.app.call('imports.list', { projectId: t.alpha.id })).toEqual([]);
    await t.grid(t.paul.id, { ...TEN_EDIT, import: 'edit' });
    await t.as(t.paul.id);
    expect(writes((await t.app.call('access.myPermissions', { projectId: t.alpha.id })).capabilities)).toEqual([['connectors.create', 'granted'], ['imports.apply', 'granted'], ['imports.execute', 'granted']]);
  });
});
