/**
 * SAV-4 (UC-03, REV-DE-1) — échecs, priorité entre opérations, annulation, fraîcheur : critères de la fiche
 * `docs/chantiers/SAV-sauvegarde-export.md` (§ 4.A points 6, 8, 12, 13 ; table des tranches, ligne SAV-4) que les essais
 * de P8b (`backup-schedule-run.test.ts`) ne couvraient pas. Backend réel, horloge injectée ; un passage programmé est
 * retenu par une barrière posée devant `createArchive` (aucune attente réelle, aucune course de minutage).
 */
import { mkdirSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import { stopAllLocalPoints } from '../../src/backend/modules/hosting';
import { runScheduleTick } from '../../src/backend/modules/backup/schedule';
import { testEnv, type TestEnv } from '../helpers/backend';
import { motsInterdits } from '../e2e/helpers/w4-3-mots';

/** Barrière : un passage programmé (nom « (programmée) ») attend `release()` ; une annulation le termine. */
const gate = vi.hoisted(() => {
  const g = {
    armed: false,
    /** Retient la prochaine vérification (`backup.inspect`, opération non programmée). */
    inspectArmed: false,
    entered: null as Promise<void> | null,
    onEnter: (() => {}) as () => void,
    release: (() => {}) as () => void,
    arm() {
      g.armed = true;
      g.entered = new Promise<void>((r) => (g.onEnter = r));
    },
    armInspect() {
      g.inspectArmed = true;
      g.entered = new Promise<void>((r) => (g.onEnter = r));
    },
  };
  return g;
});

vi.mock('../../src/backend/modules/backup/archive', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/backend/modules/backup/archive')>();
  const { cancelledError } = await import('../../src/backend/modules/backup/operation');
  return {
    ...real,
    createArchive: async (input: Parameters<typeof real.createArchive>[0], ctl?: Parameters<typeof real.createArchive>[1]) => {
      if (gate.armed && input.destination.includes('(programmée)')) {
        gate.armed = false;
        // Le passage est retenu après sa première étape réelle : la phase n'est plus « Sauvegarde programmée ».
        ctl?.onProgress?.({ phase: 'Copie et compression', doneBytes: 1, totalBytes: 10, currentEntry: null });
        await new Promise<void>((resolve, reject) => {
          gate.release = resolve;
          ctl?.signal?.addEventListener('abort', () => reject(cancelledError()), { once: true });
          gate.onEnter();
        });
      }
      return real.createArchive(input, ctl);
    },
    inspectArchive: async (...args: Parameters<typeof real.inspectArchive>) => {
      if (gate.inspectArmed) {
        gate.inspectArmed = false;
        await new Promise<void>((resolve, reject) => {
          gate.release = resolve;
          args[3]?.signal?.addEventListener('abort', () => reject(cancelledError()), { once: true });
          gate.onEnter();
        });
      }
      return real.inspectArchive(...args);
    },
  };
});

const PW = 'mot-de-passe-programme-secret-42';
const DAILY = { kind: 'daily', time: '12:00' } as const;
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

let env: TestEnv;
afterEach(() => {
  gate.armed = false;
  gate.inspectArmed = false;
  gate.release();
  stopAllLocalPoints();
  vi.unstubAllEnvs();
  env?.cleanup();
});

interface Ctx {
  app: BackendApp;
  dest: string;
  clock: { t: number };
  workspaceDir: string;
}

async function setup(): Promise<Ctx> {
  env = testEnv();
  const os = new MemorySecretStore(true);
  const vault = new VaultManager({ settingsDir: env.settingsDir, osStore: os });
  // Lundi 2026-10-05 13:00 (heure locale) : prochaine échéance quotidienne le 2026-10-06 à 12:00.
  const clock = { t: new Date(2026, 9, 5, 13, 0, 0).getTime() };
  const app = env.makeApp({ vault, clock: () => new Date(clock.t), desktop: false });
  const workspaceDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: workspaceDir, name: 'Espace de test' });
  const dest = join(env.root, 'cle-usb');
  mkdirSync(dest, { recursive: true });
  return { app, dest, clock, workspaceDir };
}

const programmed = (dir: string) => readdirSync(dir).filter((n) => n.includes('(programmée)'));
const set = (c: Ctx, over: Record<string, unknown> = {}) => c.app.call('backup.scheduleSet', { destination: c.dest, rhythm: DAILY, keep: null, password: PW, ...over } as never);
const events = (c: Ctx) => c.app.call('history.list', { limit: 500 });

