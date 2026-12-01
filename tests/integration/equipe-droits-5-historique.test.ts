/**
 * EQUIPE-DROITS, étape 5 (UC-36, UC-18 ; D-274, réponse 27 du propriétaire : « Garder un historique ») — historique du lien personne-compte :
 * chaque écriture qui pose ou retire un lien écrit une ligne de `people_account_links` (personne, compte relié, compte auteur par son
 * identifiant, date, sens), jamais au Journal ; 20 lignes par personne ; effacée avec la personne ; elle suit la personne gardée à la fusion ;
 * lue seulement par qui tient la liste (`people.setAccount`). Toujours par `app.call(…)`. Horloge figée (2 décembre 2026).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { ACCESS_PRESETS } from '../../src/core/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { PeopleState } from '../../src/core/contracts/api/people';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const WS = { kind: 'workspace' } as const;
type Scope = typeof WS | { kind: 'project'; projectId: string };
const T0 = new Date(2026, 11, 2, 10, 0, 0);

let env: TestEnv | undefined;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: T0 });
});
afterEach(() => {
  vi.useRealTimers();
  env?.cleanup();
  env = undefined;
});

/** Avance l'horloge d'une minute et rend l'instant nouveau (texte ISO, comme `session.now()`). */
let minute = 0;
const tick = (): string => {
  minute += 1;
  const at = new Date(T0.getTime() + minute * 60_000);
  vi.setSystemTime(at);
  return at.toISOString();
};

interface LinkRow {
  person_id: string;
  account_id: string;
  by_account_id: string;
  changed_at: string;
  linked: number;
}

/**
 * Équipe : l'Administrateur (« Admin ») ; Paul et Marc, Responsables d'Alpha ; Claire, Contributrice d'Alpha ; Tom, en lecture sur Alpha.
 * « Hugo », personne sans compte, inscrite par l'Administrateur. Main rendue à l'Administrateur.
 */
async function team() {
  minute = 0;
  env = testEnv();
  const a: BackendApp = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Admin' })).currentAccount!.id;
  const preset = (key: string): readonly AccessPermission[] => ACCESS_PRESETS.find((p) => p.key === key)!.permissions;
  const account = async (name: string, permissions: readonly AccessPermission[], scope: Scope) => {
    const acc = await a.call('access.createAccount', { name });
    const role = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions: [...permissions] });
    await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
    return acc.id;
  };
  const onAlpha = { kind: 'project', projectId: alpha } as const;
  const paul = await account('Paul', preset('responsable-projet'), onAlpha);
  const marc = await account('Marc', preset('responsable-projet'), onAlpha);
  const claire = await account('Claire', preset('contributeur'), onAlpha);
  const tom = await account('Tom', [{ grant: { kind: 'nature', nature: 'read' }, scope: onAlpha }], onAlpha);
  const db = () => a.requireSession().db;
  const hugo = (await a.call('people.add', { name: 'Hugo' })).people.find((p) => p.name === 'Hugo')!.id;
  const as = (accountId: string) => a.call('access.selectAccount', { accountId });
  const links = (personId?: string) =>
    personId === undefined
      ? db().all<LinkRow>('SELECT person_id, account_id, by_account_id, changed_at, linked FROM people_account_links ORDER BY id')
      : db().all<LinkRow>('SELECT person_id, account_id, by_account_id, changed_at, linked FROM people_account_links WHERE person_id = ? ORDER BY id', personId);
  const idOf = async (name: string) => (await a.call('people.list')).people.find((p) => p.name === name)?.id ?? null;
  /** Renomme un compte (par l'Administrateur, compte courant). */
  const renameAccount = async (id: string, name: string) => {
    const acc = (await a.call('access.accounts')).find((x) => x.id === id)!;
    await a.call('access.updateAccount', { id, rev: acc.rev, name });
  };
  const events = () => db().get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action <> 'access.account_selected'")!.n;
  const syncOps = () => db().get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_ops')!.n;
  return { a, alpha, admin, paul, marc, claire, tom, hugo, db, as, links, idOf, renameAccount, events, syncOps };
}

