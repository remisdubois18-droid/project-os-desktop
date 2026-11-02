/**
 * T9a — favoris et récents : le document de préférences `projects` du module `ui`, sur l'application backend réelle.
 * Aucune méthode neuve, aucune table. Ce que l'essai établit (et que le guide et les phrases de l'écran affirment) :
 * documents forgés refusés en entier, version future ignorée sans rien effacer, compte sans clé, fichier du projet sans
 * favori, sauvegarde puis restauration, tables propres au poste, jonction, adoption de l'espace individuel, file d'écritures.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { DB_FILE } from '../../src/backend/workspace/layout';
import { EMPTY_MARKS, type ProjectMarks } from '../../src/core/domain/project-marks';
import { createMarksQueue, type MarksIO, type MarksSnapshot } from '../../src/renderer/features/projects/use-project-marks';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const doc = (favorites: string[] = [], recent: string[] = []) => ({ format: 'project-os/ui-projects' as const, version: 1 as const, favorites, recent });
const call = (a: BackendApp, m: string, p?: unknown): Promise<any> => (a.call as (m: string, p?: unknown) => Promise<any>).call(a, m, p);
const entryOf = async (a: BackendApp) => (await a.call('ui.getPreferences')).entries.find((e) => e.scope === 'projects');

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

describe('document `projects` : écrire et relire', () => {
  it('espace individuel : écrit dans l’espace (clé `local`), relu tel quel, sans événement au Journal', async () => {
    expect(await entryOf(app)).toBeUndefined();
    const before = (await app.call('history.list', { limit: 1000 })).length;
    const r = await app.call('ui.setPreferences', { scope: 'projects', data: doc([uuid(1), uuid(2)], [uuid(2)]) });
    expect(r).toMatchObject({ scope: 'projects', rev: 1 });
    const e = await entryOf(app);
    expect(e).toMatchObject({ scope: 'projects', savedOn: 'workspace', data: { favorites: [uuid(1), uuid(2)], recent: [uuid(2)] } });
    expect((await app.call('history.list', { limit: 1000 })).length).toBe(before);
  });

  it('bords acceptés : 30 favoris et 8 récents', async () => {
    const favs = Array.from({ length: 30 }, (_, i) => uuid(i + 1));
    const rec = Array.from({ length: 8 }, (_, i) => uuid(i + 1));
    await app.call('ui.setPreferences', { scope: 'projects', data: doc(favs, rec) });
    expect((await entryOf(app))!.data).toMatchObject({ favorites: favs, recent: rec });
  });
});

describe('documents forgés : refusés en entier, rien n’est écrit', () => {
  const forged: [string, unknown][] = [
    ['identifiant vide', doc([''])],
    ['identifiant de 10 000 signes', doc(['a'.repeat(10_000)])],
    ['identifiant sans forme d’UUID', doc(['../../etc/passwd'])],
    ['doublon dans les favoris', doc([uuid(1), uuid(1)])],
    ['doublon dans les récents', doc([], [uuid(1), uuid(1)])],
    ['31 favoris', doc(Array.from({ length: 31 }, (_, i) => uuid(i + 1)))],
    ['9 récents', doc([], Array.from({ length: 9 }, (_, i) => uuid(i + 1)))],
    ['clé inconnue', { ...doc(), extra: 'x' }],
    ['version inconnue', { ...doc(), version: 2 }],
    ['format d’une autre portée', { format: 'project-os/ui-menu', version: 1 }],
  ];
  for (const [name, data] of forged) {
    it(name, async () => {
      await expect(call(app, 'ui.setPreferences', { scope: 'projects', data })).rejects.toMatchObject({ code: 'VALIDATION' });
      await expect(call(app, 'ui.setStationPreferences', { scope: 'projects', data })).rejects.toBeDefined();
      expect(await entryOf(app)).toBeUndefined();
    });
  }

  it('portée qui ne convient pas : un document `projects` n’entre ni dans `menu` ni dans `home`', async () => {
    for (const scope of ['menu', 'home']) {
      await expect(call(app, 'ui.setPreferences', { scope, data: doc() })).rejects.toMatchObject({ code: 'VALIDATION' });
    }
  });
});

describe('document d’une version future : ignoré, jamais effacé', () => {
  it('la ligne reste en base ; la lecture ne la montre pas ; une autre portée s’écrit sans la toucher', async () => {
    const future = JSON.stringify({ format: 'project-os/ui-projects', version: 2, favorites: [uuid(9)], recent: [], autre: true });
    app.requireSession().db.run("INSERT INTO ui_preferences (account_key, scope, data, rev, updated_at) VALUES ('local', 'projects', ?, 1, '2026-01-01T00:00:00.000Z')", future);
    expect(await entryOf(app)).toBeUndefined();
    await app.call('ui.adoptTemplate', { from: 'essentiel' });
    expect(app.requireSession().db.get<{ data: string }>("SELECT data FROM ui_preferences WHERE account_key = 'local' AND scope = 'projects'")!.data).toBe(future);
  });
});

describe('compte sans clé (équipe, aucun compte choisi)', () => {
  it('aucune écriture ; la lecture dit qu’il n’y a pas de clé ; aucune ligne', async () => {
    await app.call('access.enableTeam', { confirm: true });
    await app.call('access.leaveAccount');
    const got = await app.call('ui.getPreferences');
    expect(got).toMatchObject({ accountKey: null, writesTo: null, entries: [] });
    await expect(call(app, 'ui.setPreferences', { scope: 'projects', data: doc([uuid(1)]) })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM ui_preferences WHERE scope = 'projects'")!.n).toBe(0);
  });
});

describe('le fichier du projet ne contient aucun favori ni récent', () => {
  it('la table des préférences n’y est pas ; aucun document `projects` ; aucun identifiant de projet de plus', async () => {
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
    const other = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
    mkdirSync(join(env.root, 'sortie'), { recursive: true });
    const build = async (name: string) => {
      const path = join(env.root, 'sortie', `${name}.posprojet`);
      await call(app, 'projectfile.build', { projectId: p.id, filePath: path, plain: true });
      return readFileSync(path, 'utf8');
    };
    const sans = await build('sans');
    await app.call('ui.setPreferences', { scope: 'projects', data: doc([p.id, other.id], [other.id, p.id]) });
    const avec = await build('avec');
    const tablesOf = (text: string) => (JSON.parse(text.slice(text.indexOf('\n') + 1)).tables as { name: string }[]).map((t) => t.name).sort();
    expect(tablesOf(avec)).toEqual(tablesOf(sans));
    expect(tablesOf(avec)).not.toContain('ui_preferences');
    expect(tablesOf(avec)).not.toContain('ui_station_preferences');
    expect(avec).not.toContain('project-os/ui-projects');
    expect(avec).not.toContain(other.id); // l'identifiant d'un autre projet, présent dans les favoris, ne voyage pas
    expect(sans).not.toContain(other.id);
  });
});

describe('sauvegarde puis restauration', () => {
  it('les favoris de l’espace sont dans la sauvegarde et reviennent à la restauration', async () => {
    await app.call('ui.setPreferences', { scope: 'projects', data: doc([uuid(1)], [uuid(2)]) });
    const archive = join(env.root, 'sauvegarde.zip');
    const copy = join(env.root, 'restauration');
    await app.call('backup.create', { destination: archive });
    await app.call('backup.restore', { path: archive, directory: copy });
    const db = new SqliteDb(join(copy, DB_FILE));
    const row = db.get<{ data: string }>("SELECT data FROM ui_preferences WHERE account_key = 'local' AND scope = 'projects'");
    db.close();
    expect(JSON.parse(row!.data)).toMatchObject({ favorites: [uuid(1)], recent: [uuid(2)] });
  });
});

describe('poste synchronisé avec un autre compte : table propre au poste, vidée à la jonction', () => {
  it('écriture « poste » admise pour la portée `projects`, lue d’abord, puis retirée de l’état servi ; la ligne de l’espace reste', async () => {
    const { BACKEND_MODULES } = await import('../../src/backend/modules/registry');
    await app.call('access.enableTeam', { confirm: true });
    await app.call('ui.setPreferences', { scope: 'projects', data: doc([uuid(1)]) });
    await app.call('workspace.close');
    const modules = BACKEND_MODULES.map((m) =>
      m.id === 'sync'
        ? { ...m, createHandlers: (ctx: Parameters<NonNullable<typeof m.createHandlers>>[0]) => ({ ...m.createHandlers!(ctx), 'sync.node': () => ({ state: 'registered', node: 'n1', since: null, tokenAccountId: 'compte-d-une-autre-personne' }) }) }
        : m,
    );
    const station = env.makeApp({ modules });
    await station.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
    expect((await station.call('ui.getPreferences')).writesTo).toBe('station');
    await station.call('ui.setStationPreferences', { scope: 'projects', data: doc([uuid(2)]) });
    expect(await entryOf(station)).toMatchObject({ savedOn: 'station', data: { favorites: [uuid(2)] } }); // la ligne du poste prime

    const archive = join(env.root, 'etat-initial.zip');
    const copy = join(env.root, 'copie');
    await station.call('backup.create', { destination: archive });
    await station.call('backup.restore', { path: archive, directory: copy });
    const { removeStationData } = await import('../../src/backend/modules/sync/station');
    expect((await removeStationData(copy, BACKEND_MODULES)).tables).toMatchObject({ ui_station_preferences: 1 });
    const db = new SqliteDb(join(copy, DB_FILE));
    expect(db.get<{ n: number }>('SELECT count(*) AS n FROM ui_station_preferences')!.n).toBe(0);
    expect(db.get<{ n: number }>("SELECT count(*) AS n FROM ui_preferences WHERE scope = 'projects'")!.n).toBe(1);
    db.close();
  });
});

describe('état servi : relevé (caractérisation, pas une garantie)', () => {
  it('`ui_preferences` n’a aucune portée déclarée : ses lignes (tous les comptes) sont servies entières à l’état initial', async () => {
    const { BACKEND_MODULES } = await import('../../src/backend/modules/registry');
    const { scopedTables } = await import('../../src/backend/modules/sync/scopes');
    expect([...scopedTables(BACKEND_MODULES).keys()]).not.toContain('ui_preferences');
  });
});

describe('adoption de la disposition de l’espace individuel', () => {
  it('`ui.adoptTemplate(local)` recopie aussi le document `projects` au premier compte d’équipe (recopie assumée : mêmes projets)', async () => {
    await app.call('ui.setPreferences', { scope: 'projects', data: doc([uuid(1)]) });
    const status = await app.call('access.enableTeam', { confirm: true });
    expect(await app.call('ui.getPreferences')).toMatchObject({ accountKey: status.currentAccount!.id, entries: [], localAvailable: true });
    expect((await app.call('ui.adoptTemplate', { from: 'local' })).scopes).toContain('projects');
    expect(await entryOf(app)).toMatchObject({ data: { favorites: [uuid(1)] } });
  });
});

describe('file d’écritures : deux gestes rapprochés ne se perdent pas', () => {
  const io = (a: BackendApp): MarksIO & { writes: number } => {
    const state = { writes: 0 };
    return {
      get writes() {
        return state.writes;
      },
      async read(): Promise<MarksSnapshot | null> {
        const prefs = await a.call('ui.getPreferences');
        const e = prefs.entries.find((x) => x.scope === 'projects');
        const marks: ProjectMarks = e && e.scope === 'projects' ? { favorites: e.data.favorites, recent: e.data.recent } : EMPTY_MARKS;
        return { marks, accountKey: prefs.accountKey, writesTo: prefs.writesTo };
      },
      async write(marks, target) {
        state.writes += 1;
        expect(target).toBe('workspace');
        await a.call('ui.setPreferences', { scope: 'projects', data: doc(marks.favorites, marks.recent) });
      },
    };
  };

  it('un favori et un récent lancés ensemble sont tous deux écrits ; un récent déjà premier n’écrit rien', async () => {
    const x = io(app);
    const queue = createMarksQueue(x);
    const results = await Promise.all([
      queue.update((m) => ({ ...m, favorites: [...m.favorites, uuid(1)] })),
      queue.update((m) => ({ ...m, recent: [uuid(2), ...m.recent] })),
      queue.update((m) => ({ ...m, favorites: [...m.favorites, uuid(3)] })),
    ]);
    expect(results).toEqual(['written', 'written', 'written']);
    expect((await entryOf(app))!.data).toMatchObject({ favorites: [uuid(1), uuid(3)], recent: [uuid(2)] });
    expect(x.writes).toBe(3);
    expect(await queue.update((m) => m)).toBe('unchanged');
    expect(x.writes).toBe(3);
  });

  it('une écriture qui échoue ne bloque pas la suivante ; sans compte choisi : « impossible », rien d’écrit', async () => {
    const queue = createMarksQueue({
      read: async () => ({ marks: EMPTY_MARKS, accountKey: 'local', writesTo: 'workspace' }),
      write: async () => {
        throw new Error('disque plein');
      },
    });
    await expect(queue.update((m) => ({ ...m, recent: [uuid(1)] }))).rejects.toThrow('disque plein');
    expect(await queue.update((m) => m)).toBe('unchanged');
    const none = createMarksQueue({ read: async () => ({ marks: EMPTY_MARKS, accountKey: null, writesTo: null }), write: async () => Promise.reject(new Error('jamais')) });
    expect(await none.update((m) => ({ ...m, recent: [uuid(1)] }))).toBe('impossible');
  });
});
