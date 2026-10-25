/**
 * P3a — rappel de bureau au lancement (RC-14/RC-15) : texte (nombres seulement), garde par lancement, réglage du poste
 * (ancien `settings.json` relu sans perte), contrat borné, droits, déclencheur du shell.
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppSettingsStore } from '../../src/backend/app/settings';
import { buildRules } from '../../src/core/access';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { REMINDER_COUNT_MAX, shellParams } from '../../src/core/contracts/api/shell';
import { DesktopReminders, reminderText, type NotificationPort } from '../../src/main/desktop-reminders';
import { createShellHandlers } from '../../src/main/shell-handlers';
import { SecretClipboard } from '../../src/main/secret-clipboard';
import { reminderCounts, runLaunchReminder, UNSUPPORTED_MESSAGE, type LaunchReminderDeps, type ReminderWork } from '../../src/renderer/shell/launch-reminder';

function fakePort(supported = true) {
  const shown: { title: string; body: string }[] = [];
  const clicks: (() => void)[] = [];
  const port: NotificationPort = {
    isSupported: () => supported,
    create: (o) => ({ show: () => void shown.push(o), onClick: (h) => void clicks.push(h) }),
  };
  return { port, shown, clicks };
}

describe('texte du rappel : nombres seulement', () => {
  it('compose la phrase avec les accords', () => {
    expect(reminderText(3, 2)).toBe('3 éléments en retard, 2 décisions attendues');
    expect(reminderText(1, 1)).toBe('1 élément en retard, 1 décision attendue');
    expect(reminderText(4, 0)).toBe('4 éléments en retard');
    expect(reminderText(0, 2)).toBe('2 décisions attendues');
    expect(reminderText(0, 0)).toBeNull();
  });
});

describe('DesktopReminders : une fois par lancement', () => {
  it('émet une seule notification, clic = fenêtre au premier plan', () => {
    const f = fakePort();
    let focused = 0;
    const r = new DesktopReminders({ port: f.port, enabled: () => true, focusWindow: () => void focused++, title: 'Project OS' });
    expect(r.notify(2, 1)).toEqual({ shown: true });
    expect(r.notify(5, 5)).toEqual({ shown: false, reason: 'already' });
    expect(f.shown).toEqual([{ title: 'Project OS', body: '2 éléments en retard, 1 décision attendue' }]);
    f.clicks[0]!();
    expect(focused).toBe(1);
  });
  it('réglage coupé, rien à signaler, système sans notification : aucune émission, motif dit', () => {
    const off = fakePort();
    expect(new DesktopReminders({ port: off.port, enabled: () => false, focusWindow: () => undefined, title: 'T' }).notify(1, 1)).toEqual({ shown: false, reason: 'disabled' });
    const none = fakePort();
    expect(new DesktopReminders({ port: none.port, enabled: () => true, focusWindow: () => undefined, title: 'T' }).notify(0, 0)).toEqual({ shown: false, reason: 'nothing' });
    const unsupported = fakePort(false);
    expect(new DesktopReminders({ port: unsupported.port, enabled: () => true, focusWindow: () => undefined, title: 'T' }).notify(1, 0)).toEqual({ shown: false, reason: 'unsupported' });
    expect([off, none, unsupported].flatMap((f) => f.shown)).toEqual([]);
  });
  it('le réglage coupé n’épuise pas la garde ; le réglage est relu à chaque demande', () => {
    const f = fakePort();
    let on = false;
    const r = new DesktopReminders({ port: f.port, enabled: () => on, focusWindow: () => undefined, title: 'T' });
    expect(r.notify(1, 0).shown).toBe(false);
    on = true;
    expect(r.notify(1, 0).shown).toBe(true);
  });
});

describe('contrat shell.notifyDesktop : entiers bornés, aucun texte', () => {
  const schema = shellParams['shell.notifyDesktop'];
  it('accepte deux entiers dans la borne', () => {
    expect(schema.safeParse({ overdue: 0, decisions: REMINDER_COUNT_MAX }).success).toBe(true);
  });
  it('refuse texte, champ en plus, négatif, décimal, dépassement, champ manquant', () => {
    for (const bad of [
      { overdue: '3', decisions: 1 },
      { overdue: 1, decisions: 1, text: 'Titre confidentiel' },
      { overdue: -1, decisions: 0 },
      { overdue: 1.5, decisions: 0 },
      { overdue: REMINDER_COUNT_MAX + 1, decisions: 0 },
      { overdue: 1 },
      undefined,
    ]) {
      expect(schema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });
  it('catalogue des droits : toujours permis, concerne le poste', () => {
    const r = buildRules(API_MODULE_PARAMS).get('shell.notifyDesktop')!;
    expect(r).toBeDefined();
    expect([r.status, r.target.kind]).toEqual(['always', 'workspace']);
    expect(r.always).toMatch(/poste/);
  });
  it('le gestionnaire du processus principal appelle le service ; sans service : UNSUPPORTED', async () => {
    const f = fakePort();
    const reminders = new DesktopReminders({ port: f.port, enabled: () => true, focusWindow: () => undefined, title: 'T' });
    const clip = new SecretClipboard({ readText: () => '', writeText: () => undefined, clear: () => undefined }, { setTimeout: () => 0, clearTimeout: () => undefined });
    const h = createShellHandlers(() => null, () => null, clip, reminders);
    await expect(Promise.resolve(h['shell.notifyDesktop']!({ overdue: 1, decisions: 0 } as never))).resolves.toEqual({ shown: true });
    const bare = createShellHandlers(() => null, () => null, clip);
    await expect(Promise.resolve().then(() => bare['shell.notifyDesktop']!({ overdue: 1, decisions: 0 } as never))).rejects.toMatchObject({ code: 'UNSUPPORTED' });
  });
});

describe('réglage « Rappels de bureau » (settings.json du poste)', () => {
  it('un ancien fichier sans le réglage est relu sans perte, rappels activés', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pos-reglages-'));
    const old = { version: 1, profile: { id: 'p1', name: 'Alex' }, recent: [{ directory: '/x', name: 'X', lastOpenedAt: '2026-10-01T00:00:00.000Z' }], lastWorkspace: '/x' };
    writeFileSync(join(dir, 'settings.json'), JSON.stringify(old));
    const got = new AppSettingsStore(dir).get();
    expect(got.profile).toEqual(old.profile);
    expect(got.recent).toEqual(old.recent);
    expect(got.lastWorkspace).toBe('/x');
    expect(got.desktopReminders).toBe(true);
  });
  it('désactivé, il est écrit puis relu ; sans fichier, activé', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pos-reglages-'));
    expect(new AppSettingsStore(dir).get().desktopReminders).toBe(true);
    new AppSettingsStore(dir).update((s) => void (s.desktopReminders = false));
    expect(JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8')).desktopReminders).toBe(false);
    expect(new AppSettingsStore(dir).get().desktopReminders).toBe(false);
  });
});

const project = (overdue: number, decisions: number) => ({ overdue: Array(overdue).fill({}), decisions: Array(decisions).fill({}) });
const work = (...projects: ReminderWork['projects']): ReminderWork => ({ projects });
/** Même nom que l'erreur de `components/permissions` (le déclencheur la reconnaît par son nom). */
class SupersededLoadError extends Error {
  constructor() {
    super('dépassé');
    this.name = 'SupersededLoadError';
  }
}