describe('EQUIPE-DROITS 5 — historique du lien : chaque lien posé ou retiré garde qui et quand', () => {
  it('le parcours : Paul relie Hugo au compte de Claire, le délie ; l’Administrateur le relie ; relier le même compte ou délier une personne sans compte n’écrit rien ; rien au Journal', async () => {
    const w = await team();
    // Départ : qui tient la liste reçoit l'historique, présent même vide.
    expect((await w.a.call('people.list')).accountLinks).toEqual([]);
    const events = w.events();
    const syncOps = w.syncOps();
    await w.as(w.paul);
    const t1 = tick();
    const linked = await w.a.call('people.setAccount', { id: w.hugo, accountId: w.claire, confirmed: true });
    const posed = { person_id: w.hugo, account_id: w.claire, by_account_id: w.paul, changed_at: t1, linked: 1 };
    expect(w.links()).toEqual([posed]);
    // La réponse de l'écriture porte l'historique (identifiants seuls, jamais un nom), plus récent d'abord.
    expect(linked.accountLinks).toEqual([{ personId: w.hugo, accountId: w.claire, byAccountId: w.paul, at: t1, linked: true }]);
    const t2 = tick();
    await w.a.call('people.setAccount', { id: w.hugo, accountId: null });
    const removed = { person_id: w.hugo, account_id: w.claire, by_account_id: w.paul, changed_at: t2, linked: 0 };
    expect(w.links()).toEqual([posed, removed]);
    // Délier une personne déjà sans compte : aucune ligne.
    tick();
    await w.a.call('people.setAccount', { id: w.hugo, accountId: null });
    expect(w.links()).toEqual([posed, removed]);
    // L'Administrateur relie de nouveau (la personne porte désormais le nom du compte : simple lien).
    await w.as(w.admin);
    const t3 = tick();
    await w.a.call('people.setAccount', { id: w.hugo, accountId: w.claire });
    const again = { person_id: w.hugo, account_id: w.claire, by_account_id: w.admin, changed_at: t3, linked: 1 };
    expect(w.links()).toEqual([posed, removed, again]);
    // Paul relie encore le même compte à la même personne : aucune ligne nouvelle.
    await w.as(w.paul);
    tick();
    const same = await w.a.call('people.setAccount', { id: w.hugo, accountId: w.claire });
    expect(w.links()).toEqual([posed, removed, again]);
    expect(same.accountLinks!.map((l) => [l.byAccountId, l.linked, l.at])).toEqual([
      [w.admin, true, t3],
      [w.paul, false, t2],
      [w.paul, true, t1],
    ]);
    // Aucun nom dans la table : des identifiants et une date seulement.
    expect(JSON.stringify(w.links())).not.toMatch(/Paul|Claire|Hugo|Admin/);
    // Jamais au Journal, aucune opération de synchronisation.
    expect(w.events()).toBe(events);
    expect(w.syncOps()).toBe(syncOps);
  }, 120_000);

  it('changer de compte : deux lignes, « retiré » de l’ancien puis « posé » du nouveau, par l’Administrateur', async () => {
    const w = await team();
    // « Claire », personne liée au compte de Claire (lien automatique à l'inscription, par l'Administrateur).
    const t1 = tick();
    await w.a.call('people.add', { name: 'Claire' });
    const person = (await w.idOf('Claire'))!;
    expect(w.links(person)).toEqual([{ person_id: person, account_id: w.claire, by_account_id: w.admin, changed_at: t1, linked: 1 }]);
    // Le compte de Claire change de nom, celui de Tom prend le nom « Claire » : la personne « Claire » peut passer d'un compte à l'autre.
    await w.renameAccount(w.claire, 'Clara');
    await w.renameAccount(w.tom, 'Claire');
    const t2 = tick();
    const state = await w.a.call('people.setAccount', { id: person, accountId: w.tom });
    expect(state.people.find((p) => p.id === person)!.accountId).toBe(w.tom);
    expect(w.links(person).slice(1)).toEqual([
      { person_id: person, account_id: w.claire, by_account_id: w.admin, changed_at: t2, linked: 0 },
      { person_id: person, account_id: w.tom, by_account_id: w.admin, changed_at: t2, linked: 1 },
    ]);
  }, 120_000);

  it('inscrire le nom d’un compte actif non lié : lien automatique, ligne de qui inscrit (Paul pour Tom ; Marc pour lui-même)', async () => {
    const w = await team();
    await w.as(w.paul);
    const t1 = tick();
    const byPaul = await w.a.call('people.add', { name: 'Tom' });
    const tom = byPaul.people.find((p) => p.name === 'Tom')!;
    expect(tom.accountId).toBe(w.tom);
    expect(w.links(tom.id)).toEqual([{ person_id: tom.id, account_id: w.tom, by_account_id: w.paul, changed_at: t1, linked: 1 }]);
    await w.as(w.marc);
    const t2 = tick();
    const byMarc = await w.a.call('people.add', { name: 'Marc' });
    const marc = byMarc.people.find((p) => p.name === 'Marc')!;
    expect(w.links(marc.id)).toEqual([{ person_id: marc.id, account_id: w.marc, by_account_id: w.marc, changed_at: t2, linked: 1 }]);
    // Une personne sans compte : aucune ligne.
    await w.a.call('people.add', { name: 'Zoé' });
    expect(w.links()).toHaveLength(2);
  }, 120_000);

  it('fusion qui crée la personne gardée liée au compte de ce nom : une ligne « posé », par qui fusionne', async () => {
    const w = await team();
    await w.as(w.paul);
    const t1 = tick();
    const merged = await w.a.call('people.merge', { keep: 'Tom', absorb: 'T. Tom', confirmed: true });
    const tom = merged.people.find((p) => p.name === 'Tom')!;
    expect(tom).toMatchObject({ accountId: w.tom, aliases: [{ name: 'T. Tom' }] });
    expect(w.links()).toEqual([{ person_id: tom.id, account_id: w.tom, by_account_id: w.paul, changed_at: t1, linked: 1 }]);
    // Une fusion qui ne crée aucune personne liée n'écrit rien.
    await w.a.call('people.merge', { keep: 'Hugo', absorb: 'H. Ugo', confirmed: true });
    expect(w.links()).toHaveLength(1);
  }, 120_000);

  it('délier en reprenant l’ancien nom : une ligne « retiré » ; renommer, défaire une fusion, noter deux personnes différentes n’écrivent rien', async () => {
    const w = await team();
    await w.as(w.paul);
    await w.a.call('people.setAccount', { id: w.hugo, accountId: w.claire, confirmed: true });
    const t2 = tick();
    const undone = await w.a.call('people.setAccount', { id: w.hugo, accountId: null, restoreName: 'Hugo' });
    expect(undone.people.find((p) => p.id === w.hugo)).toMatchObject({ name: 'Hugo', accountId: null, aliases: [] });
    expect(w.links(w.hugo).map((l) => [l.account_id, l.by_account_id, l.linked])).toEqual([
      [w.claire, w.paul, 1],
      [w.claire, w.paul, 0],
    ]);
    expect(w.links(w.hugo)[1]!.changed_at).toBe(t2);
    await w.a.call('people.rename', { id: w.hugo, name: 'Hugo B.' });
    await w.a.call('people.merge', { keep: 'Hugo B.', absorb: 'H. B.', confirmed: true });
    await w.a.call('people.unmerge', { id: w.hugo, alias: 'H. B.' });
    await w.a.call('people.markDistinct', { names: ['Hugo B.', 'Hugo B'] });
    await w.a.call('people.unmarkDistinct', { names: ['Hugo B.', 'Hugo B'] });
    expect(w.links()).toHaveLength(2);
  }, 120_000);

  it('retirer la personne efface ses lignes, et seulement les siennes', async () => {
    const w = await team();
    await w.a.call('people.add', { name: 'Tom' });
    const tom = (await w.idOf('Tom'))!;
    await w.as(w.paul);
    await w.a.call('people.setAccount', { id: w.hugo, accountId: w.claire, confirmed: true });
    await w.a.call('people.setAccount', { id: w.hugo, accountId: null });
    expect(w.links(w.hugo)).toHaveLength(2);
    const state = await w.a.call('people.remove', { id: w.hugo });
    expect(w.links(w.hugo)).toEqual([]);
    expect(w.links().map((l) => l.person_id)).toEqual([tom]);
    expect(state.accountLinks!.map((l) => l.personId)).toEqual([tom]);
  }, 120_000);

  it('fusion qui absorbe une personne qui a des lignes : elles suivent la personne gardée et se lisent dans son historique', async () => {
    const w = await team();
    // « Tom », liée puis déliée ; son compte change de nom : « Tom » redevient un nom ordinaire, sans compte ni autre écriture.
    await w.a.call('people.add', { name: 'Tom' });
    const tom = (await w.idOf('Tom'))!;
    await w.a.call('people.setAccount', { id: tom, accountId: null });
    await w.renameAccount(w.tom, 'Thomas');
    const before = w.links(tom);
    expect(before.map((l) => l.linked)).toEqual([1, 0]);
    await w.as(w.paul);
    const merged = await w.a.call('people.merge', { keep: 'Hugo', absorb: 'Tom', confirmed: true });
    expect(merged.people.map((p) => p.name)).toEqual(['Hugo']);
    expect(w.links(tom)).toEqual([]);
    expect(w.links(w.hugo)).toEqual(before.map((l) => ({ ...l, person_id: w.hugo })));
    expect(merged.accountLinks!.map((l) => [l.personId, l.accountId, l.linked])).toEqual([
      [w.hugo, w.tom, false],
      [w.hugo, w.tom, true],
    ]);
  }, 120_000);

  it('borne : 21 changements sur une personne gardent 20 lignes, la plus ancienne effacée ; la borne vaut aussi après une fusion', async () => {
    const w = await team();
    await w.as(w.paul);
    await w.a.call('people.add', { name: 'Claire' });
    const claire = (await w.idOf('Claire'))!;
    const first = w.db().get<{ id: number }>('SELECT MIN(id) AS id FROM people_account_links WHERE person_id = ?', claire)!.id;
    for (let i = 0; i < 10; i += 1) {
      await w.a.call('people.setAccount', { id: claire, accountId: null });
      await w.a.call('people.setAccount', { id: claire, accountId: w.claire });
    }
    const kept = w.db().all<{ id: number; linked: number }>('SELECT id, linked FROM people_account_links WHERE person_id = ? ORDER BY id', claire);
    expect(kept).toHaveLength(20);
    expect(kept[0]).toEqual({ id: first + 1, linked: 0 });
    expect(kept[19]!.linked).toBe(1);
    // Une personne absorbée apporte deux lignes plus récentes : 20 lignes encore, les deux plus anciennes parties.
    await w.as(w.admin);
    await w.a.call('people.add', { name: 'Tom' });
    const tom = (await w.idOf('Tom'))!;
    await w.a.call('people.setAccount', { id: tom, accountId: null });
    await w.renameAccount(w.tom, 'Thomas');
    await w.as(w.paul);
    await w.a.call('people.merge', { keep: 'Claire', absorb: 'Tom', confirmed: true });
    const after = w.db().all<{ id: number; account_id: string }>('SELECT id, account_id FROM people_account_links ORDER BY id');
    expect(after).toHaveLength(20);
    expect(after[0]!.id).toBe(first + 3);
    expect(after.slice(-2).map((l) => l.account_id)).toEqual([w.tom, w.tom]);
    expect(w.links(tom)).toEqual([]);
  }, 120_000);

  it('un lien posé avant cette version reste sans ligne : rien n’est inventé', async () => {
    const w = await team();
    w.db().run('UPDATE people SET account_id = ? WHERE id = ?', w.claire, w.hugo);
    const state = await w.a.call('people.list');
    expect(state.people.find((p) => p.id === w.hugo)!.accountId).toBe(w.claire);
    expect(state.accountLinks).toEqual([]);
    expect(w.links()).toEqual([]);
  }, 120_000);
});

