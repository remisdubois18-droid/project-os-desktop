/**
 * Lot L5-3b (arbitrage `REP-20261009-2200-K-U-VUE-PARTIELLE`) — page d'un projet reçu en copie partielle,
 * éprouvée avec un point de synchronisation réel et un second poste qui rejoint l'équipe avec le jeton d'un
 * compte à portée « partie » : bandeau permanent « Copie partielle — lecture seule », `data-partial="copy"`,
 * onglets réduits aux vues de la méthode, à la fiche projet et à l'historique (ni tableau de bord, ni phases,
 * ni onglets de modules), aucune écriture proposée (création, fiche d'édition, transitions), champs absents
 * neutres (« — », jamais « Invalid Date »), compteurs du périmètre, historique du poste distingué et
 * récupération de l'historique auprès du point tentée à l'ouverture (succès rendu, ou raison lisible).
 * Même harnais que `access-consequences-reach.spec.ts`.
 */
import { expect, test, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { ensureTestVault, launch, sandbox, shot, passerEnEquipe, prendreCompte, creerCompte } from './app';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';
import { archiveInitiale } from './helpers/archive-initiale';

const BOOTSTRAP = 'jeton-amorcage-e2e-l53b-0123456789';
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

async function createWorkspace(page: Page, workspaces: string, owner = 'Camille Test') {
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill(owner);
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
}

async function createProject(page: Page, name: string) {
  await nav(page, 'Projets');
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: new RegExp(name) })).toBeVisible();
}

async function enableTeam(page: Page) {
  await nav(page, 'Membres et rôles');
  await passerEnEquipe(page);
  await expect(page.getByRole('heading', { name: 'Espace d’équipe' })).toBeVisible();
}

async function createAccount(page: Page, name: string) {
  await page.getByRole('tab', { name: 'Comptes' }).click();
  await creerCompte(page, name);
  await expect(page.getByRole('table', { name: 'Comptes' })).toContainText(name);
}

