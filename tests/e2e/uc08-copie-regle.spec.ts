/**
 * Fiche `uc08-visibilite`, tranche T0 (UC-08) — témoin du poste à copie : Lou lit, sur tout l'espace, les éléments dont
 * elle est responsable (règle « @moi »). Avec un point de synchronisation réel, son poste (second poste, jeton de son
 * compte) reçoit Alpha en copie partielle. T0 ne change aucun appel : la page du projet copié doit rester rendue
 * (bandeau de copie, son action, pas celle de Dan), sans le message de lecture limitée ni chargement sans fin, avant et
 * après une nouvelle synchronisation. Garde : vert avant T0 et après.
 *
 * Les réalignements (`sync.realigned`, rendus par `sync.syncNow`) sont consignés dans le rapport de l'essai, sans être
 * assertés (constat CS-1 corrigé ; fiche §1.7).
 * Même harnais que `copie-partielle.spec.ts`.
 */
import { expect, test, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { ensureTestVault, launch, sandbox } from './app';
import { CODE_ESSAI } from './helpers/compte-equipe';
import { archiveInitiale } from './helpers/archive-initiale';

const BOOTSTRAP = 'jeton-amorcage-e2e-uc08-0123456789';
const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

/** Appel de l'API interne par le pont — même contrat que les écrans. */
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

/** Lance le point de synchronisation réel (processus séparé, boucle locale) sur l'archive donnée ; rend son port. */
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

/** Témoin : la page du projet copié est rendue, sans message de lecture limitée ni chargement qui dure. */
async function copyPageRendered(page: Page): Promise<void> {
  await nav(page, 'Projets');
  const card = page.locator('.project-card', { hasText: 'Alpha' });
  await expect(card).toContainText('Copie partielle');
  await card.click();
  const project = page.locator('.page-project');
  await expect(project).toHaveAttribute('data-partial', 'copy');
  await expect(page.getByRole('note', { name: 'Vue partielle' })).toContainText('Copie partielle — lecture seule');
  await expect(project).toContainText('Action de Lou');
  await expect(project).not.toContainText('Action de Dan');
  await expect(project).not.toContainText('Décision secrète');
  await page.waitForTimeout(3000);
  await expect(page.getByTestId('partial-read-notice')).toHaveCount(0);
  await expect(page.locator('.page .spinner')).toHaveCount(0);
  await expect(page.getByTestId('list-refused-notice')).toHaveCount(0);
}

test('poste à copie, lecture à règle « @moi » : la page du projet copié reste rendue avant et après synchronisation', async () => {
  test.setTimeout(180_000);
  // Poste A : espace d'équipe, Alpha avec l'action de Lou, celle de Dan et une décision ; Lou lit « @moi » sur l'espace.
  const sA = sandbox();
  const { app: appA, page: pageA } = await launch(sA);
  await pageA.getByLabel('Nom de l’espace').fill('Équipe');
  await pageA.getByLabel('Dossier de l’espace').fill(join(sA.workspaces, 'Equipe'));
  await pageA.getByLabel('Votre nom').fill('Camille Test');
  await pageA.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(pageA.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const alpha = await invoke<{ id: string }>(pageA, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  await invoke(pageA, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action de Lou', fields: { responsable: 'Lou' } });
  await invoke(pageA, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action de Dan', fields: { responsable: 'Dan' } });
  await invoke(pageA, 'items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Décision secrète' });
  await invoke(pageA, 'access.enableTeam', { confirm: true });
  const lou = await invoke<{ id: string }>(pageA, 'access.createAccount', { name: 'Lou' });
  const role = await invoke<{ id: string }>(pageA, 'access.createRole', {
    name: 'Mes éléments',
    permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' }, rule: { op: 'eq', field: 'responsable', value: '@moi' } }],
  });
  await invoke(pageA, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });

  // Point réel amorcé sur l'état courant ; jeton de compte pour Lou.
  const archive = join(sA.root, 'etat-initial.zip');
  await archiveInitiale(pageA, archive);
  const port = await startPoint(sA.root, archive);
  await invoke(pageA, 'sync.configure', { url: `http://127.0.0.1:${port}`, profile: 'poste' });
  const issued = await invoke<{ token: string }>(pageA, 'sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOTSTRAP });

  // Poste B : rejoint l'équipe avec le jeton de Lou — Alpha arrive en copie partielle.
  const sB = sandbox();
  const { app: appB, page: pageB } = await launch(sB);
  const realigned: boolean[] = [];
  try {
    await ensureTestVault(pageB);
    await invoke(pageB, 'sync.join', { url: `http://127.0.0.1:${port}`, profile: 'poste', token: issued.token, directory: join(sB.workspaces, 'Rejoint') });
    realigned.push((await invoke<{ realigned?: boolean }>(pageB, 'sync.syncNow')).realigned === true);
    const status = await invoke<{ selectableAccounts: { id: string; name: string }[] }>(pageB, 'access.status');
    // Lou est le titulaire du jeton du point confirmé : il prend son compte sans invitation (D-G), code personnel posé.
    await invoke(pageB, 'access.claimAccount', { accountId: status.selectableAccounts.find((a) => a.name === 'Lou')!.id, secret: CODE_ESSAI });
    await expect.poll(async () => (await invoke<{ copy?: true }[]>(pageB, 'projects.list', {})).filter((p) => p.copy).length, { timeout: 30_000 }).toBe(1);

    // Témoin avant la nouvelle synchronisation.
    await copyPageRendered(pageB);

    // Nouvelle synchronisation (réalignement possible) : le témoin reste vert.
    realigned.push((await invoke<{ realigned?: boolean }>(pageB, 'sync.syncNow')).realigned === true);
    await copyPageRendered(pageB);
  } finally {
    // Consigné, non asserté (fiche §1.7) : nombre de synchronisations qui ont réaligné la copie.
    const n = realigned.filter(Boolean).length;
    test.info().annotations.push({ type: 'sync.realigned', description: `${n} sur ${realigned.length} synchronisation(s)` });
    console.log(`uc08-copie-regle : sync.realigned ${n} sur ${realigned.length} synchronisation(s)`);
    await appB.close();
    await appA.close();
  }
});
