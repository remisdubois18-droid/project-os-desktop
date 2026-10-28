/**
 * A4 — rappels (UC-15, UC-42), processus principal : texte à cinq nombres (jamais un titre), garde « au lancement » ou
 * « une fois par jour et par espace », réglages du poste relus sans perte, contrat borné, catalogue des droits.
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppSettingsStore } from '../../src/backend/app/settings';
import { buildRules } from '../../src/core/access';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { REMINDER_COUNT_MAX, shellParams } from '../../src/core/contracts/api/shell';
import { DesktopReminders, reminderText, type NotificationPort, type ReminderCounts, type ReminderSettings } from '../../src/main/desktop-reminders';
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
function service(opts: { frequency?: ReminderSettings['frequency']; enabled?: boolean; supported?: boolean; failShow?: boolean } = {}) {
  const f = fakePort(opts.supported ?? true, opts.failShow ?? false);
  const state = { enabled: opts.enabled ?? true, frequency: opts.frequency ?? ('launch' as ReminderSettings['frequency']), today: '2026-10-28', workspace: 'ws-1' as string | null };
  const days = new Map<string, string>();
  let focused = 0;
  const r = new DesktopReminders({
    port: f.port,
    read: () => ({ enabled: state.enabled, frequency: state.frequency }),
    write: (patch) => {
      if (patch.enabled !== undefined) state.enabled = patch.enabled;
      if (patch.frequency !== undefined) state.frequency = patch.frequency;
      return { enabled: state.enabled, frequency: state.frequency };
    },
    today: () => state.today,
    workspaceId: () => state.workspace,
    lastDay: (id) => days.get(id) ?? null,
    setLastDay: (id, day) => void days.set(id, day),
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
      read: () => ({ enabled: true, frequency: 'daily' }),
      write: () => ({ enabled: true, frequency: 'daily' }),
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
    expect(got.reminderFrequency).toBe('launch');
    expect(got.reminderDays).toEqual({});
  });
  it('une valeur illisible des nouveaux champs ne fait perdre ni le profil ni les espaces récents', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pos-reglages-'));
    const old = { version: 1, profile: { id: 'p1', name: 'Alex' }, recent: [{ directory: '/x', name: 'X', lastOpenedAt: '2026-10-01T00:00:00.000Z' }], lastWorkspace: '/x', reminderFrequency: 'hourly', reminderDays: { w: 'hier' } };
    writeFileSync(join(dir, 'settings.json'), JSON.stringify(old));
    const got = new AppSettingsStore(dir).get();
    expect(got.profile).toEqual(old.profile);
    expect(got.recent).toEqual(old.recent);
    expect([got.reminderFrequency, got.reminderDays]).toEqual(['launch', {}]);
  });
  it('fréquence et dernier jour sont écrits puis relus ; sans fichier : au lancement, aucun jour', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pos-reglages-'));
    const fresh = new AppSettingsStore(dir).get();
    expect([fresh.reminderFrequency, fresh.reminderDays]).toEqual(['launch', {}]);
    new AppSettingsStore(dir).update((s) => {
      s.reminderFrequency = 'daily';
      s.reminderDays['ws-1'] = '2026-10-28';
    });
    const raw = JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8'));
    expect([raw.reminderFrequency, raw.reminderDays]).toEqual(['daily', { 'ws-1': '2026-10-28' }]);
    expect(new AppSettingsStore(dir).get().reminderFrequency).toBe('daily');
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
    expect(set.safeParse({ frequency: 'daily' }).success).toBe(true);
    for (const bad of [{ frequency: 'hourly' }, { enabled: 'oui' }, { enabled: true, extra: 1 }, { day: '2026-10-28' }]) expect(set.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    expect(shellParams['shell.getReminderSettings'].safeParse(undefined).success).toBe(true);
  });
  it('catalogue des droits : toujours permis, concernent le poste, lecture et écriture', () => {
    const rules = buildRules(API_MODULE_PARAMS);
    const get = rules.get('shell.getReminderSettings')!;
    const set = rules.get('shell.setReminderSettings')!;
    for (const r of [get, set]) {
      expect(r).toBeDefined();
      expect([r.status, r.target.kind]).toEqual(['always', 'workspace']);
      expect(r.always).toMatch(/poste/);
    }
    expect([get.nature, set.nature]).toEqual(['read', 'write']);
    expect(rules.get('shell.notifyDesktop')!.status).toBe('always');
  });
  it('les gestionnaires du processus principal appellent le service ; sans service : UNSUPPORTED', async () => {
    const s = service();
    const clip = new SecretClipboard({ readText: () => '', writeText: () => undefined, clear: () => undefined }, { setTimeout: () => 0, clearTimeout: () => undefined });
    const h = createShellHandlers(() => null, () => null, clip, s.r);
    await expect(Promise.resolve(h['shell.notifyDesktop']!({ ...counts({ overdue: 1 }) } as never))).resolves.toEqual({ shown: true });
    await expect(Promise.resolve(h['shell.getReminderSettings']!(undefined as never))).resolves.toEqual({ enabled: true, frequency: 'launch' });
    await expect(Promise.resolve(h['shell.setReminderSettings']!({ frequency: 'daily' } as never))).resolves.toEqual({ enabled: true, frequency: 'daily' });
    await expect(Promise.resolve(h['shell.setReminderSettings']!({ enabled: false } as never))).resolves.toEqual({ enabled: false, frequency: 'daily' });
    const bare = createShellHandlers(() => null, () => null, clip);
    for (const m of ['shell.notifyDesktop', 'shell.getReminderSettings', 'shell.setReminderSettings'] as const) {
      await expect(Promise.resolve().then(() => bare[m]!({} as never))).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    }
  });
});
