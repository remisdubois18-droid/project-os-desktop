/**
 * FIN-A (UC-42) dans l'application assemblée : **deux applications Electron réelles** (deux bacs à sable, deux espaces) et un
 * **vrai point** (processus séparé, boucle locale).
 * - F2 : un fichier joint à une carte du poste A est déposé au point, reçu et posé sur le poste B (octets identiques sur le disque de B).
 * - F1 : la page « Point de synchronisation » de chaque poste montre « Fichiers » du dernier cycle, en phrases, sans « (s) ».
 * - C1 : le même compte sur un second poste retrouve ses projets (premier essai) ; un compte en lecture les retrouve aussi, mais
 *   son écriture est refusée (second essai).
 * Limites dites : Linux, une seule machine (deux postes simulés), point en boucle locale, pas de Windows ; coffre de l'application
 * remplacé par le coffre d'essai (`ensureTestVault`), comme les autres parcours à point réel.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { ensureTestVault, launch, passerEnEquipe, prendreCompte, sandbox, type Sandbox } from './app';
import { archiveInitiale } from './helpers/archive-initiale';

test.describe.configure({ mode: 'serial' });

const BOOTSTRAP = 'jeton-amorcage-e2e-fin-a-0123456789';
const PIECE = 'PIÈCE JOINTE DU POSTE A — FIN-A';
const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

const invoke = <T = unknown>(page: Page, method: string, params?: unknown): Promise<T> =>
  page.evaluate(async ([m, p]) => {
    const r = await (globalThis as unknown as { projectOs: { invoke(method: string, params?: unknown): Promise<{ ok: boolean; data?: unknown; error?: { code: string; message: string } }> } }).projectOs.invoke(m, p);
    if (!r.ok) throw new Error(`${m} → ${r.error?.code} : ${r.error?.message}`);
    return r.data as T;
  }, [method, params] as const);

const children: ChildProcess[] = [];
test.afterAll(() => {
  for (const c of children) c.kill('SIGKILL');
});

/** Point de synchronisation réel (processus séparé) amorcé sur l'archive donnée ; rend son port. */
function startPoint(root: string, archive: string): Promise<number> {
  const script = join(root, 'sync-server.cjs');
  buildSync({ entryPoints: [resolve('src/backend/sync-server/main.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: script, logLevel: 'error' });
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [script], {
      // Windows : redondant sous Node (libuv recopie du parent SYSTEMROOT, TEMP, PATH, USERPROFILE, WINDIR… quand l'environnement fourni ne les contient pas) ; explicite par prudence.
      env: { PATH: process.env.PATH ?? '', ...(process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot ?? '', TEMP: process.env.TEMP ?? '', TMP: process.env.TMP ?? '' } : {}), POS_SYNC_TOKEN: BOOTSTRAP, POS_SYNC_DATA: join(root, 'point'), POS_SYNC_ARCHIVE: archive },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    children.push(child);
    let output = '';
    const onData = (d: Buffer) => {
      output += String(d);
      const m = /LISTENING (\d+)/.exec(output);
      if (m) done(Number(m[1]));
    };
    child.stdout!.on('data', onData);
    child.stderr!.on('data', onData);
    child.on('exit', (code) => fail(new Error(`point arrêté (${code}) : ${output}`)));
  });
}

/** Poste A : espace d'équipe, projet Alpha avec une carte, compte « Lou » en lecture ; point réel et A inscrit (titulaire : la propriétaire). */
async function posteA(s: Sandbox) {
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  const alpha = await invoke<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const card = await invoke<{ id: string }>(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Préparer le comité' });
  await nav(page, 'Membres et rôles');
  await passerEnEquipe(page);
  const lou = await invoke<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const reader = await invoke<{ id: string }>(page, 'access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await invoke(page, 'access.assign', { accountId: lou.id, roleId: reader.id, scope: { kind: 'workspace' } });
  const accounts = await invoke<{ id: string; name: string }[]>(page, 'access.accounts');
  const owner = accounts.find((a) => a.name === 'Camille Test')!;
  const archive = join(s.root, 'etat-initial.zip');
  await archiveInitiale(page, archive);
  const port = await startPoint(s.root, archive);
  const url = `http://127.0.0.1:${port}`;
  await ensureTestVault(page);
  await invoke(page, 'sync.configure', { url, profile: 'poste' });
  const ownerToken = (await invoke<{ token: string }>(page, 'sync.issueAccountToken', { accountId: owner.id, bootstrapToken: BOOTSTRAP })).token;
  await invoke(page, 'sync.setToken', { token: ownerToken });
  await invoke(page, 'sync.register');
  return { app, page, url, alpha, card, owner, lou, ownerToken, issue: async (accountId: string) => (await invoke<{ token: string }>(page, 'sync.issueAccountToken', { accountId, bootstrapToken: BOOTSTRAP })).token };
}

async function filesCard(page: Page) {
  await nav(page, 'Point de synchronisation');
  const card = page.getByTestId('sync-files');
  await expect(card.getByRole('heading', { name: 'Fichiers' })).toBeVisible();
  return card;
}

test('F2 + F1 + C1 : le même compte sur un second poste retrouve ses projets ; le fichier joint déposé sur A est reçu et posé sur B ; la page Synchronisation le dit', async () => {
  test.setTimeout(300_000);
  const sA = sandbox();
  const sB = sandbox();
  const a = await posteA(sA);
  let appB: ElectronApplication | null = null;
  try {
    const source = join(sA.root, 'compte-rendu.txt');
    writeFileSync(source, PIECE);
    await invoke(a.page, 'cardfile.add', { itemId: a.card.id, sourcePath: source });
    await invoke(a.page, 'sync.syncNow');
    // A : dépôt dit à l'écran.
    const onA = await filesCard(a.page);
    await expect(onA).toContainText('1 fichier joint déposé au point.');
    await expect(onA).not.toContainText('(s)');

    // B : même compte (la propriétaire) sur un second poste, jeton du compte.
    const b = await launch(sB);
    appB = b.app;
    await ensureTestVault(b.page);
    await invoke(b.page, 'sync.join', { url: a.url, profile: 'poste', token: a.ownerToken, directory: join(sB.workspaces, 'Rejoint') });
    await prendreCompte(b.page, 'Camille Test', 'code-camille');
    await invoke(b.page, 'sync.syncNow');
    // C1 : ses projets sont retrouvés.
    await expect.poll(async () => (await invoke<{ name: string }[]>(b.page, 'projects.list', {})).map((p) => p.name), { timeout: 30_000 }).toEqual(['Alpha']);
    // F2 : le fichier est sur le disque de B (octets identiques) et dans la liste des pièces de la carte.
    type Piece = { fileName: string; state: string; contentHere: boolean; absolutePath: string | null };
    const pieces = async () => (await invoke<{ files: Piece[] }>(b.page, 'cardfile.list', { itemId: a.card.id })).files;
    await expect.poll(async () => (await pieces()).map((f) => [f.fileName, f.state, f.contentHere]), { timeout: 30_000 }).toEqual([['compte-rendu.txt', 'available', true]]);
    const placed = (await pieces())[0]!.absolutePath!;
    expect(placed.startsWith(join(sB.workspaces, 'Rejoint'))).toBe(true);
    expect(existsSync(placed)).toBe(true);
    expect(readFileSync(placed, 'utf8')).toBe(PIECE);

    // F1 : la page de B montre la réception du dernier cycle qui a reçu le fichier.
    const onB = await filesCard(b.page);
    await expect(onB).toContainText('1 fichier joint reçu du point.');
    await expect(onB).not.toContainText('(s)');
  } finally {
    await appB?.close();
    await a.app.close();
  }
});

test('C1 : un compte en lecture retrouve ses projets sur un second poste, son écriture est refusée', async () => {
  test.setTimeout(300_000);
  const sA = sandbox();
  const sB = sandbox();
  const a = await posteA(sA);
  let appB: ElectronApplication | null = null;
  try {
    const b = await launch(sB);
    appB = b.app;
    await ensureTestVault(b.page);
    await invoke(b.page, 'sync.join', { url: a.url, profile: 'poste', token: await a.issue(a.lou.id), directory: join(sB.workspaces, 'Rejoint') });
    await prendreCompte(b.page, 'Lou', 'code-lou');
    await invoke(b.page, 'sync.syncNow');
    await expect.poll(async () => (await invoke<{ name: string }[]>(b.page, 'projects.list', {})).map((p) => p.name), { timeout: 30_000 }).toEqual(['Alpha']);
    // Écriture refusée : création de carte et ajout d'un fichier joint.
    await expect(invoke(b.page, 'items.create', { projectId: a.alpha.id, typeKey: 'action', title: 'Carte de Lou' })).rejects.toThrow(/items\.create → FORBIDDEN/);
    const source = join(sB.root, 'lou.txt');
    writeFileSync(source, 'fichier de Lou');
    await expect(invoke(b.page, 'cardfile.add', { itemId: a.card.id, sourcePath: source })).rejects.toThrow(/cardfile\.add → FORBIDDEN/);
    expect((await invoke<{ name: string }[]>(b.page, 'projects.list', {})).map((p) => p.name)).toEqual(['Alpha']);
  } finally {
    await appB?.close();
    await a.app.close();
  }
});
