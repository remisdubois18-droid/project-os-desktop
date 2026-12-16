/**
 * SM-34 — critères (2) et (3) du plan, §43 et §44 : installation propre ; mise à jour de l'espace « avant Studio » ;
 * retour arrière **selon la procédure écrite** (`docs/exploitation/RETOUR_ARRIERE_STUDIO.md`).
 *
 * La procédure, rejouée ici pas à pas :
 *   1. avant de mettre à jour : l'espace d'avant est dans le dossier du poste (ici l'archive de référence SM-02 restaurée) ;
 *   2. la mise à jour ouvre l'espace : une copie de sécurité « before-migration » est faite avant toute migration ;
 *   3. on travaille dans l'espace mis à jour (une écriture nouvelle) ;
 *   4. retour arrière : contrôle d'intégrité de la copie de sécurité (`backup.inspect`), puis `backup.restore` dans un dossier
 *      vide ; l'espace restauré a les migrations d'avant et les lignes d'avant, sans ce qui a été écrit après ;
 *   5. l'espace restauré se rouvre avec cette version (la mise à jour peut être refaite).
 * Limite dite : la version précédente du logiciel n'est pas rejouée (aucune n'est désignée, l'historique git est tronqué) ;
 * l'essai prouve l'état du fichier de base restauré, pas l'ouverture par un exécutable ancien.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { workspacePaths } from '../../src/backend/workspace/layout';
import type { ContenuEspace } from '../fixtures/espace-reference/construire';
import { NOM_ARCHIVE, NOM_CONTENU } from '../fixtures/espace-reference/construire';
import { openWorkspaceDbFile, testEnv, type TestEnv } from '../helpers/backend';
import { sansFourniesAjoutees } from '../helpers/fournies-depuis-archive';

const DOSSIER = join(__dirname, '..', 'fixtures', 'espace-reference');
const contenu = (): ContenuEspace => JSON.parse(readFileSync(join(DOSSIER, NOM_CONTENU), 'utf8')) as ContenuEspace;
const TOUTES = BACKEND_MODULES.flatMap((m) => m.migrations.map((x) => x.id)).sort();
const STUDIO = /^core\.001[4-7]_/;

let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => env.cleanup());

const poste = (nom: string) => env.makeApp({ settingsDir: join(env.root, `reglages-${nom}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: nom });

const TABLES: Record<string, string> = {
  projects: 'SELECT * FROM projects ORDER BY id',
  items: 'SELECT id, project_id, type_key, ref, title, state, fields FROM items ORDER BY id',
  links: 'SELECT * FROM links ORDER BY id',
  method_versions: 'SELECT method_key, version, status, origin, name, description, checksum, definition FROM method_versions ORDER BY method_key, version',
};

function lire(directory: string) {
  const db = openWorkspaceDbFile(workspacePaths(directory).db, env.root);
  try {
    const lignes: Record<string, unknown[]> = {};
    for (const [nom, sql] of Object.entries(TABLES)) lignes[nom] = db.all(sql);
    return { lignes, migrations: db.all<{ id: string }>('SELECT id FROM _migrations ORDER BY rowid').map((m) => m.id) };
  } finally {
    db.close();
  }
}

describe('SM-34 (2) — installation propre', () => {
  it('un espace neuf reçoit toutes les migrations (dont celles du Studio), se remplit, se sauvegarde et se restaure', async () => {
    const app = poste('Neuf');
    const directory = join(env.root, 'neuf');
    await app.call('workspace.create', { directory, name: 'Espace neuf' });
    const base = lire(directory);
    expect([...base.migrations].sort()).toEqual(TOUTES);
    expect(base.migrations.filter((m) => STUDIO.test(m))).toHaveLength(4);

    const p = await app.call('projects.create', { name: 'Premier projet', methodKey: 'builtin.simple' });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Première action' });
    expect((await app.call('items.get', { id: a.id })).title).toBe('Première action');

    const archive = join(env.root, 'neuf.posbackup');
    const motDePasse = 'essai-sm34-mot-de-passe';
    await app.call('backup.create', { destination: archive, password: motDePasse });
    const ctrl = await app.call('backup.inspect', { path: archive, password: motDePasse });
    expect(ctrl.valid).toBe(true);
    const copie = join(env.root, 'neuf-restaure');
    await app.call('backup.restore', { path: archive, directory: copie, password: motDePasse });
    expect(lire(copie).lignes).toEqual(lire(directory).lignes);
    app.dispose();
  });
});

describe('SM-34 (2) et (3) — mise à jour depuis « avant Studio » puis retour arrière selon la procédure écrite', () => {
  it('migrations à sens unique, rien perdu, copie de sécurité restaurée à l’état d’avant, mise à jour refaisable', async () => {
    // 1. l'espace d'avant le Studio, restauré sans l'ouvrir
    const app = poste('Avant');
    const directory = join(env.root, 'avant');
    await app.call('backup.restore', { path: join(DOSSIER, NOM_ARCHIVE), directory });
    const avant = lire(directory);
    expect(avant.migrations.some((m) => STUDIO.test(m))).toBe(false);
    expect(avant.lignes.projects).toHaveLength(contenu().projets.length);

    // 2. mise à jour : l'ouverture applique les migrations, après une copie de sécurité ; espace d'avant le chiffrement,
    // protégé par un mot de passe avec l'accord de la personne (SEC-N02, D-368)
    await app.call('workspace.open', { directory, protectWithPassword: 'mot-de-passe-essai', rememberOnStation: true });
    const autos = await app.call('backup.listAutomatic');
    expect(autos).toHaveLength(1);
    expect(autos[0]!.valid).toBe(true);
    const apres = lire(directory);
    expect([...apres.migrations].sort()).toEqual(TOUTES);
    // `method_versions` : l'ouverture installe en plus les versions fournies d'office ajoutées depuis l'archive (CH-342).
    for (const nom of Object.keys(TABLES)) {
      const lignes = nom === 'method_versions' ? sansFourniesAjoutees(apres.lignes[nom] as never[], avant.lignes[nom] as never[]) : apres.lignes[nom];
      expect(lignes, `rien perdu : ${nom}`).toEqual(avant.lignes[nom]);
    }

    // 3. on travaille dans l'espace mis à jour
    const p = (await app.call('projects.list', {}))[0]!;
    const nouveau = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Écrit après la mise à jour' });
    expect((await app.call('items.list', { projectId: p.id })).some((i) => i.id === nouveau.id)).toBe(true);

    // 4. retour arrière : contrôle d'intégrité puis restauration dans un dossier vide
    const controle = await app.call('backup.inspect', { path: autos[0]!.path });
    expect(controle).toMatchObject({ valid: true, reason: 'before-migration' });
    expect(controle.migrations.some((m) => STUDIO.test(m))).toBe(false);
    const retour = join(env.root, 'retour');
    expect(existsSync(retour)).toBe(false);
    const res = await app.call('backup.restore', { path: autos[0]!.path, directory: retour });
    expect(res.summary.projects).toBe(contenu().resume.projects);
    const restaure = lire(retour);
    expect(restaure.migrations).toEqual(avant.migrations); // état de migration d'avant : plus aucune migration du Studio
    expect(restaure.lignes).toEqual(avant.lignes); // les lignes d'avant, à l'identique
    expect(JSON.stringify(restaure.lignes.items)).not.toContain('Écrit après la mise à jour'); // ce qui a été écrit après n'y est pas : dit dans la procédure

    // 5. l'espace restauré se rouvre avec cette version : la mise à jour se refait
    await app.call('workspace.open', { directory: retour });
    const refait = lire(retour);
    expect([...refait.migrations].sort()).toEqual(TOUTES);
    for (const nom of Object.keys(TABLES)) expect(nom === 'method_versions' ? sansFourniesAjoutees(refait.lignes[nom] as never[], avant.lignes[nom] as never[]) : refait.lignes[nom]).toEqual(avant.lignes[nom]);
    app.dispose();
  });

  it('les migrations du Studio sont à sens unique : aucune n’a de retour, et l’espace mis à jour garde ses colonnes neuves', () => {
    const core = BACKEND_MODULES.find((m) => m.id === 'core')!;
    const studio = core.migrations.filter((m) => STUDIO.test(m.id));
    expect(studio.map((m) => m.id)).toEqual([
      'core.0014_method_draft_archive',
      'core.0015_decision_point_key',
      'core.0016_item_method_element',
      'core.0017_migration_resolutions',
    ]);
    for (const m of studio) expect(Object.keys(m).sort(), m.id).toEqual(['description', 'id', 'up']);
  });
});
