/**
 * V2-4 (D-5 d'AUD-5) : si l'écriture du réglage échoue après la publication de la copie programmée, la copie n'est ni comptée
 * ni tournée ; le minuteur (toutes les 5 minutes) ne doit pas refaire une copie à chaque passage : nouvelle tentative espacée.
 */
import { mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import { ScheduleStore } from '../../src/backend/modules/backup/schedule-store';
import { runScheduleTick } from '../../src/backend/modules/backup/schedule';
import { testEnv, type TestEnv } from '../helpers/backend';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
let env: TestEnv;
afterEach(() => {
  vi.restoreAllMocks();
  env?.cleanup();
});

describe('V2-4 : écriture du réglage échouée après la publication', () => {
  it('une seule copie malgré des passages toutes les 5 minutes ; la reprise est espacée', async () => {
    env = testEnv();
    const vault = new VaultManager({ settingsDir: env.settingsDir, osStore: new MemorySecretStore() });
    const clock = { t: new Date(2026, 9, 5, 13, 0, 0).getTime() };
    const app = env.makeApp({ vault, clock: () => new Date(clock.t) });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace de test' });
    const dest = join(env.root, 'cle-usb');
    mkdirSync(dest, { recursive: true });
    await app.call('backup.scheduleSet', { destination: dest, rhythm: { kind: 'daily', time: '12:00' }, keep: null, password: 'mot-de-passe-programme-secret-42' } as never);
    clock.t += DAY;

    // Disque plein pour les écritures de l'état d'un passage qui enregistre une réussite ou une tentative.
    const original = ScheduleStore.prototype.update;
    vi.spyOn(ScheduleStore.prototype, 'update').mockImplementation(function (this: ScheduleStore, id, at, fn) {
      const probe = fn({ lastSuccessAt: null, lastAttemptAt: null, lastError: null, failureStreak: 0, pendingReservation: null, files: [] }, {} as never);
      if (probe.lastSuccessAt !== null || probe.lastError !== null || probe.lastAttemptAt !== null) {
        throw Object.assign(new Error('disque plein'), { code: 'ENOSPC' });
      }
      return original.call(this, id, at, fn);
    });
    const programmed = () => readdirSync(dest).filter((n) => n.endsWith('.posbackup'));

    await runScheduleTick(app).catch(() => undefined);
    expect(programmed()).toHaveLength(1);
    for (let i = 0; i < 5; i++) {
      clock.t += 5 * MIN;
      await runScheduleTick(app).catch(() => undefined);
    }
    // 25 minutes plus tard : toujours une seule copie (le délai de reprise après échec est de 30 minutes au moins).
    expect(programmed()).toHaveLength(1);
    // La reprise reste possible une fois le délai passé (30 minutes après la tentative).
    clock.t += 10 * MIN;
    await runScheduleTick(app).catch(() => undefined);
    expect(programmed()).toHaveLength(2);
  });
});
