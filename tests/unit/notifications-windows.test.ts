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
  const settings: ReminderSettings = { enabled: true, frequency, hour: 9, background: true };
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
  });
});
