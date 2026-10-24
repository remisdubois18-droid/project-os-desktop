/**
 * SAV-5 (R-14, REV-DE-1) : rotation « garder les N dernières » de la sauvegarde programmée. Rien n'est effacé sans le choix
 * explicite ; seuls les fichiers de la liste de l'état, à l'identité prouvée (dossier réel, fichier ordinaire, taille, en-tête
 * POSENC de même sel et même préfixe), sont effacés ; tout le reste est gardé.
 */
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { peekPosencHeader } from '../../src/backend/modules/backup/crypto';
import { ROTATION_LIST_MARGIN, pruneScheduledFiles } from '../../src/backend/modules/backup/schedule';
import type { ScheduleWrittenFile } from '../../src/backend/modules/backup/schedule-store';
import { realPathOf } from '../../src/backend/util/paths';
import { testEnv, type TestEnv } from '../helpers/backend';

const PW = 'mot-de-passe-de-test';
let env: TestEnv;
afterEach(() => env?.cleanup());

async function setup(count: number) {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const dest = join(env.root, 'cle');
  mkdirSync(dest, { recursive: true });
  const files: ScheduleWrittenFile[] = [];
  for (let i = 0; i < count; i++) {
    const name = `Espace 2026-10-${String(10 + i).padStart(2, '0')} 12h00m00 abcdefgh (programmée).posbackup`;
    const info = await app.call('backup.create', { destination: join(dest, name), password: PW });
    const h = peekPosencHeader(info.path)!;
    files.push({ directory: realPathOf(dest), name, size: statSync(info.path).size, createdAt: `2026-10-${String(10 + i).padStart(2, '0')}T10:00:00.000Z`, salt: h.kdf.salt, noncePrefix: h.cipher.noncePrefix });
  }
  return { app, dest, files, workspaceDir: app.requireSession().info.directory };
}

describe('rotation « garder les N dernières » (SAV-5)', () => {
  it('tout garder (par défaut) : rien n’est touché', async () => {
    const { dest, files, workspaceDir } = await setup(3);
    const r = pruneScheduledFiles({ files, keep: null, destination: dest, workspaceDir });
    expect(r).toMatchObject({ deleted: [], dropped: [], kept: [] });
    expect(r.files).toHaveLength(3);
    expect(readdirSync(dest)).toHaveLength(3);
  });

  it('N = 2 sur quatre : les deux plus anciennes effacées, la sauvegarde manuelle du même dossier jamais touchée', async () => {
    const { app, dest, files, workspaceDir } = await setup(4);
    const manual = await app.call('backup.create', { destination: join(dest, 'manuelle.posbackup'), password: PW });
    writeFileSync(join(dest, 'notes.txt'), 'à moi');
    const r = pruneScheduledFiles({ files, keep: 2, destination: dest, workspaceDir });
    expect(r.deleted).toEqual([files[0]!.name, files[1]!.name]);
    expect(r.files.map((f) => f.name)).toEqual([files[2]!.name, files[3]!.name]);
    expect(existsSync(manual.path)).toBe(true);
    expect(existsSync(join(dest, 'notes.txt'))).toBe(true);
    expect(readdirSync(dest).sort()).toEqual([files[2]!.name, files[3]!.name, 'manuelle.posbackup', 'notes.txt'].sort());
  });

  it('identité non prouvée : sauvegarde étrangère de même taille, taille différente, lien : sortis de la liste, jamais effacés', async () => {
    const { app, dest, files, workspaceDir } = await setup(5);
    // 1. Fichier remplacé par une autre sauvegarde POSENC (autre sel), rognée à la même taille.
    const foreign = await app.call('backup.create', { destination: join(env.root, 'autre.posbackup'), password: PW });
    renameSync(join(dest, files[0]!.name), join(env.root, 'mis-de-cote'));
    copyFileSync(foreign.path, join(dest, files[0]!.name));
    if (statSync(join(dest, files[0]!.name)).size > files[0]!.size) truncateSync(join(dest, files[0]!.name), files[0]!.size);
    else files[0] = { ...files[0]!, size: statSync(join(dest, files[0]!.name)).size };
    // 2. Taille différente.
    writeFileSync(join(dest, files[1]!.name), 'autre contenu');
    // 3. Lien vers un fichier de la personne.
    const precious = join(env.root, 'precieux.txt');
    writeFileSync(precious, 'à garder');
    renameSync(join(dest, files[2]!.name), join(env.root, 'mis-de-cote-2'));
    symlinkSync(precious, join(dest, files[2]!.name));
    const r = pruneScheduledFiles({ files, keep: 2, destination: dest, workspaceDir });
    expect(r.deleted).toEqual([]);
    expect(r.dropped.sort()).toEqual([files[0]!.name, files[1]!.name, files[2]!.name].sort());
    for (const f of files.slice(0, 3)) expect(existsSync(join(dest, f.name))).toBe(true);
    expect(existsSync(precious)).toBe(true);
    expect(r.files.map((f) => f.name)).toEqual([files[3]!.name, files[4]!.name]);
  });

  it('dossier de destination devenu un lien ou absent : rien n’est effacé, la liste est gardée', async () => {
    const { dest, files, workspaceDir } = await setup(3);
    const moved = join(env.root, 'cle-deplacee');
    renameSync(dest, moved);
    symlinkSync(moved, dest);
    const viaLink = pruneScheduledFiles({ files, keep: 1, destination: dest, workspaceDir });
    expect(viaLink).toMatchObject({ deleted: [], dropped: [] });
    expect(viaLink.files).toHaveLength(3);
    expect(readdirSync(moved)).toHaveLength(3);
    const absent = pruneScheduledFiles({ files, keep: 1, destination: join(env.root, 'clé-retirée'), workspaceDir });
    expect(absent).toMatchObject({ deleted: [], dropped: [] });
    expect(absent.files).toHaveLength(3);
  });

  it('effacement qui échoue (fichier retenu) : gardé dans la liste ; fichier déjà disparu : sorti de la liste', async () => {
    const { dest, files, workspaceDir } = await setup(3);
    const busy = pruneScheduledFiles({ files, keep: 1, destination: dest, workspaceDir }, () => {
      throw Object.assign(new Error('retenu'), { code: 'EBUSY' });
    });
    expect(busy).toMatchObject({ deleted: [], kept: [files[0]!.name, files[1]!.name] });
    expect(busy.files).toHaveLength(3);
    const gone = pruneScheduledFiles({ files, keep: 1, destination: dest, workspaceDir }, () => {
      throw Object.assign(new Error('absent'), { code: 'ENOENT' });
    });
    expect(gone.dropped).toEqual([files[0]!.name, files[1]!.name]);
  });

  it('liste bornée à N + 20 : les plus anciens en sortent sans être effacés', async () => {
    const { dest, files, workspaceDir } = await setup(1);
    // Entrées anciennes d'un dossier qui n'est plus celui de la destination : gardées tant que la borne le permet.
    const old = Array.from({ length: 30 }, (_, i) => ({ ...files[0]!, directory: join(env.root, 'ancienne-cle'), name: `vieux-${i}.posbackup`, createdAt: `2026-09-${String(1 + (i % 28)).padStart(2, '0')}T0${i % 10}:00:00.000Z` }));
    const r = pruneScheduledFiles({ files: [...old, ...files], keep: 1, destination: dest, workspaceDir });
    expect(r.deleted).toEqual([]);
    expect(r.files.length).toBe(1 + ROTATION_LIST_MARGIN);
    expect(r.files.map((f) => f.name)).toContain(files[0]!.name);
    expect(existsSync(join(dest, files[0]!.name))).toBe(true);
  });
});

