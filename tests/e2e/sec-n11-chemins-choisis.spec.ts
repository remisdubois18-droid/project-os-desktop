/**
 * SEC-N11 (audit du 16/12/2026, D-425) — dans l'application assemblée, règle du produit entière (`cheminsLibres: false`) :
 * un chemin hors de l'espace n'est lu ou écrit que s'il a été choisi dans une fenêtre du système (« Parcourir… »), ou tapé
 * puis autorisé dans la fenêtre de confirmation posée par le processus principal. Un appel direct au pont avec un chemin
 * jamais choisi est refusé ; un lien symbolique est refusé avec un message clair.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, readdirSync, symlinkSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { DOSSIER_DU_SYSTEME, ensureTestVault, launch, sandbox, type Sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet, rubrique } from './helpers/espaces';
import { autresGestes } from './helpers/autres-gestes';

type Box = { title?: string; message?: string; detail?: string; buttons?: string[] };

/** Fenêtre de confirmation du principal remplacée : réponse fixe (0 « Autoriser », 1 « Annuler »), fenêtres relevées. */
async function repondre(app: ElectronApplication, response: number): Promise<void> {
  await app.evaluate(({ dialog }, r) => {
    const g = globalThis as unknown as { __boxes?: unknown[] };
    g.__boxes ??= [];
    (dialog as unknown as Record<string, unknown>).showMessageBox = async (...a: unknown[]) => {
      g.__boxes!.push(a.at(-1));
      return { response: r, checkboxChecked: false };
    };
  }, response);
}
const fenetres = (app: ElectronApplication): Promise<Box[]> => app.evaluate(() => ((globalThis as unknown as { __boxes?: Box[] }).__boxes ?? []) as Box[]);

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

/** Appel direct au pont (sans le client de l'écran, donc sans confirmation) : la réponse telle quelle. */
async function brut(page: Page, method: string, params: unknown): Promise<{ ok: boolean; error?: { code: string; message: string; details?: { reason?: string } } }> {
  return page.evaluate(
    async ([m, p]) => (await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never)) as never,
    [method, params] as const,
  );
}

async function espace(page: Page, s: Sandbox, nom: string): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, nom));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
}