describe('échecs et lignes de journal (SAV-4, § 4.A 12 et 13)', () => {
  it('dossier supprimé : deux échecs → « failing », une seule ligne de journal ; réussite au retour du dossier', async () => {
    const c = await setup();
    await set(c);
    const away = `${c.dest}-retire`;
    renameSync(c.dest, away);
    c.clock.t = new Date(2026, 9, 6, 12, 0).getTime();
    expect(await runScheduleTick(c.app)).toBe('ran');
    c.clock.t += 31 * MIN;
    expect(await runScheduleTick(c.app)).toBe('ran');
    const view = await c.app.call('backup.scheduleGet');
    expect(view.failureStreak).toBe(2);
    expect(view.lastError).toMatchObject({ kind: 'destination' });
    expect((await events(c)).filter((e) => e.action === 'backup.schedule_failed')).toHaveLength(1);
    renameSync(away, c.dest);
    c.clock.t += 61 * MIN;
    expect(await runScheduleTick(c.app)).toBe('ran');
    expect(await c.app.call('backup.scheduleGet')).toMatchObject({ lastError: null, failureStreak: 0 });
    expect(programmed(c.dest)).toHaveLength(1);
    // Nouvel échec après la réussite : nouvelle série, nouvelle ligne.
    renameSync(c.dest, away);
    c.clock.t = new Date(2026, 9, 7, 12, 0).getTime();
    expect(await runScheduleTick(c.app)).toBe('ran');
    expect((await events(c)).filter((e) => e.action === 'backup.schedule_failed')).toHaveLength(2);
  });

  it('lignes de la programmation sans dossier, sans chemin ni cause (recherche du dossier dans le journal)', async () => {
    const c = await setup();
    await set(c);
    await c.app.call('backup.scheduleRunNow');
    const away = `${c.dest}-retire`;
    renameSync(c.dest, away);
    await c.app.call('backup.scheduleRunNow');
    renameSync(away, c.dest);
    await c.app.call('backup.scheduleClear');
    const mine = (await events(c)).filter((e) => /^backup\.(schedule|scheduled)_/.test(e.action));
    expect(mine.map((e) => e.action).sort()).toEqual(['backup.schedule_cleared', 'backup.schedule_failed', 'backup.schedule_set', 'backup.scheduled_created']);
    const text = JSON.stringify(mine);
    expect(text).not.toContain(c.dest.replace(/\\/g, '\\\\'));
    expect(text).not.toContain('cle-usb');
    expect(text).not.toContain(env.root.replace(/\\/g, '\\\\'));
    // Cause détaillée : seulement dans l'état réservé (`scheduleGet`), jamais au journal.
    expect(text).not.toContain('introuvable');
    expect(mine.find((e) => e.action === 'backup.schedule_failed')!.data).toMatchObject({ kind: 'destination' });
    expect(mine.find((e) => e.action === 'backup.scheduled_created')!.data).toMatchObject({ fileName: expect.stringContaining('(programmée)') });
  });
});

describe('une opération longue à la fois (SAV-4, § 4.A 6)', () => {
  it('pendant un passage : une sauvegarde manuelle et `hosting.createLocal` reçoivent un refus qui nomme la sauvegarde programmée', async () => {
    const c = await setup();
    await c.app.call('access.enableTeam', { confirm: true });
    // Entrée du point présente (fichier quelconque) : le refus vient avant tout lancement du point.
    const entry = join(env.root, 'point.js');
    writeFileSync(entry, '');
    vi.stubEnv('POS_POINT_ENTRY', entry);
    await set(c);
    gate.arm();
    const running = c.app.call('backup.scheduleRunNow');
    running.catch(() => {});
    await gate.entered;
    expect(await c.app.call('backup.progress')).toMatchObject({ operation: 'create', phase: 'Copie et compression', scheduled: true });
    const said = /sauvegarde programmée est en cours \(\d+ %\).*annulez-la depuis « Sauvegarde et restauration » ou attendez sa fin/i;
    await expect(c.app.call('backup.create', { destination: join(c.dest, 'Manuelle.posbackup'), password: PW })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(said) });
    await expect(c.app.call('hosting.createLocal', { directory: join(env.root, 'point-local') })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(said) });
    const refus = await c.app.call('backup.exportData', { destination: join(env.root, 'export.posexport'), password: PW } as never).catch((e: Error) => e);
    expect(refus).toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(said) });
    expect(motsInterdits((refus as Error).message)).toEqual([]);
    gate.release();
    await running;
    expect(programmed(c.dest)).toHaveLength(1);
  });

  it('pendant une sauvegarde manuelle : le message ordinaire, sans parler de programmation', async () => {
    const c = await setup();
    await set(c);
    // La sauvegarde manuelle n'est pas retenue par la barrière : on lance la seconde dans le même tour de boucle.
    const first = c.app.call('backup.create', { destination: join(c.dest, 'Manuelle.posbackup'), password: PW });
    const second = c.app.call('backup.create', { destination: join(c.dest, 'Autre.posbackup'), password: PW });
    const results = await Promise.allSettled([first, second]);
    const refused = results.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
    expect(refused?.reason).toMatchObject({ code: 'CONFLICT' });
    expect((refused?.reason as Error).message).not.toMatch(/programmée/);
  });
});

