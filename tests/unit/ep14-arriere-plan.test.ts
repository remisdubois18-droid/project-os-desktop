/**
 * EP-14 (US-048, audit du 2026-12-11) — arrière-plan des rappels, processus principal : icône de la zone de notification et
 * inscription au démarrage de la session alignées sur le réglage du poste, fenêtre cachée plutôt que fermée seulement si
 * l'icône est posée, message « reste dans la zone de notification » une seule fois, argument du lancement caché.
 */
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BACKGROUND_ARG, BackgroundMode, electronLoginItem, LOCKED_REMINDER_TEXT, lockedReminderDue, LOGIN_ITEM_NAME, recordingLoginItem, startedInBackground, TRAY_ICON_16, TRAY_ICON_32, type BackgroundModeDeps } from '../../src/main/background';
import { AppSettingsStore } from '../../src/backend/app/settings';

function harness(over: Partial<BackgroundModeDeps> = {}) {
  const state = { enabled: true, noticeShown: false, trays: 0, destroyed: 0, login: [] as boolean[], notices: 0, opened: 0, quits: 0 };
  let actions: { open: () => void; quit: () => void } | null = null;
  const mode = new BackgroundMode({
    enabled: () => state.enabled,
    loginItem: { set: (on) => void state.login.push(on) },
    tray: (a) => {
      state.trays++;
      actions = a;
      return { destroy: () => void state.destroyed++ };
    },
    open: () => void state.opened++,
    quit: () => void state.quits++,
    noticeShown: () => state.noticeShown,
    markNoticeShown: () => void (state.noticeShown = true),
    notice: () => void state.notices++,
    ...over,
  });
  return { mode, state, actions: () => actions };
}

