/**
 * FDP-04 (audit du 2026-12-21, D-465) — décision de verrouiller l'espace, processus principal : quand, dans quel ordre, et ce qui
 * l'empêche ; demande de mise à l'abri faite à l'écran ; réglage du poste ; invitation de 9 h.
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { LockOutcome, LockReadiness, LockReason } from '../../src/backend/app/workspace-lock';
import { AppSettingsStore } from '../../src/backend/app/settings';
import { lockedReminderDue, lockedReminderSettled } from '../../src/main/background';
import { LOCK_TICK_MS, parseShelterAnswer, SHELTER_TRIES, ShelterRequest, WorkspaceLock, type ShelterAnswer, type WorkspaceLockDeps } from '../../src/main/workspace-lock';

const MINUTE = 60_000;

function harness(over: Partial<WorkspaceLockDeps> = {}) {
  const state = {
    now: 1_000_000_000,
    open: true,
    opening: false,
    after: 15 as number | null,
    systemIdle: 0,
    projecting: false,
    readiness: 'ready' as LockReadiness,
    shelter: 'ok' as ShelterAnswer,
    outcome: 'locked' as LockOutcome,
    steps: [] as string[],
  };
  const lock = new WorkspaceLock({
    open: () => state.open,
    opening: () => state.opening,
    afterMinutes: () => state.after,
    systemIdleSeconds: () => state.systemIdle,
    projecting: () => state.projecting,
    readiness: async () => state.readiness,
    shelter: async () => (state.steps.push('abri'), state.shelter),
    lock: async (reason: LockReason) => {
      state.steps.push(`ferme:${reason}`);
      if (state.outcome === 'locked') state.open = false;
      return state.outcome;
    },
    refused: (why) => void state.steps.push(`reste:${why}`),
    now: () => state.now,
    ...over,
  });
  /** `minutes` sans aucun geste, ni sur le poste ni dans la fenêtre. */
  const idle = (minutes: number) => {
    state.now += minutes * MINUTE;
    state.systemIdle += minutes * 60;
  };
  return { state, lock, idle };
}

describe('verrouillage de l’espace : quand et dans quel ordre', () => {
  it('session verrouillée ou mise en veille : saisie mise à l’abri d’abord, fermeture ensuite', async () => {
    const a = harness();
    await a.lock.sessionLocked();
    expect(a.state.steps).toEqual(['abri', 'ferme:session']);
    const b = harness();
    await b.lock.suspending();
    expect(b.state.steps).toEqual(['abri', 'ferme:suspend']);
  });

  it('inactivité : à la durée réglée, pas avant ; « jamais » ne verrouille pas', async () => {
    const { state, lock, idle } = harness();
    idle(14);
    await lock.tick();
    expect(state.steps).toEqual([]);
    idle(1);
    await lock.tick();
    expect(state.steps).toEqual(['abri', 'ferme:idle']);

    const never = harness();
    never.state.after = null;
    never.idle(600);
    await never.lock.tick();
    expect(never.state.steps).toEqual([]);
  });

  it('un geste reçu par la fenêtre compte, même si le poste se dit inactif', async () => {
    const { state, lock, idle } = harness();
    idle(14);
    lock.noteActivity();
    idle(5);
    await lock.tick();
    expect(state.steps).toEqual([]);
    idle(10);
    await lock.tick();
    expect(state.steps).toEqual(['abri', 'ferme:idle']);
  });

  it('un geste ailleurs sur le poste compte aussi', async () => {
    const { state, lock } = harness();
    state.now += 60 * MINUTE;
    state.systemIdle = 30;
    await lock.tick();
    expect(state.steps).toEqual([]);
  });
});