test('document : tapé puis autorisé, choisi par « Parcourir… », lien refusé ; appels directs non choisis refusés', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const dir = join(s.root, 'fichiers');
  mkdirSync(dir, { recursive: true });
  const pdf = join(dir, 'Plan de projet.pdf');
  const png = join(dir, 'schema.png');
  writeFileSync(pdf, makePdf(1));
  writeFileSync(png, makePng(32, 16));
  const secret = join(dir, 'secret.txt');
  writeFileSync(secret, 'motsecret');
  const lien = join(dir, 'lien.pdf');
  symlinkSync(secret, lien);
  const { app, page } = await launch(s, { cheminsLibres: false });
  try {
    await espace(page, s, 'Espace chemins');
    await nouveauProjet(page);
    await page.getByRole('radio', { name: /Méthode simple/ }).check();
    await page.getByRole('button', { name: 'Continuer' }).click();
    await page.getByLabel('Nom du projet').fill('Projet chemins');
    await page.getByRole('button', { name: 'Créer le projet' }).click();
    await expect(page.getByRole('heading', { name: /Projet chemins/ })).toBeVisible();
    await ongletProjet(page, 'Documents', { exact: true });
    const dialog = page.getByRole('dialog', { name: 'Ajouter un document' });

    // 1. Chemin tapé, « Annuler » dans la fenêtre du principal : rien n'est ajouté, l'écran le dit.
    await repondre(app, 1);
    await page.getByRole('button', { name: 'Ajouter un document…' }).click();
    await dialog.getByLabel('Fichier').fill(pdf);
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await expect(dialog.getByRole('alert').first()).toContainText('cet emplacement n’a pas été autorisé');
    await expect(page.locator('.documents-row')).toHaveCount(0);
    let boxes = await fenetres(app);
    expect(boxes).toHaveLength(1);
    expect(boxes[0]).toMatchObject({ title: 'Lire un fichier', message: 'Autoriser Project OS à lire ce fichier ?', buttons: ['Autoriser', 'Annuler'] });
    expect(boxes[0]!.detail).toContain(pdf);

    // 2. Même chemin, « Autoriser » : le document est ajouté.
    await repondre(app, 0);
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('.documents-row')).toHaveCount(1);
    expect(await fenetres(app)).toHaveLength(2);

    // 3. Fichier choisi par « Parcourir… » (fenêtre du système) : aucune confirmation de plus.
    await page.getByRole('button', { name: 'Ajouter un document…' }).click();
    await stubOpenDialog(app, png);
    await dialog.getByRole('button', { name: 'Parcourir…' }).click();
    await expect(dialog.getByLabel('Fichier')).toHaveValue(png);
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('.documents-row')).toHaveCount(2);
    expect(await fenetres(app)).toHaveLength(2);

    // 4. Lien symbolique choisi : refusé avec un message clair, sans confirmation, rien d'ajouté.
    await page.getByRole('button', { name: 'Ajouter un document…' }).click();
    await stubOpenDialog(app, lien);
    await dialog.getByRole('button', { name: 'Parcourir…' }).click();
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await expect(dialog.getByRole('alert').first()).toContainText('« lien.pdf » est un lien vers un autre emplacement');
    await expect(page.locator('.documents-row')).toHaveCount(2);
    expect(await fenetres(app)).toHaveLength(2);
    await dialog.getByRole('button', { name: 'Annuler' }).click();

    // 5. Appels directs au pont avec des chemins jamais choisis : refusés (le script d'une page piégée n'irait pas plus loin).
    const projectId = await page.evaluate(async () => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke('projects.list' as never, undefined as never);
      return ((r as { data: { id: string }[] }).data[0]!).id;
    });
    const jamais = join(dir, 'jamais-choisi.pdf');
    writeFileSync(jamais, makePdf(1));
    for (const [m, p] of [
      ['documents.importFile', { projectId, typeKey: 'document', sourcePath: jamais, title: 'Jamais' }],
      ['backup.create', { destination: join(dir, 'vol.posbackup'), password: 'mot-de-passe-vol-1' }],
      ['extensions.inspect', { path: jamais }],
      ['imports.scanDocuments', { projectId, directory: dir }],
      // SAP-02 (audit du 21/12/2026) : le fichier de projet reçu passe par la garde ; un fichier absent n'est pas distingué
      // d'un fichier présent (plus de sonde d'existence), rien n'est lu.
      // (`secret.txt` n'est pas visé : le lien choisi à l'étape 4 y mène, il est donc couvert.)
      ['projectfile.inspect', { filePath: jamais }],
      ['projectfile.inspect', { filePath: join(dir, 'nexiste-pas.posprojet') }],
      ['projectfile.recognize', { filePath: jamais, name: 'Inconnu' }],
      ['projectfile.take', { filePath: jamais, expected: { bodySha256: 'a'.repeat(64), offerId: null, motiveRequired: false, signerFingerprint: null } }],
      ['projectfile.apply', { filePath: jamais, expected: { bodySha256: 'a'.repeat(64), signerFingerprint: null } }],
    ] as const) {
      const r = await brut(page, m, p);
      expect(r.ok, m).toBe(false);
      expect(r.error, m).toMatchObject({ code: 'FORBIDDEN', details: { reason: 'path_not_chosen' } });
    }
    expect(existsSync(join(dir, 'vol.posbackup'))).toBe(false);
    expect(await fenetres(app)).toHaveLength(2);

    // 6. SAP-03 : un dossier choisi pour importer des documents ne sert qu'à les lire ; le choix d'un dossier d'espace ne
    // donne rien ; un dossier trop large est refusé dès la fenêtre.
    await stubOpenDialog(app, dir);
    expect((await brut(page, 'shell.chooseDirectory', { purpose: 'importDocuments' })).ok).toBe(true);
    expect((await brut(page, 'imports.scanDocuments', { projectId, directory: dir })).ok).toBe(true);
    for (const [m, p] of [
      ['techlog.export', { path: join(dir, 'journal.txt') }],
      ['backup.scheduleSet', { destination: dir, rhythm: 'weekly', keep: null, password: 'mot-de-passe-vol-2' }],
      ['extensions.inspect', { path: jamais }],
    ] as const) expect((await brut(page, m, p)).error, m).toMatchObject({ code: 'FORBIDDEN', details: { reason: 'path_not_chosen' } });
    const parent = join(s.root, 'parent-espace');
    mkdirSync(parent);
    await stubOpenDialog(app, parent);
    expect((await brut(page, 'shell.chooseDirectory', { purpose: 'workspaceLocation' })).ok).toBe(true);
    expect((await brut(page, 'imports.scanDocuments', { projectId, directory: parent })).error).toMatchObject({ details: { reason: 'path_not_chosen' } });
    await stubOpenDialog(app, DOSSIER_DU_SYSTEME);
    const large = await brut(page, 'shell.chooseDirectory', { purpose: 'importDocuments' });
    expect(large.error).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('trop large') });
    expect((await brut(page, 'imports.scanDocuments', { projectId, directory: DOSSIER_DU_SYSTEME })).error).toMatchObject({ details: { reason: 'path_not_chosen' } });
    expect(existsSync(join(dir, 'journal.txt'))).toBe(false);
  } finally {
    await app.close();
  }
});

