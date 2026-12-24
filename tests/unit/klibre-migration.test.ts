/**
 * K-LIBRE, étape 1 : migration `boards.0004_free_columns` (UC-16, UC-42). Chaque vue Kanban dont tous les types ont le même flux
 * non vide et qui n'a aucune colonne reçoit une colonne par étape (identifiant calculé), un placement par carte, la limite
 * recopiée ; `board_display`, les cartes et toutes les autres tables ne bougent pas ; deux copies de la même base donnent des
 * lignes identiques octet pour octet. Modèles : `d1a-migration-rang.test.ts`, `d2a-migrations.test.ts`.
 * Les méthodes sont écrites à la main (seules les clés lues par la migration y figurent) pour maîtriser chaque cas.
 */
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { migrate, type ModuleMigrations } from '../../src/backend/db/migrations';
import { boardsMigrations } from '../../src/backend/modules/boards/migrations';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { fixedBoardColumns, startColumnOf, startColumns, validateColumnLabel, type DisplaySetting } from '../../src/core/domain/board';
import { UUID_PATTERN } from '../../src/core/domain/ids';

const ID = 'boards.0004_free_columns';
const dbs: SqliteDb[] = [];
afterEach(() => {
  for (const d of dbs.splice(0)) d.close();
});

const BEFORE = boardsMigrations.filter((m) => m.id !== ID);
const upTo = (): ModuleMigrations[] => BACKEND_MODULES.map((m) => ({ module: m.id, migrations: m.id === 'boards' ? BEFORE : m.migrations }));
const migration = () => boardsMigrations.find((m) => m.id === ID)!;