describe('rotation : chaque contrôle seul suffit à empêcher l’effacement (SAV-5)', () => {
  it('destination donnée par un lien vers le même dossier : rien n’est effacé', async () => {
    const { dest, files, workspaceDir } = await setup(3);
    const link = join(env.root, 'lien-cle');
    symlinkSync(dest, link);
    const r = pruneScheduledFiles({ files, keep: 1, destination: link, workspaceDir });
    expect(r.deleted).toEqual([]);
    expect(readdirSync(dest)).toHaveLength(3);
  });

  it('même en-tête, taille différente (octets ajoutés) : sorti de la liste, jamais effacé', async () => {
    const { dest, files, workspaceDir } = await setup(2);
    appendFileSync(join(dest, files[0]!.name), 'x');
    const r = pruneScheduledFiles({ files, keep: 1, destination: dest, workspaceDir });
    expect(r).toMatchObject({ deleted: [], dropped: [files[0]!.name] });
    expect(existsSync(join(dest, files[0]!.name))).toBe(true);
  });

  it.each(['salt', 'noncePrefix'] as const)('en-tête qui ne diffère que par « %s » (même taille) : jamais effacé', async (field) => {
    const { dest, files, workspaceDir } = await setup(2);
    const path = join(dest, files[0]!.name);
    const buf = readFileSync(path);
    const nl = buf.indexOf(0x0a);
    const header = buf.subarray(0, nl).toString('utf8');
    const value = field === 'salt' ? files[0]!.salt : files[0]!.noncePrefix;
    // Premier caractère changé dans l'alphabet base64 (le dernier porte des bits contraints) : l'en-tête reste valide et
    // seule la comparaison peut refuser.
    const swapped = (value[0] === 'A' ? 'B' : 'A') + value.slice(1);
    expect(peekPosencHeader(path)).not.toBeNull();
    expect(swapped.length).toBe(value.length);
    writeFileSync(path, Buffer.concat([Buffer.from(header.replace(value, swapped), 'utf8'), buf.subarray(nl)]));
    expect(statSync(path).size).toBe(files[0]!.size);
    expect(peekPosencHeader(path)?.[field === 'salt' ? 'kdf' : 'cipher']).toMatchObject({ [field]: swapped });
    const r = pruneScheduledFiles({ files, keep: 1, destination: dest, workspaceDir });
    expect(r).toMatchObject({ deleted: [], dropped: [files[0]!.name] });
    expect(existsSync(path)).toBe(true);
  });
});
