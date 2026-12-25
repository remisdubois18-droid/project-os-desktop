/**
 * F2-DEPOT-DOSSIER (UC-42 partiel, UC-03 partiel, UC-37) — partage d'un projet par le dossier partagé, dans l'application assemblée,
 * avec **deux applications Electron réelles** (Paul puis Marie : deux bacs à sable, deux profils, deux espaces) qui règlent **le même
 * dossier** de la même machine. Le dialogue natif de choix de dossier est simulé comme dans `documents-dossier-partage.spec.ts` (il
 * n'est pas éprouvé ici). **Dit** : ni vrai dossier réseau, ni deux ordinateurs, ni Windows, ni une personne devant l'écran ; statut visé
 * « intégré (Linux), postes simulés ».
 *
 * Parcours 1 : Paul enregistre un projet (fenêtre du nom au premier geste, avertissement « en clair », « déjà enregistré tel quel »,
 * nom modifiable une seule fois) ; Marie règle le même dossier par la vraie rubrique, voit le fichier, ouvre le détail, annule la fenêtre
 * du nom par Échap (rien n'est créé), puis crée le projet. Séquence de focus, détail réinitialisé d'un fichier à l'autre.
 * Parcours 2 : le dossier contient un fichier tronqué, un fichier hostile, un fichier d'une autre version et un dossier nommé
 * `x.posprojet` : la liste s'affiche, chaque entrée dit son état, rien n'est écrit. Règle (leçon 4) : jamais `check()` ni `uncheck()`
 * sur une case dont l'état suit l'écriture au serveur ; ici aucune case, des clics suivis d'une attente de l'état.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { signedMessage } from '../../src/core/domain/project-signature';
import { ensureTestVault, launch, sandbox, type Sandbox } from './app';
import { tabUntilFocused } from './helpers/keyboard';
import { rubrique } from './helpers/espaces';

test.describe.configure({ mode: 'serial' });

const paulBox = sandbox();
const marieBox = sandbox();
const share = join(paulBox.root, 'partage');
const reserved = join(share, 'projets-partages');


async function stubChoose(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, dir) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
  }, path);
}

async function invoke<T = any>(page: Page, method: string, params: unknown = {}): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data;
    },
    [method, params] as [string, unknown],
  ) as Promise<T>;
}

const activeId = (page: Page): Promise<string> => page.evaluate("document.activeElement ? document.activeElement.id : ''") as Promise<string>;
const activeLabel = (page: Page): Promise<string> =>
  page.evaluate("document.activeElement ? ((document.activeElement.getAttribute('aria-label') || document.activeElement.textContent || '').trim()) : ''") as Promise<string>;

async function createSpace(page: Page, s: Sandbox, space: string, person: string): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill(space);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, space));
  await page.getByLabel('Votre nom').fill(person);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(space);
}

async function chooseSharedFolderThroughScreen(app: ElectronApplication, page: Page, from: 'sharing' | 'direct'): Promise<void> {
  if (from === 'sharing') {
    await page.getByRole('button', { name: 'Choisir le dossier partagé' }).click();
  } else await rubrique(page, 'Dossier des documents');
  const screen = page.locator('.documents-folder');
  await expect(screen.getByRole('heading', { name: 'Dossier des documents' })).toBeVisible();
  await stubChoose(app, share);
  await screen.getByRole('button', { name: 'Choisir un dossier…' }).click();
  await expect(screen.getByRole('status')).toContainText('Réglage enregistré');
  await expect(screen.getByRole('alert')).toHaveCount(0);
}

const sha = (b: Buffer | string): string => createHash('sha256').update(b).digest('hex');
/**
 * F1B : un fichier forgé est signé par un poste que Marie a reconnu (« Léa », clé propre à l'essai) : la signature est juste, seule
 * l'assertion d'origine (structure, version, homonyme) est jugée. Sans cela, tout fichier retouché serait « signature fausse ».
 */
