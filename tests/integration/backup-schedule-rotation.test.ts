/**
 * SAV-5 (R-14, REV-DE-1) : rotation « garder les N dernières » de la sauvegarde programmée. Rien n'est effacé sans le choix
 * explicite ; jamais la sauvegarde qui vient d'être écrite ; seuls les fichiers de la liste de l'état, à l'identité prouvée
 * deux fois (sous leur nom, puis sous le nom de mise à l'écart), dans l'ordre réel d'écriture (jamais l'horloge). Essais
 * issus des deux relectures hostiles du 2026-10-24 (horloge, doublons, noms hostiles, lecture seule, puis remise en place
 * sans écrasement, reprise des mises à l'écart, anomalie qui ne bloque pas, arriéré, clés en alternance).
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync, chmodSync, constants, copyFileSync, existsSync, linkSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, statSync, symlinkSync, truncateSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { peekPosencHeader } from '../../src/backend/modules/backup/crypto';
import { ROTATION_MAX_DELETIONS, ROTATION_MAX_FAILURES, ROTATION_TIME_BUDGET_MS, pruneScheduledFiles, pruneScheduledFilesForTests, type PruneHooks, type PruneInput } from '../../src/backend/modules/backup/schedule';
import { SCHEDULE_FILES_MAX, type ScheduleWrittenFile } from '../../src/backend/modules/backup/schedule-store';
import { realPathOf } from '../../src/backend/util/paths';
import { testEnv, type TestEnv } from '../helpers/backend';

const PW = 'mot-de-passe-de-test';
const NOW = new Date('2026-10-30T12:00:00.000Z');
let env: TestEnv;
afterEach(() => env?.cleanup());

const nameOf = (i: number) => `Espace 2026-10-${String(10 + i).padStart(2, '0')} 12h00m00 abcdefgh (programmée).posbackup`;
const names = (items: ReadonlyArray<{ name: string }>) => items.map((x) => x.name);
const fsError = (code: string) => Object.assign(new Error(code), { code });
const parkedLeft = (dir: string) => readdirSync(dir).filter((n) => n.startsWith('.efface-'));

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
  const prune = (over: Partial<PruneInput> = {}, hooks?: PruneHooks) => {
    const list = over.files ?? files;
    const input: PruneInput = { files, justWritten: list[list.length - 1]!, keep: 2, destination: dest, workspaceDir, now: NOW, ...over };
    return hooks ? pruneScheduledFilesForTests(input, hooks) : pruneScheduledFiles(input);
  };
  /** Copies de la première sauvegarde sous d'autres noms, chacune avec son propre sel (deux premiers caractères changés). */
  const copies = (count: number) =>
    Array.from({ length: count }, (_, i) => {
      const name = `copie-${String(i).padStart(3, '0')}.posbackup`;
      const salt = otherSalt(files[0]!.salt, i);
      copyFileSync(join(dest, files[0]!.name), join(dest, name));
      rewriteHeader(join(dest, name), (h) => h.replace(files[0]!.salt, salt));
      return { ...files[0]!, name, salt, createdAt: new Date(Date.parse('2026-09-01T00:00:00.000Z') + i * 60_000).toISOString() };
    });
  return { app, dest, files, workspaceDir, prune, copies };
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
/** Sel distinct de `salt` (deux premiers caractères ; le dernier porte des bits contraints) : l'en-tête reste valide. */
function otherSalt(salt: string, i: number): string {
  const k = i + 1 + (B64.indexOf(salt[0]!) + 64 * B64.indexOf(salt[1]!));
  const j = k % 4096;
  return B64[j % 64]! + B64[Math.floor(j / 64)]! + salt.slice(2);
}

/** Réécrit la première ligne (en-tête) d'un fichier, octets suivants inchangés. */
function rewriteHeader(path: string, edit: (header: string) => string): void {
  const buf = readFileSync(path);
  const nl = buf.indexOf(0x0a);
  writeFileSync(path, Buffer.concat([Buffer.from(edit(buf.subarray(0, nl).toString('utf8')), 'utf8'), buf.subarray(nl)]));
}

describe('rotation « garder les N dernières » (SAV-5)', () => {
  it('tout garder (par défaut) : rien n’est touché, aucune cohérence exigée (dates incohérentes acceptées)', async () => {
    const { dest, prune } = await setup(3, ['2030-01-01T00:00:00.000Z', '2020-01-01T00:00:00.000Z', '2026-10-12T10:00:00.000Z']);
    const r = prune({ keep: null });
    expect(r).toMatchObject({ deleted: [], dropped: [], kept: [], frozen: [], parked: [], anomaly: null });
    expect(r.files).toHaveLength(3);
    expect(readdirSync(dest)).toHaveLength(3);
  });

  it('N = 2 sur quatre : les deux plus anciennes effacées, la sauvegarde manuelle et les autres fichiers jamais touchés', async () => {
    const { app, dest, files, prune } = await setup(4);
    await app.call('backup.create', { destination: join(dest, 'manuelle.posbackup'), password: PW });
    writeFileSync(join(dest, 'notes.txt'), 'à moi');
    const r = prune();
    expect(r).toMatchObject({ dropped: [], kept: [], frozen: [], parked: [], anomaly: null });
    expect(r.deleted).toEqual([files[0]!, files[1]!].map((f) => ({ directory: f.directory, name: f.name })));
    expect(names(r.files)).toEqual([files[2]!.name, files[3]!.name]);
    expect(readdirSync(dest).sort()).toEqual([files[2]!.name, files[3]!.name, 'manuelle.posbackup', 'notes.txt'].sort());
  });

  it('valeur de N invalide : refus explicite, rien effacé', async () => {
    const { dest, prune } = await setup(2);
    for (const keep of [0, -1, 1.5, 100]) expect(() => prune({ keep })).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(readdirSync(dest)).toHaveLength(2);
  });
});

