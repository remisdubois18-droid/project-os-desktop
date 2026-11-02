/**
 * TL1B, étape 3 (UC-15 ; D-69) — le déclencheur de la notification des cartes du tableau : dépendances injectées (chargement,
 * notification, jour, minuteur). Un tour au lancement, un tour à chaque changement de date application ouverte (la garde « une
 * fois par jour et par espace » est dans le processus principal), jamais deux déclencheurs, arrêt au démontage, espace quitté
 * abandonné, lecture dépassée reprise une seule fois, système sans notification : sa phrase propre une seule fois.
 * Il n'appelle jamais `shell.notifyDesktop` (la notification existante n'est pas la sienne).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: string[] = [];
vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: vi.fn(async (method: string) => {
    calls.push(method);
    if (method === 'access.status') return { team: false };
    if (method === 'projects.list') return [];
    if (method === 'shell.getBoardReminderSettings') return { enabled: true, leadDays: 3 };
    if (method === 'shell.notifyBoardCards') return { shown: true };
    return null;
  }),
  onAppEvent: () => () => undefined,
  toApiError: (e: unknown) => e,
}));

type Mod = typeof import('../../src/renderer/shell/board-reminder');
let mod: Mod;
beforeEach(async () => {
  calls.length = 0;
  vi.resetModules();
  mod = await import('../../src/renderer/shell/board-reminder');
});

const counts = (over: Partial<{ overdue: number; soon: number }> = {}) => ({ overdue: 1, soon: 1, ...over });
const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

function harness(over: Partial<Parameters<Mod['startBoardReminder']>[0]> = {}) {
  const sent: { overdue: number; soon: number }[] = [];
  const said: string[] = [];
  let day = '2026-10-30';
  let tick: (() => void) | null = null;
  let timerStopped = false;
  const io: Parameters<Mod['startBoardReminder']>[0] = {
    load: async () => counts(),
    notify: async (c) => {
      sent.push(c);
      return { shown: true };
    },
    say: (m) => void said.push(m),
    today: () => day,
    every: (fn) => {
      tick = fn;
      return () => void (timerStopped = true);
    },
    ...over,
  };
  return { io, sent, said, setDay: (d: string) => void (day = d), tick: async () => { tick?.(); await flush(); }, timerStopped: () => timerStopped };
}

describe('déclencheur de la notification des cartes du tableau', () => {
  it('au lancement : un appel avec les deux nombres, jamais de texte ; un second montage ne relance rien', async () => {
    const h = harness();
    mod.startBoardReminder(h.io);
    await flush();
    expect(h.sent).toEqual([{ overdue: 1, soon: 1 }]);
    mod.startBoardReminder(h.io);
    await flush();
    expect(h.sent).toHaveLength(1);
  });

  it('rien à signaler : aucun appel ; cartes toutes cochées (zéro) : aucun appel', async () => {
    const h = harness({ load: async () => counts({ overdue: 0, soon: 0 }) });
    mod.startBoardReminder(h.io);
    await flush();
    expect(h.sent).toEqual([]);
  });

  it('relance quand la date change (application ouverte), pas tant que le jour est le même', async () => {
    const h = harness();
    mod.startBoardReminder(h.io);
    await flush();
    await h.tick();
    expect(h.sent).toHaveLength(1);
    h.setDay('2026-10-31');
    await h.tick();
    expect(h.sent).toHaveLength(2);
    await h.tick();
    expect(h.sent).toHaveLength(2);
  });

  it('les nombres sont bornés comme le contrat', async () => {
    const h = harness({ load: async () => ({ overdue: 10 ** 9, soon: -4 }) });
    mod.startBoardReminder(h.io);
    await flush();
    expect(h.sent).toEqual([{ overdue: 100_000, soon: 0 }]);
  });

  it('système sans notification : sa phrase propre, une seule fois ; réglage coupé ou déjà fait : rien à l’écran', async () => {
    const un = harness({ notify: async () => ({ shown: false, reason: 'unsupported' }) });
    mod.startBoardReminder(un.io);
    await flush();
    un.setDay('2026-10-31');
    await un.tick();
    expect(un.said).toEqual([mod.BOARD_UNSUPPORTED_MESSAGE]);
    expect(mod.BOARD_UNSUPPORTED_MESSAGE).toContain('notification des cartes du tableau');
    for (const reason of ['disabled', 'already']) {
      vi.resetModules();
      mod = await import('../../src/renderer/shell/board-reminder');
      const h = harness({ notify: async () => ({ shown: false, reason }) });
      mod.startBoardReminder(h.io);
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
    mod.startBoardReminder(retry.io);
    await flush();
    expect(retry.sent).toHaveLength(1);
    vi.resetModules();
    mod = await import('../../src/renderer/shell/board-reminder');
    const always = harness({ load: () => Promise.reject(new SupersededLoadError()) });
    mod.startBoardReminder(always.io);
    await flush();
    expect(always.sent).toEqual([]);
    vi.resetModules();
    mod = await import('../../src/renderer/shell/board-reminder');
    const broken = harness({ load: () => Promise.reject(new Error('x')) });
    mod.startBoardReminder(broken.io);
    await flush();
    expect(broken.sent).toEqual([]);
  });

  it('hors application desktop (appel refusé) : aucun effet', async () => {
    const h = harness({ notify: () => Promise.reject(new Error('UNSUPPORTED')) });
    mod.startBoardReminder(h.io);
    await flush();
    expect(h.said).toEqual([]);
  });

  it('démontage : le minuteur est arrêté, plus aucun appel ; un espace quitté avant la fin abandonne ; l’espace suivant a son déclencheur', async () => {
    const h = harness();
    const stop = mod.startBoardReminder(h.io);
    await flush();
    stop();
    expect(h.timerStopped()).toBe(true);
    h.setDay('2026-10-31');
    await h.tick();
    expect(h.sent).toHaveLength(1);

    vi.resetModules();
    mod = await import('../../src/renderer/shell/board-reminder');
    let release: (c: { overdue: number; soon: number }) => void = () => undefined;
    const slow = harness({ load: () => new Promise((r) => void (release = r)) });
    const stopSlow = mod.startBoardReminder(slow.io);
    await flush();
    stopSlow();
    release(counts());
    await flush();
    expect(slow.sent).toEqual([]);
    const again = harness();
    mod.startBoardReminder(again.io);
    await flush();
    expect(again.sent).toHaveLength(1);
  });

  it('le montage réel ne touche jamais shell.notifyDesktop : il lit le délai, le chargement partagé, puis shell.notifyBoardCards', async () => {
    const stop = mod.startBoardCardsReminder(() => undefined);
    await flush();
    await flush();
    stop();
    expect(calls).not.toContain('shell.notifyDesktop');
    expect(calls).toContain('shell.getBoardReminderSettings');
    // Aucune carte : rien à signaler, aucun appel de la notification.
    expect(calls).not.toContain('shell.notifyBoardCards');
  });
});