const forger = generateKeyPairSync('ed25519');
const forgerDer = forger.publicKey.export({ format: 'der', type: 'spki' });
const signedBy = (header: any): any => {
  const { signature: _drop, ...rest } = header;
  void _drop;
  const signature = sign(null, Buffer.from(signedMessage(rest), 'utf8'), forger.privateKey);
  return { ...rest, signature: { v: 1, alg: 'ed25519', publicKey: forgerDer.toString('base64'), signature: signature.toString('base64') } };
};
/** Fichier du projet bien formé mais forgé : l'en-tête et le corps sont refaits (longueur et code de contrôle recalculés), puis signés par « Léa ». */
function forged(bytes: Buffer, change: (header: any, body: any) => void): Buffer {
  const eol = bytes.indexOf(10);
  const header = JSON.parse(bytes.subarray(0, eol).toString('utf8'));
  const body = JSON.parse(bytes.subarray(eol + 1).toString('utf8'));
  change(header, body);
  const bodyBytes = Buffer.from(JSON.stringify(body), 'utf8');
  header.body = { bytes: bodyBytes.length, sha256: sha(bodyBytes) };
  return Buffer.concat([Buffer.from(JSON.stringify(signedBy(header)), 'utf8'), Buffer.from('\n'), bodyBytes]);
}

