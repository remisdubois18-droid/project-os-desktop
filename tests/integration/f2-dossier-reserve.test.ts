/**
 * F2 étape 2 — le dossier réservé `projets-partages` à la racine du Dossier des documents et la garde de `changeFolder`.
 * Deux postes simulés (deux applications d'un même processus) qui règlent le même dossier **par `documents.setFolder`** réel.
 * Statut maximal de la preuve : « intégré (Linux), postes simulés ».
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PROJECT_FILES_DIR } from '../../src/core/contracts/project-file';
import { UUID_PATTERN } from '../../src/core/domain/ids';
import { cell, forge, poste, seedDemenagement, setCell, table, testEnv, type Seed, type TestEnv } from './f1a-montage';

const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);
const codeOf = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'OK';
  } catch (e) {
    return `${(e as { code?: string }).code}: ${(e as Error).message}`;
  }
};

let env: TestEnv;
let shared: string;
let paul: { app: BackendApp; directory: string };
let seed: Seed;
let builtName: string;

/** Paul règle le dossier, range un projet avec un document dedans (donc `<uuid du document>/` au dossier) et un fichier du projet. */
async function paulFillsFolder(folder: string): Promise<void> {
  await call(paul.app, 'documents.setFolder', { folderPath: folder });
  seed = await seedDemenagement(paul.app, env);
  mkdirSync(join(folder, 'modeles'), { recursive: true });
  writeFileSync(join(folder, 'modeles', 'x.txt'), 'modèle');
  mkdirSync(join(folder, PROJECT_FILES_DIR), { recursive: true });
  builtName = '20261029-Demenagement-aaaaaaaa.posprojet';
  await call(paul.app, 'projectfile.build', { projectId: seed.projectId, filePath: join(folder, PROJECT_FILES_DIR, builtName), plain: true });
}

beforeEach(async () => {
  env = testEnv();
  shared = join(env.root, 'partage');
  mkdirSync(shared, { recursive: true });
  paul = await poste(env, 'Paul');
});
afterEach(() => env.cleanup());

