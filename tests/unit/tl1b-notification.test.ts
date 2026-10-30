/**
 * TL1B (UC-15, UC-42 ; D-69) — réglages du poste et contrat des rappels des cartes du tableau (étape 2a), puis la
 * notification émise par le processus principal (étape 3, suite de ce fichier). Rien ici ne touche `shell.notifyDesktop` :
 * l'indépendance de D-69 se prouve parce que l'existant n'est pas modifié.
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppSettingsStore } from '../../src/backend/app/settings';
import { buildRules } from '../../src/core/access';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { BOARD_LEAD_DAYS, REMINDER_COUNT_MAX, shellParams } from '../../src/core/contracts/api/shell';
import { BoardDesktopReminders, boardReminderText, readBoardSettings, writeBoardSettings, type BoardReminderSettings } from '../../src/main/board-reminders';
import { DesktopReminders, type NotificationPort } from '../../src/main/desktop-reminders';
import { SecretClipboard } from '../../src/main/secret-clipboard';
import { createShellHandlers } from '../../src/main/shell-handlers';

const dirWith = (content?: unknown) => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-tl1b-'));
  if (content !== undefined) writeFileSync(join(dir, 'settings.json'), JSON.stringify(content));
  return dir;
};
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

/** Service des cartes : réglages, jour et espace injectés (aucun fichier). */
function service(opts: { enabled?: boolean; supported?: boolean; failShow?: boolean; port?: NotificationPort } = {}) {
  const f = fakePort(opts.supported ?? true, opts.failShow ?? false);
  const state = { settings: { enabled: opts.enabled ?? true, leadDays: 3 } as BoardReminderSettings, today: '2026-10-30', workspace: 'ws-1' as string | null };
  const days = new Map<string, string>();
  let focused = 0;
  const r = new BoardDesktopReminders({
    read: () => state.settings,
    write: (p) => (state.settings = { ...state.settings, ...p }),
    port: opts.port ?? f.port,
    today: () => state.today,
    workspaceId: () => state.workspace,
    lastDay: (id) => days.get(id) ?? null,
    setLastDay: (id, day) => void days.set(id, day),
    focusWindow: () => void focused++,
    title: 'Project OS · Cartes du tableau',
  });
  return { r, f, state, days, focused: () => focused };
}

const raw = (dir: string) => JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8')) as Record<string, unknown>;
const OLD = {
  version: 1,
  profile: { id: 'p1', name: 'Alex' },
  recent: [{ directory: '/x', name: 'X', lastOpenedAt: '2026-10-01T00:00:00.000Z' }],
  lastWorkspace: '/x',
  documentsFolders: { w1: '/docs' },
};

