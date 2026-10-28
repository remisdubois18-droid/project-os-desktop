/**
 * Chantier U, lot U3 (ADR-U1 v3) : module `ui` sur l'application backend réelle. Espace individuel (clé `local`),
 * portées et formats contrôlés, retour au modèle, adoption d'un modèle fourni en une seule transaction, modèles
 * d'équipe (révision, Journal, retrait), espace d'équipe (clé du compte ; la disposition `local` reste reprenable).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { DB_FILE } from '../../src/backend/workspace/layout';
import { providedMenu } from '../../src/core/ui/templates';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const menu = (label: string) => ({ ...providedMenu('complet', { team: false }), groups: [{ key: 'g', label, entries: ['studio', 'shell:projects'] }] });

describe('préférences d’interface (module ui)', () => {
  it('espace individuel : clé `local`, rien d’enregistré au départ, écriture, lecture, retour au modèle', async () => {
    expect(await app.call('ui.getPreferences')).toEqual({ accountKey: 'local', writesTo: 'workspace', entries: [], localAvailable: false });
    const r = await app.call('ui.setPreferences', { scope: 'menu', data: menu('Mon groupe') });
    expect(r).toMatchObject({ scope: 'menu', rev: 1 });
    expect((await app.call('ui.setPreferences', { scope: 'menu', data: menu('Renommé') })).rev).toBe(2);
    const got = await app.call('ui.getPreferences');
    expect(got.entries).toHaveLength(1);
    expect(got.entries[0]).toMatchObject({ scope: 'menu', savedOn: 'workspace', rev: 2 });
    expect(got.entries[0]!.data).toMatchObject({ groups: [{ label: 'Renommé' }] });
    await app.call('ui.resetPreferences', { scope: 'menu' });
    expect((await app.call('ui.getPreferences')).entries).toEqual([]);
  });

  it('portée et format contrôlés ; une préférence n’écrit aucun événement au Journal', async () => {
    await expect(app.call('ui.setPreferences', { scope: 'home', data: menu('X') })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('ui.setPreferences', { scope: 'dashboard:-x', data: menu('X') } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    const before = await app.call('history.list', { limit: 1000 });
    await app.call('ui.setPreferences', { scope: 'menu', data: menu('Sans trace') });
    expect((await app.call('history.list', { limit: 1000 })).length).toBe(before.length);
  });

  it('adopter un modèle fourni écrit menu et « Mon travail » ensemble', async () => {
    expect(await app.call('ui.adoptTemplate', { from: 'essentiel' })).toEqual({ scopes: ['menu', 'home'] });
    const got = await app.call('ui.getPreferences');
    expect(got.entries.map((e) => e.scope)).toEqual(['home', 'menu']);
    expect(got.entries.find((e) => e.scope === 'menu')!.data).toMatchObject({ base: 'essentiel' });
  });

  it('modèles : fournis toujours proposés ; espace neuf, non antérieur au module', async () => {
    const t = await app.call('ui.listTemplates');
    expect(t.templates.map((x) => x.ref)).toEqual(['personne-seule', 'essentiel', 'complet']);
    expect(t.existedBeforeUi).toBe(false);
  });

  it('modèle d’équipe : publication au Journal, adoption, contrôle de révision, retrait sans toucher aux dispositions', async () => {
    const pub = await app.call('ui.publishTeamTemplate', { name: 'Modèle du service', data: { menu: menu('Service') } });
    expect(pub).toMatchObject({ kind: 'team', name: 'Modèle du service', rev: 1 });
    const journal = await app.call('history.list', { limit: 10 });
    expect(journal.some((e) => e.entityKind === 'ui_template' && e.action === 'ui.template.published')).toBe(true);
    expect(await app.call('ui.adoptTemplate', { from: pub.ref })).toEqual({ scopes: ['menu'] });
    const id = pub.ref.slice('team:'.length);
    await expect(app.call('ui.publishTeamTemplate', { id, rev: 9, name: 'Autre', data: { menu: menu('X') } })).rejects.toMatchObject({ code: 'CONFLICT' });
    await app.call('ui.retireTeamTemplate', { id, rev: 1, reason: 'Remplacé' });
    expect((await app.call('ui.listTemplates')).templates.map((x) => x.ref)).toEqual(['personne-seule', 'essentiel', 'complet']);
    expect((await app.call('ui.getPreferences')).entries[0]!.data).toMatchObject({ base: pub.ref });
    await expect(app.call('ui.adoptTemplate', { from: pub.ref })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('espace d’équipe : clé du compte ; la disposition de l’espace individuel reste reprenable, jamais imposée', async () => {
    await app.call('ui.setPreferences', { scope: 'menu', data: menu('Individuel') });
    const status = await app.call('access.enableTeam', { confirm: true });
    const got = await app.call('ui.getPreferences');
    expect(got).toMatchObject({ accountKey: status.currentAccount!.id, writesTo: 'workspace', entries: [], localAvailable: true });
    expect(await app.call('ui.adoptTemplate', { from: 'local' })).toEqual({ scopes: ['menu'] });
    const after = await app.call('ui.getPreferences');
    expect(after.entries[0]!.data).toMatchObject({ groups: [{ label: 'Individuel' }] });
    expect(after.localAvailable).toBe(false);
  });
});

/**
 * Garde-fous du serveur (MC73-UA-1, UA-2, UA-9) : chacun de ces essais échoue si le garde-fou est retiré.
 */
