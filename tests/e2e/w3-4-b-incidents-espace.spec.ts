/**
 * W3-4 (vague 3 de l’audit avant diffusion, D-220), moment B — les incidents d’un espace vus par une personne non informaticienne.
 * Un espace avec un projet est créé par l’écran ; à chaque incident l’application est relancée (comme après un arrêt) :
 *  1. espace laissé ouvert par un autre poste : reprise confirmée au clavier, tracée ;
 *  2. espace d’une version plus récente du logiciel : message vrai, fichier de l’espace inchangé, autre espace ouvrable ;
 *  3. fichier de l’espace en lecture seule (drapeau « immuable » du système, `chattr +i`, valable même pour root) : message
 *     vrai, rien de perdu une fois le fichier rétabli ;
 *  4. dossier des documents absent : message vrai sur la page « Dossier des documents », l’espace reste ouvert, aucun fichier
 *     écrit dans l’espace à la place, retrouvé une fois le dossier remis.
 * Après chaque incident la donnée du projet est encore là. Fenêtre 1366 × 768 sans défilement horizontal, mots contrôlés.
 *
 * Dit : le décor des incidents est posé sur le disque entre deux lancements (verrou déposé, version du manifeste, drapeau
 * du fichier, dossier déplacé) — impossible à l’écran ; le dossier des documents est réglé par l’API (`documents.setFolder`,
 * le dialogue natif n’étant pas utile ici). Linux seulement pour le drapeau ; ni Windows ni personne devant l’écran.
 */
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { p as paragraphe, writeDocx } from '../fixtures/documents/docx-builder';
import { noteMethod } from '../fixtures/documents/method';
import { controlerEcran } from './helpers/w3-4-controles';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique, nouveauProjet } from './helpers/espaces';

const nav = (page: Page, name: string) => rubrique(page, name);