describe('EQUIPE-DROITS 5 — historique du lien : lu seulement par qui tient la liste', () => {
  it('Tom (lecture) et Claire (Contributrice) lisent la liste sans `accountLinks` ; Paul, Marc et l’Administrateur le reçoivent ; aucun refus inscrit', async () => {
    const w = await team();
    await w.as(w.paul);
    await w.a.call('people.setAccount', { id: w.hugo, accountId: w.claire, confirmed: true });
    const denials = () => w.db().get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'")!.n;
    const before = denials();
    for (const reader of [w.tom, w.claire]) {
      await w.as(reader);
      const state: PeopleState = await w.a.call('people.list');
      expect(state.people.map((p) => p.name)).toEqual(['Claire']);
      expect('accountLinks' in state).toBe(false);
      expect(JSON.stringify(state)).not.toContain(w.paul);
    }
    for (const holder of [w.paul, w.marc, w.admin]) {
      await w.as(holder);
      expect((await w.a.call('people.list')).accountLinks).toHaveLength(1);
    }
    expect(denials()).toBe(before);
  }, 120_000);

  it('poste seul : la seule personne tient la liste, l’historique est présent et vide (aucun lien ne s’y pose)', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Solo' });
    expect(await a.call('people.list')).toEqual({ people: [], distinct: [], accountLinks: [] });
    const added = await a.call('people.add', { name: 'Hugo' });
    expect(added.accountLinks).toEqual([]);
    expect(a.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_ops')!.n).toBe(0);
  }, 60_000);
});