describe('la sauvegarde qui vient d’être écrite n’est jamais effacée (B1)', () => {
  it('horloge revenue en arrière (date la plus ancienne en dernier) : entrées d’avant gelées, rien effacé', async () => {
    const { dest, files, prune } = await setup(3, ['2026-10-10T10:00:00.000Z', '2026-10-11T10:00:00.000Z', '2020-01-01T10:00:00.000Z']);
    for (const keep of [1, 2]) {
      const r = prune({ keep, now: new Date('2020-01-01T12:00:00.000Z') });
      expect(r).toMatchObject({ deleted: [], dropped: [], anomaly: 'order' });
      expect(names(r.frozen)).toEqual([files[0]!.name, files[1]!.name]);
      expect(r.files).toHaveLength(3);
    }
    expect(readdirSync(dest)).toHaveLength(3);
  });

  it('date postérieure à maintenant : rien effacé, même la sauvegarde écrite est gelée', async () => {
    const { dest, prune } = await setup(3, ['2026-10-10T10:00:00.000Z', '2030-01-01T00:00:00.000Z', '2030-01-02T00:00:00.000Z']);
    const r = prune({ keep: 1 });
    expect(r).toMatchObject({ deleted: [], anomaly: 'order' });
    expect(r.frozen).toHaveLength(3);
    expect(readdirSync(dest)).toHaveLength(3);
  });

  it('sauvegarde écrite absente de la liste, ou pas en dernier : rien effacé', async () => {
    const { dest, files, prune } = await setup(3);
    expect(prune({ files: files.slice(0, 2), justWritten: files[2]!, keep: 1 })).toMatchObject({ deleted: [], anomaly: 'just-written-missing' });
    expect(prune({ files: [files[0]!, files[2]!, files[1]!], justWritten: files[2]!, keep: 1 })).toMatchObject({ deleted: [], anomaly: 'just-written-missing' });
    expect(readdirSync(dest)).toHaveLength(3);
  });

  it('ordre de la liste et non de la chaîne de date (formats ISO mélangés) : la plus récente reste', async () => {
    const { dest, files, prune } = await setup(2, ['2026-10-10T10:00:00Z', '2026-10-10T10:00:00.500Z']);
    const r = prune({ keep: 1 });
    expect(names(r.deleted)).toEqual([files[0]!.name]);
    expect(existsSync(join(dest, files[1]!.name))).toBe(true);
  });
});

describe('une incohérence ne bloque pas la rotation pour toujours (seconde relecture, point 3)', () => {
  it('pile du BIOS (horloge à 2000) puis horloge corrigée : la suite cohérente est tournée à chaque passage, les entrées d’avant restent gelées', async () => {
    const dates = ['2026-10-10T10:00:00.000Z', '2026-10-11T10:00:00.000Z', '2026-10-12T10:00:00.000Z', '2000-01-01T10:00:00.000Z', '2000-01-08T10:00:00.000Z', '2026-11-06T10:00:00.000Z'];
    const { dest, files, prune } = await setup(6, dates);
    const first = prune({ files: files.slice(0, 5), keep: 1, now: new Date('2000-01-08T12:00:00.000Z') });
    expect(first.anomaly).toBe('order');
    expect(names(first.frozen)).toEqual(names(files.slice(0, 3)));
    expect(names(first.deleted)).toEqual([files[3]!.name]);
    const second = prune({ files: [...first.files, files[5]!], keep: 1, now: new Date('2026-11-06T12:00:00.000Z') });
    expect(second.anomaly).toBe('order');
    expect(names(second.deleted)).toEqual([files[4]!.name]);
    expect(names(second.frozen)).toEqual(names(files.slice(0, 3)));
    expect(readdirSync(dest).sort()).toEqual([...names(files.slice(0, 3)), files[5]!.name].sort());
  });

  it('date future (horloge avancée puis corrigée) : la suite écrite après la correction est tournée', async () => {
    const dates = ['2026-10-10T10:00:00.000Z', '2030-01-01T00:00:00.000Z', '2026-10-13T10:00:00.000Z', '2026-10-14T10:00:00.000Z'];
    const { dest, files, prune } = await setup(4, dates);
    const r = prune({ keep: 1 });
    expect(r.anomaly).toBe('order');
    expect(names(r.frozen)).toEqual([files[0]!.name, files[1]!.name]);
    expect(names(r.deleted)).toEqual([files[2]!.name]);
    expect(existsSync(join(dest, files[0]!.name))).toBe(true);
  });

  it('dates qui reculent au milieu : seules les entrées d’avant le recul sont gelées', async () => {
    const { dest, files, prune } = await setup(4, ['2026-10-10T10:00:00.000Z', '2026-10-12T10:00:00.000Z', '2026-10-11T10:00:00.000Z', '2026-10-13T10:00:00.000Z']);
    const r = prune({ keep: 1 });
    expect(r).toMatchObject({ anomaly: 'order' });
    expect(names(r.frozen)).toEqual([files[0]!.name, files[1]!.name]);
    expect(names(r.deleted)).toEqual([files[2]!.name]);
    expect(readdirSync(dest)).toHaveLength(3);
  });
});

