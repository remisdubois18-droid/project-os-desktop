/**
 * Ports Electron de la mise à jour (D-338) : lecture https par la pile réseau de Chromium (`net.fetch` : proxy du poste et
 * certificats du système, comme le navigateur), confirmation native, contrôle de la signature Windows, lancement détaché de
 * l'installateur. Le reste du parcours est dans `updater.ts`, sans Electron.
 */
import { dialog, net, type BrowserWindow } from 'electron';
import { execFile, spawn } from 'node:child_process';
import { join } from 'node:path';
import type { WindowsSignature } from './updater';

/** Délai de lecture de l'avis de version. */
const MANIFEST_TIMEOUT_MS = 30_000;
/** Délai maximal du téléchargement de l'installateur. */
const INSTALLER_TIMEOUT_MS = 60 * 60_000;

async function httpsGet(url: string, timeoutMs: number): Promise<Response> {
  if (!url.startsWith('https://')) throw new Error('adresse refusée (https exigé)');
  const res = await net.fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(timeoutMs), cache: 'no-store' });
  // Après redirection (page de téléchargement GitHub → stockage), l'adresse finale doit rester en https.
  if (!res.url.startsWith('https://')) throw new Error('redirection vers une adresse non https refusée');
  if (!res.ok) throw new Error(`réponse ${res.status}${res.status === 404 ? ' (rien à cette adresse)' : ''}`);
  return res;
}

export async function fetchTextHttps(url: string, maxBytes: number): Promise<string> {
  const res = await httpsGet(url, MANIFEST_TIMEOUT_MS);
  const declared = Number(res.headers.get('content-length') ?? '0');
  if (declared > maxBytes) throw new Error('avis de version trop gros');
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (res.body) {
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.byteLength;
      if (size > maxBytes) throw new Error('avis de version trop gros');
      chunks.push(chunk);
    }
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function* openHttps(url: string): AsyncIterable<Uint8Array> {
  const res = await httpsGet(url, INSTALLER_TIMEOUT_MS);
  if (!res.body) return;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) yield chunk;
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
      `${appName} va se fermer (on vous demandera d’abord d’enregistrer un travail en cours), installer la nouvelle version puis se rouvrir seul, en une minute environ. Vos espaces et vos réglages sont conservés.`,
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

/**
 * Signature Windows d'un fichier (Get-AuthenticodeSignature de PowerShell). Le chemin passe par une variable d'environnement,
 * jamais dans le texte de la commande. Utilisé seulement quand un éditeur est exigé (`TRUSTED_WINDOWS_PUBLISHER`).
 */
export function windowsSignatureOf(path: string): Promise<WindowsSignature> {
  const ps = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const command =
    '$s = Get-AuthenticodeSignature -LiteralPath $env:POS_UPDATE_FILE; ' +
    '[pscustomobject]@{ status = [string]$s.Status; subject = [string]$s.SignerCertificate.Subject } | ConvertTo-Json -Compress';
  return new Promise((resolve, reject) => {
    execFile(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', command], { env: { ...process.env, POS_UPDATE_FILE: path }, timeout: 60_000, windowsHide: true }, (err, stdout) => {
      if (err) return reject(new Error(`contrôle de la signature Windows impossible : ${err.message}`));
      try {
        const j = JSON.parse(String(stdout).trim()) as { status?: unknown; subject?: unknown };
        resolve({ status: typeof j.status === 'string' ? j.status : '', subject: typeof j.subject === 'string' ? j.subject : '' });
      } catch {
        reject(new Error('réponse illisible du contrôle de la signature Windows'));
      }
    });
  });
}

/**
 * Lance l'installateur NSIS détaché, en mode silencieux (`/S`), comme mise à jour (`--updated`), et lui demande de rouvrir
 * l'application à la fin (`--force-run`). Appelé à la fin de l'application, quand la base est fermée.
 */
export function launchNsisInstaller(path: string): void {
  const child = spawn(path, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore', windowsHide: false });
  child.unref();
}