async function api<T = any>(page: Page, method: string, params: unknown = {}): Promise<T> {
  return page.evaluate(
    async ([m, q]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, q as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    [method, params] as [string, unknown],
  ) as Promise<T>;
}

/** Le projet saisi à l’écran et son action sont encore là. */
async function donneesRetrouvees(page: Page): Promise<void> {
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace B');
  await nav(page, 'Projets');
  await ouvrirProjet(page, 'Projet B');
  await ongletProjet(page, 'Actions');
  await expect(page.locator('.view-list tr[data-item-ref="A-1"]')).toContainText('Appeler le prestataire');
}

test('incidents d’espace : verrou, version plus récente, lecture seule, dossier des documents absent — message vrai, rien de perdu', async () => {
  test.setTimeout(600_000);
  const s = sandbox();
  const wsDir = join(s.workspaces, 'Espace B');
  const partage = join(s.root, 'partage');
  mkdirSync(partage, { recursive: true });

  // ---------------------------------------------------------------- Mise en place par l’écran
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace B');
  await page.getByLabel('Dossier de l’Espace de travail').fill(wsDir);
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace B');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet B');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Actions');
  await page.getByRole('button', { name: '+ Action' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titre').fill('Appeler le prestataire');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await donneesRetrouvees(page);
  await app.close();

  // ---------------------------------------------------------------- 1. Espace laissé ouvert par un autre poste
  const nonce = randomUUID();
  mkdirSync(join(wsDir, '.project-os.lock'));
  writeFileSync(
    join(wsDir, '.project-os.lock', `${nonce}.json`),
    JSON.stringify({ nonce, pid: 4242, host: 'poste-bureau-2', since: '2026-11-12T17:30:00.000Z', appVersion: '0.9.2', user: 'Alex', account: true }),
  );
  ({ app, page } = await launch(s));
  const panneau = page.locator('[data-lock-takeover]');
  await expect(panneau).toContainText('Espace de travail ouvert sur un autre poste');
  await expect(panneau).toContainText('ouvert sur un autre poste par le compte « Alex »'); // FDP-15
  await controlerEcran(page, 'espace ouvert ailleurs');
  const reprendre = panneau.getByRole('button', { name: 'Reprendre l’Espace de travail sur ce poste' });
  await expect(reprendre).toBeDisabled();
  // Au clavier : la case, puis le bouton, puis Entrée. Le focus est visible sur la case.
  const case_ = panneau.getByLabel('Je confirme que l’autre poste (compte « Alex ») n’utilise plus cet Espace de travail');
  await case_.focus();
  await expect(case_).toBeFocused();
  await page.keyboard.press('Space');
  await expect(case_).toBeChecked();
  await expect(reprendre).toBeEnabled();
  await reprendre.focus();
  await page.keyboard.press('Enter');
  await donneesRetrouvees(page);
  await app.close();

  // ---------------------------------------------------------------- 2. Espace d’une version plus récente
  const manifeste = join(wsDir, 'project-os-workspace.json');
  const original = readFileSync(manifeste, 'utf8');
  writeFileSync(manifeste, original.replace(/"formatVersion":\s*\d+/, '"formatVersion": 999'));
  const posee = readFileSync(manifeste, 'utf8');
  ({ app, page } = await launch(s));
  await expect(page.getByText('Le dernier Espace de travail utilisé n’a pas pu être rouvert.')).toBeVisible();
  await expect(page.getByText('Cet Espace de travail utilise un format plus récent que ce logiciel. Mettez le logiciel à jour pour l’ouvrir.')).toBeVisible();
  await controlerEcran(page, 'espace plus récent');
  // L’accueil reste utilisable, l’espace reste dans la liste, rien n’a été modifié dans le dossier de l’espace.
  await expect(page.getByRole('heading', { name: 'Créer un espace de travail' })).toBeVisible();
  await expect(page.locator('.recent-open', { hasText: 'Espace B' })).toBeVisible();
  expect(readFileSync(manifeste, 'utf8')).toBe(posee);
  // Le même refus, par le clic sur l’espace récent, est dit au même endroit — et c’est bien un second message, pas la bannière
  // de démarrage déjà affichée (revue g47 `essais-e2e-456-2`).
  const refus = page.getByRole('alert').filter({ hasText: 'format plus récent' });
  await expect(refus).toHaveCount(1);
  await page.locator('.recent-open', { hasText: 'Espace B' }).click();
  await expect(refus).toHaveCount(2);
  await expect(refus.nth(1)).toBeVisible();
  await app.close();
  writeFileSync(manifeste, original);
  ({ app, page } = await launch(s));
  await donneesRetrouvees(page);
  await app.close();

  // ---------------------------------------------------------------- 3. Fichier de l’espace en lecture seule
  // Le drapeau « immuable » (`chattr +i`) n’existe que sous Linux et n’est posé que par root : ailleurs l’étape est sautée
  // et dite, les étapes 1, 2 et 4 restant jouées partout (revue g47 `sauvegarde-coffre-5`, `essais-e2e-456-1`).
  const immuablePossible = process.platform === 'linux' && process.getuid?.() === 0;
  if (immuablePossible) {
    const base = join(wsDir, 'workspace.sqlite');
    execFileSync('chattr', ['+i', base]);
    try {
      ({ app, page } = await launch(s));
      await expect(page.getByText('Le dernier Espace de travail utilisé n’a pas pu être rouvert.')).toBeVisible();
      await expect(page.getByText(/La base de données de l’Espace de travail est en lecture seule/)).toBeVisible();
      await expect(page.getByText(/droits sur le dossier/)).toBeVisible();
      await controlerEcran(page, 'Espace de travail en lecture seule');
      await app.close();
    } finally {
      execFileSync('chattr', ['-i', base]);
    }
    ({ app, page } = await launch(s));
    await donneesRetrouvees(page);
  } else {
    console.log('Étape 3 (fichier de l’espace en lecture seule) sautée : le drapeau « immuable » demande Linux et root.');
    ({ app, page } = await launch(s));
    await donneesRetrouvees(page);
  }

  // ---------------------------------------------------------------- 4. Dossier des documents absent
  await api(page, 'documents.setFolder', { folderPath: partage });
  await app.close();
  renameSync(partage, `${partage}-parti`);
  ({ app, page } = await launch(s));
  await donneesRetrouvees(page);
  await nav(page, 'Dossier des documents');
  await expect(page.getByText('dossier injoignable')).toBeVisible();
  const alerte = page.getByText(/est injoignable : il est introuvable/);
  await expect(alerte).toBeVisible();
  await expect(alerte).toContainText('rien n’est écrit dans l’Espace de travail à la place');
  await controlerEcran(page, 'dossier des documents absent');
  // Une écriture de document est réellement tentée pendant que le dossier est absent : elle est refusée en français, et rien
  // n’est replié dans l’espace (revue g47 `essais-e2e-456-5`). Dit : l’import passe par l’API, le dialogue natif n’étant pas l’objet.
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const archives = await api<{ id: string }>(page, 'projects.create', { name: 'Archives B', code: 'ARB', methodKey: 'test.documents' });
  const aImporter = writeDocx(join(s.root, 'note-a-importer.docx'), paragraphe('Compte rendu de la réunion du 12 novembre.'));
  const refusEcriture = await api<string>(page, 'documents.importFile', {
    projectId: archives.id,
    typeKey: 'note',
    sourcePath: aImporter,
    title: 'Note importée',
  }).then(
    () => 'écriture acceptée',
    (e: Error) => e.message,
  );
  expect(refusEcriture, 'l’import doit être refusé tant que le dossier des documents est injoignable').toContain('injoignable');
  expect(refusEcriture).toContain('Rien n’a été écrit : les documents ne sont jamais rangés dans l’Espace de travail local à la place.');
  // Message pour une personne : aucun code système (le préfixe « page.evaluate: Error: » vient du harnais, pas du produit).
  expect(refusEcriture.replace(/^page\.evaluate: Error: /, '')).not.toMatch(/ENOENT|EPERM|EACCES|Error:/);
  await app.close();
  // Rien n’est écrit dans l’espace à la place ; le dossier remis, tout est retrouvé.
  const documentsDeLEspace = join(wsDir, 'files', 'documents');
  expect(existsSync(documentsDeLEspace) ? readdirSync(documentsDeLEspace) : []).toEqual([]);
  renameSync(`${partage}-parti`, partage);
  ({ app, page } = await launch(s));
  await donneesRetrouvees(page);
  await nav(page, 'Dossier des documents');
  await expect(page.getByText('dossier injoignable')).toHaveCount(0);
  await app.close();
});
