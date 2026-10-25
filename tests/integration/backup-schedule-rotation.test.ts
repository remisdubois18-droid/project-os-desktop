/**
 * SAV-5 (R-14, REV-DE-1) : rotation « garder les N dernières » de la sauvegarde programmée. Rien n'est effacé sans le choix
 * explicite ; jamais la sauvegarde qui vient d'être écrite ; seuls les fichiers de la liste de l'état, à l'identité prouvée,
 * dans l'ordre réel d'écriture (jamais l'horloge) ; liste incohérente → rien effacé. Essais issus de la relecture hostile du
 * 2026-10-24 (tranche d'abord refusée : horloge reculée, doublons, noms hostiles, lecture seule).
 */
import { appendFileSync, chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { peekPosencHeader } from '../../src/backend/modules/backup/crypto';
import { ROTATION_LIST_MARGIN, ROTATION_MAX_DELETIONS, pruneScheduledFiles } from '../../src/backend/modules/backup/schedule';
import type { ScheduleWrittenFile } from '../../src/backend/modules/backup/schedule-store';
import { realPathOf } from '../../src/backend/util/paths';
import { testEnv, type TestEnv } from '../helpers/backend';

const PW = 'mot-de-passe-de-test';
const NOW = new Date('2026-10-30T12:00:00.000Z');
let env: TestEnv;
afterEach(() => env?.cleanup());

const nameOf = (i: number) => `Espace 2026-10-${String(10 + i).padStart(2, '0')} 12h00m00 abcdefgh (programmée).posbackup`;

async function setup(count: number, dates?: string[]) {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const dest = join(env.root, 'cle');
  mkdirSync(dest, { recursive: true });
  const files: ScheduleWrittenFile[] = [];
  for (let i = 0; i < count; i++) {
    const info = await app.call('backup.create', { destination: join(dest, nameOf(i)), password: PW });
    const h = peekPosencHeader(info.path)!;
    files.push({ directory: realPathOf(dest), name: nameOf(i), size: statSync(info.path).size, createdAt: dates?.[i] ?? `2026-10-${String(10 + i).padStart(2, '0')}T10:00:00.000Z`, salt: h.kdf.salt, noncePrefix: h.cipher.noncePrefix });
  }
  const workspaceDir = app.requireSession().info.directory;
  const prune = (over: Partial<Parameters<typeof pruneScheduledFiles>[0]> = {}, unlink?: (p: string) => void, afterPark?: (p: string) => void) =>
    pruneScheduledFiles({ files, justWritten: files[files.length - 1]!, keep: 2, destination: dest, workspaceDir, now: NOW, ...over }, unlink, afterPark);
  return { app, dest, files, workspaceDir, prune };
}

describe('rotation « garder les N dernières » (SAV-5)', () => {
  it('tout garder (par défaut) : rien n’est touché', async () => {
    const { dest, prune } = await setup(3);
    const r = prune({ keep: null });
    expect(r).toMatchObject({ deleted: [], dropped: [], kept: [], anomaly: null });
    expect(r.files).toHaveLength(3);
    expect(readdirSync(dest)).toHaveLength(3);
  });

  it('N = 2 sur quatre : les deux plus anciennes effacées, la sauvegarde manuelle et les autres fichiers jamais touchés', async () => {
    const { app, dest, files, prune } = await setup(4);
    await app.call('backup.create', { destination: join(dest, 'manuelle.posbackup'), password: PW });
    writeFileSync(join(dest, 'notes.txt'), 'à moi');
    const r = prune();
    expect(r).toMatchObject({ deleted: [files[0]!.name, files[1]!.name], dropped: [], kept: [], anomaly: null });
    expect(r.files.map((f) => f.name)).toEqual([files[2]!.name, files[3]!.name]);
    expect(readdirSync(dest).sort()).toEqual([files[2]!.name, files[3]!.name, 'manuelle.posbackup', 'notes.txt'].sort());
  });

  it('valeur de N invalide : refus explicite, rien effacé', async () => {
    const { dest, prune } = await setup(2);
    for (const keep of [0, -1, 1.5, 100]) expect(() => prune({ keep })).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(readdirSync(dest)).toHaveLength(2);
  });
});

describe('la sauvegarde qui vient d’être écrite n’est jamais effacée (B1)', () => {
  it('horloge revenue en arrière (date la plus ancienne en dernier) : liste incohérente, rien effacé', async () => {
    const { dest, prune } = await setup(3, ['2026-10-10T10:00:00.000Z', '2026-10-11T10:00:00.000Z', '2020-01-01T10:00:00.000Z']);
    for (const keep of [1, 2]) {
      const r = prune({ keep, now: new Date('2020-01-01T12:00:00.000Z') });
      expect(r).toMatchObject({ deleted: [], dropped: [], anomaly: 'order' });
      expect(r.files).toHaveLength(3);
    }
    expect(readdirSync(dest)).toHaveLength(3);
  });

  it('date postérieure à maintenant (horloge avancée puis corrigée) : rien effacé', async () => {
    const { dest, prune } = await setup(3, ['2026-10-10T10:00:00.000Z', '2030-01-01T00:00:00.000Z', '2030-01-02T00:00:00.000Z']);
    expect(prune({ keep: 1 })).toMatchObject({ deleted: [], anomaly: 'order' });
    expect(readdirSync(dest)).toHaveLength(3);
  });

  it('sauvegarde écrite absente de la liste, ou pas en dernier : rien effacé', async () => {
    const { dest, files, prune } = await setup(3);
    expect(prune({ files: files.slice(0, 2), keep: 1 })).toMatchObject({ deleted: [], anomaly: 'just-written-missing' });
    expect(prune({ files: [files[0]!, files[2]!, files[1]!], keep: 1 })).toMatchObject({ deleted: [], anomaly: 'just-written-missing' });
    expect(readdirSync(dest)).toHaveLength(3);
  });

  it('ordre de la liste et non de la chaîne de date (formats ISO mélangés) : la plus récente reste', async () => {
    const { dest, files, prune } = await setup(2, ['2026-10-10T10:00:00Z', '2026-10-10T10:00:00.500Z']);
    const r = prune({ keep: 1 });
    expect(r.deleted).toEqual([files[0]!.name]);
    expect(existsSync(join(dest, files[1]!.name))).toBe(true);
  });
});

describe('liste incohérente ou forgée (M1, M2)', () => {
  it('entrée en double (y compris par la casse sous Windows et macOS) : rien effacé', async () => {
    const { dest, files, prune } = await setup(2);
    expect(prune({ files: [files[0]!, files[1]!, files[1]!], keep: 1 })).toMatchObject({ deleted: [], anomaly: 'duplicate' });
    expect(readdirSync(dest)).toHaveLength(2);
  });

  it.each(['../a-garder/x.posbackup', 'archives/x.posbackup', '..', '.', 'x.posbackup.', '/etc/x', 'a\\b.posbackup', 'C:x'])('nom non sûr « %s » : sorti de la liste, rien effacé hors du dossier', async (bad) => {
    const { dest, files, prune } = await setup(2);
    // Une sauvegarde rangée par la personne dans un dossier voisin, avec la même identité que l'entrée forgée.
    const keepDir = join(env.root, 'a-garder');
    mkdirSync(join(dest, 'archives'), { recursive: true });
    mkdirSync(keepDir, { recursive: true });
    copyFileSync(join(dest, files[0]!.name), join(keepDir, 'x.posbackup'));
    copyFileSync(join(dest, files[0]!.name), join(dest, 'archives', 'x.posbackup'));
    const forged = [{ ...files[0]!, name: bad }, files[1]!];
    const r = prune({ files: forged, keep: 1 });
    expect(r.deleted).toEqual([]);
    expect(r.dropped).toEqual([bad]);
    expect(existsSync(join(keepDir, 'x.posbackup'))).toBe(true);
    expect(existsSync(join(dest, 'archives', 'x.posbackup'))).toBe(true);
  });

  it('fichier dans le dossier de l’espace : jamais effacé', async () => {
    const { files, workspaceDir, prune } = await setup(2);
    const inside = join(workspaceDir, 'files');
    mkdirSync(inside, { recursive: true });
    copyFileSync(join(env.root, 'cle', files[0]!.name), join(inside, files[0]!.name));
    const r = prune({ files: [{ ...files[0]!, directory: realPathOf(inside) }, { ...files[1]! }], justWritten: files[1]!, keep: 1, destination: inside });
    expect(r.deleted).toEqual([]);
    expect(existsSync(join(inside, files[0]!.name))).toBe(true);
  });
});

describe('identité non prouvée : jamais effacé', () => {
  it('sauvegarde étrangère de même taille, taille différente, lien : sortis de la liste', async () => {
    const { app, dest, files, prune } = await setup(5);
    const foreign = await app.call('backup.create', { destination: join(env.root, 'autre.posbackup'), password: PW });
    renameSync(join(dest, files[0]!.name), join(env.root, 'mis-de-cote'));
    copyFileSync(foreign.path, join(dest, files[0]!.name));
    if (statSync(join(dest, files[0]!.name)).size > files[0]!.size) truncateSync(join(dest, files[0]!.name), files[0]!.size);
    else files[0] = { ...files[0]!, size: statSync(join(dest, files[0]!.name)).size };
    writeFileSync(join(dest, files[1]!.name), 'autre contenu');
    const precious = join(env.root, 'precieux.txt');
    writeFileSync(precious, 'à garder');
    renameSync(join(dest, files[2]!.name), join(env.root, 'mis-de-cote-2'));
    symlinkSync(precious, join(dest, files[2]!.name));
    const r = prune();
    expect(r.deleted).toEqual([]);
    expect(r.dropped.sort()).toEqual([files[0]!.name, files[1]!.name, files[2]!.name].sort());
    for (const f of files.slice(0, 3)) expect(existsSync(join(dest, f.name))).toBe(true);
    expect(existsSync(precious)).toBe(true);
  });

  it('même en-tête, taille différente (octets ajoutés)', async () => {
    const { dest, files, prune } = await setup(2);
    appendFileSync(join(dest, files[0]!.name), 'x');
    expect(prune({ keep: 1 })).toMatchObject({ deleted: [], dropped: [files[0]!.name] });
    expect(existsSync(join(dest, files[0]!.name))).toBe(true);
  });

  it.each(['salt', 'noncePrefix'] as const)('en-tête qui ne diffère que par « %s » (même taille)', async (field) => {
    const { dest, files, prune } = await setup(2);
    const path = join(dest, files[0]!.name);
    const buf = readFileSync(path);
    const nl = buf.indexOf(0x0a);
    const header = buf.subarray(0, nl).toString('utf8');
    const value = field === 'salt' ? files[0]!.salt : files[0]!.noncePrefix;
    // Premier caractère changé dans l'alphabet base64 (le dernier porte des bits contraints) : l'en-tête reste valide.
    const swapped = (value[0] === 'A' ? 'B' : 'A') + value.slice(1);
    writeFileSync(path, Buffer.concat([Buffer.from(header.replace(value, swapped), 'utf8'), buf.subarray(nl)]));
    expect(peekPosencHeader(path)?.[field === 'salt' ? 'kdf' : 'cipher']).toMatchObject({ [field]: swapped });
    expect(prune({ keep: 1 })).toMatchObject({ deleted: [], dropped: [files[0]!.name] });
    expect(existsSync(path)).toBe(true);
  });

  it('fichier mis en lecture seule par la personne : jamais effacé, sorti de la liste (M3)', async () => {
    const { dest, files, prune } = await setup(3);
    chmodSync(join(dest, files[0]!.name), 0o444);
    const r = prune({ keep: 1 });
    expect(r.protectedFiles).toEqual([files[0]!.name]);
    expect(r.deleted).toEqual([files[1]!.name]);
    expect(existsSync(join(dest, files[0]!.name))).toBe(true);
    expect(r.files.map((f) => f.name)).toEqual([files[2]!.name]);
  });
});

describe('dossier, erreurs, comptes', () => {
  it('destination par un lien vers le même dossier, déplacée, absente : rien effacé, liste gardée', async () => {
    const { dest, files, prune } = await setup(3);
    const link = join(env.root, 'lien-cle');
    symlinkSync(dest, link);
    expect(prune({ keep: 1, destination: link }).deleted).toEqual([]);
    const absent = prune({ keep: 1, destination: join(env.root, 'clé-retirée') });
    expect(absent).toMatchObject({ deleted: [], dropped: [], kept: [files[0]!.name, files[1]!.name] });
    expect(absent.files).toHaveLength(3);
    expect(readdirSync(dest)).toHaveLength(3);
  });

  it('effacement refusé (fichier retenu) : le fichier reprend son nom et reste dans la liste', async () => {
    const { dest, files, prune } = await setup(3);
    const r = prune({ keep: 1 }, () => {
      throw Object.assign(new Error('retenu'), { code: 'EBUSY' });
    });
    expect(r).toMatchObject({ deleted: [], dropped: [], kept: [files[0]!.name, files[1]!.name] });
    expect(readdirSync(dest).sort()).toEqual(files.map((f) => f.name).sort());
  });

  it('fichier remplacé juste avant l’effacement : l’autre fichier reprend sa place, rien effacé', async () => {
    const { dest, files, prune } = await setup(2);
    // L'effacement injecté vérifie qu'il ne reçoit jamais le nom d'origine : la course se joue sur le nom de mise à l'écart.
    const seen: string[] = [];
    const r = prune({ keep: 1 }, (p) => {
      seen.push(p);
      throw Object.assign(new Error('refus'), { code: 'EPERM' });
    });
    expect(seen).toHaveLength(1);
    expect(seen[0]).not.toBe(join(dest, files[0]!.name));
    expect(seen[0]!.startsWith(join(realPathOf(dest), '.efface-'))).toBe(true);
    expect(r.kept).toEqual([files[0]!.name]);
    expect(existsSync(join(dest, files[0]!.name))).toBe(true);
    expect(readdirSync(dest).filter((n) => n.startsWith('.efface-'))).toEqual([]);
  });

  it('au plus ROTATION_MAX_DELETIONS effacements par passage ; liste bornée à N + 20 ; comptes disjoints', async () => {
    const { dest, files, prune } = await setup(1);
    const old = Array.from({ length: 30 }, (_, i) => ({ ...files[0]!, directory: join(env.root, 'ancienne-cle'), name: `vieux-${i}.posbackup`, createdAt: `2026-09-${String(1 + (i % 28)).padStart(2, '0')}T00:00:00.000Z` }));
    old.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const r = prune({ files: [...old, files[0]!], keep: 1 });
    expect(r.deleted).toEqual([]);
    expect(r.files.length).toBe(1 + ROTATION_LIST_MARGIN);
    expect(r.files.map((f) => f.name)).toContain(files[0]!.name);
    const kept = new Set(r.kept);
    for (const n of r.dropped) expect(kept.has(n)).toBe(false);
    expect(existsSync(join(dest, files[0]!.name))).toBe(true);
  });

  it(`au plus ${ROTATION_MAX_DELETIONS} effacements par passage, le reste au passage suivant`, async () => {
    const { dest, files, prune } = await setup(1);
    const copies = Array.from({ length: ROTATION_MAX_DELETIONS + 5 }, (_, i) => {
      const name = `copie-${String(i).padStart(2, '0')}.posbackup`;
      copyFileSync(join(dest, files[0]!.name), join(dest, name));
      return { ...files[0]!, name, createdAt: `2026-10-01T${String(i % 24).padStart(2, '0')}:00:00.000Z` };
    });
    copies.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const list = [...copies, files[0]!];
    const first = prune({ files: list, keep: 1 });
    expect(first.deleted).toHaveLength(ROTATION_MAX_DELETIONS);
    expect(first.kept).toHaveLength(5);
    const second = prune({ files: first.files, keep: 1 });
    expect(second.deleted).toHaveLength(5);
    expect(readdirSync(dest)).toEqual([files[0]!.name]);
  });
});

describe('contrôles isolés (relecture des mutations)', () => {
  it('dates qui reculent dans le passé (ordre de la liste contredit) : rien effacé', async () => {
    const { dest, prune } = await setup(3, ['2026-10-10T10:00:00.000Z', '2026-10-12T10:00:00.000Z', '2026-10-11T10:00:00.000Z']);
    expect(prune({ keep: 1 })).toMatchObject({ deleted: [], anomaly: 'order' });
    expect(readdirSync(dest)).toHaveLength(3);
  });

  it('copie identique sous un nom non portable (point final) : jamais effacée', async () => {
    const { dest, files, prune } = await setup(2);
    copyFileSync(join(dest, files[0]!.name), join(dest, 'x.posbackup.'));
    const r = prune({ files: [{ ...files[0]!, name: 'x.posbackup.' }, files[1]!], keep: 1 });
    expect(r).toMatchObject({ deleted: [], dropped: ['x.posbackup.'] });
    expect(existsSync(join(dest, 'x.posbackup.'))).toBe(true);
  });

  it('destination atteinte par un dossier parent qui est un lien : chemin réel comparé, effacement normal', async () => {
    const { dest, files, prune } = await setup(2);
    const parentLink = join(env.root, 'lien-parent');
    symlinkSync(env.root, parentLink);
    const r = prune({ keep: 1, destination: join(parentLink, 'cle') });
    expect(r.deleted).toEqual([files[0]!.name]);
    expect(existsSync(join(dest, files[1]!.name))).toBe(true);
  });

  it('fichier remplacé juste après la mise à l’écart : l’autre fichier reprend sa place, rien effacé', async () => {
    const { dest, files, prune } = await setup(2);
    let unlinked = 0;
    const r = prune(
      { keep: 1 },
      () => {
        unlinked++;
      },
      (parked) => {
        // Un autre fichier prend ce nom à cet instant (simulation d'une course).
        renameSync(parked, join(env.root, 'vraie-sauvegarde'));
        writeFileSync(parked, 'document de la personne');
      },
    );
    expect(unlinked).toBe(0);
    expect(r).toMatchObject({ deleted: [], dropped: [files[0]!.name] });
    expect(readFileSync(join(dest, files[0]!.name), 'utf8')).toBe('document de la personne');
  });
});