describe('EQUIPE-DROITS 5 — historique du lien : propre au poste, minimisé, remplacé dans l’export anonymisé', () => {
  it('le module déclare la table propre au poste ; la migration n’a que les colonnes prévues', async () => {
    const { BACKEND_MODULES } = await import('../../src/backend/modules/registry');
    const m = BACKEND_MODULES.find((x) => x.id === 'people')!;
    expect(m.replication).toEqual({ stationTables: ['people', 'people_aliases', 'people_distinct', 'people_account_links'], uncapturedMethods: ['people.*'] });
    expect(m.migrations!.map((x) => x.id)).toEqual(['people.0001_init', 'people.0002_distinct', 'people.0003_account_links']);
    const w = await team();
    expect(w.db().all<{ name: string }>("SELECT name FROM pragma_table_info('people_account_links') ORDER BY cid").map((c) => c.name)).toEqual(['id', 'person_id', 'account_id', 'by_account_id', 'changed_at', 'linked']);
    expect(() => w.db().run("INSERT INTO people_account_links (person_id, account_id, by_account_id, changed_at, linked) VALUES ('p', 'a', 'b', 'd', 2)")).toThrow();
  }, 120_000);

  it('un poste au logiciel plus ancien (sans `people.0003_account_links`) refuse la base migrée : `WORKSPACE_TOO_NEW`', async () => {
    const w = await team();
    const { BACKEND_MODULES } = await import('../../src/backend/modules/registry');
    const { pendingMigrations } = await import('../../src/backend/db/migrations');
    const modules = (older: boolean) =>
      BACKEND_MODULES.map((m) => ({ module: m.id, migrations: (m.migrations ?? []).filter((x) => !(older && x.id === 'people.0003_account_links')) }));
    expect(pendingMigrations(w.db(), modules(false))).toEqual([]);
    expect(() => pendingMigrations(w.db(), modules(true))).toThrowError(expect.objectContaining({ code: 'WORKSPACE_TOO_NEW' }));
  }, 120_000);

  it('export anonymisé réel : les identifiants de Paul et de Claire sont remplacés, leurs noms n’y figurent pas, la date du lien reste ; exporté par Paul, son identifiant reste', async () => {
    const w = await team();
    await w.as(w.paul);
    const t1 = tick();
    await w.a.call('people.setAccount', { id: w.hugo, accountId: w.claire, confirmed: true });
    type Table = { name: string; rows: Record<string, unknown>[] };
    const exported = async (file: string) => {
      const dest = join(env!.root, file);
      const res = await w.a.call('backup.exportData', { destination: dest, plain: true, privacy: { anonymizeOthers: true } });
      expect(res.anonymized).toBe(true);
      const raw = readFileSync(dest, 'utf8');
      const table = (JSON.parse(raw).tables as Table[]).find((t) => t.name === 'people_account_links')!;
      return { raw, rows: table.rows };
    };
    // Exporté par l'Administrateur : Paul et Claire sont « les autres ».
    await w.as(w.admin);
    const byAdmin = await exported('export-admin.json');
    expect(byAdmin.rows).toHaveLength(1);
    const row = byAdmin.rows[0]!;
    expect(row.changed_at).toBe(t1);
    expect(row.linked).toBe(1);
    expect(row.account_id).not.toBe(w.claire);
    expect(row.by_account_id).not.toBe(w.paul);
    expect(row.account_id).not.toBe(row.by_account_id);
    for (const clear of [w.paul, w.claire, 'Paul', 'Claire', 'Hugo']) expect(byAdmin.raw, clear).not.toContain(clear);
    // Le compte relié est remplacé comme `people.account_id` : même valeur de remplacement.
    const people = (JSON.parse(byAdmin.raw).tables as Table[]).find((t) => t.name === 'people')!.rows;
    expect(people.map((p) => p.account_id)).toContain(row.account_id);
    // Exporté par Paul lui-même (devenu aussi administrateur) : son identifiant reste, celui de Claire est remplacé.
    const adminRole = (await w.a.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
    await w.a.call('access.assign', { accountId: w.paul, roleId: adminRole.id, scope: WS });
    await w.as(w.paul);
    const byPaul = await exported('export-paul.json');
    expect(byPaul.rows[0]!.by_account_id).toBe(w.paul);
    expect(byPaul.rows[0]!.account_id).not.toBe(w.claire);
    expect(byPaul.raw).not.toContain(w.claire);
    // L'espace n'est pas modifié.
    expect(w.links()).toEqual([{ person_id: w.hugo, account_id: w.claire, by_account_id: w.paul, changed_at: t1, linked: 1 }]);
  }, 120_000);
});