describe('préférences d’interface : garde-fous', () => {
  const big = () => ({ ...menu('X'), groups: Array.from({ length: 40 }, (_, i) => ({ key: `g${i}`, label: 'É'.repeat(80), entries: Array.from({ length: 200 }, (__, j) => `rubrique.${i}.${j}`) })) });

  it('document de plus de 64 Kio refusé', async () => {
    await expect(app.call('ui.setPreferences', { scope: 'menu', data: big() })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('64 Kio') });
  });

  it('tables propres au poste déclarées : vidées par le retrait de `sync.join` ; aucune méthode `ui.*` captée', async () => {
    const { BACKEND_MODULES } = await import('../../src/backend/modules/registry');
    const { stationDataOf } = await import('../../src/backend/modules/sync/station');
    expect(stationDataOf(BACKEND_MODULES).tables).toEqual(expect.arrayContaining(['ui_station_preferences', 'ui_meta']));
    const ui = BACKEND_MODULES.find((m) => m.id === 'ui')!;
    expect(ui.replication).toEqual({ stationTables: ['ui_station_preferences', 'ui_meta'], uncapturedMethods: ['ui.*'] });
  });

  it('espace d’équipe à deux comptes : chacun lit et efface sa seule disposition', async () => {
    const owner = await app.call('access.enableTeam', { confirm: true });
    const role = await app.call('access.createRole', { name: 'Préférences', permissions: [{ grant: { kind: 'group', group: 'default' }, scope: { kind: 'workspace' } }] });
    const bea = await app.call('access.createAccount', { name: 'Béa' });
    await app.call('access.assign', { accountId: bea.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('ui.setPreferences', { scope: 'menu', data: menu('Propriétaire') });
    await app.call('access.selectAccount', { accountId: bea.id });
    expect((await app.call('ui.getPreferences')).entries).toEqual([]);
    await app.call('ui.setPreferences', { scope: 'menu', data: menu('Béa') });
    await app.call('ui.resetPreferences', { scope: 'menu' });
    await app.call('access.selectAccount', { accountId: owner.currentAccount!.id });
    const got = await app.call('ui.getPreferences');
    expect(got.entries[0]!.data).toMatchObject({ groups: [{ label: 'Propriétaire' }] });
  });
});

describe('préférences d’interface : poste synchronisé avec un autre compte (§4.3)', () => {
  it('appel direct : écriture dans l’espace refusée ; la ligne du poste prime sur celle de l’espace', async () => {
    const { BACKEND_MODULES } = await import('../../src/backend/modules/registry');
    // Disposition du compte enregistrée dans l'espace depuis un poste non inscrit.
    await app.call('access.enableTeam', { confirm: true });
    await app.call('ui.setPreferences', { scope: 'menu', data: menu('Espace') });
    await app.call('workspace.close');
    // Même espace, même compte, sur un poste inscrit dont le jeton appartient à un autre compte (`sync.node` surchargé).
    const modules = BACKEND_MODULES.map((m) =>
      m.id === 'sync'
        ? { ...m, createHandlers: (ctx: Parameters<NonNullable<typeof m.createHandlers>>[0]) => ({ ...m.createHandlers!(ctx), 'sync.node': () => ({ state: 'registered', node: 'n1', since: null, tokenAccountId: 'compte-d-une-autre-personne' }) }) }
        : m,
    );
    const station = env.makeApp({ modules });
    await station.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
    expect((await station.call('ui.getPreferences')).writesTo).toBe('station');
    await expect(station.call('ui.setPreferences', { scope: 'menu', data: menu('Refusé') })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await station.call('ui.setStationPreferences', { scope: 'menu', data: menu('Poste') });
    const got = await station.call('ui.getPreferences');
    expect(got.entries).toHaveLength(1);
    expect(got.entries[0]).toMatchObject({ savedOn: 'station', data: { groups: [{ label: 'Poste' }] } });

    // Copie de l'espace (comme l'état initial reçu par `sync.join`) : le retrait générique des données propres au poste
    // vide `ui_station_preferences` et `ui_meta` ; la disposition de l'espace reste (MC73-UA-1).
    const archive = join(env.root, 'etat-initial.zip');
    const copy = join(env.root, 'copie');
    await station.call('backup.create', { destination: archive });
    await station.call('backup.restore', { path: archive, directory: copy });
    const { removeStationData } = await import('../../src/backend/modules/sync/station');
    const before = new SqliteDb(join(copy, DB_FILE));
    expect(before.get<{ n: number }>('SELECT count(*) AS n FROM ui_station_preferences')!.n).toBe(1);
    expect(before.get<{ n: number }>('SELECT count(*) AS n FROM ui_meta')!.n).toBe(1);
    before.close();
    expect((await removeStationData(copy, BACKEND_MODULES)).tables).toMatchObject({ ui_station_preferences: 1, ui_meta: 1 });
    const db = new SqliteDb(join(copy, DB_FILE));
    expect(db.get<{ n: number }>('SELECT count(*) AS n FROM ui_station_preferences')!.n).toBe(0);
    expect(db.get<{ n: number }>('SELECT count(*) AS n FROM ui_meta')!.n).toBe(0);
    expect(db.get<{ n: number }>('SELECT count(*) AS n FROM ui_preferences')!.n).toBe(1);
    db.close();
  });

  it('une écriture « poste » est refusée quand ce poste enregistre dans l’espace (MC73-UA-9)', async () => {
    await expect(app.call('ui.setStationPreferences', { scope: 'menu', data: menu('Inutile') })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