test('Paul enregistre un projet dans le dossier partagé, Marie l’ouvre depuis son poste', async () => {
  test.setTimeout(300_000);
  mkdirSync(share, { recursive: true });

  /* ------------------------------------------------------------------ Paul */
  const paul = await launch(paulBox);
  try {
    const page = paul.page;
    await createSpace(page, paulBox, 'Espace de Paul', 'Paul');
    await ensureTestVault(page); // le sceau de ce poste vit dans le coffre (F1B)
    const project = await invoke(page, 'projects.create', { name: 'Déménagement', code: 'DEM', methodKey: 'builtin.simple' });
    for (const title of ['Réserver le camion', 'Emballer la cuisine', 'Prévenir le voisin']) await invoke(page, 'items.create', { projectId: project.id, typeKey: 'action', title });
    const other = await invoke(page, 'projects.create', { name: 'Autre chantier', code: 'AUT', methodKey: 'builtin.simple' });
    await invoke(page, 'items.create', { projectId: other.id, typeKey: 'action', title: 'Louer un garde-meuble' });
    const note = join(paulBox.root, 'cartons.txt');
    writeFileSync(note, 'cartons, scotch\n');
    const card = (await invoke(page, 'items.list', { projectId: project.id })).find((i: any) => i.title === 'Prévenir le voisin');
    await invoke(page, 'cardfile.add', { itemId: card.id, sourcePath: note });

    // « Modifier mon nom » de la barre latérale, avant la confirmation : comme aujourd'hui, sans limite.
    await page.getByRole('button', { name: 'Modifier mon nom' }).click();
    await page.getByLabel('Nom affiché dans l’historique').fill('Paul D.');
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(page.getByText('Vous êtes : Paul D.')).toBeVisible();
    await page.getByRole('button', { name: 'Modifier mon nom' }).click();
    await page.getByLabel('Nom affiché dans l’historique').fill('Paul');
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(page.getByText(/Vous êtes : Paul(?! D)/)).toBeVisible();

    // La rubrique est sous « Plus » : « Aucun dossier partagé n'est choisi », on le choisit par la rubrique existante.
    await rubrique(page, 'Partage de projets');
    await expect(page.getByRole('heading', { name: 'Partage de projets', level: 1 })).toBeVisible();
    await expect(page.getByText('Aucun dossier partagé n’est choisi sur ce poste.').first()).toBeVisible();
    await chooseSharedFolderThroughScreen(paul.app, page, 'sharing');
    // Un document de Paul va, lui, dans le dossier partagé (réglé avant sa création).
    const doc = join(paulBox.root, 'plan.txt');
    writeFileSync(doc, 'Plan du camion\n');
    await invoke(page, 'documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: doc, title: 'Plan du camion' });
    await rubrique(page, 'Partage de projets');
    await expect(page.getByText(`Dossier partagé de ce poste : ${share}`)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Dossier partagé' }).locator('..').getByText('joignable', { exact: true })).toBeVisible();

    // Geste 1 : l'avertissement « en clair » est lu avant le clic ; le premier geste ouvre la fenêtre du nom.
    await expect(page.getByText('Ce fichier est en clair : toute personne qui a accès au dossier partagé peut lire tout le projet.')).toBeVisible();
    await page.getByLabel('Projet à enregistrer').selectOption({ label: 'Déménagement (DEM)' });
    const saveButton = page.getByRole('button', { name: 'Enregistrer le projet' });
    await saveButton.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Votre nom sera dans l’historique' })).toBeVisible();
    await expect(dialog).toContainText('« Paul »');
    await expect(dialog.getByRole('button', { name: 'Garder ce nom' })).toBeFocused();
    await dialog.getByRole('button', { name: 'Garder ce nom' }).click();
    await expect(dialog).toBeHidden();
    const status = page.locator('#sharing-deposit-result');
    await expect(status).toContainText('Le projet « Déménagement » est enregistré dans le dossier partagé. Fichier :');
    await expect(status).toContainText('Pour retirer un ancien fichier, supprimez-le dans le dossier partagé.');
    await expect(status).toContainText('1 pièce jointe reste sur ce poste');
    await expect.poll(() => activeId(page)).toBe('sharing-deposit-result');
    const files = readdirSync(reserved);
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/^\d{8}-D.*-[0-9a-f]{8}\.posprojet$/);
    expect(readdirSync(reserved).filter((f) => f.endsWith('.project-os-tmp'))).toEqual([]);

    // « Modifier mon nom » de la barre latérale, après la confirmation : la phrase du serveur, rien n'est consommé.
    await page.getByRole('button', { name: 'Modifier mon nom' }).click();
    await page.getByLabel('Nom affiché dans l’historique').fill('Autre nom');
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Pour changer votre nom, ouvrez la rubrique Partage de projets' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(page.getByText(/Vous êtes : Paul(?! D)/)).toBeVisible();
    expect((await invoke(page, 'profile.nameStatus')).changesLeft).toBe(1);

    // Deuxième enregistrement, au clavier seul : « déjà enregistré tel quel, rien n'a été écrit ».
    await rubrique(page, 'Partage de projets');
    const select = page.getByLabel('Projet à enregistrer');
    await tabUntilFocused(page, select);
    await page.keyboard.type('Dé');
    await expect(select).toHaveValue(project.id);
    await tabUntilFocused(page, page.getByRole('button', { name: 'Enregistrer le projet' }));
    await page.keyboard.press('Enter');
    await expect(status).toContainText('Ce projet est déjà enregistré tel quel dans le fichier');
    await expect(status).toContainText('rien n’a été écrit');
    await expect.poll(() => activeId(page)).toBe('sharing-deposit-result');
    expect(readdirSync(reserved)).toHaveLength(1);

    // Un second projet, déposé par l'API : le dossier a maintenant deux fichiers (pour la séquence de focus de Marie).
    await invoke(page, 'projectfile.deposit', { projectId: other.id, plain: true });
    expect(readdirSync(reserved)).toHaveLength(2);

    // Mon nom : changé une seule fois, après avertissement ; le second changement est refusé par l'écran et par la barre latérale.
    await expect(page.getByText('confirmé : modifiable une seule fois')).toBeVisible();
    const change = page.getByRole('button', { name: 'Changer mon nom (une seule fois)' });
    await change.click();
    await expect(dialog.getByText('Ce sera la seule fois.')).toBeVisible();
    await dialog.getByLabel('Nouveau nom').fill('Paul Durand');
    await dialog.getByRole('button', { name: 'Changer mon nom' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('confirmé : ne peut plus être changé')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Changer mon nom (une seule fois)' })).toHaveCount(0);
    const mine = page.getByRole('list', { name: 'Mes noms' });
    await expect(mine.getByRole('listitem')).toHaveCount(2);
    await expect(mine).toContainText('Paul · depuis le');
    await expect(mine).toContainText('Paul Durand · depuis le');
    await page.getByRole('button', { name: 'Modifier mon nom' }).click();
    await page.getByLabel('Nom affiché dans l’historique').fill('Troisième nom');
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Votre nom a déjà été changé une fois : il ne peut plus l’être.' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Annuler' }).click();
    expect((await invoke(page, 'profile.get')).name).toBe('Paul Durand');
  } finally {
    await paul.app.close();
  }

  /* ------------------------------------------------------------------ Marie */
  const marie = await launch(marieBox);
  try {
    const page = marie.page;
    await createSpace(page, marieBox, 'Espace de Marie', 'Marie');
    await ensureTestVault(page);
    // Le dossier de Paul contient déjà <identifiant>/ (le document de Paul), projets-partages/ : la vraie rubrique l'accepte.
    expect(readdirSync(share).filter((n) => n !== 'projets-partages').length).toBeGreaterThan(0);
    await chooseSharedFolderThroughScreen(marie.app, page, 'direct');
    await rubrique(page, 'Partage de projets');
    await expect(page.getByRole('heading', { name: 'Partage de projets', level: 1 })).toBeVisible();

    // Geste 2 : la liste, le plus récent d'abord, « enregistré par Paul ».
    const openRegion = page.getByRole('region', { name: 'Ouvrir un projet du dossier partagé' });
    const entries = openRegion.getByRole('list', { name: 'Fichiers de projet du dossier partagé' }).getByRole('listitem');
    await expect(entries).toHaveCount(2);
    await expect(entries.first()).toContainText('Autre chantier');
    await expect(entries.nth(1)).toContainText('Déménagement');
    await expect(entries.nth(1)).toContainText('enregistré par Paul le');
    await expect(entries.nth(1)).toContainText('4 éléments, 0 réunion, 1 document');
    await expect(openRegion).toContainText('Rien reçu pour l’instant ? Un dossier partagé peut mettre un moment à montrer un nouveau fichier.');
    await openRegion.getByRole('button', { name: 'Actualiser' }).click();
    await expect(entries).toHaveCount(2);
    await expect.poll(() => activeId(marie.page)).toBe('sharing-refresh'); // après « Actualiser », le focus reste sur le bouton

    // Séquence de focus et réinitialisation du détail : A, retour, B, retour, A.
    const openA = openRegion.getByRole('button', { name: 'Voir ce que contient le fichier du projet Déménagement' });
    const openB = openRegion.getByRole('button', { name: 'Voir ce que contient le fichier du projet Autre chantier' });
    await openA.click();
    await expect(page.getByRole('heading', { name: 'Déménagement', level: 2 })).toBeVisible();
    await expect.poll(() => activeId(marie.page)).toBe('sharing-detail-title');
    // F1B : Paul est inconnu de Marie. Le fichier est visible mais ne se reprend pas ; son contenu n'est pas lu ; un clic le reconnaît.
    await expect(page.getByText('Signature d’une personne que cet ordinateur ne connaît pas').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reprendre', exact: true })).toHaveCount(0);
    await expect(page.getByText('1 document retrouvé dans le dossier partagé.')).toHaveCount(0);
    await page.getByRole('button', { name: 'Reconnaître cette personne' }).click();
    const recognize = page.getByRole('dialog');
    await expect(recognize.getByRole('heading', { name: 'Reconnaître cette personne' })).toBeVisible();
    await expect(recognize.locator('.sharing-short')).toHaveText(/^[0-9A-F]{4} [0-9A-F]{4} [0-9A-F]{4}$/);
    await recognize.getByRole('button', { name: 'C’est bien cette personne' }).click();
    await expect(recognize).toBeHidden();
    // Un enregistrement ordinaire demande un motif : « Reprendre » reste désactivé (il ne peut pas avoir le focus), le focus va au champ du motif.
    await expect(page.getByLabel(/Pourquoi reprenez-vous ce projet/)).toBeFocused();
    await expect(page.getByText('Signé par Paul — reconnu').first()).toBeVisible();
    await expect(page.getByText('1 document retrouvé dans le dossier partagé.')).toBeVisible();
    await expect(page.getByText('1 pièce jointe reste sur le poste d’origine : elle ne voyage pas avec le projet.')).toBeVisible();
    await expect(page.getByText('Les noms des auteurs sont ceux écrits dans le fichier')).toBeVisible();
    await page.getByRole('button', { name: 'Retour à la liste' }).click();
    await expect.poll(() => activeLabel(marie.page)).toBe('Voir ce que contient le fichier du projet Déménagement');
    await openB.click();
    await expect(page.getByRole('heading', { name: 'Autre chantier', level: 2 })).toBeVisible();
    await expect.poll(() => activeId(marie.page)).toBe('sharing-detail-title');
    // Aucun état du fichier précédent : ni sa pièce, ni son document, ni son titre.
    await expect(page.getByText('pièce jointe reste sur le poste d’origine')).toHaveCount(0);
    await expect(page.getByText('document retrouvé')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Déménagement' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Retour à la liste' }).click();
    await expect.poll(() => activeLabel(marie.page)).toBe('Voir ce que contient le fichier du projet Autre chantier');

    // Créer le projet : la fenêtre du nom (premier geste de Marie) ; Échap l'annule : rien n'est créé, focus au bouton d'origine.
    await openA.click();
    const create = page.getByRole('button', { name: 'Reprendre', exact: true });
    // Un fichier enregistré sans offre ne vous est pas adressé (F3) : le motif est requis, « Reprendre » attend qu'il soit écrit.
    await expect(create).toBeDisabled();
    await page.getByLabel(/Pourquoi reprenez-vous ce projet/).fill('Premier partage entre Paul et Marie');
    await expect(create).toBeEnabled();
    await tabUntilFocused(page, create);
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Votre nom sera dans l’historique' })).toBeVisible();
    await expect(dialog).toContainText('« Marie »');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect.poll(() => activeLabel(marie.page)).toBe('Reprendre');
    expect((await invoke(marie.page, 'projects.list', {})).length).toBe(0);
    expect((await invoke(marie.page, 'profile.nameStatus')).confirmed).toBe(false);
    // Puis elle garde son nom : le projet est créé, le résultat reçoit le focus, « Ouvrir le projet » est le contrôle suivant.
    await create.click();
    await dialog.getByRole('button', { name: 'Garder ce nom' }).click();
    await expect(dialog).toBeHidden();
    const status = page.getByRole('status').filter({ hasText: 'est repris sur ce poste' });
    await expect(status).toContainText('Le projet « Déménagement » est repris sur ce poste');
    await expect.poll(() => activeId(marie.page)).toBe('sharing-create-result');
    await page.keyboard.press('Tab');
    expect(await activeLabel(marie.page)).toBe('Ouvrir le projet');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Déménagement', level: 1 })).toBeVisible();
    await expect(page.getByText('Réserver le camion').first()).toBeVisible();
    // Les éléments sont là, l'historique nomme Paul pour les actions d'origine (nom tel qu'il était au moment des actions).
    const created = (await invoke(marie.page, 'projects.list', {}))[0];
    const history = await invoke(marie.page, 'history.list', { projectId: created.id, limit: 500 });
    expect(history.some((e: any) => e.actorName === 'Paul')).toBe(true);
    expect(history.some((e: any) => e.actorName === 'Paul Durand')).toBe(false);
    expect(history.filter((e: any) => e.entityKind === 'project_file_out')).toEqual([]); // la trace du dépôt de Paul est propre à son poste

    // Le même fichier de nouveau : « déjà sur ce poste », rien d'autre n'est proposé.
    await rubrique(page, 'Partage de projets');
    await expect(entries.nth(1)).toContainText('Déjà sur ce poste');
    await openA.click();
    await expect(page.getByText('Ce projet est déjà sur ce poste. Project OS ne le remplace pas.').first()).toBeVisible();
    await expect(page.getByText('le fichier de retour de l’autre personne le met à jour')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reprendre', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Retour à la liste' }).click();

    // Marie : nom confirmé, champ « Votre nom » de l'accueil en lecture seule ; un second espace ne consomme rien.
    expect((await invoke(marie.page, 'profile.nameStatus'))).toMatchObject({ name: 'Marie', confirmed: true, locked: false, changesLeft: 1 });
    await page.getByRole('button', { name: 'Changer d’Espace de travail' }).click();
    await expect(page.getByLabel('Votre nom')).toHaveAttribute('readonly', '');
    await page.getByLabel('Nom de l’Espace de travail').fill('Second espace');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(marieBox.workspaces, 'Second espace'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Second espace');
    expect((await invoke(marie.page, 'profile.nameStatus'))).toMatchObject({ name: 'Marie', confirmed: true, locked: false, changesLeft: 1 });
    const refused = await marie.page.evaluate(async () => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke('profile.update' as never, { name: 'Un autre nom saisi' } as never);
      return r.ok ? 'accepté' : r.error.message;
    });
    expect(refused).toContain('Pour changer votre nom, ouvrez la rubrique Partage de projets');
    expect((await invoke(marie.page, 'profile.nameStatus')).changesLeft).toBe(1);
  } finally {
    await marie.app.close();
  }
});

