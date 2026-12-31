/**
 * A4 — rappels (UC-15, UC-42), processus principal : texte à cinq nombres (jamais un titre), garde « au lancement » ou
 * « une fois par jour et par espace », réglages du poste relus sans perte, contrat borné, catalogue des droits.
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppSettingsStore } from '../../src/backend/app/settings';
import { REMINDER_COUNT_MAX, shellParams } from '../../src/core/contracts/api/shell';
import { DesktopReminders, PERSONAL_INVITE, reminderText, STEP_INVITE, TASK_INVITE, type NotificationPort, type ReminderCounts, type ReminderSettings } from '../../src/main/desktop-reminders';
import { createShellHandlers } from '../../src/main/shell-handlers';
import { SecretClipboard } from '../../src/main/secret-clipboard';

const counts = (over: Partial<ReminderCounts> = {}): ReminderCounts => ({ overdue: 0, soon: 0, milestones: 0, meetings: 0, decisions: 0, ...over });

function fakePort(supported = true, failShow = false) {
  const shown: { title: string; body: string }[] = [];
  const clicks: (() => void)[] = [];
  const port: NotificationPort = {
    isSupported: () => supported,
    create: (o) => ({
      show: () => {
        if (failShow) throw new Error('refusé par le système');
        shown.push(o);
      },
      onClick: (h) => void clicks.push(h),
    }),
  };
  return { port, shown, clicks };
}

/** Service avec réglages, jour et espace injectés. */
function service(opts: { frequency?: ReminderSettings['frequency']; enabled?: boolean; supported?: boolean; failShow?: boolean; taskHours?: boolean } = {}) {
  const f = fakePort(opts.supported ?? true, opts.failShow ?? false);
  const state = { enabled: opts.enabled ?? true, frequency: opts.frequency ?? ('launch' as ReminderSettings['frequency']), today: '2026-10-28', workspace: 'ws-1' as string | null };
  const days = new Map<string, string>();
  let focused = 0;
  const r = new DesktopReminders({
    port: f.port,
    read: () => ({ enabled: state.enabled, frequency: state.frequency, hour: 9, background: false, taskHours: opts.taskHours ?? false }),
    write: (patch) => {
      if (patch.enabled !== undefined) state.enabled = patch.enabled;
      if (patch.frequency !== undefined) state.frequency = patch.frequency;
      return { enabled: state.enabled, frequency: state.frequency, hour: 9, background: false, taskHours: false };
    },
    today: () => state.today,
    workspaceId: () => state.workspace,
    lastDay: (id) => days.get(id) ?? null,
    setLastDay: (id, day) => void (day === null ? days.delete(id) : days.set(id, day)),
    focusWindow: () => void focused++,
    title: 'Project OS',
  });
  return { r, f, state, days, focused: () => focused };
}

describe('texte du rappel : cinq nombres, jamais un titre', () => {
  it('compose la phrase avec les accords, dans l’ordre des groupes du centre', () => {
    expect(reminderText(counts({ overdue: 1, soon: 1 }))).toBe('1 élément en retard, 1 échéance proche');
    expect(reminderText(counts({ overdue: 3, milestones: 2, meetings: 1, soon: 4, decisions: 2 }))).toBe(
      '3 éléments en retard, 2 jalons proches, 1 réunion proche, 4 échéances proches, 2 décisions attendues',
    );
    expect(reminderText(counts({ decisions: 1 }))).toBe('1 décision attendue');
    expect(reminderText(counts({ milestones: 1 }))).toBe('1 jalon proche');
    expect(reminderText(counts())).toBeNull();
  });
  it('aucun « (s) »', () => {
    for (const c of [counts({ overdue: 1 }), counts({ overdue: 5, soon: 5, milestones: 5, meetings: 5, decisions: 5 })]) expect(reminderText(c)).not.toMatch(/\(s\)/);
  });
});

