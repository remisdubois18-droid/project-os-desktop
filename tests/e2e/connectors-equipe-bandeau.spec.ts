/**
 * Tranche CF-E0 (fiche `connecteurs-familles` v11 ; D-CF-6 = B du 18 octobre 2026 : « d'ici là, limite affichée ») —
 * bandeau d'équipe des connecteurs dans l'application assemblée, avec un point de synchronisation réel et un second poste
 * qui rejoint l'équipe (même harnais que `copie-partielle.spec.ts`).
 *
 * Le compte de Bob a le rôle « groupes » (groupes `projects`, `items`, `connectors`, **sans** la nature « lecture »,
 * attribué sur l'espace) : `sync.status` ne lui est pas permis, `sync.node` l'est toujours. Le poste B est inscrit
 * (`registered`) : le texte « point » doit s'afficher dans les trois emplacements (synchronisation, politique,
 * messagerie), avec la phrase du tableur pour une connexion de tableur, sans elle pour la messagerie. Un branchement sur
 * `sync.status` seul n'afficherait rien pour ce compte : cet essai échoue alors (sonde H1, W0 de la fiche).
 */
import { expect, test, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { ensureTestVault, launch, prendreCompte, sandbox, shot } from './app';
import { archiveInitiale } from './helpers/archive-initiale';

const BOOTSTRAP = 'jeton-amorcage-e2e-cf-e0-0123456789';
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

const POINT_SYNC = 'Ce poste se synchronise avec un point. Ce que cette synchronisation crée ou modifie reste sur ce poste : rien n’est envoyé au point.';
const SPREADSHEET = 'Un fichier relié depuis plusieurs postes peut porter des références écrites ailleurs.';
const POINT_MAIL = 'Ce poste se synchronise avec un point. Les comptes de messagerie et les propositions créés ici restent sur ce poste : rien n’est envoyé au point.';

test('bandeau d’équipe des connecteurs : texte « point » dans les trois emplacements pour un rôle sans accès à sync.status', async () => {
  test.setTimeout(120_000);
  // Poste A : espace d'équipe, projet Alpha, compte Bob au rôle « groupes ».
  const sA = sandbox();
  const { app: appA, page: pageA } = await launch(sA);
  await pageA.getByLabel('Nom de l’espace').fill('Équipe');
  await pageA.getByLabel('Dossier de l’espace').fill(join(sA.workspaces, 'Equipe'));
  await pageA.getByLabel('Votre nom').fill('Camille Test');
  await pageA.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(pageA.locator('.sidebar-ws-name')).toHaveText('Équipe');
  const alpha = await invoke<{ id: string }>(pageA, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const before = await invoke<{ ref: string; title: string }>(pageA, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Avant équipe', fields: {} });
  await invoke(pageA, 'access.enableTeam', { confirm: true, accountName: 'Camille Test' });
  const bob = await invoke<{ id: string }>(pageA, 'access.createAccount', { name: 'Bob' });
  const groupes = await invoke<{ id: string }>(pageA, 'access.createRole', {
    name: 'Groupes',
    permissions: ['projects', 'items', 'connectors'].map((group) => ({ grant: { kind: 'group', group }, scope: { kind: 'workspace' } })),
  });
  // Attribué sur l'espace : la page « Connecteurs » liste les connexions sans projet choisi (`connectors.list` exige
  // alors une permission sur tout l'espace) ; `sync.status` reste refusé (ni groupe `sync`, ni nature « lecture »).
  await invoke(pageA, 'access.assign', { accountId: bob.id, roleId: groupes.id, scope: { kind: 'workspace' } });

  // Point réel amorcé sur l'état courant ; jeton de compte pour Bob.
  const archive = join(sA.root, 'etat-initial.zip');
  await archiveInitiale(pageA, archive);
  const port = await startPoint(sA.root, archive);
  await invoke(pageA, 'sync.configure', { url: `http://127.0.0.1:${port}`, profile: 'poste' });
  const issued = await invoke<{ token: string }>(pageA, 'sync.issueAccountToken', { accountId: bob.id, bootstrapToken: BOOTSTRAP });

  // Poste B : rejoint l'équipe avec le jeton de Bob (poste inscrit).
  const sB = sandbox();
  const { app: appB, page: pageB } = await launch(sB);
  try {
    await ensureTestVault(pageB);
    await invoke(pageB, 'sync.join', { url: `http://127.0.0.1:${port}`, profile: 'poste', token: issued.token, directory: join(sB.workspaces, 'Rejoint') });
    await invoke(pageB, 'sync.syncNow');
    await prendreCompte(pageB, 'Bob', 'code-bob');
    // Préconditions : poste inscrit ; `sync.status` non permis au compte (l'écran ne l'appelle donc pas).
    expect((await invoke<{ state: string }>(pageB, 'sync.node')).state).toBe('registered');
    const mine = await invoke<{ capabilities: { method: string; decision: string }[] }>(pageB, 'access.myPermissions', {});
    expect(['always', 'granted']).not.toContain(mine.capabilities.find((x) => x.method === 'sync.status')?.decision);

    // Connexion de tableur créée sur B par Bob (fichier local au poste).
    const file = join(sB.root, 'suivi.csv');
    writeFileSync(file, CSV_BOM + csvLines([['Référence', 'Titre'], [before.ref, before.title]], ';'));
    await invoke(pageB, 'connectors.create', {
      projectId: alpha.id,
      kind: 'spreadsheet',
      label: 'Suivi partagé',
      filePath: file,
      spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] },
    });

    await nav(pageB, 'Connecteurs');
    // Messagerie : texte « point » de la messagerie, sans la phrase du tableur.
    const mail = pageB.locator('[data-team-notice-place="mail"]');
    await expect(mail).toHaveAttribute('data-team-notice', 'point');
    await expect(mail).toContainText(POINT_MAIL);
    await expect(mail).not.toContainText(SPREADSHEET);
    // Détail de la connexion : bandeau près de l'application par politique, avec la phrase du tableur.
    await pageB.getByRole('button', { name: 'Détail de « Suivi partagé »', exact: true }).click();
    const policy = pageB.locator('[data-team-notice-place="policy"]');
    await expect(policy).toHaveAttribute('data-team-notice', 'point');
    await expect(policy).toContainText(POINT_SYNC);
    await expect(policy).toContainText(SPREADSHEET);
    // Synchronisation : bandeau avant l'analyse et la confirmation, avec la phrase du tableur.
    await pageB.getByRole('button', { name: 'Analyser la synchronisation' }).click();
    const sync = pageB.locator('[data-team-notice-place="sync"]');
    await expect(sync).toHaveAttribute('data-team-notice', 'point');
    await expect(sync).toContainText(POINT_SYNC);
    await expect(sync).toContainText(SPREADSHEET);
    await expect(pageB.getByRole('button', { name: 'Appliquer la synchronisation' })).toBeVisible();
    await expect(pageB.getByRole('note', { name: 'Écritures des connecteurs en équipe' })).toHaveCount(3);
    await shot(pageB, 'cf-e0-bandeau-equipe');
  } finally {
    await appB.close();
    await appA.close();
  }
});