describe('annulation d’une sauvegarde programmée (SAV-4, § 4.A 6)', () => {
  it('annulée par la personne : ni échec ni fichier, aucune tentative avant l’échéance suivante', async () => {
    const c = await setup();
    await set(c);
    c.clock.t = new Date(2026, 9, 6, 12, 0).getTime();
    gate.arm();
    const tick = runScheduleTick(c.app);
    tick.catch(() => {});
    await gate.entered;
    expect(await c.app.call('backup.cancel')).toEqual({ cancelled: true });
    expect(await tick).toBe('ran');
    expect(await c.app.call('backup.progress')).toBeNull();
    expect(await c.app.call('backup.scheduleGet')).toMatchObject({ lastError: null, failureStreak: 0, lastSuccessAt: null, due: false });
    expect(programmed(c.dest)).toEqual([]);
    // Ni 30 minutes après (délai d'un échec), ni plus tard dans la journée, ni à 11:59 le lendemain.
    for (const at of [new Date(2026, 9, 6, 12, 31), new Date(2026, 9, 6, 16, 1), new Date(2026, 9, 7, 11, 59)]) {
      c.clock.t = at.getTime();
      expect(await runScheduleTick(c.app)).toBe('idle');
    }
    c.clock.t = new Date(2026, 9, 7, 12, 0).getTime();
    expect(await runScheduleTick(c.app)).toBe('ran');
    expect(programmed(c.dest)).toHaveLength(1);
  });

  it('compte sans droit de sauvegarder : annulation d’une programmée refusée, le passage continue ; l’administrateur l’annule', async () => {
    const c = await setup();
    const owner = (await c.app.call('access.enableTeam', { confirm: true })).currentAccount!;
    await set(c);
    const bob = await c.app.call('access.createAccount', { name: 'Bob' });
    const role = await c.app.call('access.createRole', { name: 'Observateur', fromPreset: 'observateur' });
    await c.app.call('access.assign', { accountId: bob.id, roleId: role.id, scope: { kind: 'workspace' } });
    gate.arm();
    const running = c.app.call('backup.scheduleRunNow');
    running.catch(() => {});
    await gate.entered;
    await c.app.call('access.selectAccount', { accountId: bob.id });
    const refus = await c.app.call('backup.cancel').catch((e: Error) => e);
    expect(refus).toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/sauvegarde programmée/) });
    expect(motsInterdits((refus as Error).message)).toEqual([]);
    // Le passage reste signalé « programmé » (§ 4.A 6), même pour le compte qui ne peut pas l'annuler.
    expect(await c.app.call('backup.progress')).toMatchObject({ cancelling: false, scheduled: true });
    await c.app.call('access.selectAccount', { accountId: owner.id });
    expect(await c.app.call('backup.cancel')).toEqual({ cancelled: true });
    await running;
    expect(programmed(c.dest)).toEqual([]);
  });

  it('opération lancée par la personne (non programmée) : annulation toujours permise', async () => {
    const c = await setup();
    await set(c);
    expect(await c.app.call('backup.cancel')).toEqual({ cancelled: false });
  });

  it('passage d’un espace resté en cours après l’ouverture d’un autre : rattaché à son espace, annulation refusée depuis l’autre (D-253)', async () => {
    const c = await setup();
    await set(c);
    const wsA = (await c.app.call('workspace.current'))!.id;
    gate.arm();
    const running = c.app.call('backup.scheduleRunNow');
    running.catch(() => {});
    await gate.entered;
    expect(await c.app.call('backup.progress')).toMatchObject({ scheduled: true, workspaceId: wsA });
    // Un autre espace est ouvert pendant le passage : l'avancement reste celui de l'espace A.
    await c.app.call('workspace.create', { directory: join(env.workspacesDir, 'autre'), name: 'Autre espace' });
    expect((await c.app.call('workspace.current'))!.id).not.toBe(wsA);
    expect(await c.app.call('backup.progress')).toMatchObject({ scheduled: true, workspaceId: wsA });
    // Le droit de l'espace B ne vaut pas pour l'espace A : refus explicite, rien n'est annulé.
    const refus = await c.app.call('backup.cancel').catch((e: Error) => e);
    expect(refus).toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/autre espace/) });
    expect(motsInterdits((refus as Error).message)).toEqual([]);
    expect(await c.app.call('backup.progress')).toMatchObject({ cancelling: false });
    gate.release();
    await running.catch(() => undefined);
    expect(await c.app.call('backup.progress')).toBeNull();
  });

  it('en équipe, un Observateur annule sa propre vérification (opération non programmée) sans le droit de sauvegarder', async () => {
    const c = await setup();
    await c.app.call('access.enableTeam', { confirm: true });
    await set(c);
    await c.app.call('backup.scheduleRunNow');
    const archive = join(c.dest, programmed(c.dest)[0]!);
    const eve = await c.app.call('access.createAccount', { name: 'Ève' });
    const role = await c.app.call('access.createRole', { name: 'Observateur', fromPreset: 'observateur' });
    await c.app.call('access.assign', { accountId: eve.id, roleId: role.id, scope: { kind: 'workspace' } });
    await c.app.call('access.selectAccount', { accountId: eve.id });
    const seq0 = (await events(c))[0]?.seq ?? 0;
    gate.armInspect();
    const verification = c.app.call('backup.inspect', { path: archive, password: PW }).catch((e: unknown) => e);
    await gate.entered;
    // Opération lancée à la main : jamais signalée comme programmée.
    expect(await c.app.call('backup.progress')).toMatchObject({ operation: 'inspect', scheduled: false });
    expect(await c.app.call('backup.cancel')).toEqual({ cancelled: true });
    expect(await verification).toMatchObject({ code: 'CANCELLED' });
    expect(await c.app.call('backup.progress')).toBeNull();
    // Aucun refus inscrit pour l'annulation de sa propre opération.
    const denied = (await events(c)).filter((e) => e.seq > seq0 && e.action === 'access.denied');
    expect(denied).toEqual([]);
  });
});

