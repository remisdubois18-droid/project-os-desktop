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

/** Relit `vrai` dans la page jusqu'à ce qu'il le soit. `waitForFunction` relirait ce texte depuis la page, dont la politique de sécurité l'interdit. */
async function devient(page: Page, vrai: string, ms: number): Promise<boolean> {
  for (const fin = Date.now() + ms; ; ) {
    if (await page.evaluate(`!!(${vrai})`)) return true;
    if (Date.now() > fin) return false;
    await new Promise((r) => setTimeout(r, 50));
  }
}

/**
 * Windows : après une longue série de parcours, une application ne passe plus d'elle-même au premier plan ; la page se croit pourtant active. La place se
 * demande donc depuis un programme qui vient d'envoyer une touche (la 0, sans effet). Rend ce qui est devant, pour le message d'un échec.
 */
const premierPlan = (poignee: string): string =>
  powershell([
    `Add-Type -Namespace Pos -Name Win -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo); [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h); [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);'`,
    `$voulue = [IntPtr]::new([long]${poignee})`,
    'for ($i = 0; $i -lt 10 -and [Pos.Win]::GetForegroundWindow() -ne $voulue; $i++) { [Pos.Win]::keybd_event(0, 0, 0, [UIntPtr]::Zero); [void][Pos.Win]::SetForegroundWindow($voulue); Start-Sleep -Milliseconds 100 }',
    '[uint32]$p = 0; $devant = [Pos.Win]::GetForegroundWindow(); [void][Pos.Win]::GetWindowThreadProcessId($devant, [ref]$p)',
    '$qui = Get-Process -Id $p -ErrorAction SilentlyContinue',
    'Write-Output "Devant : $($qui.ProcessName) « $($qui.MainWindowTitle) », $(if ($devant -eq $voulue) { \'la bonne fenêtre\' } else { \'une autre fenêtre\' })."',
  ]).trim();

/** Met la fenêtre de l'application au premier plan. */
async function devant(app: ElectronApplication, page: Page): Promise<string> {
  const poignee = await app.evaluate(({ app: a, BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0]!;
    w.setAlwaysOnTop(true);
    w.show();
    a.focus({ steal: true });
    w.focus();
    const h = w.getNativeWindowHandle();
    return h.length === 8 ? h.readBigUInt64LE().toString() : String(h.readUInt32LE());
  });
  const constat = process.platform === 'win32' ? premierPlan(poignee) : '';
  if (process.platform === 'linux') {
    // Écran virtuel sans gestionnaire de fenêtres : la fenêtre prend le clavier par son numéro.
    const pid = String(app.process().pid);
    const ids = execFileSync('xdotool', ['search', '--onlyvisible', '--name', 'Project OS'], { encoding: 'utf8' }).trim().split('\n').filter(Boolean);
    if (ids.length === 0) throw new Error(`Fenêtre de l’application introuvable (${pid})`);
    execFileSync('xdotool', ['windowfocus', '--sync', ids.at(-1)!]);
  }
  if (!(await devient(page, 'document.hasFocus()', 10_000))) throw new Error('La fenêtre de l’application ne prend pas le clavier.');
  return constat;
}

/**
 * Prête à recevoir de vraies frappes, qui vont à la fenêtre active. Au premier appel, Windows garde parfois encore le clavier ailleurs : la touche Maj,
 * seule et sans effet dans l'application, doit d'abord arriver dans la page. Rien n'est rejoué ensuite : un raccourci perdu fait échouer le parcours.
 */
export async function fenetreActive(app: ElectronApplication, page: Page): Promise<void> {
  for (let essai = 1; ; essai++) {
    const constat = await devant(app, page);
    await page.evaluate(`window.__maj = false; window.addEventListener('keyup', (e) => { if (e.key === 'Shift') window.__maj = true; }, { capture: true, once: true })`);
    frapper('Shift');
    if (await devient(page, 'window.__maj', 5_000)) return;
    if (essai === 3) throw new Error(`La fenêtre de l’application ne reçoit pas les vraies frappes. ${constat}`);
  }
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
  powershell([
    `Add-Type -Namespace Pos -Name Keys -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo); [DllImport("user32.dll")] public static extern byte MapVirtualKey(uint uCode, uint uMapType);'`,
    ...lines,
  ]);
}

function powershell(lines: string[]): string {
  const script = ["$ErrorActionPreference = 'Stop'", '[Console]::OutputEncoding = [Text.Encoding]::UTF8', ...lines].join('\n');
  return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { encoding: 'utf8', stdio: 'pipe', timeout: 60_000, windowsHide: true });
}
