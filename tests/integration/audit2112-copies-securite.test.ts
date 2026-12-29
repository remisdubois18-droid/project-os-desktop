/**
 * Audit du 21/12/2026, RCD-09 et FSE-11 : les sauvegardes de sécurité d'avant mise à jour (`files/backup/auto`) ne
 * s'accumulent plus. Après une mise à jour réussie, les 3 plus récentes sont gardées ; « Supprimer… » en retire une à la
 * demande. Essais sur de vrais espaces (mises à jour par des modules de démonstration) et de vrais fichiers.
 */
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore, type SecretStore } from '../../src/backend/app/secrets';
import { BEFORE_UPDATE_KEEP, pruneBeforeUpdateCopies } from '../../src/backend/modules/backup/auto-copies';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';

const roots: string[] = [];
const apps: BackendApp[] = [];
afterEach(() => {
  for (const a of apps.splice(0)) a.dispose();
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true });
});

function root(): string {
  const r = mkdtempSync(join(tmpdir(), 'pos-copies-securite-'));
  roots.push(r);
  return r;
}

/** Application d'un même poste (coffre partagé : la clé des copies automatiques y est gardée). */
function makeApp(r: string, secrets: SecretStore, modules: BackendModule[] = BACKEND_MODULES): BackendApp {
  const app = new BackendApp({ settingsDir: join(r, 'reglages'), appName: 'Project OS', appVersion: '0.0.0-test', platform: process.platform, desktop: false, defaultWorkspacesDir: join(r, 'espaces'), defaultUserName: 'Testeur', modules, secrets });
  apps.push(app);
  return app;
}

/** Module de démonstration qui apporte `n` migrations : chaque montée de `n` est une mise à jour de l'espace. */
const demo = (n: number, failLast = false): BackendModule => ({
  id: 'demo',
  migrations: Array.from({ length: n }, (_, i) => ({
    id: `demo.${String(i + 1).padStart(4, '0')}_table`,
    description: `table ${i + 1}`,
    up: (db) => {
      if (failLast && i === n - 1) throw new Error('migration en échec (essai)');
      db.exec(`CREATE TABLE demo_${i + 1} (id TEXT)`);
    },
  })),
});

const autoDir = (dir: string) => join(dir, 'files', 'backup', 'auto');
/** Copie ancienne simulée, au nom écrit par l'application (`avant-migration-<date>.posbackup`). */
const oldCopy = (dir: string, isoDay: string) => {
  const name = `avant-migration-${isoDay}T08-00-00-000Z.posbackup`;
  writeFileSync(join(autoDir(dir), name), 'ancienne copie');
  return name;
};
const copies = (dir: string) => readdirSync(autoDir(dir)).sort();

async function update(r: string, secrets: SecretStore, dir: string, modules: BackendModule[]) {
  const app = makeApp(r, secrets, modules);
  await app.call('workspace.open', { directory: dir });
  return app;
}