test('copie partielle : bandeau permanent, onglets réduits, aucune écriture, champs neutres, historique distingué', async () => {
  test.setTimeout(120_000);
  // Poste A : espace d'équipe, projet Alpha avec une action, compte Max limité à la lecture des actions.
  const sA = sandbox();
  const { app: appA, page: pageA } = await launch(sA);
  await createWorkspace(pageA, sA.workspaces);
  await createProject(pageA, 'Alpha');
  const projects = await invoke<{ id: string; name: string }[]>(pageA, 'projects.list', {});
  const alphaId = projects.find((p) => p.name === 'Alpha')!.id;
  await invoke(pageA, 'items.create', { projectId: alphaId, typeKey: 'action', title: 'Poser la première pierre' });
  // Lot d'import d'Alpha (type « décision », hors du périmètre de Max) : fichier source conservé sous
  // `files/imports/<lot>/` du poste A — il ne doit pas suivre dans la copie de B (R-48 b, tranche T1 de `sync-documents`).
  const csv = join(sA.root, 'decisions.csv');
  writeFileSync(csv, 'Intitulé\r\nDécision importée\r\n');
  const preview = await invoke<{ fingerprint: string }>(pageA, 'imports.preview', { target: { projectId: alphaId }, sourcePath: csv, typeKey: 'decision' });
  const batch = await invoke<{ id: string }>(pageA, 'imports.execute', { target: { projectId: alphaId }, sourcePath: csv, typeKey: 'decision', fingerprint: preview.fingerprint });
  expect(existsSync(join(sA.workspaces, 'Equipe', 'files', 'imports', batch.id))).toBe(true);

  await enableTeam(pageA);
  await createAccount(pageA, 'Max');

  // Rôle « Lecture des actions » : lecture d'un seul type d'objet du projet Alpha — réception « partie ».
  await pageA.getByRole('tab', { name: 'Rôles', exact: true }).click();
  await pageA.getByRole('button', { name: 'Nouveau rôle…' }).click();
  let dialog = pageA.getByRole('dialog');
  await dialog.getByLabel('Nom du rôle').fill('Lecture des actions');
  await dialog.getByRole('button', { name: 'Créer le rôle' }).click();
  dialog = pageA.getByRole('dialog', { name: 'Rôle « Lecture des actions »' });
  await dialog.getByLabel('Ce qui est accordé').selectOption('nature');
  await dialog.getByLabel('Nature', { exact: true }).selectOption('read');
  await dialog.getByLabel('Portée', { exact: true }).selectOption('type');
  await dialog.getByLabel('Projet (facultatif)').selectOption({ label: 'Alpha' });
  await dialog.getByLabel('Clé du type d’objet').fill('action');
  await dialog.getByRole('button', { name: 'Ajouter la permission' }).click();
  await dialog.getByRole('button', { name: 'Enregistrer le rôle' }).click();
  await expect(dialog).toBeHidden();
  await pageA.getByRole('tab', { name: 'Attributions' }).click();
  await pageA.getByLabel('Compte', { exact: true }).selectOption({ label: 'Max' });
  await pageA.getByLabel('Rôle', { exact: true }).selectOption({ label: 'Lecture des actions' });
  await pageA.getByRole('button', { name: 'Attribuer' }).click();

  // Point réel amorcé sur l'état courant ; jeton de compte pour Max.
  // État initial du point : transport interne en clair sous un nom « .zip » (« .posbackup » = chiffré, SEC-01).
  const archive = join(sA.root, 'etat-initial.zip');
  await archiveInitiale(pageA, archive);
  const port = await startPoint(sA.root, archive);
  await invoke(pageA, 'sync.configure', { url: `http://127.0.0.1:${port}`, profile: 'poste' });
  const accounts = await invoke<{ id: string; name: string }[]>(pageA, 'access.accounts');
  const maxId = accounts.find((a) => a.name === 'Max')!.id;
  const issued = await invoke<{ token: string }>(pageA, 'sync.issueAccountToken', { accountId: maxId, bootstrapToken: BOOTSTRAP });
  expect(issued.token.length).toBeGreaterThanOrEqual(24);

  // Poste B : rejoint l'équipe avec le jeton de Max — Alpha arrive en copie partielle.
  const sB = sandbox();
  const { app: appB, page: pageB } = await launch(sB);
  try {
    await ensureTestVault(pageB);
    await invoke(pageB, 'sync.join', { url: `http://127.0.0.1:${port}`, profile: 'poste', token: issued.token, directory: join(sB.workspaces, 'Rejoint') });
    await invoke(pageB, 'sync.syncNow');
    // Code par défaut en équipe (D-50) : ce poste exige un code par compte ; le compte pose le sien (coffre de test) avant de se choisir.
    await prendreCompte(pageB, 'Max', 'code-max');
    await expect.poll(async () => (await invoke<{ copy?: true }[]>(pageB, 'projects.list', {})).length, { timeout: 30_000 }).toBe(1);
    // Disque du poste B : projet lu en partie seulement, aucune ligne du lot d'import — ni son fichier source.
    expect(existsSync(join(sB.workspaces, 'Rejoint', 'files', 'imports', batch.id))).toBe(false);
    expect(existsSync(join(sB.workspaces, 'Rejoint', 'files', 'imports'))).toBe(false);

    // Carte du projet : provenance « Copie partielle » annoncée, compteur du périmètre, pas de date invalide.
    await nav(pageB, 'Projets');
    const card = pageB.locator('.project-card', { hasText: 'Alpha' });
    await expect(card).toBeVisible();
    await expect(card).toContainText('Copie partielle');
    await expect(card).toContainText('visible dans votre périmètre');
    await expect(card).not.toContainText('Invalid Date');

    // Page du projet : `data-partial="copy"`, bandeau permanent annoncé « Vue partielle ».
    await card.click();
    const page = pageB.locator('.page-project');
    await expect(page).toHaveAttribute('data-partial', 'copy');
    const banner = pageB.getByRole('note', { name: 'Vue partielle' });
    await expect(banner).toContainText('Copie partielle — lecture seule');
    await expect(banner).toContainText('Alpha');
    await expect(banner).toContainText('Vous ne voyez que les éléments que votre compte est autorisé à lire');
    await expect(banner).toContainText('l’absence d’un élément ne veut pas dire qu’il n’existe pas');

    // Onglets honnêtes seulement : vues de la méthode (ou « Éléments »), fiche projet, historique —
    // ni tableau de bord, ni phases, ni onglets de modules, ni propositions.
    await expect.poll(async () => (await ongletsProjet(pageB)).flatMap((f) => f.onglets).join('\n')).toContain('Fiche projet');
    await expect.poll(async () => (await ongletsProjet(pageB)).flatMap((f) => f.onglets).join('\n')).toContain('Historique');
    for (const absent of ['Tableau de bord', 'Étapes', 'Références', 'Propositions', 'Réunions', 'Documents', 'Risques']) {
      await expect.poll(async () => (await ongletsProjet(pageB)).flatMap((f) => f.onglets)).not.toContain(absent);
    }
    // Aucune création proposée (ni bouton d'en-tête, ni ajout de kanban).
    await expect(page.locator('.create-group')).toHaveCount(0);
    await expect(page.locator('.kanban-add')).toHaveCount(0);
    // Compteur du périmètre, jamais de total implicite ni de date invalide.
    await expect(page.locator('.tab-panel')).toContainText('élément visible dans votre périmètre');
    await expect(page).not.toContainText('Invalid Date');
    await expect(page).not.toContainText('1970');

    // Fiche de l'action copiée : lecture seule complète — aucun formulaire, aucune transition.
    await pageB.getByRole('button', { name: /Poser la première pierre/ }).first().click();
    const fiche = pageB.getByRole('dialog');
    await expect(fiche).toBeVisible();
    await expect(fiche).toContainText('Copie partielle — lecture seule');
    await expect(fiche.locator('form')).toHaveCount(0);
    await expect(fiche.locator('input, textarea, select')).toHaveCount(0);
    await expect(fiche.getByRole('button', { name: 'Supprimer' })).toHaveCount(0);
    await expect(fiche.getByRole('button', { name: 'Exception justifiée' })).toHaveCount(0);
    await expect(fiche).toContainText('Historique disponible sur ce poste');
    await fiche.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
    await expect(fiche).toBeHidden();

    // Fiche projet : lecture seule, champs absents neutres.
    await ongletProjet(pageB, 'Fiche projet');
    const sheet = page.locator('[data-testid="copy-project-sheet"]');
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText('Alpha');
    await expect(sheet).toContainText('—');
    await expect(sheet.locator('form, input, button')).toHaveCount(0);

    // Historique : source distinguée, note permanente de périmètre, récupération du point tentée
    // (point configuré sur le poste B : appel automatique à l'ouverture — succès rendu ou raison lisible).
    await ongletProjet(pageB, 'Historique');
    await expect(pageB.getByRole('heading', { name: 'Historique disponible sur ce poste' })).toBeVisible();
    await expect(pageB.getByTestId('copy-history-note')).toContainText('Les événements des éléments hors de votre périmètre ne sont pas affichés.');
    await expect(page.locator('[data-testid="remote-history"]')).toBeVisible();
    // Point configuré : l'appel peut être automatique ; sinon le bouton le déclenche. Méthode absente ou refusée →
    // raison lisible ; réponse du point → rendue. Jamais d'événement inventé ni d'erreur brute.
    const fetchBtn = page.getByRole('button', { name: 'Récupérer auprès du point' });
    if ((await fetchBtn.count()) > 0) await fetchBtn.click();
    await expect(page.locator('[data-testid="remote-history-point"], [data-testid="remote-history-failed"], [data-testid="remote-history-unavailable"]')).toBeVisible({ timeout: 15_000 });
    await shot(pageB, 'copie-partielle-projet');
  } finally {
    await appB.close();
    await appA.close();
  }
});