describe('liste incohérente ou forgée', () => {
  it('entrée en double : rien d’avant le doublon n’est effacé', async () => {
    const { dest, files, prune } = await setup(2);
    const r = prune({ files: [files[0]!, files[1]!, files[1]!], keep: 1 });
    expect(r).toMatchObject({ deleted: [], anomaly: 'duplicate' });
    expect(names(r.frozen)).toEqual([files[0]!.name, files[1]!.name]);
    expect(readdirSync(dest)).toHaveLength(2);
  });

  it('doublon par la casse : reconnu quand le système ignore la casse (Windows, macOS), pas sinon', async () => {
    const { dest, files, prune } = await setup(2);
    const upper = { ...files[1]!, name: files[1]!.name.toUpperCase() };
    const folded = prune({ files: [files[0]!, upper, files[1]!], keep: 1 }, { foldCase: true });
    expect(folded).toMatchObject({ deleted: [], anomaly: 'duplicate' });
    expect(names(folded.frozen)).toEqual([files[0]!.name, upper.name]);
    expect(readdirSync(dest)).toHaveLength(2);
    // Sel distinct : sinon c'est un doublon d'identité, reconnu quelle que soit la casse.
    const upperOther = { ...upper, salt: otherSalt(upper.salt, 0) };
    const strict = prune({ files: [files[0]!, upperOther, files[1]!], keep: 1 }, { foldCase: false });
    expect(strict.anomaly).toBeNull();
    expect(names(strict.deleted)).toEqual([files[0]!.name]);
    // `foldCase: false` ne rend sensible à la casse que la logique : sur un disque qui ignore la casse (NTFS sous Windows),
    // le nom en capitales ouvre la sauvegarde qui vient d'être écrite (autre sel : « autre fichier », sortie de la liste).
    // Combinaison absente en production (foldCase vrai sous win32 et darwin). Sonde du disque réel ; attente stricte là
    // où il distingue la casse (Linux).
    const diskIgnoresCase = existsSync(join(dest, upper.name));
    if (diskIgnoresCase) {
      expect(strict.kept).toEqual([]);
      expect(strict.dropped).toEqual([{ directory: upper.directory, name: upper.name, reason: 'other-file' }]);
    } else {
      expect(strict.kept).toEqual([{ directory: upper.directory, name: upper.name, reason: 'absent' }]);
      expect(strict.dropped).toEqual([]);
    }
    // Dans les deux cas, la sauvegarde qui vient d'être écrite n'est jamais effacée.
    expect(existsSync(join(dest, files[1]!.name))).toBe(true);
    expect(prune({ files: [files[0]!, upper, files[1]!], keep: 1 }, { foldCase: false })).toMatchObject({ deleted: [], anomaly: 'duplicate' });
  });

  it.each(['../a-garder/x.posbackup', 'archives/x.posbackup', '..', '.', 'x.posbackup.', '/etc/x', 'a\\b.posbackup', 'C:x', 'x\u0000.posbackup', 'a\u0001b.posbackup', `${'é'.repeat(101)}.posbackup`])(
    'nom non sûr « %s » : sorti de la liste, rien effacé hors du dossier',
    async (bad) => {
      const { dest, files, prune } = await setup(2);
      // Une sauvegarde rangée par la personne dans un dossier voisin, avec la même identité que l'entrée forgée.
      const keepDir = join(env.root, 'a-garder');
      mkdirSync(join(dest, 'archives'), { recursive: true });
      mkdirSync(keepDir, { recursive: true });
      copyFileSync(join(dest, files[0]!.name), join(keepDir, 'x.posbackup'));
      copyFileSync(join(dest, files[0]!.name), join(dest, 'archives', 'x.posbackup'));
      const r = prune({ files: [{ ...files[0]!, name: bad }, files[1]!], keep: 1 });
      expect(r.deleted).toEqual([]);
      expect(r.dropped).toEqual([{ directory: files[0]!.directory, name: bad, reason: 'unsafe' }]);
      expect(existsSync(join(keepDir, 'x.posbackup'))).toBe(true);
      expect(existsSync(join(dest, 'archives', 'x.posbackup'))).toBe(true);
    },
  );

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
  it('sauvegarde étrangère de même taille, autre contenu, lien : sortis de la liste', async () => {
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
    expect(r.dropped.map((d) => `${d.name}:${d.reason}`).sort()).toEqual([files[0]!, files[1]!, files[2]!].map((f) => `${f.name}:other-file`).sort());
    for (const f of files.slice(0, 3)) expect(existsSync(join(dest, f.name))).toBe(true);
    expect(existsSync(precious)).toBe(true);
  });

  it('même en-tête, taille différente (octets ajoutés)', async () => {
    const { dest, files, prune } = await setup(2);
    appendFileSync(join(dest, files[0]!.name), 'x');
    expect(prune({ keep: 1 })).toMatchObject({ deleted: [], dropped: [{ name: files[0]!.name, reason: 'other-file' }] });
    expect(existsSync(join(dest, files[0]!.name))).toBe(true);
  });

  it.each(['salt', 'noncePrefix'] as const)('en-tête qui ne diffère que par « %s » (même taille)', async (field) => {
    const { dest, files, prune } = await setup(2);
    const path = join(dest, files[0]!.name);
    const value = field === 'salt' ? files[0]!.salt : files[0]!.noncePrefix;
    // Premier caractère changé dans l'alphabet base64 (le dernier porte des bits contraints) : l'en-tête reste valide.
    const swapped = (value[0] === 'A' ? 'B' : 'A') + value.slice(1);
    rewriteHeader(path, (h) => h.replace(value, swapped));
    expect(peekPosencHeader(path)?.[field === 'salt' ? 'kdf' : 'cipher']).toMatchObject({ [field]: swapped });
    expect(prune({ keep: 1 })).toMatchObject({ deleted: [], dropped: [{ name: files[0]!.name, reason: 'other-file' }] });
    expect(existsSync(path)).toBe(true);
  });

  it('autre type d’en-tête POSENC (export chiffré, même sel, même taille) : sorti, jamais effacé', async () => {
    const { dest, files, prune } = await setup(2);
    const path = join(dest, files[0]!.name);
    // « posbackup » → « export » : trois caractères de moins, rendus par des espaces JSON après l'accolade.
    rewriteHeader(path, (h) => h.replace('"posbackup"', '"export"').replace('{', '{   '));
    expect(statSync(path).size).toBe(files[0]!.size);
    expect(peekPosencHeader(path)?.kind).toBe('export');
    expect(prune({ keep: 1 })).toMatchObject({ deleted: [], dropped: [{ name: files[0]!.name, reason: 'other-file' }] });
    expect(existsSync(path)).toBe(true);
  });

  it('en-tête POSENC illisible (même taille) : sorti, jamais effacé', async () => {
    const { dest, files, prune } = await setup(2);
    const path = join(dest, files[0]!.name);
    rewriteHeader(path, (h) => h.replace('"kdf":', '"kdf";'));
    expect(() => peekPosencHeader(path)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(prune({ keep: 1 })).toMatchObject({ deleted: [], dropped: [{ name: files[0]!.name, reason: 'other-file' }] });
    expect(existsSync(path)).toBe(true);
  });

  it('fichier mis en lecture seule par la personne : jamais effacé, sorti de la liste', async () => {
    const { dest, files, prune } = await setup(3);
    chmodSync(join(dest, files[0]!.name), 0o444);
    const r = prune({ keep: 1 });
    expect(names(r.protectedFiles)).toEqual([files[0]!.name]);
    expect(names(r.deleted)).toEqual([files[1]!.name]);
    expect(existsSync(join(dest, files[0]!.name))).toBe(true);
    expect(names(r.files)).toEqual([files[2]!.name]);
  });

  it('lecture impossible (erreur inconnue) : gardé dans la liste, jamais effacé, jamais sorti', async () => {
    const { dest, files, prune } = await setup(2);
    const r = prune({ keep: 1 }, {
      open: () => {
        throw fsError('EIO');
      },
    });
    expect(r).toMatchObject({ deleted: [], dropped: [], kept: [{ name: files[0]!.name, reason: 'error' }] });
    expect(r.files).toHaveLength(2);
    expect(readdirSync(dest)).toHaveLength(2);
  });

  it('un tube nommé sous le nom d’une entrée : jamais lu en attente, sorti de la liste', async (context) => {
    const { dest, files, prune } = await setup(2);
    const fifo = join(dest, files[0]!.name);
    renameSync(fifo, join(env.root, 'mis-de-cote'));
    // Windows n'a pas de tube nommé dans un dossier : le mkfifo de MSYS2 (Git pour Windows) rend 0 mais pose un raccourci
    // « <nom>.lnk », jamais un tube sous le nom exact. Sonde du disque réel ; sous Windows seulement, essai ignoré avec son
    // motif (conventions bounded-file.test.ts, sync-magasin-espace.test.ts) ; ailleurs, un vrai tube est exigé.
    const made = spawnSync('mkfifo', [fifo], { encoding: 'utf8' });
    const isFifo = (() => {
      try {
        return lstatSync(fifo).isFIFO();
      } catch {
        return false;
      }
    })();
    if (!isFifo && process.platform === 'win32') {
      context.skip(`Tube nommé POSIX impossible sur ce poste (mkfifo : statut ${made.status} ; sous Windows, MSYS2 pose un raccourci « .lnk ») : contrôle non exercé, rien n’est prouvé.`);
      return;
    }
    expect(made.status, `mkfifo : ${made.error?.message ?? made.stderr}`).toBe(0);
    expect(isFifo, 'un vrai tube nommé sous le nom exact de l’entrée').toBe(true);
    const r = prune({ keep: 1 });
    expect(r).toMatchObject({ deleted: [], dropped: [{ name: files[0]!.name, reason: 'other-file' }] });
    expect(existsSync(join(dest, files[0]!.name))).toBe(true);
  });
});

describe('fichier absent, autre dossier, deux clés en alternance (seconde relecture, point 5)', () => {
  it('fichier absent (autre clé au même chemin) : gardé dans la liste, effacé quand sa clé revient', async () => {
    const { dest, files, prune } = await setup(4);
    const elsewhere = join(env.root, 'cle-A-retiree');
    mkdirSync(elsewhere);
    renameSync(join(dest, files[0]!.name), join(elsewhere, files[0]!.name));
    const onB = prune({ keep: 1 });
    expect(onB.kept).toEqual([{ directory: files[0]!.directory, name: files[0]!.name, reason: 'absent' }]);
    expect(onB.dropped).toEqual([]);
    expect(names(onB.deleted)).toEqual([files[1]!.name, files[2]!.name]);
    expect(names(onB.files)).toEqual([files[0]!.name, files[3]!.name]);
    renameSync(join(elsewhere, files[0]!.name), join(dest, files[0]!.name));
    const onA = prune({ files: onB.files, keep: 1 });
    expect(names(onA.deleted)).toEqual([files[0]!.name]);
    expect(readdirSync(dest)).toEqual([files[3]!.name]);
  });

  it('destination par un lien, déplacée, absente : rien effacé, liste gardée (« ailleurs »)', async () => {
    const { dest, files, prune } = await setup(3);
    const link = join(env.root, 'lien-cle');
    symlinkSync(dest, link);
    expect(prune({ keep: 1, destination: link }).deleted).toEqual([]);
    const absent = prune({ keep: 1, destination: join(env.root, 'clé-retirée') });
    expect(absent).toMatchObject({ deleted: [], dropped: [] });
    expect(absent.kept.map((k) => `${k.name}:${k.reason}`)).toEqual([files[0]!, files[1]!].map((f) => `${f.name}:elsewhere`));
    expect(absent.files).toHaveLength(3);
    expect(readdirSync(dest)).toHaveLength(3);
  });
});

describe('mise à l’écart, remise en place et reprise (seconde relecture, points 1 et 2)', () => {
  it('l’effacement ne reçoit jamais le nom d’origine ; refusé, le fichier reprend son nom et reste dans la liste', async () => {
    const { dest, files, prune } = await setup(3);
    const seen: string[] = [];
    const r = prune({ keep: 1 }, {
      unlink: (p) => {
        seen.push(p);
        throw fsError('EBUSY');
      },
    });
    expect(seen).toHaveLength(2);
    for (const p of seen) expect(p.startsWith(join(realPathOf(dest), '.efface-'))).toBe(true);
    expect(r).toMatchObject({ deleted: [], dropped: [], parked: [] });
    expect(r.kept.map((k) => `${k.name}:${k.reason}`)).toEqual([files[0]!, files[1]!].map((f) => `${f.name}:error`));
    expect(readdirSync(dest).sort()).toEqual(names(files).sort());
  });

  it('mise à l’écart refusée (fichier retenu) : gardé, à sa place', async () => {
    const { dest, files, prune } = await setup(2);
    const r = prune({ keep: 1 }, {
      rename: () => {
        throw fsError('EPERM');
      },
    });
    expect(r).toMatchObject({ deleted: [], kept: [{ name: files[0]!.name, reason: 'error' }] });
    expect(readdirSync(dest).sort()).toEqual(names(files).sort());
  });

  it('effacement refusé et un document apparu sous le nom d’origine : jamais écrasé, la sauvegarde va sous un nom voisin', async () => {
    const { dest, files, prune } = await setup(2);
    const original = join(dest, files[0]!.name);
    const r = prune({ keep: 1 }, {
      unlink: () => {
        writeFileSync(original, 'D2, document de la personne');
        throw fsError('EBUSY');
      },
    });
    expect(readFileSync(original, 'utf8')).toBe('D2, document de la personne');
    const recovered = files[0]!.name.replace(/\.posbackup$/, ' (2).posbackup');
    expect(r.parked).toEqual([expect.objectContaining({ name: recovered, outcome: 'renamed' })]);
    expect(peekPosencHeader(join(dest, recovered))?.kdf.salt).toBe(files[0]!.salt);
    expect(parkedLeft(dest)).toEqual([]);
  });

  it('remplacé après la mise à l’écart par un fichier de même taille : revérifié sous ce nom, rien effacé, il reprend sa place', async () => {
    const { dest, files, prune } = await setup(2);
    const sameSize = Buffer.alloc(files[0]!.size, 0x41);
    let unlinked = 0;
    const r = prune({ keep: 1 }, {
      unlink: () => {
        unlinked++;
      },
      afterPark: (parked) => {
        renameSync(parked, join(env.root, 'vraie-sauvegarde'));
        writeFileSync(parked, sameSize);
      },
    });
    expect(unlinked).toBe(0);
    expect(r).toMatchObject({ deleted: [], dropped: [{ name: files[0]!.name, reason: 'other-file' }], parked: [] });
    expect(readFileSync(join(dest, files[0]!.name)).equals(sameSize)).toBe(true);
    expect(parkedLeft(dest)).toEqual([]);
  });

  it('remplacé après la mise à l’écart pendant qu’un document prend le nom d’origine : aucun des deux n’est écrasé ni effacé', async () => {
    const { dest, files, prune } = await setup(2);
    const original = join(dest, files[0]!.name);
    const r = prune({ keep: 1 }, {
      afterPark: (parked) => {
        renameSync(parked, join(env.root, 'vraie-sauvegarde'));
        writeFileSync(parked, 'D1, document pris dans la course');
        writeFileSync(original, 'D2, document de la personne');
      },
    });
    expect(r.deleted).toEqual([]);
    expect(readFileSync(original, 'utf8')).toBe('D2, document de la personne');
    const recovered = files[0]!.name.replace(/\.posbackup$/, ' (2).posbackup');
    expect(readFileSync(join(dest, recovered), 'utf8')).toBe('D1, document pris dans la course');
    expect(r.parked).toEqual([expect.objectContaining({ name: recovered, outcome: 'renamed' })]);
  });

  it('remise en place impossible : signalée (« stuck »), puis reprise et effacée au passage suivant', async () => {
    const { dest, files, prune } = await setup(2);
    const first = prune({ keep: 1 }, {
      unlink: () => {
        throw fsError('EBUSY');
      },
      publish: () => {
        throw fsError('EIO');
      },
    });
    expect(first.parked).toEqual([expect.objectContaining({ name: files[0]!.name, outcome: 'stuck' })]);
    expect(parkedLeft(dest)).toEqual([first.parked[0]!.parkedName]);
    expect(names(first.kept)).toEqual([files[0]!.name]);
    const second = prune({ files: first.files, keep: 1 });
    expect(second.parked).toEqual([expect.objectContaining({ name: files[0]!.name, outcome: 'restored' })]);
    expect(names(second.deleted)).toEqual([files[0]!.name]);
    expect(readdirSync(dest)).toEqual([files[1]!.name]);
  });

  it('arrêt brutal entre la mise à l’écart et l’effacement : repris au passage suivant', async () => {
    const { dest, files, prune } = await setup(2);
    expect(() =>
      prune({ keep: 1 }, {
        afterPark: () => {
          throw new Error('arrêt brutal');
        },
      }),
    ).toThrow('arrêt brutal');
    expect(parkedLeft(dest)).toHaveLength(1);
    expect(existsSync(join(dest, files[0]!.name))).toBe(false);
    const next = prune({ keep: 1 });
    expect(next.parked).toEqual([expect.objectContaining({ name: files[0]!.name, outcome: 'restored' })]);
    expect(names(next.deleted)).toEqual([files[0]!.name]);
    expect(readdirSync(dest)).toEqual([files[1]!.name]);
  });

  it('mise à l’écart d’un document de la personne : remis sous son nom, ou un nom voisin, jamais effacé (même « tout garder »)', async () => {
    const { dest, files, prune } = await setup(1);
    writeFileSync(join(dest, '.efface-0123456789ab-notes.txt'), 'notes perdues');
    writeFileSync(join(dest, '.efface-ba9876543210-rapport.txt'), 'rapport caché');
    writeFileSync(join(dest, 'rapport.txt'), 'rapport visible');
    writeFileSync(join(dest, '.efface-pas-un-nom-de-mise-a-l-ecart'), 'ignoré');
    const r = prune({ keep: null });
    expect(r.parked.map((p) => `${p.name}:${p.outcome}`).sort()).toEqual(['notes.txt:restored', 'rapport (2).txt:renamed']);
    expect(readFileSync(join(dest, 'notes.txt'), 'utf8')).toBe('notes perdues');
    expect(readFileSync(join(dest, 'rapport.txt'), 'utf8')).toBe('rapport visible');
    expect(readFileSync(join(dest, 'rapport (2).txt'), 'utf8')).toBe('rapport caché');
    expect(readFileSync(join(dest, '.efface-pas-un-nom-de-mise-a-l-ecart'), 'utf8')).toBe('ignoré');
    expect(existsSync(join(dest, files[0]!.name))).toBe(true);
  });

  it('second nom d’un fichier déjà remis en place : seul ce second nom disparaît, le fichier reste', async () => {
    const { dest, files, prune } = await setup(2);
    linkSync(join(dest, files[1]!.name), join(dest, `.efface-00000000abcd-${files[1]!.name}`));
    const r = prune({ keep: 1 });
    expect(r.parked).toEqual([expect.objectContaining({ name: files[1]!.name, outcome: 'extra-link-removed' })]);
    expect(readdirSync(dest)).toEqual([files[1]!.name]);
    expect(peekPosencHeader(join(dest, files[1]!.name))?.kdf.salt).toBe(files[1]!.salt);
  });
});

describe('plafond, arriéré et borne de la liste (seconde relecture, point 4)', () => {
  it(`au plus ${ROTATION_MAX_DELETIONS} effacements par passage, le reste gardé (« cap ») et effacé au passage suivant`, async () => {
    const { dest, files, prune, copies } = await setup(1);
    const list = [...copies(ROTATION_MAX_DELETIONS + 5), files[0]!];
    const first = prune({ files: list, keep: 1 });
    expect(first.deleted).toHaveLength(ROTATION_MAX_DELETIONS);
    expect(first.kept).toHaveLength(5);
    expect(first.kept.every((k) => k.reason === 'cap')).toBe(true);
    const second = prune({ files: first.files, keep: 1 });
    expect(second.deleted).toHaveLength(5);
    expect(readdirSync(dest)).toEqual([files[0]!.name]);
  });

  it('« tout garder » puis « garder 10 » avec un arriéré de 70 : aucun orphelin, il en reste 10', async () => {
    const { dest, files, prune, copies } = await setup(1);
    let list = [...copies(69), files[0]!];
    expect(prune({ files: list, keep: null }).deleted).toEqual([]);
    let passes = 0;
    for (; passes < 10; passes++) {
      const r = prune({ files: list, keep: 10 });
      expect(r.dropped).toEqual([]);
      list = r.files;
      if (r.deleted.length === 0) break;
    }
    expect(passes).toBe(3);
    expect(list).toHaveLength(10);
    expect(readdirSync(dest).sort()).toEqual(names(list).sort());
  });

  it(`liste au-delà de ${SCHEDULE_FILES_MAX} : seules les plus anciennes sortent (« list-full »), jamais effacées`, async () => {
    const { dest, files, prune } = await setup(1);
    const old = Array.from({ length: SCHEDULE_FILES_MAX + 5 }, (_, i) => ({ ...files[0]!, directory: join(env.root, 'ancienne-cle'), name: `vieux-${String(i).padStart(3, '0')}.posbackup`, salt: otherSalt(files[0]!.salt, i), createdAt: new Date(Date.parse('2026-01-01T00:00:00.000Z') + i * 60_000).toISOString() }));
    for (const keep of [1, null]) {
      const r = prune({ files: [...old, files[0]!], keep });
      expect(r.deleted).toEqual([]);
      expect(r.files).toHaveLength(SCHEDULE_FILES_MAX);
      expect(r.dropped.map((d) => `${d.name}:${d.reason}`)).toEqual(old.slice(0, 6).map((f) => `${f.name}:list-full`));
      expect(names(r.files)).toContain(files[0]!.name);
      if (keep !== null) {
        expect(r.kept).toHaveLength(SCHEDULE_FILES_MAX - 1);
        expect(r.kept.every((k) => k.reason === 'elsewhere')).toBe(true);
      }
    }
    expect(existsSync(join(dest, files[0]!.name))).toBe(true);
  });
});

describe('contrôles isolés (relecture des mutations)', () => {
  it('copie identique sous un nom non portable (point final) : jamais effacée', async () => {
    const { dest, files, prune } = await setup(2);
    copyFileSync(join(dest, files[0]!.name), join(dest, 'x.posbackup.'));
    const r = prune({ files: [{ ...files[0]!, name: 'x.posbackup.' }, files[1]!], keep: 1 });
    expect(r).toMatchObject({ deleted: [], dropped: [{ name: 'x.posbackup.', reason: 'unsafe' }] });
    expect(existsSync(join(dest, 'x.posbackup.'))).toBe(true);
  });

  it('destination atteinte par un dossier parent qui est un lien : chemin réel comparé, effacement normal', async () => {
    const { dest, files, prune } = await setup(2);
    const parentLink = join(env.root, 'lien-parent');
    symlinkSync(env.root, parentLink);
    const r = prune({ keep: 1, destination: join(parentLink, 'cle') });
    expect(names(r.deleted)).toEqual([files[0]!.name]);
    expect(existsSync(join(dest, files[1]!.name))).toBe(true);
  });
});

describe('contre-relecture du 2026-10-25 (A à L)', () => {
  it.each([
    ['erreur de lecture', 'error'],
    ['fichier retiré entre-temps', 'absent'],
    ['mis en lecture seule entre-temps', 'protected'],
  ] as const)('seconde vérification « %s » : rien effacé, l’entrée n’est jamais perdue à tort (A, J)', async (_label, kind) => {
    const { dest, files, prune } = await setup(2);
    let opens = 0;
    let unlinked = 0;
    const elsewhere = join(env.root, 'repris-par-un-autre-passage');
    const r = prune({ keep: 1 }, {
      unlink: () => {
        unlinked++;
      },
      open: (p, flags) => {
        if (p.includes('.efface-') && kind === 'error') throw fsError('EBUSY');
        opens++;
        return openSync(p, flags);
      },
      afterPark: (parked) => {
        if (kind === 'absent') renameSync(parked, elsewhere);
        if (kind === 'protected') chmodSync(parked, 0o444);
      },
    });
    expect(unlinked).toBe(0);
    expect(r.deleted).toEqual([]);
    expect(r.dropped).toEqual([]);
    if (kind === 'protected') {
      expect(names(r.protectedFiles)).toEqual([files[0]!.name]);
      expect(existsSync(join(dest, files[0]!.name))).toBe(true);
    } else {
      expect(r.kept).toEqual([{ directory: files[0]!.directory, name: files[0]!.name, reason: 'error' }]);
      expect(names(r.files)).toEqual(names(files));
    }
    if (kind === 'absent') {
      expect(existsSync(elsewhere)).toBe(true);
      expect(r.parked).toEqual([]);
    } else expect(existsSync(join(dest, files[0]!.name))).toBe(true);
    expect(parkedLeft(dest)).toEqual([]);
    expect(opens).toBeGreaterThan(0);
  });

  it(`effacements refusés en série : au plus ${ROTATION_MAX_FAILURES} échecs par passage, le reste attend (C)`, async () => {
    const { dest, files, prune, copies } = await setup(1);
    const list = [...copies(8), files[0]!];
    let attempts = 0;
    const r = prune({ files: list, keep: 1 }, {
      unlink: () => {
        attempts++;
        throw fsError('EBUSY');
      },
    });
    expect(attempts).toBe(ROTATION_MAX_FAILURES);
    expect(r.kept.filter((k) => k.reason === 'error')).toHaveLength(ROTATION_MAX_FAILURES);
    expect(r.kept.filter((k) => k.reason === 'cap')).toHaveLength(8 - ROTATION_MAX_FAILURES);
    expect(readdirSync(dest)).toHaveLength(9);
    expect(parkedLeft(dest)).toEqual([]);
  });

  it('mise à l’écart refusée tout de suite (fichier verrouillé) : aucune reprise qui fige, les suivantes sont tournées (C)', async () => {
    const { dest, files, prune, copies } = await setup(1);
    const list = [...copies(4), files[0]!];
    let renames = 0;
    const r = prune({ files: list, keep: 1 }, {
      rename: (from, to) => {
        renames++;
        if (from.endsWith('copie-000.posbackup') || from.endsWith('copie-001.posbackup')) throw fsError('EPERM');
        renameSync(from, to);
      },
    });
    expect(renames).toBe(4);
    expect(names(r.kept)).toEqual(['copie-000.posbackup', 'copie-001.posbackup']);
    expect(names(r.deleted)).toEqual(['copie-002.posbackup', 'copie-003.posbackup']);
    expect(readdirSync(dest).sort()).toEqual(['copie-000.posbackup', 'copie-001.posbackup', files[0]!.name].sort());
  });

  it('second nom dont l’effacement est refusé : signalé, aucun troisième nom créé (D)', async () => {
    const { dest, files, prune } = await setup(2);
    const extra = `.efface-00000000abcd-${files[1]!.name}`;
    linkSync(join(dest, files[1]!.name), join(dest, extra));
    const r = prune({ keep: 1 }, {
      unlink: (p) => {
        if (p.endsWith(extra)) throw fsError('EBUSY');
        unlinkSync(p);
      },
    });
    expect(r.parked).toEqual([expect.objectContaining({ name: files[1]!.name, outcome: 'stuck' })]);
    expect(readdirSync(dest).sort()).toEqual([extra, files[1]!.name].sort());
  });

  it('mise à l’écart liée à un autre fichier que celui du nom d’origine : jamais effacée, remise sous un nom voisin (L)', async () => {
    const { dest, files, prune } = await setup(2);
    const elsewhere = join(env.root, 'autre-nom');
    copyFileSync(join(dest, files[1]!.name), elsewhere);
    const extra = `.efface-00000000abcd-${files[1]!.name}`;
    linkSync(elsewhere, join(dest, extra));
    const r = prune({ keep: 1 });
    const second = files[1]!.name.replace(/\.posbackup$/, ' (2).posbackup');
    expect(r.parked).toEqual([expect.objectContaining({ name: second, outcome: 'renamed' })]);
    expect(existsSync(join(dest, second))).toBe(true);
    expect(existsSync(join(dest, files[1]!.name))).toBe(true);
  });

  it('dossiers et liens nommés .efface-* : ignorés, ils n’épuisent pas le plafond de reprise (E)', async () => {
    const { dest, files, prune } = await setup(2);
    for (let i = 0; i < 25; i++) mkdirSync(join(dest, `.efface-${String(i).padStart(12, '0')}-dossier`));
    renameSync(join(dest, files[0]!.name), join(dest, `.efface-ffffffffffff-${files[0]!.name}`));
    const r = prune({ keep: 1 });
    expect(r.parked).toEqual([expect.objectContaining({ name: files[0]!.name, outcome: 'restored' })]);
    expect(names(r.deleted)).toEqual([files[0]!.name]);
  });

  it('sauvegarde remise sous un nom voisin : l’entrée suit le nouveau nom et sera tournée (F)', async () => {
    const { dest, files, prune } = await setup(3);
    const original = join(dest, files[0]!.name);
    const first = prune({ keep: 1 }, {
      unlink: (p) => {
        if (p.includes(files[0]!.name)) {
          writeFileSync(original, 'document de la personne');
          throw fsError('EBUSY');
        }
        unlinkSync(p);
      },
    });
    const moved = files[0]!.name.replace(/\.posbackup$/, ' (2).posbackup');
    expect(names(first.files)).toEqual([moved, files[2]!.name]);
    expect(first.kept).toEqual([{ directory: files[0]!.directory, name: moved, reason: 'error' }]);
    const second = prune({ files: first.files, keep: 1 });
    expect(names(second.deleted)).toEqual([moved]);
    expect(readFileSync(original, 'utf8')).toBe('document de la personne');
  });

  it('sauvegarde reprise sous un nom voisin au début du passage : l’entrée suit et elle est tournée (F)', async () => {
    const { dest, files, prune } = await setup(2);
    renameSync(join(dest, files[0]!.name), join(dest, `.efface-0123456789ab-${files[0]!.name}`));
    writeFileSync(join(dest, files[0]!.name), 'document arrivé depuis');
    const r = prune({ keep: 1 });
    const moved = files[0]!.name.replace(/\.posbackup$/, ' (2).posbackup');
    expect(r.parked).toEqual([expect.objectContaining({ name: moved, outcome: 'renamed' })]);
    expect(names(r.deleted)).toEqual([moved]);
    expect(readFileSync(join(dest, files[0]!.name), 'utf8')).toBe('document arrivé depuis');
  });

  it('sauvegardes récentes effacées à la main : N compte les présentes, il en reste N sur le disque (H)', async () => {
    const { dest, files, prune } = await setup(6);
    renameSync(join(dest, files[3]!.name), join(env.root, 'corbeille-3'));
    renameSync(join(dest, files[4]!.name), join(env.root, 'corbeille-4'));
    const r = prune({ keep: 3 });
    expect(names(r.deleted)).toEqual([files[0]!.name]);
    expect(readdirSync(dest).sort()).toEqual([files[1]!.name, files[2]!.name, files[5]!.name].sort());
  });

  it('deux clés en alternance au même chemin : chacune garde N sauvegardes (« N par clé », H)', async () => {
    const { dest, files, prune } = await setup(6);
    const keyA = join(env.root, 'cle-A');
    mkdirSync(keyA);
    // A : 0, 2, 4 ; B (insérée) : 1, 3, 5.
    for (const i of [0, 2, 4]) renameSync(join(dest, files[i]!.name), join(keyA, files[i]!.name));
    const onB = prune({ keep: 2 });
    expect(names(onB.deleted)).toEqual([files[1]!.name]);
    expect(names(onB.kept.filter((k) => k.reason === 'absent'))).toEqual([files[0]!.name, files[2]!.name]);
    expect(readdirSync(dest).sort()).toEqual([files[3]!.name, files[5]!.name].sort());
  });

  it('même sel sous deux noms (copie de la même sauvegarde) : incohérence, rien d’avant n’est effacé (I)', async () => {
    const { dest, files, prune } = await setup(3);
    copyFileSync(join(dest, files[1]!.name), join(dest, 'copie.posbackup'));
    const r = prune({ files: [files[0]!, files[1]!, { ...files[1]!, name: 'copie.posbackup', createdAt: files[2]!.createdAt }, files[2]!], keep: 1 });
    expect(r.anomaly).toBe('duplicate');
    // La copie, de même sel qu'une entrée gelée, est gelée elle aussi.
    expect(names(r.frozen)).toEqual([files[0]!.name, files[1]!.name, 'copie.posbackup']);
    expect(r.deleted).toEqual([]);
    expect(existsSync(join(dest, files[1]!.name))).toBe(true);
    expect(existsSync(join(dest, 'copie.posbackup'))).toBe(true);
  });

  it('course : l’entrée dont le nom désigne un autre fichier sort de la liste (relecture des mutations)', async () => {
    const { files, prune } = await setup(2);
    const r = prune({ keep: 1 }, {
      afterPark: (parked) => {
        renameSync(parked, join(env.root, 'vraie-sauvegarde'));
        writeFileSync(parked, 'autre');
      },
    });
    expect(names(r.files)).toEqual([files[1]!.name]);
  });
});

describe('vérification des reprises du 2026-10-25 (majeurs 1 et 2, mineurs 3 et 4)', () => {
  it('lecture impossible dans la fenêtre des N : aucune entrée ne sort de la liste (majeur 1)', async () => {
    const { dest, files, prune } = await setup(6);
    const r = prune({ keep: 5 }, {
      open: () => {
        throw fsError('EIO');
      },
    });
    expect(r).toMatchObject({ deleted: [], dropped: [], protectedFiles: [] });
    expect(names(r.files)).toEqual(names(files));
    expect(readdirSync(dest)).toHaveLength(6);
  });

  it('erreur d’E/S pendant la lecture de l’en-tête : « erreur », gardée, pas « autre fichier » (majeur 1)', async () => {
    const { files, prune } = await setup(2);
    const r = prune({ keep: 1 }, {
      open: (p, flags) => {
        // Descripteur en écriture seule : attributs lisibles, mais la lecture échoue (EBADF) comme sur un support défaillant.
        if (p.endsWith(files[0]!.name)) return openSync(p, constants.O_WRONLY);
        return openSync(p, flags);
      },
    });
    expect(r.dropped).toEqual([]);
    expect(r.kept).toEqual([{ directory: files[0]!.directory, name: files[0]!.name, reason: 'error' }]);
  });

  it('rien à effacer : aucun contenu lu dans la fenêtre des N (majeur 2)', async () => {
    const { files, prune } = await setup(4);
    let opens = 0;
    const r = prune({ keep: 4 }, {
      open: (p, flags) => {
        opens++;
        return openSync(p, flags);
      },
    });
    expect(r.deleted).toEqual([]);
    expect(opens).toBe(0);
    expect(r.files).toHaveLength(files.length);
  });

  it(`budget de temps de ${ROTATION_TIME_BUDGET_MS} ms par passage : le reste attend (« cap »), rien de perdu (mineur 3)`, async () => {
    const { files, prune, copies } = await setup(1);
    const list = [...copies(6), files[0]!];
    let t = 0;
    const r = prune({ files: list, keep: 1 }, { clock: () => (t += 900) });
    expect(r.deleted.length).toBeGreaterThan(0);
    expect(r.deleted.length).toBeLessThan(6);
    expect(r.kept.every((k) => k.reason === 'cap')).toBe(true);
    expect(r.deleted.length + r.kept.length).toBe(6);
    const next = prune({ files: r.files, keep: 1 });
    expect(next.deleted).toHaveLength(r.kept.length);
  });

  it('seconde vérification en erreur et nom d’origine repris : l’entrée suit sa sauvegarde sous « (2) » (mineur 4)', async () => {
    const { dest, files, prune } = await setup(2);
    const original = join(dest, files[0]!.name);
    const r = prune({ keep: 1 }, {
      open: (p, flags) => {
        if (p.includes('.efface-')) throw fsError('EBUSY');
        return openSync(p, flags);
      },
      afterPark: () => writeFileSync(original, 'document de la personne'),
    });
    const moved = files[0]!.name.replace(/\.posbackup$/, ' (2).posbackup');
    expect(r.kept).toEqual([{ directory: files[0]!.directory, name: moved, reason: 'error' }]);
    expect(names(r.files)).toEqual([moved, files[1]!.name]);
    expect(readFileSync(original, 'utf8')).toBe('document de la personne');
    expect(names(prune({ files: r.files, keep: 1 }).deleted)).toEqual([moved]);
  });
});

describe('relecture des mutations sur 7a1aded5', () => {
  it('même nom sous deux sels (entrée réécrite) : doublon, rien d’avant n’est effacé (n03)', async () => {
    const { dest, files, prune } = await setup(3);
    const r = prune({ files: [files[0]!, files[1]!, { ...files[1]!, salt: otherSalt(files[1]!.salt, 0), createdAt: files[2]!.createdAt }, files[2]!], keep: 1 });
    expect(r.anomaly).toBe('duplicate');
    expect(r.deleted).toEqual([]);
    expect(readdirSync(dest)).toHaveLength(3);
  });

  it('document de la personne repris sous un nom voisin : l’entrée de même nom ne le suit pas (n21)', async () => {
    const { dest, files, prune } = await setup(2);
    writeFileSync(join(dest, `.efface-0123456789ab-${files[0]!.name}`), 'document pris dans une course');
    const r = prune({ keep: null });
    const moved = files[0]!.name.replace(/\.posbackup$/, ' (2).posbackup');
    expect(r.parked).toEqual([expect.objectContaining({ name: moved, outcome: 'renamed' })]);
    expect(names(r.files)).toEqual(names(files));
    expect(readFileSync(join(dest, moved), 'utf8')).toBe('document pris dans une course');
  });

  it('mise à l’écart au nom d’origine non sûr : laissée en place et signalée (n27)', async () => {
    const { dest, prune } = await setup(1);
    writeFileSync(join(dest, '.efface-0123456789ab-x.'), 'contenu');
    const r = prune({ keep: null });
    expect(r.parked).toEqual([expect.objectContaining({ name: 'x.', outcome: 'stuck' })]);
    expect(existsSync(join(dest, '.efface-0123456789ab-x.'))).toBe(true);
    expect(existsSync(join(dest, 'x.'))).toBe(false);
  });

  it(`reprises refusées en série : au plus ${ROTATION_MAX_FAILURES} essais par passage (n28)`, async () => {
    const { dest, prune } = await setup(1);
    for (let i = 0; i < 6; i++) writeFileSync(join(dest, `.efface-00000000000${i}-doc-${i}.txt`), `doc ${i}`);
    let tries = 0;
    const r = prune({ keep: null }, {
      publish: () => {
        tries++;
        throw fsError('EBUSY');
      },
    });
    expect(tries).toBe(ROTATION_MAX_FAILURES);
    expect(r.parked.filter((p) => p.outcome === 'stuck')).toHaveLength(ROTATION_MAX_FAILURES);
  });
});

describe('fenêtre des N : seuls comptent les fichiers de même taille et inscriptibles (p02, p03)', () => {
  it('fichier d’une autre taille sous le nom d’une sauvegarde récente : ne compte pas, la plus ancienne est gardée', async () => {
    const { dest, files, prune } = await setup(3);
    writeFileSync(join(dest, files[1]!.name), 'autre contenu');
    expect(prune({ keep: 2 }).deleted).toEqual([]);
    expect(existsSync(join(dest, files[0]!.name))).toBe(true);
  });

  it('sauvegarde récente mise en lecture seule : ne compte pas, la plus ancienne est gardée', async () => {
    const { dest, files, prune } = await setup(3);
    chmodSync(join(dest, files[1]!.name), 0o444);
    expect(prune({ keep: 2 }).deleted).toEqual([]);
    expect(existsSync(join(dest, files[0]!.name))).toBe(true);
  });

  it('seconde vérification en erreur et contenu échangé : l’entrée ne suit pas un nom voisin qui n’est pas la sauvegarde (p08)', async () => {
    const { dest, files, prune } = await setup(2);
    const original = join(dest, files[0]!.name);
    const r = prune({ keep: 1 }, {
      open: (p, flags) => {
        if (p.includes('.efface-')) throw fsError('EBUSY');
        return openSync(p, flags);
      },
      afterPark: (parked) => {
        renameSync(parked, join(env.root, 'vraie-sauvegarde'));
        writeFileSync(parked, 'D1');
        writeFileSync(original, 'D2');
      },
    });
    expect(r.kept).toEqual([{ directory: files[0]!.directory, name: files[0]!.name, reason: 'error' }]);
    expect(names(r.files)).toEqual(names(files));
  });

  it('lien vers une copie de même taille sous le nom d’une sauvegarde récente : ne compte pas (p11)', async () => {
    const { dest, files, prune } = await setup(3);
    const copy = join(env.root, 'copie-ailleurs');
    renameSync(join(dest, files[1]!.name), copy);
    symlinkSync(copy, join(dest, files[1]!.name));
    expect(prune({ keep: 2 }).deleted).toEqual([]);
    expect(existsSync(join(dest, files[0]!.name))).toBe(true);
  });
});