describe('déclencheur du shell', () => {
  it('somme les retards et décisions des projets lus, bornés', () => {
    expect(reminderCounts(work(project(2, 1), project(1, 0)))).toEqual({ overdue: 3, decisions: 1 });
    expect(reminderCounts(work(project(REMINDER_COUNT_MAX, 0), project(5, 0))).overdue).toBe(REMINDER_COUNT_MAX);
    expect(reminderCounts(work())).toEqual({ overdue: 0, decisions: 0 });
  });

  const deps = (over: Partial<LaunchReminderDeps>) => {
    const calls: { overdue: number; decisions: number }[] = [];
    const said: string[] = [];
    const d: LaunchReminderDeps = {
      load: async () => work(project(1, 2)),
      notify: async (c) => {
        calls.push(c);
        return { shown: true };
      },
      say: (m) => void said.push(m),
      wait: async () => undefined,
      alive: () => true,
      ...over,
    };
    return { d, calls, said };
  };

  it('un retard ou une décision : un appel avec deux entiers', async () => {
    const { d, calls } = deps({});
    expect(await runLaunchReminder(d)).toBe('notified');
    expect(calls).toEqual([{ overdue: 1, decisions: 2 }]);
  });
  it('rien à signaler : aucun appel', async () => {
    const { d, calls } = deps({ load: async () => work(project(0, 0)) });
    expect(await runLaunchReminder(d)).toBe('nothing');
    expect(calls).toEqual([]);
  });
  it('notification non prise en charge : dit à l’écran', async () => {
    const { d, said } = deps({ notify: async () => ({ shown: false, reason: 'unsupported' }) });
    await runLaunchReminder(d);
    expect(said).toEqual([UNSUPPORTED_MESSAGE]);
  });
  it('réglage coupé ou déjà fait : rien à l’écran', async () => {
    for (const reason of ['disabled', 'already']) {
      const { d, said } = deps({ notify: async () => ({ shown: false, reason }) });
      await runLaunchReminder(d);
      expect(said, reason).toEqual([]);
    }
  });
  it('lecture dépassée par « Mon travail » : une reprise, puis abandon', async () => {
    let n = 0;
    const retry = deps({ load: async () => (++n === 1 ? Promise.reject(new SupersededLoadError()) : work(project(1, 0))) });
    expect(await runLaunchReminder(retry.d)).toBe('notified');
    expect(retry.calls).toHaveLength(1);
    const always = deps({ load: () => Promise.reject(new SupersededLoadError()) });
    expect(await runLaunchReminder(always.d)).toBe('abandoned');
    expect(always.calls).toEqual([]);
  });
  it('lecture impossible, hors application desktop ou espace quitté : aucun effet', async () => {
    expect(await runLaunchReminder(deps({ load: () => Promise.reject(new Error('x')) }).d)).toBe('abandoned');
    const off = deps({ notify: () => Promise.reject(new Error('UNSUPPORTED')) });
    expect(await runLaunchReminder(off.d)).toBe('notified');
    expect(off.said).toEqual([]);
    const left = deps({ alive: () => false });
    expect(await runLaunchReminder(left.d)).toBe('abandoned');
    expect(left.calls).toEqual([]);
  });
});