describe('réglages du poste : trois champs neufs, lus avec .catch', () => {
  it('un ancien settings.json (profil, espaces récents, dossiers des documents) est relu sans perte', () => {
    const got = new AppSettingsStore(dirWith({ ...OLD, desktopReminders: true, reminderFrequency: 'daily', reminderDays: { w: '2026-10-01' } })).get();
    expect(got.profile).toEqual(OLD.profile);
    expect(got.recent).toEqual(OLD.recent);
    expect(got.documentsFolders).toEqual(OLD.documentsFolders);
    expect(got.reminderFrequency).toBe('daily');
    expect(got.reminderDays).toEqual({ w: '2026-10-01' });
    expect(got.boardReminderDays).toEqual({});
    // Les champs de F2 sont aussi relus sans perte quand ils existent.
    const f2 = new AppSettingsStore(dirWith({ ...OLD, profileNameLock: { confirmedAt: '2026-10-01', changesUsed: 0 }, nameHistory: [{ name: 'A', at: 'x' }] })).get();
    expect(f2.profileNameLock).toEqual({ confirmedAt: '2026-10-01', changesUsed: 0 });
    expect(f2.nameHistory).toEqual([{ name: 'A', at: 'x' }]);
  });

  it('une valeur illisible de « Me prévenir » donne 3 sans perdre le profil, les espaces récents ni les autres réglages', () => {
    for (const bad of ['x', 5, null, 3.5, -1, [3], {}]) {
      const dir = dirWith({ ...OLD, boardLeadDays: bad, boardReminders: 'oui', boardReminderDays: 'hier', reminderFrequency: 'daily' });
      const store = new AppSettingsStore(dir);
      const got = store.get();
      expect(got.profile, JSON.stringify(bad)).toEqual(OLD.profile);
      expect(got.recent).toEqual(OLD.recent);
      expect(got.reminderFrequency).toBe('daily');
      expect(readBoardSettings(store)).toEqual({ enabled: true, leadDays: 3 });
      expect(got.boardReminderDays).toEqual({});
    }
  });

  it('« boardReminders » absent suit « desktopReminders » ; écrit, il lui est indépendant', () => {
    const coupe = new AppSettingsStore(dirWith({ ...OLD, desktopReminders: false }));
    expect(readBoardSettings(coupe)).toEqual({ enabled: false, leadDays: 3 });
    const active = new AppSettingsStore(dirWith({ ...OLD, desktopReminders: true }));
    expect(readBoardSettings(active).enabled).toBe(true);
    expect(readBoardSettings(new AppSettingsStore(dirWith(OLD))).enabled).toBe(true);
    // Écrit : valeur écrite = valeur lue, puis indépendante de la notification de bureau.
    expect(writeBoardSettings(coupe, { enabled: true })).toEqual({ enabled: true, leadDays: 3 });
    coupe.update((d) => void (d.desktopReminders = false));
    expect(readBoardSettings(coupe).enabled).toBe(true);
  });

  it('un réglage reçu seul n’écrit pas l’autre : « Me prévenir » seul ne fige pas la notification, et inversement', () => {
    const dir = dirWith({ ...OLD, desktopReminders: false });
    const store = new AppSettingsStore(dir);
    expect(writeBoardSettings(store, { leadDays: 7 })).toEqual({ enabled: false, leadDays: 7 });
    expect('boardReminders' in raw(dir)).toBe(false); // le réglage suit encore la notification de bureau
    store.update((d) => void (d.desktopReminders = true));
    expect(readBoardSettings(store)).toEqual({ enabled: true, leadDays: 7 });
    expect(writeBoardSettings(store, { enabled: false })).toEqual({ enabled: false, leadDays: 7 });
    expect(raw(dir).boardLeadDays).toBe(7);
    const autre = dirWith(OLD);
    writeBoardSettings(new AppSettingsStore(autre), { enabled: false });
    expect('boardLeadDays' in raw(autre)).toBe(false);
    expect(new AppSettingsStore(autre).get().profile).toEqual(OLD.profile);
  });

  it('sans fichier : activée, 3 jours, aucun jour notifié', () => {
    const store = new AppSettingsStore(dirWith());
    expect(readBoardSettings(store)).toEqual({ enabled: true, leadDays: 3 });
    expect(store.get().boardReminderDays).toEqual({});
  });
});

