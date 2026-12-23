/**
 * Ports Electron de la mise à jour (D-338) : lecture https par la pile réseau de Chromium (`net.request` : proxy du poste et
 * certificats du système, comme le navigateur), confirmation native, contrôle de la signature Windows, lancement détaché de
 * l'installateur. Le reste du parcours est dans `updater.ts`, sans Electron.
 */
import { dialog, net, session, type BrowserWindow, type IncomingMessage, type Session } from 'electron';
import { execFile, spawn } from 'node:child_process';
import { join } from 'node:path';
import { withNameLookups } from '../name-lookups';
import type { WindowsSignature } from './updater';

/** Délai de lecture de l'avis de version. */
const MANIFEST_TIMEOUT_MS = 30_000;
/** Délai maximal du téléchargement de l'installateur. */
const INSTALLER_TIMEOUT_MS = 60 * 60_000;

/**
 * Session des mises à jour, en mémoire, sans aucune page : elle suit le proxy du poste, alors que le réseau de la session de
 * l'interface est coupé (SAP-10, `noNetworkProxy`).
 */
const updateSession = (): Session => session.fromPartition('pos-mises-a-jour', { cache: false });

/** Nombre maximal de redirections suivies (page de téléchargement → stockage). */
const MAX_REDIRECTS = 5;

/**
 * Réponse d'une adresse https, par la pile réseau de Chromium (`net.request` : proxy et certificats du système). Chaque
 * redirection est jugée avant d'être suivie : https exigé à chaque étape, cinq au plus.
 */
function httpsGet(url: string, timeoutMs: number): Promise<IncomingMessage> {
  if (!url.startsWith('https://')) return Promise.reject(new Error('adresse refusée (https exigé)'));
  return new Promise((resolve, reject) => {
    let redirects = 0;
    let settled = false;
    const request = net.request({ url, method: 'GET', session: updateSession(), redirect: 'manual', cache: 'no-store', useSessionCookies: false });
    const timer = setTimeout(() => fail(new Error('délai dépassé')), timeoutMs);
    const fail = (e: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      request.abort();
      reject(e);
    };
    request.on('redirect', (_status, _method, redirectUrl) => {
      redirects += 1;
      if (!redirectUrl.startsWith('https://')) return fail(new Error('redirection vers une adresse non https refusée'));
      if (redirects > MAX_REDIRECTS) return fail(new Error('trop de redirections'));
      request.followRedirect();
    });
    request.on('response', (res) => {
      if (settled) return;
      if (res.statusCode < 200 || res.statusCode >= 300) return fail(new Error(`réponse ${res.statusCode}${res.statusCode === 404 ? ' (rien à cette adresse)' : ''}`));
      settled = true;
      // Le délai reste armé pendant la lecture du corps : il coupe un téléchargement figé.
      res.on('end', () => clearTimeout(timer));
      res.on('error', () => clearTimeout(timer));
      resolve(res);
    });
    request.on('error', (e) => fail(e));
    request.end();
  });
}

/** Morceaux du corps d'une réponse. */
async function* bodyOf(res: IncomingMessage): AsyncIterable<Uint8Array> {
  const queue: Buffer[] = [];
  let done = false;
  let error: Error | null = null;
  let wake: (() => void) | null = null;
  const poke = () => {
    wake?.();
    wake = null;
  };
  res.on('data', (chunk: Buffer) => {
    queue.push(chunk);
    poke();
  });
  res.on('end', () => {
    done = true;
    poke();
  });
  res.on('error', (e: Error) => {
    error = e;
    poke();
  });
  res.on('aborted', () => {
    error = new Error('téléchargement interrompu');
    poke();
  });
  for (;;) {
    if (queue.length) {
      yield queue.shift()!;
      continue;
    }
    if (error) throw error;
    if (done) return;
    await new Promise<void>((r) => (wake = r));
  }
}

