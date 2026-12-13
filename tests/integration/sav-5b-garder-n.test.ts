/**
 * SAV-5b (UC-03 ; R-14 : rien n'est effacé sans choix explicite) — la vue de la sauvegarde programmée porte `trackedCount` :
 * les sauvegardes programmées présentes dans le dossier et que la rotation « garder les N dernières » pourrait effacer. Le
 * nombre annoncé à l'écran (`trackedCount − (N − 1)`, la sauvegarde suivante comptant parmi les N) est celui que la rotation
 * efface réellement au passage suivant. Une sauvegarde effacée à la main, gelée (incohérence de dates) ou mise en lecture
 * seule n'est pas comptée. Lecture à blanc : ni écriture du réglage, ni effacement. Backend réel, horloge injectée.
 */
import { chmodSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import { runScheduleTick, trackedPresentCount } from '../../src/backend/modules/backup/schedule';
import { SCHEDULE_DIR, SCHEDULE_FILE } from '../../src/backend/modules/backup/schedule-store';
import { testEnv, type TestEnv } from '../helpers/backend';

const PW = 'mot-de-passe-programme-sav5b-42';
const DAILY = { kind: 'daily', time: '12:00' } as const;
const DAY = 24 * 60 * 60_000;

let env: TestEnv;
afterEach(() => env?.cleanup());

interface Ctx {
  app: BackendApp;
  dest: string;
  clock: { t: number };
  settingsFile: string;
}

async function setup(): Promise<Ctx> {
  env = testEnv();
  const vault = new VaultManager({ settingsDir: env.settingsDir, osStore: new MemorySecretStore(true) });
  const clock = { t: new Date(2026, 9, 5, 13, 0, 0).getTime() };
  const app = env.makeApp({ vault, clock: () => new Date(clock.t), desktop: false });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace SAV-5b' });
  const dest = join(env.root, 'cle-usb');
  mkdirSync(dest, { recursive: true });
  return { app, dest, clock, settingsFile: join(env.settingsDir, SCHEDULE_DIR, SCHEDULE_FILE) };
}

const programmed = (dir: string) => readdirSync(dir).filter((n) => /\(programmée\)( \(\d+\))?\.posbackup$/.test(n)).sort();
const set = (c: Ctx, keep: number | null, first = false) =>
  c.app.call('backup.scheduleSet', { destination: c.dest, rhythm: DAILY, keep, ...(first ? { password: PW } : {}) } as never);
/** « Tout garder », puis `n` passages réussis, un par jour. */
async function withBackups(n: number): Promise<Ctx> {
  const c = await setup();
  await set(c, null, true);
  for (let i = 0; i < n; i++) {
    c.clock.t += DAY;
    expect(await runScheduleTick(c.app)).toBe('ran');
  }
  expect(programmed(c.dest)).toHaveLength(n);
  return c;
}
/** Nombre annoncé par l'écran pour « garder `keep` » (même calcul que `keepLowering` de `BackupPage.tsx`). */
const announced = (tracked: number, keep: number) => Math.max(0, tracked - (keep - 1));

type Raw = { workspaces: Record<string, { files: Array<Record<string, unknown>>; keep: number | null }> };
const edit = (c: Ctx, change: (e: Raw['workspaces'][string]) => void) => {
  const data = JSON.parse(readFileSync(c.settingsFile, 'utf8')) as Raw;
  for (const e of Object.values(data.workspaces)) change(e);
  writeFileSync(c.settingsFile, JSON.stringify(data));
};

describe('trackedCount dans la vue (SAV-5b)', () => {
  it('aucun réglage : absent ; réglage sans sauvegarde : zéro', async () => {
    const c = await setup();
    expect(await c.app.call('backup.scheduleGet')).not.toHaveProperty('trackedCount');
    expect((await set(c, null, true)).trackedCount).toBe(0);
  });

  it('5 présentes en « tout garder » : 5 ; « garder 2 » annonce 4 et la rotation en efface exactement 4', async () => {
    const c = await withBackups(5);
    const before = readFileSync(c.settingsFile, 'utf8');
    const view = await c.app.call('backup.scheduleGet');
    expect(view.trackedCount).toBe(5);
    // Lecture à blanc : ni nouvelle version du réglage, ni effacement ; le nombre n'est jamais écrit au réglage.
    expect(readFileSync(c.settingsFile, 'utf8')).toBe(before);
    expect(before).not.toContain('trackedCount');
    expect(programmed(c.dest)).toHaveLength(5);
    const toDelete = announced(view.trackedCount!, 2);
    expect(toDelete).toBe(4);
    // La personne confirme : réglage enregistré, rien n'est effacé avant la prochaine réussite.
    expect((await set(c, 2)).trackedCount).toBe(5);
    expect(programmed(c.dest)).toHaveLength(5);
    c.clock.t += DAY;
    expect(await runScheduleTick(c.app)).toBe('ran');
    // 5 + 1 écrite − 4 effacées = 2 gardées.
    expect(programmed(c.dest)).toHaveLength(6 - toDelete);
    expect((await c.app.call('backup.scheduleGet')).trackedCount).toBe(2);
  });

  it('une sauvegarde effacée à la main n’est pas comptée', async () => {
    const c = await withBackups(5);
    unlinkSync(join(c.dest, programmed(c.dest)[1]!));
    const tracked = (await c.app.call('backup.scheduleGet')).trackedCount!;
    expect(tracked).toBe(4);
    await set(c, 2);
    c.clock.t += DAY;
    expect(await runScheduleTick(c.app)).toBe('ran');
    expect(programmed(c.dest)).toHaveLength(4 + 1 - announced(tracked, 2));
  });

  it('les sauvegardes gelées ne sont jamais comptées ni effacées', async () => {
    const c = await withBackups(5);
    const oldest = programmed(c.dest)[0]!;
    // La plus ancienne porte une date postérieure aux suivantes : gelée (incohérence d'ordre), jamais effacée.
    edit(c, (e) => (e.files[0]!.createdAt = new Date(c.clock.t + 30 * DAY).toISOString()));
    const tracked = (await c.app.call('backup.scheduleGet')).trackedCount!;
    expect(tracked).toBe(4);
    await set(c, 2);
    expect((await c.app.call('backup.scheduleGet')).frozenCount).toBe(1);
    c.clock.t += DAY;
    expect(await runScheduleTick(c.app)).toBe('ran');
    const left = programmed(c.dest);
    expect(left).toContain(oldest);
    // Effacées : exactement le nombre annoncé ; restent la gelée et les 2 dernières.
    expect(left).toHaveLength(5 + 1 - announced(tracked, 2));
    expect(left).toHaveLength(3);
  });

  it('une sauvegarde mise en lecture seule n’est pas comptée (jamais effacée)', async () => {
    const c = await withBackups(3);
    const locked = join(c.dest, programmed(c.dest)[0]!);
    chmodSync(locked, 0o444);
    try {
      expect((await c.app.call('backup.scheduleGet')).trackedCount).toBe(2);
    } finally {
      chmodSync(locked, 0o644);
    }
  });

  it('sauvegardes d’un autre dossier (destination changée) : pas comptées', async () => {
    const c = await withBackups(3);
    const other = join(env.root, 'autre-cle');
    mkdirSync(other);
    await c.app.call('backup.scheduleSet', { destination: other, rhythm: DAILY, keep: null } as never);
    expect((await c.app.call('backup.scheduleGet')).trackedCount).toBe(0);
  });
});

/**
 * T-C r1 (réserves du moment C, choix D-267 de la coordination) : le nombre annoncé est exactement celui que la rotation
 * efface, y compris quand la liste suivie est incohérente (deux entrées au même sel : une copie récente d'une sauvegarde
 * gelée compte parmi les N gardées) ; destination absente (clé débranchée) : nombre inconnu, `trackedCount` absent.
 */
describe('T-C r1 : nombre exact, destination absente', () => {
  /**
   * 4 sauvegardes b0…b3, puis une copie de b0 (même sel) ajoutée à la liste, datée maintenant : la suite cohérente commence
   * à b1 (b0 gelée) ; la copie, récente et présente, compte parmi les N gardées ; elle n'est jamais effacée (même sel que la
   * gelée). `copyFirst` : la copie est placée juste après b0 (la plus ancienne de la suite).
   */
  async function withRecentCopy(copyFirst = false): Promise<Ctx> {
    const c = await withBackups(4);
    const b0 = programmed(c.dest)[0]!;
    const copy = 'copie de b0 (programmée).posbackup';
    writeFileSync(join(c.dest, copy), readFileSync(join(c.dest, b0)));
    edit(c, (e) => {
      const first = e.files[0]!;
      if (copyFirst) {
        const t = (Date.parse(String(first.createdAt)) + Date.parse(String(e.files[1]!.createdAt))) / 2;
        e.files.splice(1, 0, { ...first, name: copy, createdAt: new Date(t).toISOString() });
      } else e.files.push({ ...first, name: copy, createdAt: new Date(c.clock.t).toISOString() });
    });
    return c;
  }
  /** Effacées par le passage suivant après « garder `keep` », comptées dans le dossier. */
  async function erasedAfter(c: Ctx, keep: number): Promise<number> {
    const before = programmed(c.dest).length;
    await set(c, keep);
    c.clock.t += DAY;
    expect(await runScheduleTick(c.app)).toBe('ran');
    return before + 1 - programmed(c.dest).length;
  }

  it.each([1, 2, 3, 4])('copie récente parmi les gardées, « garder %i » : aucun nombre faux n’est annoncé (avant : 2 annoncées pour 3 effacées)', async (keep) => {
    const c = await withRecentCopy();
    const view = await c.app.call('backup.scheduleGet');
    const erased = await erasedAfter(c, keep);
    // b1, b2, b3 sont effaçables ; la copie (même sel que la gelée b0) occupe une place parmi les N dès que N ≥ 2.
    expect(erased).toBe(keep === 1 ? 3 : Math.max(0, 5 - keep));
    if (view.trackedCount !== undefined) expect(announced(view.trackedCount, keep)).toBe(erased);
    // Aucun T unique ne suit `max(0, T − (N − 1))` ici (3 effacées pour N = 1 comme pour N = 2) : nombre inconnu, l'écran
    // confirme sans nombre (choix prudent, T-C r1).
    expect(view).not.toHaveProperty('trackedCount');
  });

  it.each([1, 2, 3, 4])('copie la plus ancienne de la suite, « garder %i » : le nombre est donné et il est exact', async (keep) => {
    const c = await withRecentCopy(true);
    const view = await c.app.call('backup.scheduleGet');
    expect(view.trackedCount).toBe(3);
    expect(announced(view.trackedCount!, keep)).toBe(await erasedAfter(c, keep));
  });

  it('destination absente (clé débranchée) : nombre inconnu, trackedCount absent ; il revient avec la clé', async () => {
    const c = await withBackups(3);
    const away = join(env.root, 'cle-retiree');
    renameSync(c.dest, away);
    const before = readFileSync(c.settingsFile, 'utf8');
    const view = await c.app.call('backup.scheduleGet');
    expect(view.settings).not.toBeNull();
    expect(view).not.toHaveProperty('trackedCount');
    expect(readFileSync(c.settingsFile, 'utf8')).toBe(before);
    renameSync(away, c.dest);
    expect((await c.app.call('backup.scheduleGet')).trackedCount).toBe(3);
  });
});

describe('calcul à blanc et horloge reculée (relecture C de T-C r1)', () => {
  it('une sauvegarde datée de 5 minutes dans le futur : le nombre annoncé ne tombe pas à 0 (il vaut ce que la rotation effacera)', () => {
    env = testEnv();
    mkdirSync(join(env.root, 'cle-horloge'), { recursive: true });
    // Chemin réel, comme le produit l'inscrit (`realPathOf`) : sous Windows, le dossier temporaire est souvent en nom court.
    const dest = realpathSync.native(join(env.root, 'cle-horloge'));
    const now = new Date(2026, 11, 5, 12, 0, 0);
    const files = [-120, -60, 5].map((min, i) => {
      const name = `sauvegarde-${i}.projectos-backup`;
      writeFileSync(join(dest, name), 'x'.repeat(10 + i));
      return { directory: dest, name, size: 10 + i, salt: `sel-${i}`, noncePrefix: `n${i}`, createdAt: new Date(now.getTime() + min * 60_000).toISOString() };
    });
    const ws = join(env.workspacesDir, 'ailleurs');
    expect(trackedPresentCount(files, dest, ws, now)).toBe(3);
    expect(trackedPresentCount(files, dest, ws, new Date(now.getTime() + 6 * 60_000))).toBe(3);
  });
});