describe('bouton « Verrouiller » (D-888)', () => {
  const manual = (over: Partial<WorkspaceLockDeps> = {}) => {
    const h = harness({ pause: async (ms) => void (h.state.now += ms), ...over });
    return h;
  };

  it('saisie à l’abri, puis fermeture', async () => {
    const { state, lock } = manual();
    await lock.lockNow();
    expect(state.steps).toEqual(['abri', 'ferme:manual']);
  });

  it('appel qui finit tout juste : un essai de plus suffit', async () => {
    let left = 2;
    const { state, lock } = manual({ readiness: async () => (left-- > 0 ? 'busy' : 'ready') });
    await lock.lockNow();
    expect(state.steps).toEqual(['abri', 'ferme:manual']);
  });

  it.each([['enregistrement ou sauvegarde', { readiness: 'busy' }], ['projection', { projecting: true }]] as const)('%s : dit tout de suite, jamais refait plus tard', async (_, over) => {
    const { state, lock } = manual();
    Object.assign(state, over);
    await lock.lockNow();
    expect(state.steps).toEqual(['reste:later']);
    Object.assign(state, { readiness: 'ready', projecting: false });
    await lock.tick();
    expect(state.steps).toEqual(['reste:later']);
  });

  it('saisie impossible à garder : un seul message ; aucun mot de passe demandé ici : rien', async () => {
    const a = manual();
    a.state.shelter = 'failed';
    await a.lock.lockNow();
    expect(a.state.steps).toEqual(['abri', 'reste:failed']);
    const b = manual();
    b.state.readiness = 'none';
    await b.lock.lockNow();
    expect(b.state.steps).toEqual([]);
  });

  it('surveillance qui prend la main pendant l’attente et ferme lentement : jamais dit « impossible », la saisie gardée ne se perd pas', async () => {
    let tick: Promise<void> | null = null;
    const h = manual({
      readiness: async () => (tick ? 'ready' : 'busy'),
      pause: async () => {
        tick ??= h.lock.tick();
        h.state.now += 10_000;
      },
      lock: async (reason) => {
        for (let i = 0; i < 20; i++) await Promise.resolve();
        h.state.steps.push(`ferme:${reason}`);
        h.state.open = false;
        return 'locked';
      },
    });
    await h.lock.lockNow();
    await tick;
    expect(h.state.steps).toEqual(['abri', 'ferme:manual']);
  });

  it('espace quitté pendant l’attente : le suivant ne se verrouille pas', async () => {
    const h = manual({ pause: async () => void (h.state.open = false) });
    h.state.readiness = 'busy';
    await h.lock.lockNow();
    Object.assign(h.state, { open: true, readiness: 'ready' });
    await h.lock.tick();
    expect(h.state.steps).toEqual([]);
  });

  it('Windows se verrouille pendant l’attente : sa demande l’emporte et reste à faire', async () => {
    const h = manual({ pause: async () => void (await h.lock.sessionLocked()) });
    h.state.readiness = 'busy';
    await h.lock.lockNow();
    expect(h.state.steps).toEqual([]);
    h.state.readiness = 'ready';
    await h.lock.tick();
    expect(h.state.steps).toEqual(['abri', 'ferme:session']);
  });
});