export async function fetchTextHttps(url: string, maxBytes: number): Promise<string> {
  const res = await withNameLookups(() => httpsGet(url, MANIFEST_TIMEOUT_MS));
  const declared = Number(res.headers['content-length'] ?? '0');
  if (declared > maxBytes) throw new Error('avis de version trop gros');
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of bodyOf(res)) {
    size += chunk.byteLength;
    if (size > maxBytes) throw new Error('avis de version trop gros');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function* openHttps(url: string): AsyncIterable<Uint8Array> {
  yield* bodyOf(await withNameLookups(() => httpsGet(url, INSTALLER_TIMEOUT_MS)));
}

/** Confirmation native : « Plus tard » est le choix par défaut et celui d'Échap. */
export async function confirmUpdate(window: BrowserWindow | null, appName: string, info: { version: string; notes: string; windowsSigned: boolean }): Promise<boolean> {
  const options = {
    type: 'question' as const,
    buttons: ['Installer et redémarrer', 'Plus tard'],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
    title: `Mise à jour de ${appName}`,
    message: `Installer la version ${info.version} de ${appName} ?`,
    detail: [
      `${appName} va se fermer (on vous demandera d’abord d’enregistrer un travail en cours), installer la nouvelle version puis se rouvrir seul, en une minute environ. Vos Espaces de travail et vos réglages sont conservés.`,
      info.windowsSigned
        ? 'Installateur contrôlé : avis de version signé, empreinte vérifiée, signature Windows de l’éditeur valide.'
        : 'Installateur contrôlé : avis de version signé et empreinte vérifiée (l’installateur n’a pas encore de signature Windows).',
      info.notes ? `Nouveautés :\n${info.notes.slice(0, 1500)}` : '',
    ]
      .filter(Boolean)
      .join('\n\n'),
  };
  const r = window && !window.isDestroyed() ? await dialog.showMessageBox(window, options) : await dialog.showMessageBox(options);
  return r.response === 0;
}

/** Confirmation native d'une nouvelle source de mise à jour : le chemin ou l'adresse est montré en entier. */
export async function confirmUpdateSource(window: BrowserWindow | null, appName: string, location: string): Promise<boolean> {
  const options = {
    type: 'question' as const,
    buttons: ['Utiliser cette source', 'Annuler'],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
    title: `Mises à jour de ${appName}`,
    message: `Chercher les nouvelles versions de ${appName} ici ?`,
    detail: `${location}\n\n${appName} lira ce dossier ou cette adresse pour savoir si une nouvelle version y est déposée (au lancement, une fois par jour au plus, si vous le laissez coché). Seule une version signée par l’éditeur peut y être installée.`,
  };
  const r = window && !window.isDestroyed() ? await dialog.showMessageBox(window, options) : await dialog.showMessageBox(options);
  return r.response === 0;
}

/**
 * Signature Windows d'un fichier (Get-AuthenticodeSignature de PowerShell). Le chemin passe par une variable d'environnement,
 * jamais dans le texte de la commande. Utilisé seulement quand un certificat est exigé (`TRUSTED_WINDOWS_CERT_THUMBPRINTS`).
 */
export function windowsSignatureOf(path: string): Promise<WindowsSignature> {
  const ps = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const command =
    '$s = Get-AuthenticodeSignature -LiteralPath $env:POS_UPDATE_FILE; ' +
    '[pscustomobject]@{ status = [string]$s.Status; thumbprint = [string]$s.SignerCertificate.Thumbprint } | ConvertTo-Json -Compress';
  return new Promise((resolve, reject) => {
    execFile(ps, ['-NoProfile', '-NonInteractive', '-Command', command], { env: { ...process.env, POS_UPDATE_FILE: path }, timeout: 60_000, windowsHide: true }, (err, stdout) => {
      if (err) return reject(new Error(`contrôle de la signature Windows impossible : ${err.message}`));
      try {
        const j = JSON.parse(String(stdout).trim()) as { status?: unknown; thumbprint?: unknown };
        resolve({ status: typeof j.status === 'string' ? j.status : '', thumbprint: typeof j.thumbprint === 'string' ? j.thumbprint.toUpperCase() : '' });
      } catch {
        reject(new Error('réponse illisible du contrôle de la signature Windows'));
      }
    });
  });
}

/** Arguments de l'installateur NSIS : silencieux, comme mise à jour, pour ce compte seulement (jamais d'élévation), puis relance. */
export const NSIS_UPDATE_ARGS = ['/S', '--updated', '/currentuser', '--force-run'] as const;

/** Lance l'installateur NSIS détaché (`NSIS_UPDATE_ARGS`). Appelé à la fin de l'application, quand la base est fermée. */
export function launchNsisInstaller(path: string): void {
  const child = spawn(path, [...NSIS_UPDATE_ARGS], { detached: true, stdio: 'ignore', windowsHide: false });
  child.unref();
}

/**
 * Pourquoi l'installation automatique n'est pas possible ici, ou `null`. Seule l'application installée pour ce compte sous
 * Windows 64 bits se met à jour seule : une installation « pour tous les utilisateurs » (dans Program Files) demanderait les
 * droits d'administrateur, jamais demandés par une mise à jour.
 */
export function cannotInstallReason(isPackaged: boolean, platform: NodeJS.Platform, arch: string, execPath: string, env: NodeJS.ProcessEnv): string | null {
  if (!isPackaged || platform !== 'win32' || arch !== 'x64') return 'L’installation automatique n’est possible que dans l’application installée sous Windows : lancez l’installateur à la main.';
  const exe = execPath.toLowerCase();
  const programFiles = [env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramW6432].filter((d): d is string => !!d).map((d) => `${d.toLowerCase().replace(/[\\/]+$/, '')}\\`);
  if (programFiles.some((d) => exe.startsWith(d))) return 'Project OS est installé pour tous les utilisateurs de ce poste : la mise à jour demande les droits d’administrateur. Lancez l’installateur à la main.';
  return null;
}
