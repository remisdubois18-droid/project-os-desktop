/**
 * SM-21 — critères (2) et (4) du plan : mise à jour de l'espace « avant Studio » (espace de référence SM-02, fabriqué avant
 * `core.0014`, D-145, ARB-R-09 ; jamais d'une version installée, aucune n'étant désignée).
 *
 * (2) l'espace est mis à jour sans perte : chaque ligne des tables d'avant, lue **dans le fichier de base avant l'ouverture**,
 *     se retrouve à l'identique après, la copie de sécurité est faite avant, les colonnes neuves sont vides ;
 * (4) une migration forcée à échouer, sur une copie de cet espace : l'ouverture est refusée, rien n'est modifié (aucune migration
 *     du Studio n'est restée à moitié), la sauvegarde de sécurité est présente et valide, et l'espace s'ouvre ensuite
 *     normalement avec le registre habituel.
 * Postes simulés, jamais deux PC. Aucune importation d'écran ni de module qui importe React ou `api/client.ts`.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { configureTechLog, readTechLog } from '../../src/backend/app/tech-log';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import { workspacePaths } from '../../src/backend/workspace/layout';
import { AUTO_BACKUP_DIR } from '../../src/core/backup/format';
import { checksumOf } from '../../src/backend/util/hash';
import type { ContenuEspace } from '../fixtures/espace-reference/construire';
import { NOM_ARCHIVE, NOM_CONTENU } from '../fixtures/espace-reference/construire';
import { openWorkspaceDbFile, testEnv, type TestEnv } from '../helpers/backend';
import { methodesAttendues, sansFourniesAjoutees } from '../helpers/fournies-depuis-archive';

const DOSSIER = join(__dirname, '..', 'fixtures', 'espace-reference');
const contenu = (): ContenuEspace => JSON.parse(readFileSync(join(DOSSIER, NOM_CONTENU), 'utf8')) as ContenuEspace;

/** Le journal est en JSON : sous Windows, un chemin y paraît avec ses antislashs doublés ; sans cette forme, `not.toContain(chemin)` serait toujours vrai. */
const echappe = (chemin: string): string => JSON.stringify(chemin).slice(1, -1);

let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => {
  configureTechLog(null);
  env.cleanup();
});

/** Tables d'avant Studio relues telles quelles dans le fichier de base : colonnes d'avant seulement. */
const TABLES_AVANT: Record<string, string> = {
  projects: 'SELECT * FROM projects ORDER BY id',
  items: 'SELECT id, project_id, type_key, ref, title, state, fields FROM items ORDER BY id',
  links: 'SELECT * FROM links ORDER BY id',
  proposals: 'SELECT * FROM proposals ORDER BY id',
  milestone_decisions: 'SELECT id, project_id, phase_key, kind, comment, reserves, checks, decided_by, decided_at FROM milestone_decisions ORDER BY id',
  method_versions: 'SELECT method_key, version, status, origin, name, description, checksum, definition, created_at, created_by, derived_from_key FROM method_versions ORDER BY method_key, version',
  events: 'SELECT seq, action, entity_id FROM events ORDER BY seq',
};

function lireBase(directory: string): { lignes: Record<string, Record<string, unknown>[]>; migrations: string[] } {
  const db = openWorkspaceDbFile(workspacePaths(directory).db, env.root);
  try {
    const lignes: Record<string, Record<string, unknown>[]> = {};
    for (const [nom, sql] of Object.entries(TABLES_AVANT)) lignes[nom] = db.all<Record<string, unknown>>(sql);
    return { lignes, migrations: db.all<{ id: string }>('SELECT id FROM _migrations ORDER BY rowid').map((m) => m.id) };
  } finally {
    db.close();
  }
}