describe('arrière-plan des rappels (EP-14)', () => {
  it('actif : une icône, inscription au démarrage, la croix cache ; « Quitter » ferme vraiment', () => {
    const h = harness();
    h.mode.apply();
    h.mode.apply();
    expect([h.state.trays, h.state.login]).toEqual([1, [true]]); // ni deux icônes, ni deux inscriptions
    expect(h.mode.hidesOnClose(false)).toBe(true);
    expect(h.mode.hidesOnClose(true)).toBe(false);
    h.actions()!.open();
    h.actions()!.quit();
    expect([h.state.opened, h.state.quits]).toEqual([1, 1]);
  });

  it('coupé : icône retirée, inscription retirée, la croix ferme ; rallumé : tout revient', () => {
    const h = harness();
    h.mode.apply();
    h.state.enabled = false;
    h.mode.apply();
    expect([h.state.destroyed, h.state.login]).toEqual([1, [true, false]]);
    expect(h.mode.hidesOnClose(false)).toBe(false);
    h.state.enabled = true;
    h.mode.apply();
    expect([h.state.trays, h.state.login]).toEqual([2, [true, false, true]]);
  });

  it('zone de notification indisponible : la fenêtre n’est jamais cachée (elle ne se rouvrirait plus) ; inscription refusée : réessayée', () => {
    let fail = true;
    const h = harness({
      tray: () => {
        throw new Error('pas de zone de notification');
      },
      loginItem: {
        set: () => {
          if (fail) throw new Error('refus');
        },
      },
    });
    expect(() => h.mode.apply()).not.toThrow();
    expect(h.mode.hidesOnClose(false)).toBe(false);
    fail = false;
    expect(() => h.mode.apply()).not.toThrow();
  });

  it('message « reste dans la zone de notification » : une seule fois par poste, jamais bloquant', () => {
    const h = harness();
    h.mode.hidden();
    h.mode.hidden();
    expect(h.state.notices).toBe(1);
    const broken = harness({
      notice: () => {
        throw new Error('système sans notification');
      },
    });
    expect(() => broken.mode.hidden()).not.toThrow();
    expect(broken.state.noticeShown).toBe(true);
  });

  it('lancement caché reconnu par son argument ; inscription Windows avec cet argument et un nom fixe, sans effet ailleurs', () => {
    expect(startedInBackground(['Project OS.exe', BACKGROUND_ARG])).toBe(true);
    expect(startedInBackground(['Project OS.exe'])).toBe(false);
    const calls: unknown[] = [];
    let current = false;
    const fakeApp = { setLoginItemSettings: (s: { openAtLogin: boolean }) => void (calls.push(s), (current = s.openAtLogin)), getLoginItemSettings: () => ({ openAtLogin: current }) };
    electronLoginItem(fakeApp, 'win32').set(true);
    electronLoginItem(fakeApp, 'linux').set(true);
    expect(calls).toEqual([{ openAtLogin: true, args: ['--background'], name: LOGIN_ITEM_NAME }]);
    // Déjà inscrite (peut-être désactivée par la personne dans le Gestionnaire des tâches) : rien n'est réécrit au lancement suivant.
    electronLoginItem(fakeApp, 'win32').set(true);
    expect(calls).toHaveLength(1);
    electronLoginItem(fakeApp, 'win32').set(false);
    expect(calls).toHaveLength(2);
    // Le désinstallateur retire cette même valeur de la clé Run, hors d'une mise à jour et si elle ouvre bien ce programme (IW-06).
    expect(readFileSync('build/installer.nsh', 'utf8')).toMatch(
      /\$\{IfNot\} \$\{isUpdated\}(?:(?!\$\{EndIf\})[\s\S])*CurrentVersion\\Run" "Project OS"\s*StrCpy \$2 \$0 \$1\s*\$\{If\} \$2 == '"\$INSTDIR\\\$\{APP_EXECUTABLE_FILENAME\}"'\s*DeleteRegValue HKCU/,
    );
    expect(readFileSync('build/installer.nsh', 'utf8')).toContain(`DeleteRegValue HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Run" "${LOGIN_ITEM_NAME}"`);
  });

  it('double d’essai : une ligne JSON par inscription', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'pos-ep14-')), 'login.jsonl');
    const port = recordingLoginItem(file);
    port.set(true);
    port.set(false);
    expect(readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l))).toEqual([
      { openAtLogin: true, args: ['--background'] },
      { openAtLogin: false, args: ['--background'] },
    ]);
  });

  it('icônes : PNG embarqués de 16 et 32 pixels', () => {
    for (const [uri, size] of [[TRAY_ICON_16, 16], [TRAY_ICON_32, 32]] as const) {
      const png = Buffer.from(uri.replace('data:image/png;base64,', ''), 'base64');
      expect(png.subarray(1, 4).toString()).toBe('PNG');
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size]);
    }
  });

  it('réglages du poste : arrière-plan actif, chaque jour à 9 h par défaut', () => {
    const s = new AppSettingsStore(mkdtempSync(join(tmpdir(), 'pos-ep14-'))).get();
    expect([s.backgroundMode, s.reminderFrequency, s.reminderHour, s.backgroundNoticeShown]).toEqual([true, 'daily', 9, false]);
  });
});

describe('invitation de 9 h, espace non déverrouillé (D-316)', () => {
  const base = { background: true, enabled: true, daily: true, hour: 9, lastWorkspace: true, workspaceOpen: false, opening: false, nowHour: 9, today: '2026-12-15', lastDay: null };
  it('due à l’heure réglée, une fois par jour, sans nombre', () => {
    expect(lockedReminderDue(base)).toBe(true);
    expect(lockedReminderDue({ ...base, lastDay: '2026-12-15' })).toBe(false);
    expect(lockedReminderDue({ ...base, lastDay: '2026-12-14' })).toBe(true);
    expect(LOCKED_REMINDER_TEXT).not.toMatch(/\d/);
  });
  it('jamais avant l’heure, ni espace ouvert ou en cours d’ouverture, ni sans dernier espace, ni réglages coupés', () => {
    for (const over of [{ nowHour: 8 }, { workspaceOpen: true }, { opening: true }, { lastWorkspace: false }, { background: false }, { enabled: false }, { daily: false }]) {
      expect(lockedReminderDue({ ...base, ...over }), JSON.stringify(over)).toBe(false);
    }
  });
});
