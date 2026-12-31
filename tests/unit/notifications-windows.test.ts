/**
 * Notifications sous Windows : l'application s'annonce avec l'identité des raccourcis posés par l'installateur, et un refus d'affichage,
 * que Windows dit après coup, est noté au journal technique au lieu de passer pour une réussite.
 */
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { configureTechLog } from '../../src/backend/app/tech-log';
import type { ReminderSettings } from '../../src/core/contracts/api/shell';
import { LOCKED_REMINDER_TEXT } from '../../src/main/background';
import { BoardDesktopReminders } from '../../src/main/board-reminders';
import { DesktopReminders, electronNotificationPort, INVITE_TRIES, WINDOWS_APP_ID } from '../../src/main/desktop-reminders';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pos-notifications-'));
  configureTechLog(dir);
});
afterEach(() => {
  configureTechLog(null);
  rmSync(dir, { recursive: true, force: true });
});
const logged = () => readFileSync(join(dir, 'tech-log.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>);

/** `Notification` d'Electron imitée : `refuse` envoie l'événement « failed », pendant `show()` ou plus tard. */
class FakeNotification extends EventEmitter {
  static shown: FakeNotification[] = [];
  static during: string | null = null;
  static isSupported = () => true;
  constructor(readonly options: { title: string; body: string }) {
    super();
  }
  show(): void {
    FakeNotification.shown.push(this);
    if (FakeNotification.during !== null) this.refuse(FakeNotification.during);
  }
  refuse(error: string): void {
    this.emit('failed', {}, error);
  }
}
beforeEach(() => void Object.assign(FakeNotification, { shown: [], during: null }));

function reminders(frequency: ReminderSettings['frequency'] = 'daily') {
  const settings: ReminderSettings = { enabled: true, frequency, hour: 9, background: true, taskHours: false };
  const days = new Map<string, string>([['ws-1', '2026-12-23']]);
  const r = new DesktopReminders({
    port: electronNotificationPort(FakeNotification as never),
    read: () => settings,
    write: () => settings,
    today: () => '2026-12-24',
    workspaceId: () => 'ws-1',
    lastDay: (id) => days.get(id) ?? null,
    setLastDay: (id, day) => void (day === null ? days.delete(id) : days.set(id, day)),
    focusWindow: () => undefined,
    title: 'Project OS',
  });
  return { r, days };
}
const COUNTS = { overdue: 1, soon: 0, milestones: 0, meetings: 0, decisions: 0 };

describe('identité donnée à Windows', () => {
  it('même valeur que l’identifiant de l’installateur, donnée juste après le nom, avant toute fenêtre et toute notification', () => {
    expect(/^appId:\s*(\S+)\s*$/m.exec(readFileSync('electron-builder.yml', 'utf8'))?.[1]).toBe(WINDOWS_APP_ID);
    const main = readFileSync('src/main/main.ts', 'utf8');
    const given = main.indexOf("if (process.platform === 'win32') app.setAppUserModelId(WINDOWS_APP_ID);");
    expect(given).toBeGreaterThan(main.indexOf('app.setName(APP_NAME);'));
    for (const later of ['requestSingleInstanceLock()', 'new BrowserWindow(', 'electronNotificationPort(Notification)']) expect(main.indexOf(later), later).toBeGreaterThan(given);
  });
});

describe('affichage refusé par Windows', () => {
  it('après coup : noté au journal avec son code, sans le texte ; le jour n’est plus compté comme montré', () => {
    const { r, days } = reminders();
    expect(r.notify(COUNTS)).toEqual({ shown: true });
    expect(days.get('ws-1')).toBe('2026-12-24');
    FakeNotification.shown[0]!.refuse('Notification failed. HRESULT:-2143420155');
    expect(days.get('ws-1')).toBe('2026-12-23');
    expect(logged()).toEqual([{ at: expect.any(String), code: 'NOTIFICATION_REFUSED', systemCode: 'HRESULT_803E0105' }]);
    expect(r.notify(COUNTS)).toEqual({ shown: true });
  });

  it('tout de suite, pendant la demande : la réponse dit que rien n’est montré', () => {
    FakeNotification.during = 'The notification platform is unavailable. 0x803E0105';
    const { r, days } = reminders('launch');
    expect(r.notify(COUNTS)).toEqual({ shown: false, reason: 'unsupported' });
    expect(r.notifyPersonal(1)).toEqual({ shown: false, reason: 'unsupported' });
    expect(r.notifyForYou(2)).toEqual({ shown: false, reason: 'unsupported' });
    expect(days.get('ws-1')).toBe('2026-12-23');
    expect(logged().map((l) => l.systemCode)).toEqual(Array(3).fill('HRESULT_803E0105'));
    FakeNotification.during = null;
    expect(r.notify(COUNTS)).toEqual({ shown: true });
  });

  it('invitation, seul signal quand l’Espace de travail est verrouillé : refaite, puis abandonnée ; montrée, elle reste unique', () => {
    const { r } = reminders();
    const locked = { workspaceOpen: false, opening: false, now: new Date('2026-12-24T14:00:00.000Z') };
    r.expectPersonal('2026-12-24T13:59:00.000Z');
    for (let i = 0; i < INVITE_TRIES; i++) {
      expect(r.invitePersonal(locked), `essai ${i + 1}`).toBe(true);
      FakeNotification.shown[i]!.refuse('sans code');
    }
    expect(r.invitePersonal(locked)).toBe(false);
    expect(logged()[0]).toEqual({ at: expect.any(String), code: 'NOTIFICATION_REFUSED' });
    r.expectPersonal('2026-12-24T13:59:30.000Z');
    expect(r.invitePersonal(locked)).toBe(true);
    expect(r.invitePersonal(locked)).toBe(false);
    // Refusée pendant la demande : même suite.
    FakeNotification.during = 'sans code';
    r.expectPersonal('2026-12-24T13:59:40.000Z');
    expect(r.invitePersonal(locked)).toBe(false);
    FakeNotification.during = null;
    expect(r.invitePersonal(locked)).toBe(true);
    expect(r.invitePersonal(locked)).toBe(false);
  });

  /** Neuf heures, Espace de travail verrouillé, arrière-plan actif. */
  const nineOClock = { background: true, enabled: true, daily: true, hour: 9, lastWorkspace: true, workspaceOpen: false, opening: false, nowHour: 9, today: '2026-12-24' };

  it('invitation de 9 h : refusée, elle n’est plus comptée comme montrée ; refaite, puis abandonnée jusqu’au lendemain', () => {
    const { r } = reminders();
    for (let i = 0; i < INVITE_TRIES; i++) {
      // Refus pendant la demande au premier essai, après coup ensuite.
      FakeNotification.during = i === 0 ? 'sans code' : null;
      expect(r.inviteLocked(nineOClock), `essai ${i + 1}`).toBe(i > 0);
      if (i > 0) FakeNotification.shown[i]!.refuse('sans code');
    }
    expect(r.inviteLocked(nineOClock)).toBe(false);
    expect(FakeNotification.shown.map((n) => n.options.body)).toEqual(Array(INVITE_TRIES).fill(LOCKED_REMINDER_TEXT));
    expect(logged()).toHaveLength(INVITE_TRIES);
    // Lendemain : les essais repartent de zéro. Montrée, l'invitation reste unique.
    const tomorrow = { ...nineOClock, today: '2026-12-25' };
    expect(r.inviteLocked(tomorrow)).toBe(true);
    FakeNotification.shown.at(-1)!.refuse('sans code');
    expect(r.inviteLocked(tomorrow)).toBe(true);
    expect(r.inviteLocked(tomorrow)).toBe(false);
  });

  it('invitation de 9 h : aucune quand la personne est déjà venue ce jour-là ; le programme principal passe par elle', () => {
    const seen = reminders().r;
    expect(seen.inviteLocked({ ...nineOClock, workspaceOpen: true })).toBe(false);
    expect(seen.inviteLocked(nineOClock)).toBe(false);
    const left = reminders().r;
    left.settleLocked(nineOClock.today);
    expect(left.inviteLocked(nineOClock)).toBe(false);
    expect(left.inviteLocked({ ...nineOClock, today: '2026-12-25' })).toBe(true);
    const main = readFileSync('src/main/main.ts', 'utf8');
    expect(main).toContain('desktopReminders.inviteLocked({');
    expect(main).toContain('desktopReminders.settleLocked(toIsoDate(new Date()));');
  });

  /** Refus répétés, tout de suite puis après coup : refaits par la minuterie du programme principal, sans que l'écran redemande. */
  const refaitPuisAbandonne = (service: { notify: () => { shown: boolean }; retryRefused: () => boolean }) => {
    FakeNotification.during = 'sans code';
    expect(service.notify().shown).toBe(false);
    FakeNotification.during = null;
    for (let i = 1; i < INVITE_TRIES; i++) {
      expect(service.retryRefused(), `essai ${i + 1}`).toBe(true);
      expect(service.retryRefused(), 'une seule fois par refus').toBe(false);
      FakeNotification.shown.at(-1)!.refuse('sans code');
    }
    expect(service.retryRefused()).toBe(false);
    expect(FakeNotification.shown).toHaveLength(INVITE_TRIES);
  };

  it('rappel du jour et cartes du tableau : refaits dans la journée, trois essais au plus ; montrés, ils restent uniques', () => {
    for (const frequency of ['daily', 'launch'] as const) {
      FakeNotification.shown = [];
      const { r } = reminders(frequency);
      refaitPuisAbandonne({ notify: () => r.notify(COUNTS), retryRefused: () => r.retryRefused() });
      const seen = reminders(frequency);
      seen.r.notify(COUNTS);
      expect(seen.r.retryRefused()).toBe(false);
    }
    FakeNotification.shown = [];
    const { cards } = boardCards();
    refaitPuisAbandonne({ notify: () => cards.notify({ overdue: 1, soon: 0 }), retryRefused: () => cards.retryRefused() });
    const main = readFileSync('src/main/main.ts', 'utf8');
    for (const call of ['desktopReminders.retryRefused();', 'boardReminders.retryRefused();']) expect(main).toContain(call);
  });

  it('refus d’hier, d’un autre Espace de travail ou réglage coupé depuis : rien n’est refait', () => {
    for (const change of [{ day: '2026-12-25' }, { workspace: 'ws-2' }, { workspace: null }, { enabled: false }]) {
      const { cards, state } = boardCards();
      cards.notify({ overdue: 1, soon: 0 });
      FakeNotification.shown.at(-1)!.refuse('sans code');
      Object.assign(state, change);
      expect(cards.retryRefused(), JSON.stringify(change)).toBe(false);
    }
  });

  function boardCards() {
    const state = { day: '2026-12-24', workspace: 'ws-1' as string | null, enabled: true };
    const days = new Map<string, string>([['ws-1', '2026-12-23']]);
    const cards = new BoardDesktopReminders({
      port: electronNotificationPort(FakeNotification as never),
      read: () => ({ enabled: state.enabled, leadDays: 3 }),
      write: () => ({ enabled: true, leadDays: 3 }),
      today: () => state.day,
      workspaceId: () => state.workspace,
      lastDay: (id) => days.get(id) ?? null,
      setLastDay: (id, day) => void (day === null ? days.delete(id) : days.set(id, day)),
      focusWindow: () => undefined,
      title: 'Project OS · Cartes du tableau',
    });
    return { cards, days, state };
  }

  it('cartes du tableau : le jour refusé est repris, un autre tour les montre', () => {
    const { cards, days } = boardCards();
    FakeNotification.during = 'sans code';
    expect(cards.notify({ overdue: 1, soon: 0 })).toEqual({ shown: false, reason: 'unsupported' });
    expect(days.get('ws-1')).toBe('2026-12-23');
    FakeNotification.during = null;
    expect(cards.notify({ overdue: 1, soon: 0 })).toEqual({ shown: true });
    expect(days.get('ws-1')).toBe('2026-12-24');
    FakeNotification.shown.at(-1)!.refuse('sans code');
    expect(days.get('ws-1')).toBe('2026-12-23');
    expect(cards.notify({ overdue: 1, soon: 0 })).toEqual({ shown: true });
    expect(cards.notify({ overdue: 1, soon: 0 })).toEqual({ shown: false, reason: 'already' });
  });
});