test('sauvegarde programmée : dossier tapé autorisé une fois, puis reconnu (réglage modifié sans nouvelle confirmation)', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const cle = join(s.root, 'cle-usb');
  mkdirSync(cle, { recursive: true });
  const { app, page } = await launch(s, { noKeyring: true, cheminsLibres: false });
  try {
    await espace(page, s, 'Espace programmé');
    await ensureTestVault(page);
    await rubrique(page, 'Sauvegarde et restauration');
    await autresGestes(page);
    const card = page.getByTestId('backup-schedule');
    await card.getByLabel('Dossier des sauvegardes').fill(cle);
    await card.getByLabel('Mot de passe de la programmation', { exact: true }).fill('mot-de-passe-programme-e2e');
    await card.getByLabel('Confirmer le mot de passe de la programmation').fill('mot-de-passe-programme-e2e');

    await repondre(app, 1);
    await card.getByRole('button', { name: 'Enregistrer la programmation' }).click();
    await expect(card.getByRole('alert').first()).toContainText('cet emplacement n’a pas été autorisé');
    const boxes = await fenetres(app);
    expect(boxes).toHaveLength(1);
    expect(boxes[0]).toMatchObject({ title: 'Écrire dans un dossier', message: 'Autoriser Project OS à écrire dans ce dossier ?' });
    expect(boxes[0]!.detail).toContain(cle);

    await repondre(app, 0);
    await card.getByRole('button', { name: 'Enregistrer la programmation' }).click();
    const state = card.getByTestId('backup-schedule-state');
    await expect(state).toContainText('chaque vendredi à 12:00');
    expect(await fenetres(app)).toHaveLength(2);

    // Passage forcé (écriture interne de la partie locale) : le fichier est écrit dans le dossier autorisé.
    await card.getByRole('button', { name: 'Sauvegarder maintenant' }).click();
    await expect(state.getByTestId('backup-schedule-last')).toContainText('(programmée).posbackup');
    expect(readdirSync(cle).filter((n) => n.endsWith('.posbackup'))).toHaveLength(1);

    // Rythme changé, même dossier : la destination réglée est connue, aucune nouvelle confirmation.
    await card.getByLabel('Fréquence').selectOption('daily');
    await card.getByRole('button', { name: 'Enregistrer la programmation' }).click();
    await expect(state).toContainText('chaque jour');
    expect(await fenetres(app)).toHaveLength(2);

    // SAP-03 (choix du propriétaire du 21/12/2026) : un dossier trop large choisi par « Parcourir… » est refusé à l'écran ;
    // un dossier précis choisi ainsi sert à la programmation sans confirmation de plus.
    await stubOpenDialog(app, DOSSIER_DU_SYSTEME);
    await card.getByRole('button', { name: 'Parcourir…' }).click();
    await expect(card.getByRole('alert').first()).toContainText('trop large');
    await expect(card.getByLabel('Dossier des sauvegardes')).toHaveValue(cle);
    const cle2 = join(s.root, 'cle-usb-2');
    mkdirSync(cle2);
    await stubOpenDialog(app, cle2);
    await card.getByRole('button', { name: 'Parcourir…' }).click();
    await expect(card.getByLabel('Dossier des sauvegardes')).toHaveValue(cle2);
    await card.getByRole('button', { name: 'Enregistrer la programmation' }).click();
    await expect(card.getByRole('alert')).toHaveCount(0);
    await card.getByRole('button', { name: 'Sauvegarder maintenant' }).click();
    await expect.poll(() => readdirSync(cle2).filter((n) => n.endsWith('.posbackup')).length).toBe(1);
    expect(await fenetres(app)).toHaveLength(2);
  } finally {
    await app.close();
  }
});