describe('F2 — dossier réservé : un second poste choisit le dossier déjà rempli', () => {
  it('cercle sans issue : Marie règle le dossier de Paul (<uuid>/, modeles/, projets-partages/) puis applique le projet', async () => {
    await paulFillsFolder(shared);
    expect(readdirSync(shared).filter((n) => UUID_PATTERN.test(n)).length).toBeGreaterThan(0);
    expect(readdirSync(shared)).toEqual(expect.arrayContaining(['modeles', PROJECT_FILES_DIR]));
    const marie = await poste(env, 'Marie');
    // Réglage réel, jamais par une aide qui ne règle qu'un dossier vide.
    const set = await call(marie.app, 'documents.setFolder', { folderPath: shared });
    expect(set).toMatchObject({ folder: shared, status: 'reachable' });
    const path = join(shared, PROJECT_FILES_DIR, builtName);
    const insp = await call(marie.app, 'projectfile.inspect', { filePath: path });
    expect(insp.canApply).toBe(true);
    expect(insp.documentsFolderSet).toBe(true);
    const applied = await call(marie.app, 'projectfile.apply', { filePath: path, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect(applied.projectId).toBe(seed.projectId);
  });

  it('un dossier qui contient en plus un fichier ou un dossier quelconque reste refusé', async () => {
    await paulFillsFolder(shared);
    const marie = await poste(env, 'Marie');
    writeFileSync(join(shared, 'notes.txt'), 'autre chose');
    expect(await codeOf(call(marie.app, 'documents.setFolder', { folderPath: shared }))).toMatch(/^VALIDATION: .*d’autres éléments.*notes\.txt/);
    rmSync(join(shared, 'notes.txt'));
    mkdirSync(join(shared, 'autre'));
    expect(await codeOf(call(marie.app, 'documents.setFolder', { folderPath: shared }))).toMatch(/^VALIDATION: .*d’autres éléments.*autre/);
    expect((await call(marie.app, 'documents.getFolder', {})).folder).toBeNull();
    rmSync(join(shared, 'autre'), { recursive: true });
    expect(await codeOf(call(marie.app, 'documents.setFolder', { folderPath: shared }))).toBe('OK');
  });

  it('un nom de dossier presque identifiant, ou un identifiant en majuscules, n’est pas un document : refusé', async () => {
    const marie = await poste(env, 'Marie');
    const fake = join(env.root, 'faux');
    mkdirSync(join(fake, '0198a5f0-0000-7000-8000-00000000000'), { recursive: true }); // 35 signes
    expect(await codeOf(call(marie.app, 'documents.setFolder', { folderPath: fake }))).toMatch(/^VALIDATION: .*d’autres éléments/);
    const upper = join(env.root, 'majuscules');
    mkdirSync(join(upper, '0198A5F0-0000-7000-8000-000000000000'), { recursive: true });
    expect(await codeOf(call(marie.app, 'documents.setFolder', { folderPath: upper }))).toMatch(/^VALIDATION: .*d’autres éléments/);
  });

  it('un fichier (pas un dossier) nommé comme un identifiant n’est pas un document : refusé', async () => {
    const marie = await poste(env, 'Marie');
    const odd = join(env.root, 'fichier-uuid');
    mkdirSync(odd, { recursive: true });
    writeFileSync(join(odd, '0198a5f0-0000-7000-8000-000000000000'), 'un fichier, pas un dossier de document');
    expect(await codeOf(call(marie.app, 'documents.setFolder', { folderPath: odd }))).toMatch(/^VALIDATION: .*d’autres éléments/);
    expect((await call(marie.app, 'documents.getFolder', {})).folder).toBeNull();
  });

  it('un dossier qui ne contient que projets-partages est accepté', async () => {
    const only = join(env.root, 'seul');
    mkdirSync(join(only, PROJECT_FILES_DIR), { recursive: true });
    writeFileSync(join(only, PROJECT_FILES_DIR, 'x.posprojet'), 'peu importe');
    expect(await codeOf(call(paul.app, 'documents.setFolder', { folderPath: only }))).toBe('OK');
  });

  it('un autre élément inconnu, comme avant, reste refusé (la garde n’est pas affaiblie)', async () => {
    const odd = join(env.root, 'etrange');
    mkdirSync(join(odd, 'projets'), { recursive: true });
    expect(await codeOf(call(paul.app, 'documents.setFolder', { folderPath: odd }))).toMatch(/^VALIDATION: .*d’autres éléments.*projets/);
  });
});

describe('F2 — dossier réservé : il ne suit pas un changement de dossier', () => {
  it('changer d’un dossier à un autre ne copie pas projets-partages ; il reste dans l’ancien', async () => {
    await paulFillsFolder(shared);
    const other = join(env.root, 'autre-partage');
    mkdirSync(other, { recursive: true });
    const r = await call(paul.app, 'documents.setFolder', { folderPath: other });
    expect(r.folder).toBe(other);
    expect(existsSync(join(other, PROJECT_FILES_DIR))).toBe(false);
    expect(readdirSync(other).filter((n) => UUID_PATTERN.test(n)).length).toBeGreaterThan(0); // les documents, eux, sont copiés
    expect(existsSync(join(shared, PROJECT_FILES_DIR, builtName))).toBe(true);
  });

  it('revenir dans l’espace ne copie pas projets-partages sous files/documents', async () => {
    await paulFillsFolder(shared);
    await call(paul.app, 'documents.setFolder', { folderPath: null });
    expect(existsSync(join(paul.directory, 'files', 'documents', PROJECT_FILES_DIR))).toBe(false);
    expect(readdirSync(join(paul.directory, 'files', 'documents')).filter((n) => UUID_PATTERN.test(n)).length).toBeGreaterThan(0);
    expect(existsSync(join(shared, PROJECT_FILES_DIR, builtName))).toBe(true);
  });
});

describe('F2 — dossier réservé : l’espace se rouvre et se sauvegarde avec des fichiers dedans', () => {
  it('réouverture et sauvegarde : aucun fichier du dossier réservé n’est exigé ni sauvegardé', async () => {
    await paulFillsFolder(shared);
    await paul.app.call('workspace.close');
    await call(paul.app, 'workspace.open', { directory: paul.directory });
    expect((await call(paul.app, 'documents.getFolder', {})).status).toBe('reachable');
    // Archive héritée en clair (*.zip) : les noms d'entrées y sont lisibles, on prouve que le dossier réservé n'y est pas.
    const dest = join(env.root, 'sauvegarde.zip');
    await call(paul.app, 'backup.create', { destination: dest });
    expect(existsSync(dest)).toBe(true);
    expect(readFileSync(dest).includes(Buffer.from(PROJECT_FILES_DIR))).toBe(false);
    expect(readFileSync(dest).includes(Buffer.from(builtName))).toBe(false);
    // Le dossier réservé n'entre pas dans le compte des fichiers « hors sauvegarde » : l'inventaire ne bouge pas.
    const before = (await call(paul.app, 'documents.getFolder', {})).notInBackups;
    writeFileSync(join(shared, PROJECT_FILES_DIR, 'autre.posprojet'), 'x');
    expect((await call(paul.app, 'documents.getFolder', {})).notInBackups).toBe(before);
  });
});

describe('F2 — dossier réservé : aucun document ne peut y atterrir', () => {
  it('une ligne de version de document forgée dont le chemin passe par projets-partages est refusée', async () => {
    await paulFillsFolder(shared);
    const marie = await poste(env, 'Marie');
    await call(marie.app, 'documents.setFolder', { folderPath: shared });
    const { splitFile, joinFile } = await import('./f1a-montage');
    void joinFile;
    const bytes = readFileSync(join(shared, PROJECT_FILES_DIR, builtName));
    const forged = forge(bytes, (body) => {
      const t = table(body, 'document_versions');
      setCell(t, 0, 'relative_path', `files/documents/${PROJECT_FILES_DIR}/versions/${cell(t, 0, 'file_name')}`);
    });
    expect(splitFile(forged).body).toBeDefined();
    const path = join(env.root, 'forge.posprojet');
    writeFileSync(path, forged);
    const e = await call(marie.app, 'projectfile.inspect', { filePath: path }).then(() => null, (x) => x);
    expect(e?.details?.reason).toBe('hostile');
    expect(e.message).not.toContain(PROJECT_FILES_DIR);
    expect(existsSync(join(shared, PROJECT_FILES_DIR, 'versions'))).toBe(false);
  });
});