describe('fraîcheur (SAV-4, § 4.A 8 et § 4.D)', () => {
  it('Observateur : `backup.freshness` refusé par le serveur', async () => {
    const c = await setup();
    await c.app.call('access.enableTeam', { confirm: true });
    await set(c);
    const eve = await c.app.call('access.createAccount', { name: 'Ève' });
    const role = await c.app.call('access.createRole', { name: 'Observateur', fromPreset: 'observateur' });
    await c.app.call('access.assign', { accountId: eve.id, roleId: role.id, scope: { kind: 'workspace' } });
    await c.app.call('access.selectAccount', { accountId: eve.id });
    await expect(c.app.call('backup.freshness')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('instantané en clair : ne compte pas comme une sauvegarde réussie', async () => {
    const c = await setup();
    await set(c);
    c.clock.t += 8 * DAY;
    await c.app.call('backup.create', { destination: join(env.root, 'instantane.zip') });
    expect(await c.app.call('backup.freshness')).toMatchObject({ stale: true, lastSuccessAt: null, daysSince: 8 });
  });

  it('sauvegarde chiffrée faite à la main : compte pour le rappel, sans décaler la programmation (décision D-251)', async () => {
    const c = await setup();
    // Sans programmation, une sauvegarde à la main n'allume ni n'éteint rien : le rappel reste lié au réglage.
    await c.app.call('backup.create', { destination: join(env.root, 'avant-reglage.posbackup'), password: PW });
    expect(await c.app.call('backup.freshness')).toMatchObject({ configured: false, lastSuccessAt: null, stale: false });
    c.clock.t += 2 * DAY;
    await set(c);
    // Réglage fait : la sauvegarde à la main d'il y a deux jours compte.
    expect(await c.app.call('backup.freshness')).toMatchObject({ configured: true, lastSuccessAt: new Date(c.clock.t - 2 * DAY).toISOString(), daysSince: 2, stale: false });
    c.clock.t += 6 * DAY;
    expect(await c.app.call('backup.freshness')).toMatchObject({ stale: true, daysSince: 8 });
    await c.app.call('backup.create', { destination: join(env.root, 'main.posbackup'), password: PW });
    const manual = new Date(c.clock.t).toISOString();
    expect(await c.app.call('backup.freshness')).toEqual({ configured: true, lastSuccessAt: manual, daysSince: 0, thresholdDays: 7, stale: false });
    // La programmation n'est pas décalée : l'échéance manquée est faite au passage suivant.
    c.clock.t += 5 * MIN;
    expect(await runScheduleTick(c.app)).toBe('ran');
    expect(programmed(c.dest)).toHaveLength(1);
    // La plus récente des deux l'emporte : ici la programmée (5 minutes après) ; puis une nouvelle à la main.
    c.clock.t += DAY;
    expect((await c.app.call('backup.freshness')).lastSuccessAt).toBe(new Date(c.clock.t - DAY).toISOString());
    await c.app.call('backup.create', { destination: join(env.root, 'main-2.posbackup'), password: PW });
    expect((await c.app.call('backup.freshness')).lastSuccessAt).toBe(new Date(c.clock.t).toISOString());
  });

  it('sauvegarde à la main datée au-delà de l’heure du poste : ignorée, le rappel n’est pas éteint', async () => {
    const c = await setup();
    await set(c);
    c.clock.t += 30 * DAY;
    await c.app.call('backup.create', { destination: join(env.root, 'horloge-avancee.posbackup'), password: PW });
    c.clock.t -= 22 * DAY; // horloge du poste remise à l'heure : 8 jours après le réglage
    expect(await c.app.call('backup.freshness')).toMatchObject({ configured: true, lastSuccessAt: null, daysSince: 8, stale: true });
  });

  it('sauvegarde programmée datée au-delà de l’heure du poste : ignorée comme celle faite à la main', async () => {
    const c = await setup();
    await set(c);
    c.clock.t += 30 * DAY;
    await c.app.call('backup.scheduleRunNow');
    c.clock.t -= 22 * DAY;
    expect(await c.app.call('backup.freshness')).toMatchObject({ configured: true, lastSuccessAt: null, daysSince: 8, stale: true });
    // Elle ne masque pas non plus une sauvegarde faite à la main ensuite.
    await c.app.call('backup.create', { destination: join(env.root, 'main.posbackup'), password: PW });
    expect(await c.app.call('backup.freshness')).toMatchObject({ lastSuccessAt: new Date(c.clock.t).toISOString(), daysSince: 0, stale: false });
  });

  it('export chiffré : ce n’est pas une sauvegarde, il ne compte pas pour le rappel', async () => {
    const c = await setup();
    await set(c);
    c.clock.t += 8 * DAY;
    await c.app.call('backup.exportData', { destination: join(env.root, 'export.posexport'), password: PW } as never);
    expect((await events(c)).some((e) => e.action === 'data.exported')).toBe(true);
    expect(await c.app.call('backup.freshness')).toMatchObject({ lastSuccessAt: null, daysSince: 8, stale: true });
  });

  it('copie restaurée : rien hérité de l’espace d’origine, l’âge se compte depuis la restauration', async () => {
    const c = await setup();
    await set(c);
    // Une sauvegarde chiffrée à la main de l'origine figure dans l'archive : elle ne compte pas pour la copie.
    await c.app.call('backup.create', { destination: join(env.root, 'origine.posbackup'), password: PW });
    await c.app.call('backup.scheduleRunNow');
    const archive = join(c.dest, programmed(c.dest)[0]!);
    c.clock.t += 6 * DAY;
    const copyDir = join(env.workspacesDir, 'copie');
    const restored = await c.app.call('backup.restore', { path: archive, directory: copyDir, copy: {}, password: PW });
    expect(restored.workspace.id).not.toBe((await c.app.call('workspace.current'))?.id);
    await c.app.openWorkspace(copyDir);
    // La réussite de l'espace d'origine (il y a 6 jours) n'est pas celle de la copie.
    expect(await c.app.call('backup.freshness')).toMatchObject({ configured: false, lastSuccessAt: null, stale: false });
    await set(c);
    c.clock.t += 2 * DAY;
    // 8 jours après la dernière réussite de l'origine, 2 jours après la restauration : pas de bandeau.
    expect(await c.app.call('backup.freshness')).toMatchObject({ configured: true, lastSuccessAt: null, daysSince: 2, stale: false });
    c.clock.t += 5 * DAY + MIN;
    expect(await c.app.call('backup.freshness')).toMatchObject({ stale: true, daysSince: 7 });
  });
});
