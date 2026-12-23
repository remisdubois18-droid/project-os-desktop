/**
 * A4 — rappels (UC-15, UC-42), interface : le déclencheur de la notification de bureau. Dépendances injectées (chargement,
 * notification, réglage, jour, minuteur) : une seule notification au lancement, nouveau tour quand la date change en mode
 * « Une fois par jour » seulement, réglage relu à chaque tour, arrêt au démontage, espace quitté abandonné.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReminderCounts } from '../../src/core/contracts/api/shell';

type Mod = typeof import('../../src/renderer/shell/launch-reminder');
let mod: Mod;

beforeEach(async () => {
  vi.resetModules();
  mod = await import('../../src/renderer/shell/launch-reminder');
});

const counts = (over: Partial<ReminderCounts> = {}): ReminderCounts => ({ overdue: 1, soon: 1, milestones: 0, meetings: 0, decisions: 0, ...over });
const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

function harness(over: Partial<Parameters<Mod['startLaunchReminder']>[0]> = {}) {
  const calls: ReminderCounts[] = [];
  const said: string[] = [];
  let day = '2026-10-28';
  let frequency: 'launch' | 'daily' = 'launch';
  let frequencyReads = 0;
  let hour = 10;
  let reminderHour = 9;
  let tick: (() => void) | null = null;
  let timerStopped = false;
  const io: Parameters<Mod['startLaunchReminder']>[0] = {
    load: async () => counts(),
    notify: async (c) => {
      calls.push(c);
      return { shown: true };
    },
    settings: async () => {
      frequencyReads++;
      return { frequency, hour: reminderHour };
    },
    say: (m) => void said.push(m),
    today: () => day,
    hour: () => hour,
    every: (fn) => {
      tick = fn;
      return () => void (timerStopped = true);
    },
    ...over,
  };
  return {
    io,
    calls,
    said,
    setDay: (d: string) => void (day = d),
    setFrequency: (f: 'launch' | 'daily') => void (frequency = f),
    setHour: (h: number) => void (hour = h),
    setReminderHour: (h: number) => void (reminderHour = h),
    frequencyReads: () => frequencyReads,
    tick: async () => {
      tick?.();
      await flush();
    },
    timerStopped: () => timerStopped,
  };
}

describe('déclencheur du rappel de bureau', () => {
  it('au lancement : un seul appel avec les cinq nombres, jamais de texte', async () => {
    const h = harness();
    mod.startLaunchReminder(h.io);
    await flush();
    expect(h.calls).toEqual([{ overdue: 1, soon: 1, milestones: 0, meetings: 0, decisions: 0 }]);
    // Un second montage de l'écran (même lancement de l'interface) ne relance rien.
    mod.startLaunchReminder(h.io);
    await flush();
    expect(h.calls).toHaveLength(1);
  });

  it('rien à signaler : aucun appel', async () => {
    const h = harness({ load: async () => counts({ overdue: 0, soon: 0 }) });
    mod.startLaunchReminder(h.io);
    await flush();
    expect(h.calls).toEqual([]);
  });

  it('mode « au lancement » : un changement de date ne relance pas', async () => {
    const h = harness();
    mod.startLaunchReminder(h.io);
    await flush();
    h.setDay('2026-10-29');
    await h.tick();
    expect(h.calls).toHaveLength(1);
  });

  it('mode « une fois par jour » : relance quand la date change, pas tant que le jour est le même', async () => {
    const h = harness();
    h.setFrequency('daily');
    mod.startLaunchReminder(h.io);
    await flush();
    await h.tick();
    expect(h.calls).toHaveLength(1);
    h.setDay('2026-10-29');
    await h.tick();
    expect(h.calls).toHaveLength(2);
    await h.tick();
    expect(h.calls).toHaveLength(2);
  });

  it('lit le réglage à chaque changement de date : passer au mode « une fois par jour » dans la journée suffit', async () => {
    const h = harness();
    mod.startLaunchReminder(h.io);
    await flush();
    h.setDay('2026-10-29');
    await h.tick();
    expect(h.calls).toHaveLength(1);
    h.setFrequency('daily');
    h.setDay('2026-10-30');
    await h.tick();
    expect(h.calls).toHaveLength(2);
    expect(h.frequencyReads()).toBeGreaterThanOrEqual(2);
  });

  it('« chaque jour » (EP-14) : rien avant l’heure réglée, un tour à l’heure, puis plus rien du jour ; le lendemain, de nouveau à l’heure', async () => {
    const h = harness();
    h.setFrequency('daily');
    h.setHour(7);
    mod.startLaunchReminder(h.io);
    await flush();
    expect(h.calls).toEqual([]); // lancé à 7 h (ouverture de session) : rien encore
    h.setHour(8);
    await h.tick();
    expect(h.calls).toEqual([]);
    h.setHour(9);
    await h.tick();
    expect(h.calls).toHaveLength(1); // 9 h : le rappel du jour
    const reads = h.frequencyReads();
    h.setHour(10);
    await h.tick();
    await h.tick();
    expect(h.calls).toHaveLength(1);
    expect(h.frequencyReads()).toBe(reads); // jour réglé : plus aucune lecture du réglage
    h.setDay('2026-10-29');
    h.setHour(0);
    await h.tick();
    expect(h.calls).toHaveLength(1); // minuit : pas encore
    h.setHour(9);
    await h.tick();
    expect(h.calls).toHaveLength(2);
  });

  it('« chaque jour » lancé après l’heure réglée : le tour part aussitôt ; heure réglée relue tant que le tour n’est pas fait', async () => {
    const late = harness();
    late.setFrequency('daily');
    late.setHour(14);
    mod.startLaunchReminder(late.io);
    await flush();
    expect(late.calls).toHaveLength(1);

    vi.resetModules();
    mod = await import('../../src/renderer/shell/launch-reminder');
    const h = harness();
    h.setFrequency('daily');
    h.setHour(8);
    mod.startLaunchReminder(h.io);
    await flush();
    expect(h.calls).toEqual([]);
    h.setReminderHour(8); // réglé à 8 h dans la matinée : la minute suivante suffit
    await h.tick();
    expect(h.calls).toHaveLength(1);
  });

  it('« chaque jour » : un tour abandonné (lecture impossible) est repris la minute suivante, puis le jour est réglé', async () => {
    let fail = true;
    const h = harness({ load: async () => (fail ? Promise.reject(new Error('Espace de travail en cours d’ouverture')) : counts()) });
    h.setFrequency('daily');
    mod.startLaunchReminder(h.io);
    await flush();
    expect(h.calls).toEqual([]);
    fail = false;
    await h.tick();
    expect(h.calls).toHaveLength(1);
    await h.tick();
    expect(h.calls).toHaveLength(1);
  });

  it('système sans notification : le message est dit ; réglage coupé ou déjà fait : rien à l’écran', async () => {
    const unsupported = harness({ notify: async () => ({ shown: false, reason: 'unsupported' }) });
    mod.startLaunchReminder(unsupported.io);
    await flush();
    expect(unsupported.said).toEqual([mod.UNSUPPORTED_MESSAGE]);
    for (const reason of ['disabled', 'already']) {
      vi.resetModules();
      mod = await import('../../src/renderer/shell/launch-reminder');
      const h = harness({ notify: async () => ({ shown: false, reason }) });
      mod.startLaunchReminder(h.io);
      await flush();
      expect(h.said, reason).toEqual([]);
    }
  });

  it('lecture dépassée : une reprise, puis abandon ; lecture impossible : aucun effet', async () => {
    class SupersededLoadError extends Error {
      constructor() {
        super('dépassé');
        this.name = 'SupersededLoadError';
      }
    }
    let n = 0;
    const retry = harness({ load: async () => (++n === 1 ? Promise.reject(new SupersededLoadError()) : counts()) });
    mod.startLaunchReminder(retry.io);
    await flush();
    expect(retry.calls).toHaveLength(1);
    vi.resetModules();
    mod = await import('../../src/renderer/shell/launch-reminder');
    const always = harness({ load: () => Promise.reject(new SupersededLoadError()) });
    mod.startLaunchReminder(always.io);
    await flush();
    expect(always.calls).toEqual([]);
    vi.resetModules();
    mod = await import('../../src/renderer/shell/launch-reminder');
    const broken = harness({ load: () => Promise.reject(new Error('x')) });
    mod.startLaunchReminder(broken.io);
    await flush();
    expect(broken.calls).toEqual([]);
  });

  it('hors application desktop (appel refusé) : aucun effet', async () => {
    const h = harness({ notify: () => Promise.reject(new Error('UNSUPPORTED')) });
    mod.startLaunchReminder(h.io);
    await flush();
    expect(h.said).toEqual([]);
  });

  it('démontage : le minuteur est arrêté, plus aucun appel ; un espace quitté avant la fin abandonne ; l’espace suivant a son propre déclencheur', async () => {
    const h = harness();
    h.setFrequency('daily');
    const stop = mod.startLaunchReminder(h.io);
    await flush();
    stop();
    expect(h.timerStopped()).toBe(true);
    h.setDay('2026-10-29');
    await h.tick();
    expect(h.calls).toHaveLength(1);

    vi.resetModules();
    mod = await import('../../src/renderer/shell/launch-reminder');
    let release: (c: ReminderCounts) => void = () => undefined;
    const slow = harness({ load: () => new Promise<ReminderCounts>((r) => void (release = r)) });
    const stopSlow = mod.startLaunchReminder(slow.io);
    await flush();
    stopSlow();
    release(counts());
    await flush();
    expect(slow.calls).toEqual([]);
    const again = harness();
    mod.startLaunchReminder(again.io);
    await flush();
    expect(again.calls).toHaveLength(1);
  });
});