describe('« Au lancement de l’application » : comportement inchangé', () => {
  it('une seule notification par processus, clic = fenêtre au premier plan', () => {
    const s = service();
    expect(s.r.notify(counts({ overdue: 2, decisions: 1 }))).toEqual({ shown: true });
    expect(s.r.notify(counts({ overdue: 5 }))).toEqual({ shown: false, reason: 'already' });
    expect(s.f.shown).toEqual([{ title: 'Project OS', body: '2 éléments en retard, 1 décision attendue' }]);
    s.f.clicks[0]!();
    expect(s.focused()).toBe(1);
  });
  it('réglage coupé, rien à signaler, système sans notification : aucune émission, motif dit ; la garde n’est pas épuisée', () => {
    const off = service({ enabled: false });
    expect(off.r.notify(counts({ overdue: 1 }))).toEqual({ shown: false, reason: 'disabled' });
    off.state.enabled = true;
    expect(off.r.notify(counts({ overdue: 1 }))).toEqual({ shown: true });
    expect(service().r.notify(counts())).toEqual({ shown: false, reason: 'nothing' });
    const un = service({ supported: false });
    expect(un.r.notify(counts({ overdue: 1 }))).toEqual({ shown: false, reason: 'unsupported' });
    expect([off, un].flatMap((x) => x.f.shown)).toHaveLength(1);
  });
});

describe('« Une fois par jour » : par jour et par espace, jour injecté', () => {
  it('même jour : déjà ; lendemain : affichée ; relance du processus le même jour : déjà', () => {
    const s = service({ frequency: 'daily' });
    expect(s.r.notify(counts({ overdue: 1 }))).toEqual({ shown: true });
    expect(s.r.notify(counts({ overdue: 1 }))).toEqual({ shown: false, reason: 'already' });
    s.state.today = '2026-10-29';
    expect(s.r.notify(counts({ overdue: 1 }))).toEqual({ shown: true });
    expect(s.f.shown).toHaveLength(2);
    // Nouveau processus (garde en mémoire vide), jour déjà inscrit : pas de seconde notification.
    const again = new DesktopReminders({
      port: s.f.port,
      read: () => ({ enabled: true, frequency: 'daily', hour: 9, background: false, taskHours: false }),
      write: () => ({ enabled: true, frequency: 'daily', hour: 9, background: false, taskHours: false }),
      today: () => '2026-10-29',
      workspaceId: () => 'ws-1',
      lastDay: (id) => s.days.get(id) ?? null,
      setLastDay: () => undefined,
      focusWindow: () => undefined,
      title: 'T',
    });
    expect(again.notify(counts({ overdue: 1 }))).toEqual({ shown: false, reason: 'already' });
  });
  it('deux espaces le même jour : deux notifications', () => {
    const s = service({ frequency: 'daily' });
    expect(s.r.notify(counts({ overdue: 1 })).shown).toBe(true);
    s.state.workspace = 'ws-2';
    expect(s.r.notify(counts({ overdue: 1 })).shown).toBe(true);
    s.state.workspace = 'ws-1';
    expect(s.r.notify(counts({ overdue: 1 }))).toEqual({ shown: false, reason: 'already' });
  });
  it('un échec ou un système sans notification n’inscrit pas le jour', () => {
    const failing = service({ frequency: 'daily', failShow: true });
    expect(failing.r.notify(counts({ overdue: 1 })).shown).toBe(false);
    expect(failing.days.size).toBe(0);
    const un = service({ frequency: 'daily', supported: false });
    expect(un.r.notify(counts({ overdue: 1 }))).toEqual({ shown: false, reason: 'unsupported' });
    expect(un.days.size).toBe(0);
    const nothing = service({ frequency: 'daily' });
    expect(nothing.r.notify(counts())).toEqual({ shown: false, reason: 'nothing' });
    expect(nothing.days.size).toBe(0);
  });
  it('sans espace ouvert : rien n’est émis', () => {
    const s = service({ frequency: 'daily' });
    s.state.workspace = null;
    expect(s.r.notify(counts({ overdue: 1 })).shown).toBe(false);
  });
  it('une notification « au lancement » inscrit aussi le jour : passer en « une fois par jour » ne la double pas', () => {
    const s = service();
    expect(s.r.notify(counts({ overdue: 1 })).shown).toBe(true);
    s.state.frequency = 'daily';
    expect(s.r.notify(counts({ overdue: 1 }))).toEqual({ shown: false, reason: 'already' });
  });
});

