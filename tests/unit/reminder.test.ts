/**
 * P3a — rappel de bureau au lancement (RC-14/RC-15) : texte (nombres seulement), garde par lancement, réglage du poste
 * (ancien `settings.json` relu sans perte), contrat borné, droits. Adapté par A4 aux cinq nombres du centre de rappels ;
 * le déclencheur de l'interface est éprouvé par `tests/unit-web/a4-rappels-declencheur.test.ts`, la fréquence et les
 * réglages par `tests/unit/a4-rappels-notification.test.ts`.
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppSettingsStore } from '../../src/backend/app/settings';
import { buildRules } from '../../src/core/access';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { REMINDER_COUNT_MAX, shellParams } from '../../src/core/contracts/api/shell';
import { DesktopReminders, reminderText, type NotificationPort, type ReminderCounts } from '../../src/main/desktop-reminders';
import { createShellHandlers } from '../../src/main/shell-handlers';
import { SecretClipboard } from '../../src/main/secret-clipboard';

const c = (over: Partial<ReminderCounts> = {}): ReminderCounts => ({ overdue: 0, soon: 0, milestones: 0, meetings: 0, decisions: 0, ...over });

/** Service du poste : réglages et jour en mémoire (fréquence « au lancement », espace unique). */
const make = (port: NotificationPort, enabled: () => boolean, focusWindow: () => void = () => undefined) =>
  new DesktopReminders({
    port,
    read: () => ({ enabled: enabled(), frequency: 'launch' }),
    write: () => ({ enabled: enabled(), frequency: 'launch' }),
    today: () => '2026-10-28',
    workspaceId: () => 'ws-1',
    lastDay: () => null,
    setLastDay: () => undefined,
    focusWindow,
    title: 'Project OS',
  });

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
    expect(reminderText(c({ overdue: 3, decisions: 2 }))).toBe('3 éléments en retard, 2 décisions attendues');
    expect(reminderText(c({ overdue: 1, decisions: 1 }))).toBe('1 élément en retard, 1 décision attendue');
    expect(reminderText(c({ overdue: 4 }))).toBe('4 éléments en retard');
    expect(reminderText(c({ decisions: 2 }))).toBe('2 décisions attendues');
    expect(reminderText(c())).toBeNull();
  });
});

describe('DesktopReminders : une fois par lancement', () => {
  it('émet une seule notification, clic = fenêtre au premier plan', () => {
    const f = fakePort();
    let focused = 0;
    const r = make(f.port, () => true, () => void focused++);
    expect(r.notify(c({ overdue: 2, decisions: 1 }))).toEqual({ shown: true });
    expect(r.notify(c({ overdue: 5, decisions: 5 }))).toEqual({ shown: false, reason: 'already' });
    expect(f.shown).toEqual([{ title: 'Project OS', body: '2 éléments en retard, 1 décision attendue' }]);
    f.clicks[0]!();
    expect(focused).toBe(1);
  });
  it('réglage coupé, rien à signaler, système sans notification : aucune émission, motif dit', () => {
    const off = fakePort();
    expect(make(off.port, () => false).notify(c({ overdue: 1, decisions: 1 }))).toEqual({ shown: false, reason: 'disabled' });
    const none = fakePort();
    expect(make(none.port, () => true).notify(c())).toEqual({ shown: false, reason: 'nothing' });
    const unsupported = fakePort(false);
    expect(make(unsupported.port, () => true).notify(c({ overdue: 1 }))).toEqual({ shown: false, reason: 'unsupported' });
    expect([off, none, unsupported].flatMap((f) => f.shown)).toEqual([]);
  });
  it('le réglage coupé n’épuise pas la garde ; le réglage est relu à chaque demande', () => {
    const f = fakePort();
    let on = false;
    const r = make(f.port, () => on);
    expect(r.notify(c({ overdue: 1 })).shown).toBe(false);
    on = true;
    expect(r.notify(c({ overdue: 1 })).shown).toBe(true);
  });
});

describe('contrat shell.notifyDesktop : entiers bornés, aucun texte', () => {
  const schema = shellParams['shell.notifyDesktop'];
  const ok = { overdue: 1, soon: 0, milestones: 0, meetings: 0, decisions: 1 };
  it('accepte cinq entiers dans la borne', () => {
    expect(schema.safeParse({ ...ok, overdue: 0, decisions: REMINDER_COUNT_MAX }).success).toBe(true);
  });
  it('refuse texte, champ en plus, négatif, décimal, dépassement, champ manquant', () => {
    for (const bad of [
      { ...ok, overdue: '3' },
      { ...ok, text: 'Titre confidentiel' },
      { ...ok, overdue: -1 },
      { ...ok, overdue: 1.5 },
      { ...ok, overdue: REMINDER_COUNT_MAX + 1 },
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
    const reminders = make(f.port, () => true);
    const clip = new SecretClipboard({ readText: () => '', writeText: () => undefined, clear: () => undefined }, { setTimeout: () => 0, clearTimeout: () => undefined });
    const h = createShellHandlers(() => null, () => null, clip, reminders);
    await expect(Promise.resolve(h['shell.notifyDesktop']!(ok as never))).resolves.toEqual({ shown: true });
    const bare = createShellHandlers(() => null, () => null, clip);
    await expect(Promise.resolve().then(() => bare['shell.notifyDesktop']!(ok as never))).rejects.toMatchObject({ code: 'UNSUPPORTED' });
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