const workflow = {
  key: 'flux',
  label: 'Flux',
  initial: 'a_faire',
  states: [
    { key: 'a_faire', label: 'À faire', category: 'todo' },
    { key: 'en_cours', label: 'En cours', category: 'active' },
    { key: 'bloquee', label: 'Bloquée', category: 'active' },
    { key: 'terminee', label: 'Terminée', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
};
const other = {
  key: 'autre',
  label: 'Autre flux',
  initial: 'ouvert',
  states: [
    { key: 'ouvert', label: 'Ouvert', category: 'todo' },
    { key: 'ferme', label: 'Fermé', category: 'done' },
  ],
};
const type = (key: string, wf?: string) => ({ key, label: key, pluralLabel: `${key}s`, refPrefix: key.slice(0, 1).toUpperCase(), traits: ['action'], fields: [], ...(wf ? { workflow: wf } : {}) });

/** Méthode d'essai : « suivi » (flux), « note » (sans flux), « tache » (autre flux), « jalon » (flux vide). */
const definition = (views: unknown[], extra: Record<string, unknown> = {}) => ({
  key: 'essai.k',
  version: '1.0.0',
  objectTypes: [type('suivi', 'flux'), type('suivi2', 'flux'), type('note'), type('tache', 'autre'), type('jalon', 'vide')],
  workflows: [workflow, other, { key: 'vide', label: 'Vide', initial: '', states: [] }],
  views,
  ...extra,
});
const kanban = (key: string, typeKeys: string[]) => ({ key, label: key, kind: 'kanban', typeKeys });

let methodN = 0;
function addMethod(db: SqliteDb, def: unknown | string, fixedKey?: string): { key: string; version: string } {
  const key = fixedKey ?? `essai.k${++methodN}`;
  db.run(
    `INSERT INTO method_versions (method_key, version, status, origin, name, definition, checksum, created_at, created_by) VALUES (?, '1.0.0', 'published', 'user', ?, ?, 'x', '2026-10-01', 'Camille')`,
    key,
    key,
    typeof def === 'string' ? def : JSON.stringify(def),
  );
  return { key, version: '1.0.0' };
}
function addProject(db: SqliteDb, id: string, m: { key: string; version: string }): void {
  db.run(
    `INSERT INTO projects (id, name, method_key, method_version, status, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, 'active', '2026-10-01', 'Camille', '2026-10-01', 'Camille')`,
    id,
    id,
    m.key,
    m.version,
  );
}
let itemN = 0;
function addItem(db: SqliteDb, projectId: string, typeKey: string, state: string | null, extra: { deleted?: string } = {}): string {
  const id = `c0000000-0000-4000-8000-${String(++itemN).padStart(12, '0')}`;
  db.run(
    `INSERT INTO items (id, project_id, type_key, ref, seq, title, state, created_at, created_by, updated_at, updated_by, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, '2026-10-01', 'Camille', '2026-10-02', 'Léa', ?)`,
    id,
    projectId,
    typeKey,
    `${typeKey}-${itemN}`,
    itemN,
    `Carte ${itemN}`,
    state,
    extra.deleted ?? null,
  );
  return id;
}
function display(db: SqliteDb, projectId: string, viewKey: string, stateKey: string, s: Partial<DisplaySetting>): void {
  db.run(
    `INSERT INTO board_display (project_id, view_key, state_key, label, hidden, rank, merged_into, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, 'a', 'b', 'a', 'b')`,
    projectId,
    viewKey,
    stateKey,
    s.label ?? null,
    s.hidden ? 1 : 0,
    s.rank ?? null,
    s.mergedInto ?? null,
  );
}
const limit = (db: SqliteDb, projectId: string, viewKey: string, columnKey: string, max: number) =>
  db.run(`INSERT INTO board_limits (project_id, view_key, column_key, max_cards, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, 'a', 'b', 'a', 'b')`, projectId, viewKey, columnKey, max);

function base(): SqliteDb {
  const db = new SqliteDb(':memory:');
  dbs.push(db);
  migrate(db, upTo(), '0.0.0-test', '2026-10-28T00:00:00.000Z');
  return db;
}
const rows = (db: SqliteDb, table: string) => db.all<Record<string, unknown>>(`SELECT * FROM "${table}" ORDER BY rowid`);
const tables = (db: SqliteDb) => db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`).map((r) => r.name);
const TOUCHED = ['board_columns', 'board_placements', 'board_limits'];
const columnsOf = (db: SqliteDb, projectId: string, viewKey: string) =>
  db.all<{ id: string; label: string; rank: string; created_at: string; created_by: string; updated_at: string; updated_by: string }>(
    `SELECT id, label, rank, created_at, created_by, updated_at, updated_by FROM board_columns WHERE project_id = ? AND view_key = ? ORDER BY rank, id`,
    projectId,
    viewKey,
  );
const placementOf = (db: SqliteDb, itemId: string, viewKey: string) => db.get<{ column_id: string }>(`SELECT column_id FROM board_placements WHERE item_id = ? AND view_key = ?`, itemId, viewKey)?.column_id;

/** Identifiant attendu d'une colonne de départ, recalculé ici de façon indépendante de la migration. */
function expectedId(projectId: string, viewKey: string, stateKey: string): string {
  const hex = createHash('sha256').update(['k-libre-colonne', projectId, viewKey, stateKey].join('\0')).digest('hex').slice(0, 32);
  const variant = '89ab'[parseInt(hex[16]!, 16) & 3]!;
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

describe('K-LIBRE : migration boards.0004_free_columns', () => {
  it('existe, après boards.0003_board_done, et rien n’a été retiré des trois premières', () => {
    expect(boardsMigrations.map((m) => m.id)).toEqual(['boards.0001_init', 'boards.0002_board_limits', 'boards.0003_board_done', ID, 'boards.0005_archived_cards', 'boards.0006_archived_columns', 'boards.0007_intake_column', 'boards.0008_card_templates', 'boards.0009_status_choice', 'boards.0010_look', 'boards.0011_extra_boards']);
  });

  it('projet à étapes avec réglages : colonnes, placements, limites, parité avec l’ancien affichage ; rien d’autre ne bouge', () => {
    const db = base();
    const m = addMethod(db, definition([kanban('tableau', ['suivi'])]));
    addProject(db, 'p1', m);
    const cards = {
      a: addItem(db, 'p1', 'suivi', 'a_faire'),
      b: addItem(db, 'p1', 'suivi', 'en_cours'),
      c: addItem(db, 'p1', 'suivi', 'bloquee'),
      d: addItem(db, 'p1', 'suivi', 'terminee'),
      e: addItem(db, 'p1', 'suivi', 'annulee'),
      supprimee: addItem(db, 'p1', 'suivi', 'bloquee', { deleted: '2026-10-05' }),
      inconnue: addItem(db, 'p1', 'suivi', 'etape_disparue'),
      sansEtape: addItem(db, 'p1', 'suivi', null),
      autreType: addItem(db, 'p1', 'note', null),
    };
    const settings: Record<string, Partial<DisplaySetting>> = {
      en_cours: { label: 'Je m’en occupe' },
      bloquee: { mergedInto: 'en_cours' },
      annulee: { hidden: true },
      terminee: { rank: 'zz' },
    };
    for (const [k, s] of Object.entries(settings)) display(db, 'p1', 'tableau', k, s);
    limit(db, 'p1', 'tableau', 'en_cours', 3); // hôte
    limit(db, 'p1', 'tableau', 'annulee', 7); // colonne masquée devenue visible
    limit(db, 'p1', 'tableau', 'etape_disparue', 9); // étape inconnue : sans colonne
    const settingsList: DisplaySetting[] = Object.entries(settings).map(([stateKey, s]) => ({ stateKey, label: null, hidden: false, rank: null, mergedInto: null, ...s }));

    const others = tables(db).filter((t) => !TOUCHED.includes(t) && t !== '_migrations');
    const snapshot = Object.fromEntries(others.map((t) => [t, rows(db, t)]));
    const displayBefore = rows(db, 'board_display');
    const limitsBefore = rows(db, 'board_limits');

    migration().up(db);

    // colonnes : celles de startColumns, avec des identifiants calculés
    const expected = startColumns(workflow as never, settingsList);
    const cols = columnsOf(db, 'p1', 'tableau');
    expect(cols.map((c) => c.label)).toEqual(expected.map((c) => c.label));
    expect(cols.map((c) => c.rank)).toEqual(expected.map((c) => c.rank));
    expect(cols.map((c) => c.id)).toEqual(expected.map((c) => expectedId('p1', 'tableau', c.key)));
    for (const c of cols) expect([c.created_at, c.created_by, c.updated_at, c.updated_by]).toEqual(['2026-10-29T00:00:00.000Z', 'système', '2026-10-29T00:00:00.000Z', 'système']);
    // parité avec l'ancien écran : la colonne de chaque carte est celle que l'ancien écran montrait (masquée → la sienne)
    const old = fixedBoardColumns(workflow as never, settingsList);
    const idOf = (stateKey: string) => expectedId('p1', 'tableau', stateKey);
    const stateOf: Record<string, string> = { a: 'a_faire', b: 'en_cours', c: 'bloquee', d: 'terminee', e: 'annulee', supprimee: 'bloquee' };
    for (const [card, state] of Object.entries(stateOf)) {
      const hostKey = old.shown.find((x) => x.stateKeys.includes(state))?.key ?? state;
      expect(placementOf(db, (cards as Record<string, string>)[card]!, 'tableau'), `carte ${card}`).toBe(idOf(hostKey));
      expect(startColumnOf(expected, state)?.key).toBe(hostKey);
    }
    // supprimée comprise, étape inconnue / sans étape / autre type : aucune ligne
    expect(placementOf(db, cards.supprimee, 'tableau')).toBe(idOf('en_cours'));
    expect(placementOf(db, cards.inconnue, 'tableau')).toBeUndefined();
    expect(placementOf(db, cards.sansEtape, 'tableau')).toBeUndefined();
    expect(placementOf(db, cards.autreType, 'tableau')).toBeUndefined();
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM board_placements')!.n).toBe(6);
    // limites : recopiées sous la clé de la colonne, la ligne d'origine gardée
    const lim = (key: string) => db.get<{ max_cards: number }>(`SELECT max_cards FROM board_limits WHERE project_id = 'p1' AND column_key = ?`, key)?.max_cards;
    expect(lim(idOf('en_cours'))).toBe(3);
    expect(lim(idOf('annulee'))).toBe(7);
    expect(lim(idOf('etape_disparue'))).toBeUndefined();
    expect(limitsBefore.every((l) => rows(db, 'board_limits').some((n) => JSON.stringify(n) === JSON.stringify(l)))).toBe(true);
    expect(rows(db, 'board_limits')).toHaveLength(limitsBefore.length + 2);
    // board_display intact, aucune autre table ni ligne touchée (items et board_done comprises : aucune carte ne change d'étape)
    expect(rows(db, 'board_display')).toEqual(displayBefore);
    for (const t of others) expect(rows(db, t), `table ${t}`).toEqual(snapshot[t]);
    expect(tables(db).sort()).toEqual([...others, ...TOUCHED, '_migrations'].sort());
  });

  it('projets sans effet : « Tableau libre » avec colonnes (intact), sans colonne, flux vide, types mélangés, sans vue Kanban', () => {
    const db = base();
    const libre = addMethod(db, definition([kanban('tableau', ['note'])]));
    addProject(db, 'libre', libre);
    const n1 = addItem(db, 'libre', 'note', null);
    db.run(`INSERT INTO board_columns (id, project_id, view_key, label, rank, created_at, created_by, updated_at, updated_by) VALUES ('col-a', 'libre', 'tableau', 'Idées', 'a', 'x', 'Camille', 'x', 'Camille')`);
    db.run(`INSERT INTO board_placements (item_id, view_key, project_id, column_id, created_at, created_by, updated_at, updated_by) VALUES (?, 'tableau', 'libre', 'col-a', 'x', 'Camille', 'x', 'Camille')`, n1);
    addProject(db, 'libre2', addMethod(db, definition([kanban('tableau', ['note'])])));
    addProject(db, 'vide', addMethod(db, definition([kanban('tableau', ['jalon'])])));
    addItem(db, 'vide', 'jalon', 'x');
    addProject(db, 'melange', addMethod(db, definition([kanban('tableau', ['suivi', 'note']), kanban('deux', ['suivi', 'tache'])])));
    addItem(db, 'melange', 'suivi', 'a_faire');
    addProject(db, 'sans', addMethod(db, definition([{ key: 'liste', label: 'Liste', kind: 'list', typeKeys: ['suivi'] }])));
    addItem(db, 'sans', 'suivi', 'a_faire');
    const before = Object.fromEntries(TOUCHED.map((t) => [t, rows(db, t)]));
    migration().up(db);
    for (const t of TOUCHED) expect(rows(db, t), t).toEqual(before[t]);
  });

  it('deux vues Kanban aux flux différents, une déjà dotée de colonnes : seule l’autre est migrée', () => {
    const db = base();
    addProject(db, 'p2', addMethod(db, definition([kanban('v1', ['suivi']), kanban('v2', ['tache']), kanban('v3', ['suivi', 'suivi2'])])));
    const a = addItem(db, 'p2', 'suivi', 'bloquee');
    const b = addItem(db, 'p2', 'tache', 'ferme');
    const c = addItem(db, 'p2', 'suivi2', 'en_cours');
    db.run(`INSERT INTO board_columns (id, project_id, view_key, label, rank, created_at, created_by, updated_at, updated_by) VALUES ('deja', 'p2', 'v1', 'Déjà là', 'a', 'x', 'Camille', 'x', 'Camille')`);
    migration().up(db);
    expect(columnsOf(db, 'p2', 'v1').map((x) => x.id)).toEqual(['deja']);
    expect(placementOf(db, a, 'v1')).toBeUndefined();
    expect(columnsOf(db, 'p2', 'v2').map((x) => x.label)).toEqual(['Ouvert', 'Fermé']);
    expect(placementOf(db, b, 'v2')).toBe(expectedId('p2', 'v2', 'ferme'));
    // deux types du même flux dans une vue : une colonne par étape, les cartes des deux types y sont rangées
    expect(columnsOf(db, 'p2', 'v3')).toHaveLength(5);
    expect(placementOf(db, c, 'v3')).toBe(expectedId('p2', 'v3', 'en_cours'));
    expect(placementOf(db, a, 'v3')).toBe(expectedId('p2', 'v3', 'bloquee'));
  });

  it('rangs réglés égaux, hors forme ou absents : places rankFromIndex(i + 1) strictement croissantes, ordre de l’ancien écran', () => {
    const db = base();
    addProject(db, 'p3', addMethod(db, definition([kanban('tableau', ['suivi'])])));
    display(db, 'p3', 'tableau', 'terminee', { rank: 'M' });
    display(db, 'p3', 'tableau', 'annulee', { rank: 'M' });
    display(db, 'p3', 'tableau', 'en_cours', { rank: 'é€é' });
    display(db, 'p3', 'tableau', 'bloquee', { rank: '' });
    display(db, 'p3', 'tableau', 'a_faire', { rank: 'x'.repeat(200) });
    migration().up(db);
    const settings: DisplaySetting[] = [['terminee', 'M'], ['annulee', 'M'], ['en_cours', 'é€é'], ['bloquee', ''], ['a_faire', 'x'.repeat(200)]].map(([stateKey, rank]) => ({ stateKey: stateKey!, label: null, hidden: false, rank: rank!, mergedInto: null }));
    const expected = startColumns(workflow as never, settings);
    const cols = columnsOf(db, 'p3', 'tableau');
    expect(cols.map((c) => c.id)).toEqual(expected.map((c) => expectedId('p3', 'tableau', c.key)));
    expect(cols.map((c) => c.rank)).toEqual(['00000001', '00000002', '00000003', '00000004', '00000005']);
  });

  it('noms : espaces seuls → nom de la méthode ; 61 à 120 signes coupés à 60 sans casser un signe ; doublons gardés avec des identifiants distincts', () => {
    const db = base();
    const long = `${'x'.repeat(118)}Z1`;
    const wf = {
      ...workflow,
      states: [
        { key: 'a_faire', label: long, category: 'todo' },
        { key: 'en_cours', label: `${'x'.repeat(117)}ABC`, category: 'active' },
        { key: 'bloquee', label: `${'b'.repeat(59)}e\u0301e\u0301`, category: 'active' }, // accent décomposé à la frontière
        { key: 'terminee', label: 'Terminée', category: 'done' },
      ],
    };
    addProject(db, 'p4', addMethod(db, definition([kanban('tableau', ['suivi'])], { workflows: [wf, other, { key: 'vide', label: 'Vide', initial: '', states: [] }] })));
    display(db, 'p4', 'tableau', 'terminee', { label: '   ' });
    migration().up(db);
    const cols = columnsOf(db, 'p4', 'tableau');
    expect(cols.map((c) => c.label)).toEqual(['x'.repeat(60), 'x'.repeat(60), 'b'.repeat(59), 'Terminée']);
    expect(new Set(cols.map((c) => c.id)).size).toBe(4);
    for (const c of cols) expect(validateColumnLabel(c.label)).toEqual({ ok: true, label: c.label });
  });

  it('méthode épinglée illisible ou de forme inattendue : projet ignoré, aucune erreur', () => {
    const db = base();
    // Base d'avant les gardes JSON de `core.0022_event_chain` (D-397) : une définition illisible a pu y être écrite.
    db.exec('DROP TRIGGER IF EXISTS method_versions_json_guard_insert');
    const bad = ['pas du json', 'null', '[]', '{"views":5}', '{"views":[{"kind":"kanban","key":7,"typeKeys":"x"}],"objectTypes":null}', '{"views":[{"kind":"kanban","key":"v","typeKeys":["suivi"]}],"objectTypes":[1,null,"x"],"workflows":[{"states":"oops"}]}'];
    bad.forEach((b, i) => {
      addProject(db, `bad${i}`, addMethod(db, b));
      addItem(db, `bad${i}`, 'suivi', 'a_faire');
    });
    expect(() => migration().up(db)).not.toThrow();
    expect(rows(db, 'board_columns')).toEqual([]);
    expect(rows(db, 'board_placements')).toEqual([]);
  });

  it('données hostiles (clés de vue et d’étape, regroupement vers un chemin, noms très longs) : jamais une erreur, jamais un chemin bâti', () => {
    const db = base();
    const hostileView = '../../x"; DROP TABLE items;--';
    addProject(db, 'h1', addMethod(db, definition([kanban(hostileView, ['suivi']), kanban('', ['suivi']), kanban('tableau', ['suivi'])])));
    const c = addItem(db, 'h1', 'suivi', '../x');
    addItem(db, 'h1', 'suivi', 'a_faire');
    for (const hostile of ['../x', '', 'y'.repeat(5000), "a'b", '..\\x']) {
      display(db, 'h1', 'tableau', hostile, { label: hostile, mergedInto: hostile });
      limit(db, 'h1', 'tableau', hostile, 5);
    }
    display(db, 'h1', 'tableau', 'bloquee', { mergedInto: '../x' });
    expect(() => migration().up(db)).not.toThrow();
    expect(placementOf(db, c, 'tableau')).toBeUndefined();
    expect(columnsOf(db, 'h1', 'tableau')).toHaveLength(5);
    expect(columnsOf(db, 'h1', hostileView)).toHaveLength(5);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM items')!.n).toBe(2);
  });

  it('déterminisme : la migration jouée sur deux copies de la même base donne des lignes identiques, heures et auteurs compris', () => {
    const scenario = (db: SqliteDb) => {
      itemN = 500;
      addProject(db, 'p5', addMethod(db, definition([kanban('tableau', ['suivi'])]), 'essai.det'));
      addItem(db, 'p5', 'suivi', 'en_cours');
      addItem(db, 'p5', 'suivi', 'terminee');
      display(db, 'p5', 'tableau', 'en_cours', { label: 'Doing' });
      limit(db, 'p5', 'tableau', 'terminee', 4);
    };
    const one = base();
    const two = base();
    scenario(one);
    scenario(two);
    migration().up(one);
    migration().up(two);
    for (const t of TOUCHED) {
      expect(rows(one, t), t).toEqual(rows(two, t));
      expect(rows(one, t).length).toBeGreaterThan(0);
    }
  });

  it('identifiants : forme d’UUID (version 8, variante 8 à b), stables, distincts par projet, vue et étape', () => {
    const db = base();
    const m = addMethod(db, definition([kanban('tableau', ['suivi']), kanban('autre', ['suivi'])]));
    addProject(db, 'p6', m);
    addProject(db, 'p7', m);
    migration().up(db);
    const ids = db.all<{ id: string }>('SELECT id FROM board_columns').map((r) => r.id);
    expect(ids).toHaveLength(20);
    expect(new Set(ids).size).toBe(20);
    for (const id of ids) {
      expect(id).toMatch(UUID_PATTERN);
      expect(id[14]).toBe('8');
      expect('89ab').toContain(id[19]!);
    }
    // valeur épinglée : changer la formule changerait les identifiants de deux postes migrés séparément
    expect(expectedId('p6', 'tableau', 'a_faire')).toBe(columnsOf(db, 'p6', 'tableau').find((c) => c.label === 'À faire')!.id);
    expect(columnsOf(db, 'p6', 'tableau').find((c) => c.label === 'À faire')!.id).toBe(GOLDEN_ID);
  });

  it('rejouée à la main : sans effet (la vue a déjà ses colonnes) ; le moteur ne la rejoue pas', () => {
    const db = base();
    addProject(db, 'p8', addMethod(db, definition([kanban('tableau', ['suivi'])])));
    addItem(db, 'p8', 'suivi', 'en_cours');
    expect(migrate(db, BACKEND_MODULES.map((m) => ({ module: m.id, migrations: m.migrations })), '0.0.0-test', '2026-10-29T00:00:00.000Z')).toEqual([ID]);
    const first = Object.fromEntries(TOUCHED.map((t) => [t, rows(db, t)]));
    migration().up(db);
    for (const t of TOUCHED) expect(rows(db, t), t).toEqual(first[t]);
    expect(migrate(db, BACKEND_MODULES.map((m) => ({ module: m.id, migrations: m.migrations })), '0.0.0-test', '2026-10-29T00:00:00.000Z')).toEqual([]);
  });
});

/** Identifiant de la colonne « À faire » du projet « p6 », vue « tableau » (valeur épinglée, relevée une fois). */
const GOLDEN_ID = '710a8416-a30e-857c-b457-42be82f47ddb';