describe('réglages du poste (settings.json)', () => {
  it('un ancien fichier sans les nouveaux champs est relu sans perte (profil, récents, dossiers des documents)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pos-reglages-'));
    const old = {
      version: 1,
      profile: { id: 'p1', name: 'Alex' },
      recent: [{ directory: '/x', name: 'X', lastOpenedAt: '2026-10-01T00:00:00.000Z' }],
      lastWorkspace: '/x',
      desktopReminders: false,
      documentsFolders: { w1: '/docs' },
    };
    writeFileSync(join(dir, 'settings.json'), JSON.stringify(old));
    const got = new AppSettingsStore(dir).get();
    expect(got.profile).toEqual(old.profile);
    expect(got.recent).toEqual(old.recent);
    expect(got.documentsFolders).toEqual(old.documentsFolders);
    expect(got.desktopReminders).toBe(false);
    expect(got.reminderFrequency).toBe('daily'); // EP-14 : chaque jour à 9 h par défaut, arrière-plan actif
    expect([got.reminderHour, got.backgroundMode, got.backgroundNoticeShown]).toEqual([9, true, false]);
    expect(got.reminderDays).toEqual({});
  });
  it('une valeur illisible des nouveaux champs ne fait perdre ni le profil ni les espaces récents', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pos-reglages-'));
    const old = { version: 1, profile: { id: 'p1', name: 'Alex' }, recent: [{ directory: '/x', name: 'X', lastOpenedAt: '2026-10-01T00:00:00.000Z' }], lastWorkspace: '/x', reminderFrequency: 'hourly', reminderDays: { w: 'hier' }, reminderHour: 25, backgroundMode: 'oui' };
    writeFileSync(join(dir, 'settings.json'), JSON.stringify(old));
    const got = new AppSettingsStore(dir).get();
    expect(got.profile).toEqual(old.profile);
    expect(got.recent).toEqual(old.recent);
    expect([got.reminderFrequency, got.reminderDays, got.reminderHour, got.backgroundMode]).toEqual(['daily', {}, 9, true]);
  });
  it('fréquence et dernier jour sont écrits puis relus ; sans fichier : chaque jour, aucun jour', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pos-reglages-'));
    const fresh = new AppSettingsStore(dir).get();
    expect([fresh.reminderFrequency, fresh.reminderDays]).toEqual(['daily', {}]);
    new AppSettingsStore(dir).update((s) => {
      s.reminderFrequency = 'launch';
      s.reminderDays['ws-1'] = '2026-10-28';
    });
    const raw = JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8'));
    expect([raw.reminderFrequency, raw.reminderDays]).toEqual(['launch', { 'ws-1': '2026-10-28' }]);
    expect(new AppSettingsStore(dir).get().reminderFrequency).toBe('launch');
  });
});