describe('verrouillage de l’espace : ce qui l’empêche', () => {
  it('saisie impossible à garder : l’espace reste ouvert, dit une seule fois ; nouvel essai après une activité', async () => {
    const { state, lock, idle } = harness();
    state.shelter = 'failed';
    idle(15);
    await lock.tick();
    idle(1);
    await lock.tick();
    expect(state.steps).toEqual(['abri', 'reste:failed']);
    // La personne revient, enregistre, repart.
    state.systemIdle = 0;
    lock.noteActivity();
    await lock.tick();
    state.shelter = 'ok';
    idle(15);
    await lock.tick();
    expect(state.steps).toEqual(['abri', 'reste:failed', 'abri', 'ferme:idle']);
  });

  it('enregistrement, sauvegarde ou projection : retardé, puis fait quand c’est fini', async () => {
    const { state, lock } = harness();
    state.readiness = 'busy';
    await lock.sessionLocked();
    state.readiness = 'ready';
    state.projecting = true;
    await lock.tick();
    expect(state.steps).toEqual([]);
    state.projecting = false;
    await lock.tick();
    expect(state.steps).toEqual(['abri', 'ferme:session']);
  });

  it('retardé puis session rouverte par la personne : plus de verrouillage', async () => {
    const { state, lock } = harness();
    state.readiness = 'busy';
    await lock.sessionLocked();
    lock.sessionUnlocked();
    state.readiness = 'ready';
    await lock.tick();
    expect(state.steps).toEqual([]);
  });

  it('personne de retour pendant la mise à l’abri : l’espace reste ouvert et l’écran reprend la main', async () => {
    const h = harness({
      shelter: async () => {
        h.state.steps.push('abri');
        h.lock.sessionUnlocked();
        return 'ok';
      },
    });
    await h.lock.sessionLocked();
    expect(h.state.steps).toEqual(['abri', 'reste:busy']);
  });

  it('espace ouvert sans mot de passe sur ce poste : rien n’est demandé à l’écran', async () => {
    const { state, lock, idle } = harness();
    state.readiness = 'none';
    await lock.sessionLocked();
    idle(20);
    await lock.tick();
    expect(state.steps).toEqual([]);
  });

  it('partie locale occupée au dernier moment ou injoignable : l’écran reprend la main, nouvel essai ensuite', async () => {
    const busy = harness();
    busy.state.outcome = 'busy';
    await busy.lock.sessionLocked();
    expect(busy.state.steps).toEqual(['abri', 'ferme:session', 'reste:busy']);
    busy.state.outcome = 'locked';
    await busy.lock.tick();
    expect(busy.state.steps.slice(3)).toEqual(['abri', 'ferme:session']);

    const down = harness({ lock: () => Promise.reject(new Error('partie locale arrêtée')) });
    await down.lock.sessionLocked();
    expect(down.state.steps).toEqual(['abri', 'reste:busy']);
  });

  it('aucun espace ouvert : un verrouillage demandé ne se reporte pas sur l’espace ouvert plus tard', async () => {
    const { state, lock } = harness();
    state.open = false;
    await lock.sessionLocked();
    await lock.tick();
    state.open = true;
    await lock.tick();
    expect(state.steps).toEqual([]);
  });
});

describe('verrouillage de l’espace : demandes qui se croisent', () => {
  it('Windows verrouillé pendant une mise à l’abri lancée par la veille et qui échoue : la seconde demande est traitée', async () => {
    let first = true;
    const h = harness({
      shelter: async () => {
        h.state.steps.push('abri');
        if (!first) return 'ok';
        first = false;
        void h.lock.sessionLocked();
        return 'failed';
      },
    });
    await h.lock.suspending();
    await h.lock.resumed();
    expect(h.state.steps).toEqual(['abri', 'reste:failed', 'abri', 'ferme:session']);
  });

  it('Windows verrouillé pendant l’ouverture de l’espace : verrouillé juste après', async () => {
    const { state, lock } = harness();
    Object.assign(state, { open: false, opening: true });
    await lock.sessionLocked();
    await lock.tick();
    Object.assign(state, { open: true, opening: false });
    await lock.tick();
    expect(state.steps).toEqual(['abri', 'ferme:session']);
  });

  it('veille retardée par un enregistrement : oubliée si la personne s’est remise au travail au réveil, faite sinon', async () => {
    for (const back of [true, false]) {
      const { state, lock } = harness();
      state.after = null;
      state.readiness = 'busy';
      await lock.suspending();
      await lock.resumed();
      state.now += 10 * MINUTE;
      state.systemIdle = 10 * 60 - 1;
      if (back) lock.noteActivity();
      await lock.tick();
      state.readiness = 'ready';
      state.now += LOCK_TICK_MS;
      state.systemIdle += LOCK_TICK_MS / 1000;
      await lock.tick();
      expect(state.steps).toEqual(back ? [] : ['abri', 'ferme:suspend']);
    }
  });

  it('écran sans réponse : quelques essais, puis l’espace reste ouvert et le dit', async () => {
    const { state, lock } = harness();
    state.shelter = 'busy';
    await lock.sessionLocked();
    for (let i = 0; i < SHELTER_TRIES + 3; i++) await lock.tick();
    expect(state.steps.filter((s) => s === 'reste:busy')).toHaveLength(SHELTER_TRIES - 1);
    expect(state.steps.at(-1)).toBe('reste:failed');
  });
});