test('refus : un dossier partagé truqué n’empêche rien, chaque entrée dit son état, rien n’est écrit', async () => {
  test.setTimeout(240_000);
  const sources = readdirSync(reserved).filter((f) => f.endsWith('.posprojet'));
  const good = readFileSync(join(reserved, sources[0]!));
  const marie = await launch(marieBox);
  try {
    const page = marie.page;
    // Les fichiers truqués : tronqué, octets au hasard, autre version (forgé, code de contrôle recalculé), dossier nommé x.posprojet,
    // et un fichier dont les événements portent le nom de Marie sous un autre identifiant.
    writeFileSync(join(reserved, 'tronque.posprojet'), good.subarray(0, Math.floor(good.length / 2)));
    writeFileSync(join(reserved, 'hostile.posprojet'), Buffer.from(Array.from({ length: 3000 }, (_, i) => (i * 131 + 7) % 256)));
    writeFileSync(
      join(reserved, 'autre-version.posprojet'),
      forged(good, (header, body) => {
        // Une évolution d'avant la version 0.9.1 : un fichier plus récent que celle-ci se complète et s'ouvre (D-619).
        header.schema.migrations = header.schema.migrations.filter((m: string) => !m.startsWith('core.0020_'));
        body.meta.migrations = header.schema.migrations;
      }),
    );
    mkdirSync(join(reserved, 'x.posprojet'));
    writeFileSync(
      join(reserved, 'homonyme.posprojet'),
      forged(good, (header, body) => {
        const events = body.tables.find((t: any) => t.name === 'events');
        const name = events.columns.indexOf('actor_name');
        const id = events.columns.indexOf('actor_id');
        events.rows[0][name] = 'Marie';
        events.rows[0][id] = '01a00000-0000-7000-8000-00000000aaaa';
        // Un nom de projet distinct (en-tête, corps et ligne du projet restent d'accord) : l'entrée se retrouve dans la liste.
        header.project.name = 'Déménagement (copie)';
        body.meta.project.name = 'Déménagement (copie)';
        const projects = body.tables.find((t: any) => t.name === 'projects');
        projects.rows[0][projects.columns.indexOf('name')] = 'Déménagement (copie)';
      }),
    );
    const before = readdirSync(reserved).sort();
    await ensureTestVault(page);
    // L'application rouvre le dernier espace de Marie (« Second espace ») : elle retourne à son premier, qui a le dossier partagé réglé.
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Second espace');
    await page.getByRole('button', { name: 'Changer d’Espace de travail' }).click();
    await page.locator('.recent-open', { hasText: 'Espace de Marie' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace de Marie');
    // « Léa », qui signe les fichiers forgés ci-dessus, est reconnue par Marie dans cet espace (les personnes reconnues sont propres à chaque espace) : sa signature est juste.
    await invoke(page, 'projectfile.recognize', { filePath: join(reserved, 'autre-version.posprojet'), name: 'Léa' });
    await rubrique(page, 'Partage de projets');
    const region = page.getByRole('region', { name: 'Ouvrir un projet du dossier partagé' });
    const entries = region.getByRole('list', { name: 'Fichiers de projet du dossier partagé' }).getByRole('listitem');
    await expect(entries.filter({ hasText: 'Fichier incomplet' })).toHaveCount(1);
    await expect(entries.filter({ hasText: 'Pas un fichier de projet' })).toHaveCount(1);
    await expect(entries.filter({ hasText: 'Enregistré avec une autre version de Project OS' })).toHaveCount(1);
    await expect(entries.filter({ hasText: 'Déjà sur ce poste' }).first()).toBeVisible();
    await expect(region).toContainText('1 élément du dossier n’est pas un fichier de projet et est ignoré.');
    await expect(page.getByRole('alert')).toHaveCount(0); // aucune fenêtre ni bandeau d'erreur
    // Les entrées qui ne s'ouvrent pas n'ont pas de bouton ; les autres restent utilisables.
    await expect(entries.filter({ hasText: 'Fichier incomplet' }).getByRole('button')).toHaveCount(0);
    await expect(entries.filter({ hasText: 'Pas un fichier de projet' }).getByRole('button')).toHaveCount(0);
    expect(readdirSync(reserved).sort()).toEqual(before);

    // L'autre version : la phrase qui nomme le côté en retard, à l'ouverture comme dans la liste.
    const otherVersion = entries.filter({ hasText: 'Enregistré avec une autre version de Project OS' });
    await expect(otherVersion).toContainText('version plus ancienne de Project OS que la vôtre');
    await otherVersion.getByRole('button', { name: /Voir ce que contient le fichier du projet/ }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Demandez à la personne qui l’a enregistré de mettre à jour Project OS' }).first()).toBeVisible();
    await expect.poll(() => activeId(marie.page)).toBe('sharing-title'); // échec du détail : le focus va au titre de la rubrique
    await page.getByRole('button', { name: 'Retour à la liste' }).click();

    // Le fichier au nom de Marie sous un autre identifiant : l'aperçu l'avertit avant « Créer le projet ».
    await region.getByRole('button', { name: 'Voir ce que contient le fichier du projet Déménagement (copie)' }).click();
    await expect(page.getByText('portent le même nom que le vôtre (« Marie »)')).toBeVisible();
    await expect(page.getByText('Les noms des auteurs sont ceux écrits dans le fichier')).toBeVisible();
    await expect.poll(() => activeId(marie.page)).toBe('sharing-detail-title');
    await page.getByRole('button', { name: 'Retour à la liste' }).click();
    expect(readdirSync(reserved).sort()).toEqual(before);
    expect(existsSync(join(reserved, 'x.posprojet'))).toBe(true);
  } finally {
    await marie.app.close();
  }
});