describe('contrat des rappels : entiers bornés, aucun texte', () => {
  const notify = shellParams['shell.notifyDesktop'];
  it('accepte cinq entiers dans la borne', () => {
    expect(notify.safeParse({ overdue: 0, soon: 1, milestones: 2, meetings: 3, decisions: REMINDER_COUNT_MAX }).success).toBe(true);
  });
  it('refuse texte, champ en plus ou manquant, négatif, décimal, dépassement', () => {
    const ok = { overdue: 1, soon: 1, milestones: 1, meetings: 1, decisions: 1 };
    for (const bad of [
      { ...ok, overdue: '3' },
      { ...ok, text: 'Titre confidentiel' },
      { ...ok, soon: -1 },
      { ...ok, meetings: 1.5 },
      { ...ok, milestones: REMINDER_COUNT_MAX + 1 },
      { overdue: 1, decisions: 1 },
      undefined,
    ]) {
      expect(notify.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });
  it('réglages : booléen et deux fréquences ; tout autre champ ou valeur refusé', () => {
    const set = shellParams['shell.setReminderSettings'];
    expect(set.safeParse({ enabled: false }).success).toBe(true);
    expect(set.safeParse({ frequency: 'daily', hour: 9, background: false }).success).toBe(true);
    for (const bad of [{ frequency: 'hourly' }, { enabled: 'oui' }, { enabled: true, extra: 1 }, { day: '2026-10-28' }, { hour: 24 }, { hour: -1 }, { hour: 8.5 }, { hour: '9' }, { background: 'oui' }]) expect(set.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    expect(shellParams['shell.getReminderSettings'].safeParse(undefined).success).toBe(true);
  });
  it('les gestionnaires du processus principal appellent le service ; sans service : UNSUPPORTED', async () => {
    const s = service();
    const clip = new SecretClipboard({ readText: () => '', writeText: () => undefined, clear: () => undefined }, { setTimeout: () => 0, clearTimeout: () => undefined });
    const h = createShellHandlers(() => null, () => null, clip, s.r);
    await expect(Promise.resolve(h['shell.notifyDesktop']!({ ...counts({ overdue: 1 }) } as never))).resolves.toEqual({ shown: true });
    await expect(Promise.resolve(h['shell.getReminderSettings']!(undefined as never))).resolves.toEqual({ enabled: true, frequency: 'launch', hour: 9, background: false, taskHours: false });
    await expect(Promise.resolve(h['shell.setReminderSettings']!({ frequency: 'daily' } as never))).resolves.toEqual({ enabled: true, frequency: 'daily', hour: 9, background: false, taskHours: false });
    await expect(Promise.resolve(h['shell.setReminderSettings']!({ enabled: false } as never))).resolves.toEqual({ enabled: false, frequency: 'daily', hour: 9, background: false, taskHours: false });
    const bare = createShellHandlers(() => null, () => null, clip);
    for (const m of ['shell.notifyDesktop', 'shell.getReminderSettings', 'shell.setReminderSettings'] as const) {
      await expect(Promise.resolve().then(() => bare[m]!({} as never))).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    }
  });
});

describe('rappel posé par la personne (D-602)', () => {
  const at = '2026-10-28T14:00:00.000Z';
  const after = new Date('2026-10-28T14:00:30.000Z');
  const locked = { workspaceOpen: false, opening: false, now: after };

  it('Espace de travail verrouillé à l’heure : une seule invitation, sans nombre ni titre', () => {
    const { r, f } = service();
    r.expectPersonal(at);
    expect(r.invitePersonal({ ...locked, now: new Date('2026-10-28T13:59:00.000Z') })).toBe(false);
    expect(r.invitePersonal({ ...locked, workspaceOpen: true })).toBe(false);
    expect(r.invitePersonal({ ...locked, opening: true })).toBe(false);
    expect(r.invitePersonal(locked)).toBe(true);
    expect(r.invitePersonal(locked)).toBe(false);
    expect(f.shown).toHaveLength(1);
    expect(JSON.stringify(f.shown)).not.toMatch(/\d/);
  });

  it('rappel retiré avant l’heure, ou notifications coupées : aucune invitation', () => {
    const { r, f } = service();
    r.expectPersonal(at);
    r.expectPersonal(null);
    expect(r.invitePersonal(locked)).toBe(false);
    const off = service({ enabled: false });
    off.r.expectPersonal(at);
    expect(off.r.invitePersonal(locked)).toBe(false);
    expect([...f.shown, ...off.f.shown]).toEqual([]);
  });
});

describe('nouveautés pour vous, dans une équipe (D-540)', () => {
  it('dit un nombre seulement, et rien si les rappels sont arrêtés', () => {
    const on = service();
    expect(on.r.notifyForYou(1).shown).toBe(true);
    expect(on.r.notifyForYou(3).shown).toBe(true);
    expect(on.f.shown.map((n) => n.body)).toEqual([expect.stringMatching(/^1 nouveauté pour vous/), expect.stringMatching(/^3 nouveautés pour vous/)]);
    const off = service({ enabled: false });
    expect(off.r.notifyForYou(1).shown).toBe(false);
    expect(off.f.shown).toHaveLength(0);
  });
});

describe('étape de déroulé qui approche (D-832)', () => {
  it('dit un nombre seulement, et rien si les rappels sont arrêtés', () => {
    const on = service();
    expect(on.r.notifySteps(1).shown).toBe(true);
    expect(on.r.notifySteps(2).shown).toBe(true);
    expect(on.f.shown.map((n) => n.body)).toEqual(['1 étape de déroulé à faire bientôt', '2 étapes de déroulé à faire bientôt']);
    expect(service({ enabled: false }).r.notifySteps(1)).toEqual({ shown: false, reason: 'disabled' });
  });

  it('Espace de travail verrouillé : une invitation à part de celle du rappel posé, l’une n’efface pas l’autre', () => {
    const { r, f } = service();
    const locked = { workspaceOpen: false, opening: false, now: new Date('2026-10-28T14:00:30.000Z') };
    r.expectPersonal('2026-10-28T14:00:00.000Z');
    r.expectStep('2026-10-28T14:00:10.000Z');
    expect(r.inviteStep({ ...locked, workspaceOpen: true })).toBe(false);
    expect([r.invitePersonal(locked), r.inviteStep(locked), r.invitePersonal(locked), r.inviteStep(locked)]).toEqual([true, true, false, false]);
    expect(f.shown.map((n) => n.body)).toEqual([PERSONAL_INVITE, STEP_INVITE]);
    r.expectStep('2026-10-28T14:00:20.000Z');
    r.expectStep(null);
    expect(r.inviteStep(locked)).toBe(false);
  });
});

describe('heure d’une tâche du plan (D-1566)', () => {
  const locked = { workspaceOpen: false, opening: false, now: new Date('2026-10-28T14:00:30.000Z') };
  it('dit un nombre seulement ; verrouillé, une invitation sans titre, à part des autres', () => {
    const { r, f } = service({ taskHours: true });
    expect(r.notifyTasks(2).shown).toBe(true);
    r.expectTask('2026-10-28T14:00:00.000Z');
    expect([r.inviteTask({ ...locked, workspaceOpen: true }), r.inviteStep(locked), r.inviteTask(locked), r.inviteTask(locked)]).toEqual([false, false, true, false]);
    expect(f.shown.map((n) => n.body)).toEqual(['2 tâches prévues maintenant', TASK_INVITE]);
    expect(service({ enabled: false }).r.notifyTasks(1)).toEqual({ shown: false, reason: 'disabled' });
  });
  it('réglage éteint, ou heure passée depuis une heure : oubliée', () => {
    const on = service({ taskHours: true }).r;
    on.expectTask('2026-10-28T14:00:00.000Z');
    on.setSettings({ taskHours: false });
    expect(on.inviteTask(locked)).toBe(false);
    on.expectTask('2026-10-28T13:00:30.000Z');
    expect(on.inviteTask(locked)).toBe(false);
    on.expectTask('2026-10-28T13:00:31.000Z');
    expect(on.inviteTask(locked)).toBe(true);
    const off = service().r;
    off.expectTask('2026-10-28T14:00:00.000Z');
    expect(off.inviteTask(locked)).toBe(false);
  });
});
