/**
 * Vraies frappes (D-1310, D-1436) : touches envoyées par le système, comme au clavier. Celles de Playwright entrent directement dans la page et ne
 * passent jamais par le menu de la fenêtre : elles ne peuvent pas montrer un clavier parti dans ce menu.
 * Windows : `keybd_event` par PowerShell. Linux : `xdotool`, s'il est là ; sinon le parcours s'ignore avec son motif.
 */
import type { ElectronApplication, Page } from '@playwright/test';
import { execFileSync, spawnSync } from 'node:child_process';

/** Codes virtuels de Windows ; les flèches et la barre du pavé numérique sont des touches « étendues ». */
const VK: Record<string, number> = { Alt: 0x12, Shift: 0x10, Control: 0x11, Escape: 0x1b, Enter: 0x0d, Tab: 0x09, Divide: 0x6f, Up: 0x26, Down: 0x28, Left: 0x25, Right: 0x27 };
const EXTENDED = new Set(['Up', 'Down', 'Left', 'Right', 'Divide']);
const X11: Record<string, string> = { Alt: 'alt', Shift: 'shift', Control: 'ctrl', Enter: 'Return', Divide: 'KP_Divide' };

const code = (key: string): number => {
  const f = /^F(\d{1,2})$/.exec(key);
  const vk = VK[key] ?? (f ? 0x6f + Number(f[1]) : /^[a-z0-9]$/.test(key) ? key.toUpperCase().charCodeAt(0) : undefined);
  if (vk === undefined) throw new Error(`Touche inconnue : ${key}`);
  return vk;
};

/** Motif d'ignorer le parcours, ou `null` quand les vraies frappes sont possibles ici. */
export function sansVraiesFrappes(): string | null {
  if (process.platform === 'win32') return null;
  if (process.platform === 'linux' && process.env.DISPLAY && spawnSync('xdotool', ['version']).status === 0) return null;
  return 'vraies frappes : Windows, ou Linux avec xdotool';
}

/** Met la fenêtre de l'application au premier plan : une vraie frappe va à la fenêtre active. */
export async function fenetreActive(app: ElectronApplication, page: Page): Promise<void> {
  await app.evaluate(({ app: a, BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0]!;
    w.setAlwaysOnTop(true);
    w.show();
    a.focus({ steal: true });
    w.focus();
  });
  if (process.platform === 'linux') {
    // Écran virtuel sans gestionnaire de fenêtres : la fenêtre prend le clavier par son numéro.
    const pid = String(app.process().pid);
    const ids = execFileSync('xdotool', ['search', '--onlyvisible', '--name', 'Project OS'], { encoding: 'utf8' }).trim().split('\n').filter(Boolean);
    if (ids.length === 0) throw new Error(`Fenêtre de l’application introuvable (${pid})`);
    execFileSync('xdotool', ['windowfocus', '--sync', ids.at(-1)!]);
  }
  await page.waitForFunction('document.hasFocus()', undefined, { timeout: 10_000 });
}

/** Joue des combinaisons l'une après l'autre : `Alt+Up`, `Control+Shift+3`, `F8`, `b`… Chaque touche est enfoncée puis relâchée, 60 ms entre deux. */
export function frapper(...combos: string[]): void {
  if (process.platform === 'linux') {
    for (const combo of combos) {
      execFileSync('xdotool', ['key', combo.split('+').map((k) => X11[k] ?? k).join('+')]);
      execFileSync('sleep', ['0.06']);
    }
    return;
  }
  const lines = combos.flatMap((combo) => {
    const keys = combo.split('+');
    const press = (key: string, up: boolean): string => `[Pos.Keys]::keybd_event(${code(key)}, [Pos.Keys]::MapVirtualKey(${code(key)}, 0), ${(EXTENDED.has(key) ? 1 : 0) + (up ? 2 : 0)}, [UIntPtr]::Zero); Start-Sleep -Milliseconds 30`;
    return [...keys.map((k) => press(k, false)), ...keys.reverse().map((k) => press(k, true)), 'Start-Sleep -Milliseconds 60'];
  });
  const script = [
    "$ErrorActionPreference = 'Stop'",
    `Add-Type -Namespace Pos -Name Keys -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo); [DllImport("user32.dll")] public static extern byte MapVirtualKey(uint uCode, uint uMapType);'`,
    ...lines,
  ].join('\n');
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { stdio: 'pipe', timeout: 60_000 });
}