const poste = (nom: string, modules?: BackendModule[]) =>
  env.makeApp({ settingsDir: join(env.root, `reglages-${nom}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: nom, ...(modules ? { modules } : {}) });

/** Copie de l'espace « avant Studio » restaurée sur un poste, sans l'ouvrir : le fichier de base est celui d'avant. */
async function copieAvantStudio(nom: string, modules?: BackendModule[]) {
  const app = poste(nom, modules);
  const directory = join(env.root, nom);
  await app.call('backup.restore', { path: join(DOSSIER, NOM_ARCHIVE), directory });
  return { app, directory };
}

const echouant: BackendModule = {
  id: 'core',
  migrations: [
    ...BACKEND_MODULES.find((m) => m.id === 'core')!.migrations,
    {
      id: 'core.0099_essai_forcer_echec',
      description: 'migration d’essai SM-21, forcée à échouer',
      up: (db) => {
        db.exec('CREATE TABLE essai_sm21 (id TEXT)'); // laisse une trace si la transaction n'est pas défaite
        throw new Error('échec forcé par l’essai SM-21');
      },
    },
  ],
};
const registreEchouant = BACKEND_MODULES.map((m) => (m.id === 'core' ? { ...m, migrations: echouant.migrations } : m));

describe('SM-21 (2) — l’espace « avant Studio » est mis à jour sans perte', () => {
  it('chaque ligne d’avant est retrouvée à l’identique, la copie de sécurité précède, les colonnes neuves sont vides', async () => {
    const { app, directory } = await copieAvantStudio('avant');
    const avant = lireBase(directory);
    // Garde contre un essai vide : l'espace de référence est bien « avant Studio » et il porte des données.
    expect(avant.migrations.some((m) => /^core\.0014_/.test(m))).toBe(false);
    expect(avant.lignes.projects).toHaveLength(contenu().projets.length);
    expect(avant.lignes.items!.length).toBeGreaterThan(0);
    expect(avant.lignes.method_versions!.length).toBeGreaterThan(0);

    await app.call('workspace.open', { directory, protectWithPassword: 'mot-de-passe-essai', rememberOnStation: true });
    app.dispose();
    const apres = lireBase(directory);
    const attendu = BACKEND_MODULES.flatMap((m) => m.migrations.map((x) => x.id));
    expect([...apres.migrations].sort()).toEqual([...attendu].sort());
    for (const nom of Object.keys(TABLES_AVANT)) {
      if (nom === 'events') {
        // Le journal ne perd aucun évènement d'avant ; l'ouverture et la mise à jour peuvent en ajouter à la suite.
        expect(apres.lignes[nom]!.slice(0, avant.lignes[nom]!.length), nom).toEqual(avant.lignes[nom]);
      } else {
        // `method_versions` : l'ouverture installe en plus les versions fournies d'office ajoutées depuis l'archive (CH-342).
        const lignes = nom === 'method_versions' ? sansFourniesAjoutees(apres.lignes[nom] as never[], avant.lignes[nom] as never[]) : apres.lignes[nom];
        expect(lignes, nom).toEqual(avant.lignes[nom]);
      }
    }
    // Colonnes neuves : vides pour tout l'existant.
    const db = openWorkspaceDbFile(workspacePaths(directory).db, env.root);
    try {
      expect(db.all('SELECT 1 FROM items WHERE method_element IS NOT NULL')).toEqual([]);
      expect(db.all('SELECT 1 FROM milestone_decisions WHERE point_key IS NOT NULL')).toEqual([]);
      expect(db.all('SELECT 1 FROM method_draft_archive')).toEqual([]);
      expect(db.all('SELECT 1 FROM method_versions WHERE release_note IS NOT NULL OR applies_to IS NOT NULL OR derived_from_version IS NOT NULL')).toEqual([]);
    } finally {
      db.close();
    }
  });

  it('copie de sécurité « before-migration » valide, sans les migrations du Studio ; contenu.json retrouvé par l’API', async () => {
    const { app, directory } = await copieAvantStudio('avant');
    await app.call('workspace.open', { directory, protectWithPassword: 'mot-de-passe-essai', rememberOnStation: true });
    const autos = await app.call('backup.listAutomatic');
    expect(autos).toHaveLength(1);
    expect(autos[0]!.valid).toBe(true);
    const inspectee = await app.call('backup.inspect', { path: autos[0]!.path });
    expect(inspectee.reason).toBe('before-migration');
    expect(inspectee.migrations.some((m) => /^core\.001[4-6]_/.test(m))).toBe(false);
    expect(autos[0]!.pendingMigrations.filter((m) => /^core\.001[4-6]_/.test(m))).toHaveLength(3);
    const c = contenu();
    expect(inspectee.summary).toMatchObject({ projects: c.resume.projects, items: c.resume.items, methods: c.resume.methods });
    const methodes = [];
    for (const m of await app.call('methods.list', { includeDrafts: false })) {
      const rec = await app.call('methods.get', { key: m.key, version: m.version });
      methodes.push({ cle: m.key, version: m.version, statut: m.status, origine: m.origin, empreinte: checksumOf(rec.definition) });
    }
    methodes.sort((a, b) => `${a.cle}@${a.version}`.localeCompare(`${b.cle}@${b.version}`));
    // Versions fournies d'office ajoutées depuis l'archive, installées à l'ouverture : `fournies-depuis-archive` (CH-342).
    expect(methodes).toEqual(methodesAttendues(c).filter((x) => x.statut !== 'draft'));
  });
});

describe('SM-21 (4) — migration forcée à échouer sur une copie de l’espace « avant Studio »', () => {
  it('ouverture refusée, base inchangée, sauvegarde de sécurité présente et valide ; l’espace s’ouvre ensuite normalement', async () => {
    const { app, directory } = await copieAvantStudio('copie', registreEchouant);
    const avant = lireBase(directory);
    const refus = await app.invoke('workspace.open', { directory, protectWithPassword: 'mot-de-passe-essai', rememberOnStation: true });
    expect(refus.ok).toBe(false);
    // La sauvegarde de sécurité, faite avant la migration, est là et se relit (par le poste qui l'a produite : sa clé d'espace est dans son coffre).
    const dossierAuto = join(directory, ...AUTO_BACKUP_DIR.split('/'));
    expect(existsSync(dossierAuto)).toBe(true);
    const archives = readdirSync(dossierAuto).filter((n) => n.endsWith('.posbackup'));
    expect(archives).toHaveLength(1);
    const inspectee = await app.call('backup.inspect', { path: join(dossierAuto, archives[0]!) });
    expect(inspectee).toMatchObject({ valid: true, reason: 'before-migration', encrypted: true });
    expect(inspectee.migrations.some((m) => /^core\.00(1[4-6]|99)_/.test(m))).toBe(false); // l'état d'avant la mise à jour
    expect(inspectee.summary.projects).toBe(contenu().projets.length);
    app.dispose();

    // Rien n'est resté à moitié : aucune migration du Studio, aucune table d'essai ; mêmes lignes qu'avant.
    const apres = lireBase(directory);
    expect(apres.migrations).toEqual(avant.migrations);
    expect(apres.migrations.some((m) => /^core\.00(1[4-6]|99)_/.test(m))).toBe(false);
    expect(apres.lignes).toEqual(avant.lignes);
    const db = openWorkspaceDbFile(workspacePaths(directory).db, env.root);
    try {
      expect(db.all("SELECT name FROM sqlite_master WHERE name IN ('essai_sm21', 'method_draft_archive')")).toEqual([]);
    } finally {
      db.close();
    }

    // L'espace est utilisable : le poste d'origine (même coffre) le rouvre avec le registre habituel, mis à jour sans perte.
    const normal = poste('copie');
    await normal.call('workspace.open', { directory });
    const autos = await normal.call('backup.listAutomatic');
    // Le coffre du harnais est propre à chaque instance : la copie du premier essai n'y est pas relisible ; celle de cette ouverture l'est.
    expect(autos.filter((a) => a.valid).length).toBeGreaterThanOrEqual(1);
    const final = lireBase(directory);
    expect([...final.migrations].sort()).toEqual(BACKEND_MODULES.flatMap((m) => m.migrations.map((x) => x.id)).sort());
    for (const nom of Object.keys(TABLES_AVANT)) {
      if (nom === 'events') expect(final.lignes[nom]!.slice(0, avant.lignes[nom]!.length)).toEqual(avant.lignes[nom]);
      else expect(nom === 'method_versions' ? sansFourniesAjoutees(final.lignes[nom] as never[], avant.lignes[nom] as never[]) : final.lignes[nom], nom).toEqual(avant.lignes[nom]);
    }
    const noms = (await normal.call('projects.list', {})).map((p) => p.name).sort((a, b) => a.localeCompare(b, 'fr'));
    expect(noms).toEqual(contenu().projets.map((p) => p.nom));
    const p = (await normal.call('projects.list', {}))[0]!;
    const cree = await normal.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Écrit après la mise à jour' });
    expect((await normal.call('items.get', { id: cree.id })).title).toBe('Écrit après la mise à jour');
  });

  it('l’échec de migration laisse une ligne au journal technique, sans titre, nom ni chemin', async () => {
    const logDir = join(env.root, 'logs');
    configureTechLog(logDir);
    const { app, directory } = await copieAvantStudio('copie', registreEchouant);
    const refus = await app.invoke('workspace.open', { directory, protectWithPassword: 'mot-de-passe-essai', rememberOnStation: true });
    expect(refus.ok).toBe(false);
    const lignes = readTechLog().trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(lignes.filter((l) => l.method === 'workspace.open' || /MIGRAT/.test(String(l.code))), 'ligne de la migration échouée').toHaveLength(1);
    for (const morceau of ['échec forcé', 'essai_sm21', directory, env.root, echappe(directory), echappe(env.root), 'Projet simple']) expect(readTechLog()).not.toContain(morceau);
  });
});

// ROUGE CONSTATÉ, POUR UN DÉFAUT DU CODE (Demande D2 de la fiche) : l'échec de la sauvegarde de sécurité est expliqué (VALIDATION), jamais INTERNAL, et aucun appel du journal technique n'existe dans backup/. Ne pas désactiver.
describe('SM-21 (5) — (J) la sauvegarde de sécurité échouée avant une mise à jour écrit une ligne au journal technique', () => {
  it('sauvegarde de sécurité impossible : ouverture refusée, base inchangée, une ligne au journal, sans titre, nom ni chemin', async () => {
    const logDir = join(env.root, 'logs');
    configureTechLog(logDir);
    const { app, directory } = await copieAvantStudio('copie');
    const avant = lireBase(directory);
    // Un fichier tient la place du dossier « files/backup » : la sauvegarde de sécurité ne peut pas s'y écrire (ENOTDIR).
    mkdirSync(join(directory, 'files'), { recursive: true });
    writeFileSync(join(directory, 'files', 'backup'), 'obstacle');
    const refus = await app.invoke('workspace.open', { directory, protectWithPassword: 'mot-de-passe-essai', rememberOnStation: true });
    expect(refus.ok).toBe(false);
    expect((refus as { error?: { code?: string } }).error?.code).toBe('VALIDATION'); // expliqué, non INTERNAL
    app.dispose();
    const apres = lireBase(directory);
    expect(apres.migrations).toEqual(avant.migrations); // aucune migration : la sauvegarde précède, son échec arrête tout
    expect(apres.lignes).toEqual(avant.lignes);
    const lignes = readTechLog().trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(lignes.filter((l) => /BACKUP/.test(String(l.code)) || l.method === 'workspace.open'), 'ligne (J) de la sauvegarde de sécurité échouée').toHaveLength(1);
    for (const morceau of ['obstacle', 'Projet simple', directory, env.root, echappe(directory), echappe(env.root)]) expect(readTechLog()).not.toContain(morceau);
  });
});