describe('RCD-09 / FSE-11 : sauvegardes de sécurité d’avant mise à jour', () => {
  it('après chaque mise à jour réussie, seules les 3 plus récentes restent ; le Journal le dit', async () => {
    const r = root();
    const secrets = new MemorySecretStore();
    const dir = join(r, 'espaces', 'e');
    const v0 = makeApp(r, secrets);
    await v0.call('workspace.create', { directory: dir, name: 'E' });
    v0.dispose();

    // Quatre mises à jour successives : la quatrième fait sortir la première copie.
    const written: string[] = [];
    for (let n = 1; n <= 4; n++) {
      const before = existsSync(autoDir(dir)) ? copies(dir) : [];
      const app = await update(r, secrets, dir, [...BACKEND_MODULES, demo(n)]);
      written.push(copies(dir).find((f) => !before.includes(f))!);
      const autos = await app.call('backup.listAutomatic');
      expect(autos).toHaveLength(Math.min(n, BEFORE_UPDATE_KEEP));
      expect(autos.every((a) => a.valid)).toBe(true);
      app.dispose();
    }
    expect(copies(dir)).toEqual(written.slice(1).sort());

    // Réouverture sans mise à jour : rien n'est effacé ni écrit.
    const again = await update(r, secrets, dir, [...BACKEND_MODULES, demo(4)]);
    expect(copies(dir)).toEqual(written.slice(1).sort());
    const events = (await again.call('history.list', { limit: 1000 })).filter((e) => e.action === 'backup.auto_pruned');
    expect(events).toHaveLength(1);
    expect(events[0]!.data).toMatchObject({ count: 1, names: [written[0]], keep: 3 });
    // Une création, quatre mises à jour complètes et une réouverture, chaque geste attendu sur le disque (D-842) : 11 s ici, 21 s sur GitHub.
  }, 60_000);

  it('copies héritées : les plus anciennes effacées, jamais une copie en lecture seule, un lien ni un autre fichier', async () => {
    const r = root();
    const secrets = new MemorySecretStore();
    const dir = join(r, 'espaces', 'e');
    const v0 = makeApp(r, secrets);
    await v0.call('workspace.create', { directory: dir, name: 'E' });
    v0.dispose();
    mkdirSync(autoDir(dir), { recursive: true });
    const a = oldCopy(dir, '2026-01-01');
    const b = oldCopy(dir, '2026-02-01');
    const c = oldCopy(dir, '2026-03-01');
    const d = oldCopy(dir, '2026-04-01');
    const protectedCopy = oldCopy(dir, '2025-06-01');
    chmodSync(join(autoDir(dir), protectedCopy), 0o444);
    writeFileSync(join(autoDir(dir), 'copie-a-la-main.posbackup'), 'autre');
    writeFileSync(join(r, 'cible.txt'), 'hors de l’Espace de travail');
    const link = 'avant-migration-2025-01-01T08-00-00-000Z.posbackup';
    symlinkSync(join(r, 'cible.txt'), join(autoDir(dir), link));

    const app = await update(r, secrets, dir, [...BACKEND_MODULES, demo(1)]);
    const left = copies(dir);
    // Gardées : la nouvelle copie et les deux plus récentes des anciennes ; la copie protégée, le lien et l'autre fichier restent.
    expect(left).toEqual(expect.arrayContaining([c, d, protectedCopy, link, 'copie-a-la-main.posbackup']));
    expect(left).not.toContain(a);
    expect(left).not.toContain(b);
    expect(left.filter((f) => f.startsWith('avant-migration-') && ![c, d, protectedCopy, link].includes(f))).toHaveLength(1);
    expect(existsSync(join(r, 'cible.txt'))).toBe(true);
    const pruned = (await app.call('history.list', { limit: 1000 })).filter((e) => e.action === 'backup.auto_pruned');
    expect(pruned[0]!.data).toMatchObject({ count: 2, names: [a, b] });
    chmodSync(join(autoDir(dir), protectedCopy), 0o644);
  });

  it('mise à jour en échec : rien n’est effacé, ni à cette ouverture ni à la suivante sans mise à jour', async () => {
    const r = root();
    const secrets = new MemorySecretStore();
    const dir = join(r, 'espaces', 'e');
    const v0 = makeApp(r, secrets);
    await v0.call('workspace.create', { directory: dir, name: 'E' });
    v0.dispose();
    mkdirSync(autoDir(dir), { recursive: true });
    const olds = ['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01'].map((day) => oldCopy(dir, day));

    const failing = makeApp(r, secrets, [...BACKEND_MODULES, demo(1, true)]);
    await expect(failing.call('workspace.open', { directory: dir })).rejects.toThrow();
    failing.dispose();
    // La copie de cette tentative est là, les anciennes aussi.
    expect(copies(dir)).toEqual(expect.arrayContaining(olds));
    expect(copies(dir)).toHaveLength(5);

    // Ouverture suivante par la version d'avant (aucune mise à jour) : la conservation ne se déclenche pas.
    const back = makeApp(r, secrets);
    await back.call('workspace.open', { directory: dir });
    expect(copies(dir)).toHaveLength(5);
  });

  it('« Supprimer… » : la copie choisie est effacée et notée au Journal ; refus expliqués sans rien effacer', async () => {
    const r = root();
    const secrets = new MemorySecretStore();
    const dir = join(r, 'espaces', 'e');
    const v0 = makeApp(r, secrets);
    await v0.call('workspace.create', { directory: dir, name: 'E' });
    v0.dispose();
    const app = await update(r, secrets, dir, [...BACKEND_MODULES, demo(1)]);
    const [auto] = await app.call('backup.listAutomatic');
    const kept = oldCopy(dir, '2026-01-01');
    chmodSync(join(autoDir(dir), kept), 0o444);

    // Jamais un chemin, jamais un autre dossier, jamais un fichier qui n'est pas une sauvegarde.
    for (const fileName of ['../../projectos.json', 'sous/dossier.posbackup', 'notes.txt', '.efface-x.posbackup']) {
      await expect(app.call('backup.deleteAutomatic', { copyName: fileName })).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    await expect(app.call('backup.deleteAutomatic', { copyName: 'avant-migration-2020-01-01T08-00-00-000Z.posbackup' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(app.call('backup.deleteAutomatic', { copyName: kept })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('lecture seule') });
    expect(copies(dir)).toEqual([auto!.fileName, kept].sort());

    const r1 = await app.call('backup.deleteAutomatic', { copyName: auto!.fileName });
    expect(r1).toMatchObject({ fileName: auto!.fileName, size: auto!.size });
    expect(copies(dir)).toEqual([kept]);
    expect(await app.call('backup.listAutomatic')).toHaveLength(1);
    const deleted = (await app.call('history.list', { limit: 1000 })).filter((e) => e.action === 'backup.auto_deleted');
    expect(deleted[0]!.data).toMatchObject({ fileName: auto!.fileName, size: auto!.size });
    chmodSync(join(autoDir(dir), kept), 0o644);
  });
});

describe('V-11 : plusieurs copies du même état n’occupent qu’une place', () => {
  /** Espace mis à jour deux fois avec succès ; rend ses deux copies, d'états différents. */
  async function updatedTwice() {
    const r = root();
    const secrets = new MemorySecretStore();
    const dir = join(r, 'espaces', 'e');
    const v0 = makeApp(r, secrets);
    await v0.call('workspace.create', { directory: dir, name: 'E' });
    v0.dispose();
    for (const n of [1, 2]) (await update(r, secrets, dir, [...BACKEND_MODULES, demo(n)])).dispose();
    const fail = async () => {
      const before = copies(dir);
      const app = makeApp(r, secrets, [...BACKEND_MODULES, demo(3, true)]);
      await expect(app.call('workspace.open', { directory: dir })).rejects.toThrow();
      app.dispose();
      return copies(dir).find((f) => !before.includes(f))!;
    };
    return { r, secrets, dir, good: copies(dir), fail };
  }

  it('mise à jour ratée deux fois puis réussie : une seule copie de cet état, les deux états d’avant restent', async () => {
    const { r, secrets, dir, good, fail } = await updatedTwice();
    const failed = [await fail(), await fail()];
    // Tant que la mise à jour n'a pas réussi, rien n'est effacé.
    expect(copies(dir)).toEqual([...good, ...failed].sort());
    const app = await update(r, secrets, dir, [...BACKEND_MODULES, demo(3)]);
    const left = copies(dir);
    expect(left).toEqual(expect.arrayContaining(good));
    expect(left).toHaveLength(3);
    expect(left).not.toEqual(expect.arrayContaining([failed[0]]));
    const autos = await app.call('backup.listAutomatic');
    expect(autos.map((a) => a.valid)).toEqual([true, true, true]);
    const pruned = (await app.call('history.list', { limit: 1000 })).filter((e) => e.action === 'backup.auto_pruned');
    expect(pruned[0]!.data).toMatchObject({ count: 2, names: failed });
  });

  it('un travail fait entre deux tentatives, même hors du Journal, fait un autre état : sa copie garde sa place', async () => {
    const { r, secrets, dir, good, fail } = await updatedTwice();
    const first = await fail();
    // Retour à la version d'avant, le temps d'une écriture qui ne laisse aucune trace au Journal.
    const back = await update(r, secrets, dir, [...BACKEND_MODULES, demo(2)]);
    back.currentSession!.db.run("INSERT INTO workspace_meta (key, value) VALUES ('essai', '1')");
    back.dispose();
    const second = await fail();
    await update(r, secrets, dir, [...BACKEND_MODULES, demo(3)]);
    const left = copies(dir);
    expect(left).toHaveLength(3);
    expect(left).toEqual(expect.arrayContaining([good[1], first]));
    expect(left).not.toContain(second);
  });

  it('même base, fichier différent entre deux tentatives : deux états, les deux copies restent', async () => {
    const { r, secrets, dir, good, fail } = await updatedTwice();
    const file = join(dir, 'files', 'documents', 'reste.txt');
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, 'contenu de la première tentative');
    const first = await fail();
    writeFileSync(file, 'contenu de la seconde tentative');
    await fail();
    await update(r, secrets, dir, [...BACKEND_MODULES, demo(3)]);
    expect(copies(dir)).toHaveLength(3);
    expect(copies(dir)).toEqual(expect.arrayContaining([good[1], first]));
  });
});

describe('conservation : calcul sur le dossier', () => {
  it('V-11 : les copies d’un même état partagent leur place ; aucune copie d’un autre état ne part plus tôt', () => {
    const r = root();
    const dir = join(r, 'e');
    mkdirSync(autoDir(dir), { recursive: true });
    const [a, b1, b2, c, d1] = ['2026-01-01', '2026-02-01', '2026-02-02', '2026-03-01', '2026-04-01'].map((day) => oldCopy(dir, day)) as [string, string, string, string, string];
    const just = oldCopy(dir, '2026-12-21');
    const states = new Map([[b1, 'B'], [b2, 'B'], [d1, 'D'], [just, 'D']]);
    // `d1` : même état que la copie qui vient d'être écrite. `c` et l'état B gardent les deux autres places ; `a`, d'état inconnu, sort.
    expect(pruneBeforeUpdateCopies(dir, just, 3, states).sort()).toEqual([a, d1]);
    expect(copies(dir)).toEqual([b1, b2, c, just].sort());
  });

  it('dossier des copies remplacé par un lien vers l’extérieur : rien n’est effacé, « Supprimer… » refusé', async () => {
    const { deleteBeforeUpdateCopy } = await import('../../src/backend/modules/backup/auto-copies');
    const r = root();
    const dir = join(r, 'e');
    const commun = join(r, 'dossier-commun');
    mkdirSync(commun, { recursive: true });
    mkdirSync(join(dir, 'files', 'backup'), { recursive: true });
    symlinkSync(commun, autoDir(dir));
    const names = ['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01'].map((day) => oldCopy(dir, day));
    const just = oldCopy(dir, '2026-12-21');
    expect(pruneBeforeUpdateCopies(dir, just)).toEqual([]);
    expect(() => deleteBeforeUpdateCopy(dir, names[0]!)).toThrow(/hors de l’Espace de travail/);
    expect(readdirSync(commun)).toHaveLength(5);
  });

  it('la copie qui vient d’être écrite est gardée même si l’horloge du poste a reculé', () => {
    const r = root();
    const dir = join(r, 'e');
    mkdirSync(autoDir(dir), { recursive: true });
    const future = ['2027-01-01', '2027-02-01', '2027-03-01'].map((day) => oldCopy(dir, day));
    const just = oldCopy(dir, '2026-12-21');
    expect(pruneBeforeUpdateCopies(dir, just)).toEqual([future[0]]);
    expect(copies(dir)).toEqual([just, future[1], future[2]].sort());
  });

  it('rien n’est effacé si la copie de la mise à jour manque ou est vide', () => {
    const r = root();
    const dir = join(r, 'e');
    mkdirSync(autoDir(dir), { recursive: true });
    for (const day of ['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01']) oldCopy(dir, day);
    expect(pruneBeforeUpdateCopies(dir, 'avant-migration-2026-12-21T08-00-00-000Z.posbackup')).toEqual([]);
    writeFileSync(join(autoDir(dir), 'avant-migration-2026-12-21T08-00-00-000Z.posbackup'), '');
    expect(pruneBeforeUpdateCopies(dir, 'avant-migration-2026-12-21T08-00-00-000Z.posbackup')).toEqual([]);
    expect(copies(dir)).toHaveLength(5);
  });
});
