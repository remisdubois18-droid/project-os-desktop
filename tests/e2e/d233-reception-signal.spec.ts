/**
 * D233-RECEPTION-SIGNAL (UC-42, UC-26 ; décision du propriétaire du 2026-11-15, D-226 point 13, option (a) : « un signal à
 * l’écran, sans jamais refuser l’opération reçue ») dans l'application assemblée : **deux applications Electron réelles** (deux
 * bacs à sable, deux espaces) et un **vrai point** (processus séparé, boucle locale).
 * 1. A dépose une version de document (v1) ; B la reçoit et la pose.
 * 2. Sur B, le dossier du document est remplacé par un lien ; A dépose une version v2.
 * 3. « Synchroniser maintenant » sur B : B liste les deux versions (rien n'est refusé), le bandeau « Versions reçues non posées ou
 *    non vérifiées » dit « 2 versions reçues (document ou modèle) ne sont pas posées à leur place », aucun mot proscrit, le dossier
 *    visé par le lien reste vide.
 * 4. Lien retiré, nouveau clic : le bandeau disparaît, les deux fichiers sont posés.
 * Limites dites : Linux, une seule machine, point en boucle locale, pas de Windows ; l'écran après un redémarrage n'est pas rejoué
 * (le compte relu après réouverture l'est par l'essai d'intégration). Coffre de l'application remplacé par le coffre d'essai.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { noteMethod, NOTE_METHOD_KEY } from '../fixtures/documents/method';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { ensureTestVault, launch, passerEnEquipe, prendreCompte, sandbox, type Sandbox } from './app';
import { motsInterdits } from './helpers/w4-3-mots';

test.describe.configure({ mode: 'serial' });

const BOOTSTRAP = 'jeton-amorcage-e2e-d233-0123456789';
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

/** Poste A : espace d'équipe, projet « Archives » (méthode de documents), point réel, A inscrit (titulaire : la propriétaire). */
async function posteA(s: Sandbox) {
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await invoke(page, 'methods.importDefinition', { definition: noteMethod() });
  const archives = await invoke<{ id: string }>(page, 'projects.create', { name: 'Archives', code: 'ARC', methodKey: NOTE_METHOD_KEY });
  await nav(page, 'Membres et rôles');
  await passerEnEquipe(page);
  const accounts = await invoke<{ id: string; name: string }[]>(page, 'access.accounts');
  const owner = accounts.find((a) => a.name === 'Camille Test')!;
  const archive = join(s.root, 'etat-initial.zip');
  await invoke(page, 'backup.create', { destination: archive });
  const port = await startPoint(s.root, archive);
  const url = `http://127.0.0.1:${port}`;
  await ensureTestVault(page);
  await invoke(page, 'sync.configure', { url, profile: 'poste' });
  const ownerToken = (await invoke<{ token: string }>(page, 'sync.issueAccountToken', { accountId: owner.id, bootstrapToken: BOOTSTRAP })).token;
  await invoke(page, 'sync.setToken', { token: ownerToken });
  await invoke(page, 'sync.register');
  return { app, page, url, archives, ownerToken };
}

type Detail = { item: { id: string }; versions: { version: number; absolutePath: string; relativePath: string }[] };

test('D233 : un dossier du chemin remplacé par un lien — le bandeau dit 2 versions reçues non posées, rien n’est refusé ; lien retiré, le bandeau disparaît et tout est posé', async () => {
  test.setTimeout(300_000);
  const sA = sandbox();
  const sB = sandbox();
  const a = await posteA(sA);
  let appB: ElectronApplication | null = null;
  try {
    // 1. A dépose la version 1 d'un document ; B la reçoit et la pose.
    const v1 = writeDocx(join(sA.root, 'note-v1.docx'), p('Première rédaction'));
    const v2 = writeDocx(join(sA.root, 'note-v2.docx'), p('Seconde rédaction'));
    const doc = await invoke<Detail>(a.page, 'documents.importFile', { projectId: a.archives.id, typeKey: 'note', sourcePath: v1, title: 'Note de cadrage' });
    await invoke(a.page, 'sync.syncNow');
    const b = await launch(sB);
    appB = b.app;
    await ensureTestVault(b.page);
    await invoke(b.page, 'sync.join', { url: a.url, profile: 'poste', token: a.ownerToken, directory: join(sB.workspaces, 'Rejoint') });
    await prendreCompte(b.page, 'Camille Test', 'code-camille');
    await invoke(b.page, 'sync.syncNow');
    const versionsOnB = async () => (await invoke<Detail>(b.page, 'documents.get', { documentId: doc.item.id })).versions;
    await expect.poll(async () => (await versionsOnB()).length, { timeout: 30_000 }).toBe(1);
    const first = (await versionsOnB())[0]!;
    await expect.poll(() => existsSync(first.absolutePath), { timeout: 30_000 }).toBe(true);
    expect(readFileSync(first.absolutePath).length).toBeGreaterThan(0);

    // 2. Sur B, le dossier du document (parent du dossier des versions) devient un lien vers un dossier hors de l'espace.
    const docDir = dirname(dirname(first.absolutePath));
    expect(docDir.startsWith(join(sB.workspaces, 'Rejoint'))).toBe(true);
    const outside = join(sB.root, 'ailleurs');
    mkdirSync(outside);
    renameSync(docDir, join(sB.root, 'dossier-mis-de-cote'));
    symlinkSync(outside, docDir, 'junction');

    // 3. Version 2 sur A, puis « Synchroniser maintenant » sur B (l'écran).
    await invoke(a.page, 'documents.importVersion', { documentId: doc.item.id, sourcePath: v2, note: 'Seconde version' });
    await invoke(a.page, 'sync.syncNow');
    await nav(b.page, 'Point de synchronisation');
    await b.page.getByRole('button', { name: 'Synchroniser maintenant' }).click();
    const card = b.page.getByTestId('sync-files');
    const banner = card.getByRole('note', { name: 'Versions reçues non posées ou non vérifiées' });
    await expect(banner).toBeVisible({ timeout: 60_000 });
    await expect(banner).toContainText('2 versions reçues (document ou modèle) ne sont pas posées à leur place');
    expect((await banner.innerText()).trim().startsWith('2 versions reçues (document ou modèle) ne sont pas posées à leur place')).toBe(true);
    expect(motsInterdits(await card.innerText())).toEqual([]);
    // Rien n'est refusé : B liste les deux versions (la modification reçue est gardée) ; rien n'est écrit à travers le lien.
    await expect.poll(async () => (await versionsOnB()).map((v) => v.version), { timeout: 30_000 }).toEqual([1, 2]);
    expect(readdirSync(outside)).toEqual([]);

    // 4. Lien retiré, nouveau clic : le bandeau disparaît et les deux fichiers sont posés.
    unlinkSync(docDir);
    renameSync(join(sB.root, 'dossier-mis-de-cote'), docDir);
    // Le dossier remis contient déjà v1 ; v2 n'y est pas : posée au cycle suivant.
    await b.page.getByRole('button', { name: 'Synchroniser maintenant' }).click();
    await expect(banner).toBeHidden({ timeout: 60_000 });
    const after = await versionsOnB();
    expect(after).toHaveLength(2);
    for (const v of after) {
      await expect.poll(() => existsSync(v.absolutePath), { timeout: 30_000 }).toBe(true);
    }
    expect(readdirSync(outside)).toEqual([]);
  } finally {
    await appB?.close();
    await a.app.close();
  }
});
