/**
 * SEC-N11 (audit du 16/12/2026, D-425) — la partie locale servie à part (`serveBackend`, comme dans l'application) ne lit ni
 * n'écrit pour l'écran un chemin hors de l'espace que s'il a été choisi dans une fenêtre du système (méthode `shell.*` servie
 * par le principal, ici simulée) ou confirmé (`shell.confirmPath`). Les appels internes (`call`) ne sont pas gardés.
 */
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MessageChannel, type MessagePort } from 'node:worker_threads';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/core/contracts/api';
import { unpackResponse } from '../../src/core/contracts/bridge-pack';
import { BackendApp } from '../../src/backend/app/backend-app';
import { declarePackaged } from '../../src/backend/app/packaged';
import { STATION_KEY_BYTES } from '../../src/backend/app/station-cipher';
import { LINK_REFUSAL } from '../../src/backend/util/bounded-file';
import { childProcessHost, registerNodeProcessHost } from '../../src/backend/util/node-process';
import type { BackendInit } from '../../src/backend/process/protocol';
import { RpcPeer } from '../../src/backend/process/rpc';
import { serveBackend } from '../../src/backend/process/service';
import { BackendClient } from '../../src/main/backend-client';

const roots: string[] = [];
const ports: MessagePort[] = [];
afterEach(() => {
  for (const p of ports.splice(0)) p.close();
});
afterAll(() => {
  registerNodeProcessHost(null);
  declarePackaged(false);
  for (const r of roots) rmSync(r, { recursive: true, force: true });
});

const linkSupported = (() => {
  const d = mkdtempSync(join(tmpdir(), 'pos-sec-n11-sonde-'));
  roots.push(d);
  try {
    writeFileSync(join(d, 'c'), '');
    symlinkSync(join(d, 'c'), join(d, 'l'));
    return true;
  } catch {
    return false;
  }
})();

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