describe('demande de mise à l’abri faite à l’écran', () => {
  function request() {
    const sent: number[] = [];
    let fire: (() => void) | null = null;
    const r = new ShelterRequest((id) => void sent.push(id), { setTimeout: (fn) => ((fire = fn), 1), clearTimeout: () => void (fire = null) });
    return { r, sent, expire: () => fire?.() };
  }

  it('réponse de la demande en cours seulement ; sans réponse : à refaire', async () => {
    const { r, sent, expire } = request();
    const first = r.ask();
    r.answered(sent[0]! + 7, 'ok');
    r.answered(sent[0], 'ok');
    expect(await first).toBe('ok');
    const second = r.ask();
    r.answered(sent[0], 'ok');
    expire();
    expect(await second).toBe('busy');
  });

  it('écran injoignable : jamais « à l’abri »', async () => {
    const r = new ShelterRequest(() => {
      throw new Error('fenêtre détruite');
    });
    expect(await r.ask()).toBe('failed');
  });

  it('forme de la réponse contrôlée', () => {
    expect(parseShelterAnswer(3, 'busy')).toEqual({ id: 3, answer: 'busy' });
    for (const [id, answer] of [['3', 'ok'], [1.5, 'ok'], [3, 'oui'], [3, null], [3, { answer: 'ok' }]] as const) expect(parseShelterAnswer(id, answer)).toBeNull();
  });
});

describe('réglage du poste « Verrouiller après … minutes »', () => {
  const read = (value?: unknown): number | null => {
    const dir = mkdtempSync(join(tmpdir(), 'pos-fdp04-'));
    if (value === undefined) return new AppSettingsStore(dir).get().lockAfterMinutes;
    new AppSettingsStore(dir).update((s) => void (s.reminderHour = 8));
    const file = join(dir, 'settings.json');
    const saved = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
    if (value === 'absent') delete saved.lockAfterMinutes;
    else saved.lockAfterMinutes = value;
    writeFileSync(file, JSON.stringify(saved));
    const s = new AppSettingsStore(dir).get();
    // Le reste des réglages est gardé.
    expect(s.reminderHour).toBe(8);
    return s.lockAfterMinutes;
  };
  it('15 minutes par défaut, réglages d’une version précédente et valeur illisible compris ; « jamais » gardé', () => {
    expect([read(), read('absent'), read('dix'), read(0), read(9999)]).toEqual([15, 15, 15, 15, 15]);
    expect([read(5), read(null)]).toEqual([5, null]);
  });
});

describe('invitation de 9 h (D-316) et verrouillage', () => {
  it('espace ouvert à l’heure du rappel ou après : l’invitation du jour ne part plus ; avant l’heure, elle partira', () => {
    expect(lockedReminderSettled({ workspaceOpen: true, nowHour: 9, hour: 9 })).toBe(true);
    expect(lockedReminderSettled({ workspaceOpen: true, nowHour: 8, hour: 9 })).toBe(false);
    expect(lockedReminderSettled({ workspaceOpen: false, nowHour: 10, hour: 9 })).toBe(false);
    const locked = { background: true, enabled: true, daily: true, hour: 9, lastWorkspace: true, workspaceOpen: false, opening: false, nowHour: 9, today: '2026-12-22', lastDay: null };
    expect(lockedReminderDue({ ...locked, lastDay: '2026-12-22' })).toBe(false);
    expect(lockedReminderDue(locked)).toBe(true);
  });
});
