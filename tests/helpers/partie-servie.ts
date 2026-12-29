/**
 * Partie locale servie à part, comme dans l'application (`serveBackend`), avec un processus principal simulé : `dialogs` dit ce que ses
 * fenêtres rendront. Un espace et un projet sont créés. À fermer par `fermerPartie` après chaque essai et `retirerPartie` à la fin.
 */
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MessageChannel, type MessagePort } from 'node:worker_threads';
import type { ApiResponse } from '../../src/core/contracts/api';
import { unpackResponse } from '../../src/core/contracts/bridge-pack';
import { BackendApp } from '../../src/backend/app/backend-app';
import { declarePackaged } from '../../src/backend/app/packaged';
import { STATION_KEY_BYTES } from '../../src/backend/app/station-cipher';
import { childProcessHost, registerNodeProcessHost } from '../../src/backend/util/node-process';
import type { BackendInit } from '../../src/backend/process/protocol';
import { RpcPeer } from '../../src/backend/process/rpc';
import { serveBackend } from '../../src/backend/process/service';
import { BackendClient } from '../../src/main/backend-client';

/** Mot de passe de l'espace créé, tiré au hasard à chaque lancement. */
export const MOT_DE_PASSE = randomUUID();
export const roots: string[] = [];
const ports: MessagePort[] = [];
export function fermerPartie(): void {
  for (const p of ports.splice(0)) p.close();
}
export function retirerPartie(): void {
  registerNodeProcessHost(null);
  declarePackaged(false);
  for (const r of roots) rmSync(r, { recursive: true, force: true });
}

function pair(): [RpcPeer, RpcPeer] {
  const { port1, port2 } = new MessageChannel();
  ports.push(port1, port2);
  const of = (p: MessagePort) => new RpcPeer({ post: (m) => p.postMessage(m), listen: (h) => p.on('message', h) });
  return [of(port1), of(port2)];
}

/** Ce que les fenêtres simulées du processus principal rendront au prochain appel. */
interface Dialogs {
  open: string | null;
  save: string | null;
  directory: string | null;
  confirm: boolean;
  confirmed: { path: string; access: string }[];
}

export async function partieServie(opts: { chosenRoots?: string[]; packaged?: boolean } = {}) {
  // Chemin réel : le dossier provisoire de Windows peut porter un nom court (`RUNNER~1`), qu'un « serveur » d'essai ne reconnaîtrait plus.
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'pos-sec-n11-')));
  roots.push(root);
  const outside = join(root, 'ailleurs');
  mkdirSync(outside, { recursive: true });
  const [mainSide, backendSide] = pair();
  let built: BackendApp | null = null;
  serveBackend(backendSide, {
    build: (init, deps) => (built = new BackendApp({ ...init, vault: deps.vault, printer: deps.printer, keyCipher: deps.keyCipher })),
    exit: () => undefined,
  });
  const dialogs: Dialogs = { open: null, save: null, directory: null, confirm: false, confirmed: [] };
  const hostHandlers: Record<string, (p: unknown) => unknown> = {
    'shell.chooseFile': () => dialogs.open,
    'shell.chooseFiles': () => ({ paths: dialogs.open ? [dialogs.open] : [], left: 0 }),
    'shell.chooseSaveFile': () => dialogs.save,
    'shell.chooseSaveTarget': () => (dialogs.save ? { path: dialogs.save, replaceConfirmed: false } : null),
    'shell.chooseDirectory': () => dialogs.directory,
    'shell.confirmPath': (p) => {
      const q = p as { path: string; access: string };
      dialogs.confirmed.push(q);
      return { confirmed: dialogs.confirm, path: q.path };
    },
  };
  const client = new BackendClient(mainSide, {
    hostHandlers,
    printer: { htmlToPdf: async () => new Uint8Array([0x25, 0x50, 0x44, 0x46]) },
    extensionHost: { status: () => ({ available: false, platform: 'linux', mechanism: null, reason: 'essai' }), run: async () => ({ outcome: 'failed', message: 'essai', isolation: null }), stop: () => false, dispose: () => undefined },
    nodeHost: childProcessHost,
  });
  const init: Omit<BackendInit, 'hostMethods'> = {
    rememberWithoutProtection: true,
    settingsDir: join(root, 'settings'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    appBuild: null,
    platform: process.platform,
    desktop: true,
    defaultWorkspacesDir: join(root, 'workspaces'),
    defaultUserName: 'Testeur',
    packaged: opts.packaged === true,
    sqliteBinding: null,
    windowsLogin: null,
    techLogDir: null,
    stationKey: new Uint8Array(STATION_KEY_BYTES).fill(7),
    noKeyring: false,
    storageWarnings: [],
    extensionStatus: { available: false, platform: 'linux', mechanism: null, reason: 'essai' },
    parentPid: null,
    testRequire: null,
    ...(opts.chosenRoots ? { e2eChosenRoots: opts.chosenRoots } : {}),
  };
  await client.start(init, Object.keys(hostHandlers));
  const invoke = async (method: string, params?: unknown): Promise<ApiResponse> => unpackResponse(await client.invoke(method, params)) as ApiResponse;
  const created = await invoke('workspace.create', { directory: join(root, 'workspaces', 'Essai'), name: 'Essai', password: MOT_DE_PASSE });
  if (!created.ok) throw new Error(`Espace de travail d’essai refusé : ${created.error.message}`);
  const projectId = (await built!.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
  const make = (name: string, body = 'Contenu de la note') => {
    const p = join(outside, name);
    writeFileSync(p, body);
    return p;
  };
  return { root, outside, dialogs, invoke, projectId, make, app: () => built!, client };
}