describe('contrat : deux méthodes du poste, entiers d’une liste fermée', () => {
  const set = shellParams['shell.setBoardReminderSettings'];
  it('accepte « enabled » et/ou « leadDays » parmi 0, 1, 3, 7', () => {
    expect([...BOARD_LEAD_DAYS]).toEqual([0, 1, 3, 7]);
    for (const ok of [{ enabled: false }, { leadDays: 0 }, { leadDays: 1 }, { leadDays: 3 }, { leadDays: 7 }, { enabled: true, leadDays: 7 }, {}]) expect(set.safeParse(ok).success, JSON.stringify(ok)).toBe(true);
    expect(shellParams['shell.getBoardReminderSettings'].safeParse(undefined).success).toBe(true);
  });
  it('refuse 2, −1, "3", 99999, 3,5, null, un champ en plus, un texte', () => {
    for (const bad of [{ leadDays: 2 }, { leadDays: -1 }, { leadDays: '3' }, { leadDays: 99999 }, { leadDays: 3.5 }, { leadDays: null }, { enabled: 'oui' }, { enabled: true, extra: 1 }, { title: 'Titre confidentiel' }, 'texte', null]) {
      expect(set.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });
  it('catalogue des droits : deux lignes « toujours permises », portée poste, lecture et écriture', () => {
    const rules = buildRules(API_MODULE_PARAMS);
    const get = rules.get('shell.getBoardReminderSettings')!;
    const put = rules.get('shell.setBoardReminderSettings')!;
    for (const r of [get, put]) {
      expect(r).toBeDefined();
      expect([r.status, r.target.kind]).toEqual(['always', 'workspace']);
      expect(r.always).toMatch(/poste/);
    }
    expect([get.nature, put.nature]).toEqual(['read', 'write']);
  });
  it('les gestionnaires appellent le service et n’écrivent que les champs reçus ; sans service : UNSUPPORTED', async () => {
    const store = new AppSettingsStore(dirWith(OLD));
    const svc = new BoardDesktopReminders({
      read: () => readBoardSettings(store),
      write: (p) => writeBoardSettings(store, p),
      port: fakePort().port,
      today: () => '2026-10-30',
      workspaceId: () => 'ws-1',
      lastDay: () => null,
      setLastDay: () => undefined,
      focusWindow: () => undefined,
      title: 'T',
    });
    const clip = new SecretClipboard({ readText: () => '', writeText: () => undefined, clear: () => undefined }, { setTimeout: () => 0, clearTimeout: () => undefined });
    const h = createShellHandlers(() => null, () => null, clip, undefined, () => null, svc);
    await expect(Promise.resolve(h['shell.getBoardReminderSettings']!(undefined as never))).resolves.toEqual({ enabled: true, leadDays: 3 });
    await expect(Promise.resolve(h['shell.setBoardReminderSettings']!({ leadDays: 1 } as never))).resolves.toEqual({ enabled: true, leadDays: 1 });
    await expect(Promise.resolve(h['shell.setBoardReminderSettings']!({ enabled: false } as never))).resolves.toEqual({ enabled: false, leadDays: 1 });
    const bare = createShellHandlers(() => null, () => null, clip);
    for (const m of ['shell.getBoardReminderSettings', 'shell.setBoardReminderSettings'] as const) {
      await expect(Promise.resolve().then(() => bare[m]!({} as never))).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    }
  });
});

describe('texte de la notification : deux nombres, jamais un titre', () => {
  it('compose la phrase avec les accords ; null à zéro', () => {
    expect(boardReminderText({ overdue: 1, soon: 0 })).toBe('1 carte en retard');
    expect(boardReminderText({ overdue: 2, soon: 1 })).toBe('2 cartes en retard, 1 carte à échéance proche');
    expect(boardReminderText({ overdue: 0, soon: 3 })).toBe('3 cartes à échéance proche');
    expect(boardReminderText({ overdue: 0, soon: 0 })).toBeNull();
    expect(boardReminderText({ overdue: 5, soon: 5 })).not.toMatch(/\(s\)/);
  });
});

describe('BoardDesktopReminders.notify : une fois par jour et par espace', () => {
  const c = { overdue: 1, soon: 1 };
  it('affiche le titre propre et le texte, le clic remet la fenêtre au premier plan', () => {
    const s = service();
    expect(s.r.notify(c)).toEqual({ shown: true });
    expect(s.f.shown).toEqual([{ title: 'Project OS · Cartes du tableau', body: '1 carte en retard, 1 carte à échéance proche' }]);
    s.f.clicks[0]!();
    expect(s.focused()).toBe(1);
    expect(s.days.get('ws-1')).toBe('2026-10-30');
  });
  it('interrupteur coupé : « disabled » sans épuiser la garde', () => {
    const s = service({ enabled: false });
    expect(s.r.notify(c)).toEqual({ shown: false, reason: 'disabled' });
    expect(s.days.size).toBe(0);
    s.state.settings = { ...s.state.settings, enabled: true };
    expect(s.r.notify(c)).toEqual({ shown: true });
  });
  it('même jour : déjà ; lendemain : affichée ; deux espaces le même jour : deux notifications', () => {
    const s = service();
    expect(s.r.notify(c).shown).toBe(true);
    expect(s.r.notify(c)).toEqual({ shown: false, reason: 'already' });
    s.state.today = '2026-10-31';
    expect(s.r.notify(c).shown).toBe(true);
    s.state.workspace = 'ws-2';
    expect(s.r.notify(c).shown).toBe(true);
    s.state.workspace = 'ws-1';
    expect(s.r.notify(c)).toEqual({ shown: false, reason: 'already' });
    expect(s.f.shown).toHaveLength(3);
  });
  it('relance du processus le même jour (jour déjà inscrit) : déjà, sans seconde notification', () => {
    const s = service();
    s.r.notify(c);
    const again = new BoardDesktopReminders({
      read: () => s.state.settings, write: () => s.state.settings, port: s.f.port, today: () => '2026-10-30', workspaceId: () => 'ws-1',
      lastDay: (id) => s.days.get(id) ?? null, setLastDay: () => undefined, focusWindow: () => undefined, title: 'T',
    });
    expect(again.notify(c)).toEqual({ shown: false, reason: 'already' });
  });
  it('un échec du système n’inscrit pas le jour ; système sans notification : « unsupported » ; rien à signaler : « nothing » ; sans espace : « nothing »', () => {
    const failing = service({ failShow: true });
    expect(failing.r.notify(c)).toEqual({ shown: false, reason: 'unsupported' });
    expect(failing.days.size).toBe(0);
    const un = service({ supported: false });
    expect(un.r.notify(c)).toEqual({ shown: false, reason: 'unsupported' });
    expect(un.days.size).toBe(0);
    const nothing = service();
    expect(nothing.r.notify({ overdue: 0, soon: 0 })).toEqual({ shown: false, reason: 'nothing' });
    expect(nothing.days.size).toBe(0);
    nothing.state.workspace = null;
    expect(nothing.r.notify(c)).toEqual({ shown: false, reason: 'nothing' });
  });
  it('indépendance : la garde et l’interrupteur de la notification existante n’ont aucun effet sur elle, et inversement', () => {
    const f = fakePort();
    const old = new DesktopReminders({
      port: f.port, read: () => ({ enabled: false, frequency: 'launch' }), write: () => ({ enabled: false, frequency: 'launch' }), today: () => '2026-10-30',
      workspaceId: () => 'ws-1', lastDay: () => null, setLastDay: () => undefined, focusWindow: () => undefined, title: 'Project OS',
    });
    expect(old.notify({ overdue: 1, soon: 0, milestones: 0, meetings: 0, decisions: 0 })).toEqual({ shown: false, reason: 'disabled' }); // existante coupée
    const cards = service({ enabled: true, port: f.port }); // la nouvelle, explicitement activée : elle part
    expect(cards.r.notify(c)).toEqual({ shown: true });
    expect(f.shown.map((n) => n.title)).toEqual(['Project OS · Cartes du tableau']);
    // Garde de l'existante épuisée (au lancement) : la nouvelle n'en dépend pas.
    const on = new DesktopReminders({
      port: f.port, read: () => ({ enabled: true, frequency: 'launch' }), write: () => ({ enabled: true, frequency: 'launch' }), today: () => '2026-10-30',
      workspaceId: () => 'ws-1', lastDay: () => null, setLastDay: () => undefined, focusWindow: () => undefined, title: 'Project OS',
    });
    expect(on.notify({ overdue: 1, soon: 0, milestones: 0, meetings: 0, decisions: 0 }).shown).toBe(true);
    const cards2 = service({ port: f.port });
    expect(cards2.r.notify(c).shown).toBe(true);
    expect(f.shown.map((n) => n.title)).toEqual(['Project OS · Cartes du tableau', 'Project OS', 'Project OS · Cartes du tableau']);
  });
});

describe('contrat shell.notifyBoardCards : deux entiers bornés, aucun texte', () => {
  const notify = shellParams['shell.notifyBoardCards'];
  it('accepte deux entiers dans la borne', () => {
    expect(notify.safeParse({ overdue: 0, soon: REMINDER_COUNT_MAX }).success).toBe(true);
  });
  it('refuse négatif, décimal, dépassement, texte, NaN, champ en plus (title, body), objet vide', () => {
    for (const bad of [{ overdue: -1, soon: 0 }, { overdue: 3.5, soon: 0 }, { overdue: 100001, soon: 0 }, { overdue: '3', soon: 0 }, { overdue: NaN, soon: 0 }, { overdue: 1, soon: 0, title: 'Titre confidentiel' }, { overdue: 1, soon: 0, body: 'x' }, {}, { overdue: 1 }, undefined]) {
      expect(notify.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });
  it('catalogue : toujours permise, portée poste', () => {
    const r = buildRules(API_MODULE_PARAMS).get('shell.notifyBoardCards')!;
    expect([r.status, r.target.kind]).toEqual(['always', 'workspace']);
    expect(r.always).toMatch(/poste|nombres/);
  });
  it('gestionnaire : appelle le service ; sans service : UNSUPPORTED', async () => {
    const s = service();
    const clip = new SecretClipboard({ readText: () => '', writeText: () => undefined, clear: () => undefined }, { setTimeout: () => 0, clearTimeout: () => undefined });
    const h = createShellHandlers(() => null, () => null, clip, undefined, () => null, s.r);
    await expect(Promise.resolve(h['shell.notifyBoardCards']!({ overdue: 1, soon: 0 } as never))).resolves.toEqual({ shown: true });
    const bare = createShellHandlers(() => null, () => null, clip);
    await expect(Promise.resolve().then(() => bare['shell.notifyBoardCards']!({ overdue: 1, soon: 0 } as never))).rejects.toMatchObject({ code: 'UNSUPPORTED' });
  });
});
