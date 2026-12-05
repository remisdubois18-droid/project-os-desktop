/**
 * Chantier K, lot L3.4 (arbitrage `REP-20261009-0950-U-L34`) — conséquences et informations affichées avant
 * synchronisation : réception de chaque projet par le poste du compte (« Reçu par le poste » — entier / partie en
 * lecture seule / invité : lecture seule / rien) dans l'aperçu des droits, badge « lecture seule » sur la carte du
 * projet, et réunions où le compte est invité listées chez lui — éprouvé avec un point de synchronisation réel et
 * un second poste qui rejoint l'équipe. Jamais de nom de projet masqué : un projet invisible reste
 * « (projet non visible) » dans la réception ou n'est pas listé du tout.
 */
import { expect, test, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { ensureTestVault, launch, sandbox, shot, passerEnEquipe, prendreCompte, creerCompte } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { archiveInitiale } from './helpers/archive-initiale';

const BOOTSTRAP = 'jeton-amorcage-e2e-l34-0123456789';
const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

/** Appel de l'API interne par le pont — même contrat que les écrans (liaison compte↔participant sans écran). */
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

/** Planifie une réunion dans le projet ouvert (Méthode simple : le type « Réunion » porte le trait meeting). */
async function planMeeting(page: Page, title: string) {
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Objet').fill(title);
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.meetings-meeting', { hasText: title })).toBeVisible();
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

async function chooseAccount(page: Page, name: string) {
  await nav(page, 'Membres et rôles');
  await page.getByLabel('Choisir mon compte').selectOption({ label: name });
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  await expect(page.getByTestId('access-current-account')).toHaveText(name);
}

/** Relie la réunion `meetingId` au compte `accountId` (invitation R-48 — par l'API ; l'écran dédié existe depuis CH-53 dans « Préparation » et « Tenue »). */
async function inviteAccount(page: Page, projectName: string, meetingTitle: string, accountName: string) {
  const projects = await invoke<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === projectName)!.id;
  const meetings = await invoke<{ item: { id: string; fields?: { title?: string } } }[]>(page, 'meetings.list', { projectId });
  const meeting = meetings.find((m) => m.item.fields?.title === meetingTitle) ?? meetings[0]!;
  const accounts = await invoke<{ id: string; name: string }[]>(page, 'access.accounts');
  const accountId = accounts.find((a) => a.name === accountName)!.id;
  await invoke(page, 'meetings.addParticipant', { meetingId: meeting.item.id, accountId });
  return { projectId, meetingId: meeting.item.id, accountId };
}

test('réception par projet affichée dans les droits : entier, partie en lecture seule, invité, rien non listé', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await createWorkspace(page, s.workspaces);
  await createProject(page, 'Alpha');
  await createProject(page, 'Beta');
  await planMeeting(page, 'Comité de suivi');
  // Une action dans Alpha : la lecture du type « action » de Max la couvre, Alpha figure dans sa liste (chantier
  // `acces-resume-projet` : un projet sans élément lisible n'est ni listé ni nommé, comme au point).
  const alphaId = (await invoke<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Alpha')!.id;
  await invoke(page, 'items.create', { projectId: alphaId, typeKey: 'action', title: 'Action d’Alpha' });

  await enableTeam(page);
  await createAccount(page, 'Max');
  await createAccount(page, 'Léa');

  // Rôle « Lecture des actions » : lecture d'un seul type d'objet du projet Alpha — réception « partie ».
  await page.getByRole('tab', { name: 'Rôles', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau rôle…' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom du rôle').fill('Lecture des actions');
  await dialog.getByRole('button', { name: 'Créer le rôle' }).click();
  dialog = page.getByRole('dialog', { name: 'Rôle « Lecture des actions »' });
  await dialog.getByLabel('Ce qui est accordé').selectOption('nature');
  await dialog.getByLabel('Nature', { exact: true }).selectOption('read');
  await dialog.getByLabel('Portée', { exact: true }).selectOption('type');
  await dialog.getByLabel('Projet (facultatif)').selectOption({ label: 'Alpha' });
  await dialog.getByLabel('Clé du type d’objet').fill('action');
  await dialog.getByRole('button', { name: 'Ajouter la permission' }).click();
  await dialog.getByRole('button', { name: 'Enregistrer le rôle' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('tab', { name: 'Attributions' }).click();
  await page.getByLabel('Compte', { exact: true }).selectOption({ label: 'Max' });
  await page.getByLabel('Rôle', { exact: true }).selectOption({ label: 'Lecture des actions' });
  await page.getByRole('button', { name: 'Attribuer' }).click();

  // Léa n'a aucun rôle : elle n'est qu'invitée à la réunion de Beta.
  await inviteAccount(page, 'Beta', 'Comité de suivi', 'Léa');

  // Compte courant (administratrice) : les deux projets sont reçus entiers.
  const reach = () => page.getByRole('table', { name: 'Réception par projet' });
  await page.getByRole('tab', { name: 'Mes permissions' }).click();
  await expect(reach().locator('tbody tr')).toHaveCount(2);
  await expect(reach()).toContainText('Alpha');
  await expect(reach()).toContainText('Beta');
  await expect(reach().locator('tbody tr', { hasText: 'Projet entier' })).toHaveCount(2);
  await expect(page.getByRole('note', { name: 'Réunions où ce compte est invité' })).toContainText('Aucune copie de réunion reçue');

  // Aperçu d'un autre compte : Max — Alpha en partie (lecture seule), Beta absent (masqué, rien reçu).
  await page.getByRole('tab', { name: 'Aperçu des permissions' }).click();
  await page.getByLabel('Compte', { exact: true }).selectOption({ label: 'Max' });
  await expect(reach().locator('tbody tr')).toHaveCount(1);
  await expect(reach()).toContainText('Alpha');
  await expect(reach()).toContainText('Partie en lecture seule');
  await expect(reach()).not.toContainText('Beta');
  // Léa — Beta masqué et reçu en invité : « (projet non visible) », jamais son vrai nom ; Alpha absent.
  await page.getByLabel('Compte', { exact: true }).selectOption({ label: 'Léa' });
  await expect(reach().locator('tbody tr')).toHaveCount(1);
  await expect(reach()).toContainText('(projet non visible)');
  await expect(reach()).toContainText('Invité : lecture seule');
  await expect(reach()).not.toContainText('Beta');
  await shot(page, 'access-l34-reach-invite-apercu');

  // Chez Max : même réception dans « Mes permissions », conséquence dite, badge sur la carte d'Alpha.
  await chooseAccount(page, 'Max');
  await expect(reach().locator('tbody tr')).toHaveCount(1);
  await expect(reach()).toContainText('Partie en lecture seule');
  await expect(page.getByRole('note', { name: 'Conséquences pour ce compte' })).toContainText('en partie, en lecture seule');
  await expect(page.getByRole('note', { name: 'Réunions où ce compte est invité' })).toContainText('Aucune copie de réunion reçue');
  await nav(page, 'Projets');
  const alphaCard = page.locator('.project-card', { hasText: 'Alpha' });
  await expect(alphaCard).toBeVisible();
  await expect(alphaCard).toContainText('Partie en lecture seule');
  await expect(page.locator('.project-card', { hasText: 'Beta' })).toHaveCount(0);
  await shot(page, 'access-l34-reach-badge-projets');

  // Chez Léa : Beta reste masqué (reçu en invité), Alpha absent — jamais de nom masqué à l'écran.
  await chooseAccount(page, 'Léa');
  await expect(reach().locator('tbody tr')).toHaveCount(1);
  await expect(reach()).toContainText('(projet non visible)');
  await expect(reach()).toContainText('Invité : lecture seule');
  await expect(reach()).not.toContainText('Beta');
  await expect(reach()).not.toContainText('Alpha');
  await expect(page.getByRole('note', { name: 'Réunions où ce compte est invité' })).toContainText('Aucune copie de réunion reçue');
  await shot(page, 'access-l34-reach-invite-compte');
  await app.close();
});

test('invitations listées chez l’invité après remise par le point (second poste)', async () => {
  const sA = sandbox();
  const { app: appA, page: pageA } = await launch(sA);
  await createWorkspace(pageA, sA.workspaces);
  await createProject(pageA, 'Beta');
  await planMeeting(pageA, 'Comité de suivi');
  await enableTeam(pageA);
  await createAccount(pageA, 'Léa');
  const { accountId: leaId } = await inviteAccount(pageA, 'Beta', 'Comité de suivi', 'Léa');

  // État initial du point : sauvegarde de l'espace, puis point réel de test (boucle locale).
  // État initial du point : transport interne en clair sous un nom « .zip » (« .posbackup » = chiffré, SEC-01).
  const archive = join(sA.root, 'etat-initial.zip');
  await archiveInitiale(pageA, archive);
  const port = await startPoint(sA.root, archive);
  await invoke(pageA, 'sync.configure', { url: `http://127.0.0.1:${port}`, profile: 'poste' });
  const issued = await invoke<{ token: string }>(pageA, 'sync.issueAccountToken', { accountId: leaId, bootstrapToken: BOOTSTRAP });
  expect(issued.token.length).toBeGreaterThanOrEqual(24);

  // Second poste : « Rejoindre une équipe » par le même appel que l'assistant, état réduit à la portée de Léa.
  const sB = sandbox();
  const { app: appB, page: pageB } = await launch(sB);
  try {
    await ensureTestVault(pageB);
    await invoke(pageB, 'sync.join', { url: `http://127.0.0.1:${port}`, profile: 'poste', token: issued.token, directory: join(sB.workspaces, 'Rejoint') });
    await invoke(pageB, 'sync.syncNow');
    await expect
      .poll(async () => (await invoke<unknown[]>(pageB, 'meetings.listInvited', {})).length, { timeout: 30_000 })
      .toBe(1);
    // Code par défaut en équipe (D-50) : ce poste exige un code par compte ; le compte pose le sien (coffre de test) avant de se choisir.
    await prendreCompte(pageB, 'Léa', 'code-lea');
    await nav(pageB, 'Membres et rôles');
    // L'invitation remise par le point est listée chez Léa : titre, type, date et projet de la copie (Q-15 : le nom
    // du projet fait partie du document invité — c'est sa donnée, pas un masquage levé). Lecture seule annoncée.
    const invited = pageB.getByRole('note', { name: 'Réunions où ce compte est invité' });
    await expect(invited).toContainText('Comité de suivi');
    await expect(invited).toContainText('Beta');
    await expect(invited).toContainText('lecture seule');
    // Son poste ne détient aucun projet : aucun projet masqué affiché dans la réception (table absente, reach vide).
    await expect(pageB.getByRole('table', { name: 'Réception par projet' })).toHaveCount(0);
    await nav(pageB, 'Projets');
    await expect(pageB.locator('.project-card')).toHaveCount(0);
    await shot(pageB, 'access-l34-invitations-recues');
  } finally {
    await appB.close();
    await appA.close();
  }
});