async function setup(opts: { chosenRoots?: string[]; packaged?: boolean } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'pos-sec-n11-'));
  roots.push(root);
  const outside = join(root, 'ailleurs');
  mkdirSync(outside, { recursive: true });
  const [mainSide, backendSide] = pair();
  let built: BackendApp | null = null;
  serveBackend(backendSide, {
    build: (init, deps) => (built = new BackendApp({ ...init, codeRequirement: 'off', vault: deps.vault, printer: deps.printer, keyCipher: deps.keyCipher })),
    exit: () => undefined,
  });
  const dialogs: Dialogs = { open: null, save: null, directory: null, confirm: false, confirmed: [] };
  const hostHandlers: Record<string, (p: unknown) => unknown> = {
    'shell.chooseFile': () => dialogs.open,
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
  const created = await invoke('workspace.create', { directory: join(root, 'workspaces', 'Essai'), name: 'Essai', password: 'mot-de-passe-solide-1' });
  expect(created.ok).toBe(true);
  const projectId = (await built!.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
  const make = (name: string, body = 'Contenu de la note') => {
    const p = join(outside, name);
    writeFileSync(p, body);
    return p;
  };
  return { root, outside, dialogs, invoke, projectId, make, app: () => built!, client };
}

const notChosen = (r: ApiResponse) => !r.ok && r.error.code === 'FORBIDDEN' && (r.error.details as { reason?: string }).reason === 'path_not_chosen';

describe('SEC-N11 — chemins hors de l’espace, partie locale servie à part', () => {
  it('import d’un document : refusé sans fenêtre (rien créé) ; accepté après « Ouvrir » ; un appel interne n’est pas gardé', async () => {
    const s = await setup();
    const note = s.make('note.txt');
    const refused = await s.invoke('documents.importFile', { projectId: s.projectId, typeKey: 'document', sourcePath: note, title: 'Note' });
    expect(notChosen(refused)).toBe(true);
    expect(refused).toMatchObject({ error: { details: { key: 'sourcePath', path: note, access: 'read' } } });
    expect(await s.app().call('documents.list', { projectId: s.projectId })).toEqual([]);

    s.dialogs.open = note;
    expect(await s.invoke('shell.chooseFile', { title: 'Choisir' })).toEqual({ ok: true, data: note });
    const ok = await s.invoke('documents.importFile', { projectId: s.projectId, typeKey: 'document', sourcePath: note, title: 'Note' });
    expect(ok.ok).toBe(true);
    // Autre fichier du même dossier : jamais choisi, refusé.
    const other = s.make('autre.txt');
    expect(notChosen(await s.invoke('documents.importFile', { projectId: s.projectId, typeKey: 'document', sourcePath: other, title: 'Autre' }))).toBe(true);
    // Appel interne d'un module (pas l'écran) : la garde ne s'applique pas.
    await expect(s.app().call('documents.importFile', { projectId: s.projectId, typeKey: 'document', sourcePath: other, title: 'Interne' })).resolves.toBeTruthy();
    await s.client.shutdown();
  });

  it.skipIf(!linkSupported)('lien symbolique choisi : refusé avec un message clair, rien n’est lu ni créé', async () => {
    const s = await setup();
    const secret = s.make('secret.txt', 'motsecret');
    const link = join(s.outside, 'lien.txt');
    symlinkSync(secret, link);
    s.dialogs.open = link;
    await s.invoke('shell.chooseFile', {});
    const r = await s.invoke('documents.importFile', { projectId: s.projectId, typeKey: 'document', sourcePath: link, title: 'Lien' });
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION', message: LINK_REFUSAL(link) } });
    expect(await s.app().call('documents.list', { projectId: s.projectId })).toEqual([]);
    await s.client.shutdown();
  });

  it('sauvegarde : destination non choisie refusée (aucun fichier écrit) ; « Enregistrer sous » : écrite une fois, la seconde fois refusée', async () => {
    const s = await setup();
    const dest = join(s.outside, 'copie.posbackup');
    const params = { destination: dest, password: 'mot-de-passe-sauvegarde-1' };
    expect(notChosen(await s.invoke('backup.create', params))).toBe(true);
    expect(existsSync(dest)).toBe(false);
    s.dialogs.save = dest;
    await s.invoke('shell.chooseSaveFile', {});
    const first = await s.invoke('backup.create', params);
    expect(first.ok).toBe(true);
    expect(existsSync(dest)).toBe(true);
    // Usage unique : réécrire au même endroit demande un nouveau choix.
    expect(notChosen(await s.invoke('backup.create', params))).toBe(true);
    // Le fichier écrit se relit (contrôle de la sauvegarde) le temps de l'accord.
    const inspected = await s.invoke('backup.inspect', { path: dest, password: 'mot-de-passe-sauvegarde-1' });
    expect(inspected.ok).toBe(true);
    await s.client.shutdown();
  });

  it('extensions : inspection d’un fichier non choisi refusée ; après « Ouvrir », jugée sur son contenu', async () => {
    const s = await setup();
    const ext = s.make('extension.posext', 'pas une extension');
    expect(notChosen(await s.invoke('extensions.inspect', { path: ext }))).toBe(true);
    expect(notChosen(await s.invoke('extensions.install', { path: ext, checksum: 'a'.repeat(64) }))).toBe(true);
    s.dialogs.open = ext;
    await s.invoke('shell.chooseFile', {});
    const r = await s.invoke('extensions.inspect', { path: ext });
    expect(notChosen(r)).toBe(false);
    await s.client.shutdown();
  });

  it('imports : dossier non choisi refusé ; dossier choisi couvre son contenu ; dossier des documents réglé seulement s’il est choisi', async () => {
    const s = await setup();
    const dir = join(s.outside, 'a-importer');
    mkdirSync(dir);
    writeFileSync(join(dir, 'a.txt'), 'a');
    expect(notChosen(await s.invoke('imports.scanDocuments', { projectId: s.projectId, directory: dir }))).toBe(true);
    expect(notChosen(await s.invoke('documents.setFolder', { folderPath: dir }))).toBe(true);
    s.dialogs.directory = dir;
    await s.invoke('shell.chooseDirectory', { purpose: 'importDocuments' });
    expect(notChosen(await s.invoke('imports.scanDocuments', { projectId: s.projectId, directory: dir }))).toBe(false);
    expect((await s.invoke('documents.importFile', { projectId: s.projectId, typeKey: 'document', sourcePath: join(dir, 'a.txt'), title: 'A' })).ok).toBe(true);
    await s.client.shutdown();
  });

  it('SAP-03 : le dossier choisi ne vaut que pour le geste annoncé (import : lecture ; dossier des documents : réglage)', async () => {
    const s = await setup();
    const dir = join(s.outside, 'geste');
    mkdirSync(dir);
    s.dialogs.directory = dir;
    expect((await s.invoke('shell.chooseDirectory', { title: 'Dossier des documents existants', purpose: 'importDocuments' })).ok).toBe(true);
    expect(notChosen(await s.invoke('imports.scanDocuments', { projectId: s.projectId, directory: dir }))).toBe(false);
    expect(notChosen(await s.invoke('documents.setFolder', { folderPath: dir }))).toBe(true);
    expect(notChosen(await s.invoke('techlog.export', { path: join(dir, 'journal.txt') }))).toBe(true);
    const other = join(s.outside, 'espace-parent');
    mkdirSync(other);
    s.dialogs.directory = other;
    await s.invoke('shell.chooseDirectory', { purpose: 'workspaceLocation' });
    expect(notChosen(await s.invoke('imports.scanDocuments', { projectId: s.projectId, directory: other }))).toBe(true);
    await s.invoke('shell.chooseDirectory', { purpose: 'documentsFolder' });
    expect(notChosen(await s.invoke('documents.setFolder', { folderPath: other }))).toBe(false);
    // Geste inconnu : refusé par le contrat, aucun accord.
    expect((await s.invoke('shell.chooseDirectory', { purpose: 'tout' })).ok).toBe(false);
    await s.client.shutdown();
  });

  it('chemin tapé : confirmé par le principal (« Autoriser »), l’appel rejoué passe ; « Annuler » : toujours refusé', async () => {
    const s = await setup();
    const typed = s.make('tape.txt');
    const params = { projectId: s.projectId, typeKey: 'document', sourcePath: typed, title: 'Tapé' };
    s.dialogs.confirm = false;
    expect(await s.invoke('shell.confirmPath', { path: typed, access: 'read' })).toEqual({ ok: true, data: { confirmed: false, path: typed } });
    expect(notChosen(await s.invoke('documents.importFile', params))).toBe(true);
    s.dialogs.confirm = true;
    await s.invoke('shell.confirmPath', { path: typed, access: 'read' });
    expect((await s.invoke('documents.importFile', params)).ok).toBe(true);
    expect(s.dialogs.confirmed).toEqual([
      { path: typed, access: 'read' },
      { path: typed, access: 'read' },
    ]);
    await s.client.shutdown();
  });

  it('fichier de l’espace ouvert : permis sans fenêtre (pièce d’une version jointe à une réunion)', async () => {
    const s = await setup();
    const inside = join(s.root, 'workspaces', 'Essai', 'piece.txt');
    writeFileSync(inside, 'dans l’espace');
    const r = await s.invoke('documents.inspectFile', { sourcePath: inside });
    expect(notChosen(r)).toBe(false);
    await s.client.shutdown();
  });

  it('aiguillage d’essai (racines tenues pour choisies) : honoré sur les sources, ignoré en empaqueté', async () => {
    const s = await setup({ chosenRoots: [tmpdir()] });
    const note = s.make('libre.txt');
    expect((await s.invoke('documents.importFile', { projectId: s.projectId, typeKey: 'document', sourcePath: note, title: 'Libre' })).ok).toBe(true);
    await s.client.shutdown();
    const packaged = await setup({ chosenRoots: [tmpdir()], packaged: true });
    const other = packaged.make('libre.txt');
    expect(notChosen(await packaged.invoke('documents.importFile', { projectId: packaged.projectId, typeKey: 'document', sourcePath: other, title: 'Libre' }))).toBe(true);
    await packaged.client.shutdown();
    declarePackaged(false);
  });

  it('connexion : fichier d’échange non choisi refusé ; le fichier déjà réglé d’une connexion est reconnu sans question', async () => {
    const s = await setup();
    const csv = join(s.outside, 'suivi.csv');
    const spreadsheet = { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' }] };
    const create = { projectId: s.projectId, kind: 'spreadsheet', label: 'Suivi', filePath: csv, spreadsheet };
    expect(notChosen(await s.invoke('connectors.create', create))).toBe(true);
    expect(notChosen(await s.invoke('connectors.inspect', { projectId: s.projectId, typeKey: 'action', filePath: csv }))).toBe(true);
    // Connexion réglée (ici par un appel interne) : son fichier est connu ; un autre fichier ne l'est pas.
    const c = await s.app().call('connectors.create', create as never);
    expect(notChosen(await s.invoke('connectors.inspect', { projectId: s.projectId, typeKey: 'action', filePath: csv }))).toBe(false);
    expect((await s.invoke('connectors.update', { id: c.id, rev: c.rev, label: 'Suivi 2', filePath: csv })).ok).toBe(true);
    const fresh = await s.app().call('connectors.get', { id: c.id });
    expect(notChosen(await s.invoke('connectors.update', { id: c.id, rev: fresh.rev, filePath: join(s.outside, 'autre.csv') }))).toBe(true);
    await s.client.shutdown();
  });

  it('segment « .. » refusé (VALIDATION) même quand le chemin replié tombe dans l’espace ; rien n’est lu', async () => {
    const s = await setup();
    const ws = join(s.root, 'workspaces', 'Essai');
    const r = await s.invoke('documents.inspectFile', { sourcePath: `${ws}/sous/../piece.txt` });
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION', details: { dotdot: true } } });
    await s.client.shutdown();
  });

  it('autre espace ouvert : les chemins choisis pour le précédent ne valent plus', async () => {
    const s = await setup();
    const note = s.make('choisi-avant.txt');
    s.dialogs.open = note;
    await s.invoke('shell.chooseFile', {});
    const created = await s.invoke('workspace.create', { directory: join(s.root, 'workspaces', 'Second'), name: 'Second', password: 'mot-de-passe-solide-2' });
    expect(created.ok).toBe(true);
    const projectId = (await s.app().call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' })).id;
    expect(notChosen(await s.invoke('documents.importFile', { projectId, typeKey: 'document', sourcePath: note, title: 'Note' }))).toBe(true);
    await s.client.shutdown();
  });
});
