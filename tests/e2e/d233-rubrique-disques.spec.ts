/**
 * D233-DISQUE-SANS-LETTRE, 1b-β (UC-42, UC-26) — la rubrique « Disques montés dans un dossier » dans l'application assemblée
 * (Linux). C'est un TÉMOIN : un disque monté sans lettre de lecteur n'existe pas sous Linux, le refus et sa levée à l'écran ne
 * peuvent donc pas être produits ici sans injection (le serveur réel les prouve par `tests/integration/d233-disque-sans-lettre.test.ts`,
 * l'écran rendu par `tests/unit-web/d233-rubrique-disques.test.ts`). Parcours : un geste de document (importer et publier un modèle)
 * marche → la rubrique s'ouvre depuis « Plus » → les deux listes sont vides, le texte d'en-tête est celui de la fiche, aucune
 * explication de droit (espace individuel : la personne peut toujours), aucun mot proscrit → elle est aussi dans « Toutes les
 * rubriques » → relance : la rubrique est encore là, listes vides (rien n'est écrit par une simple visite).
 * Non éprouvé ici : Windows, disque virtuel, jonction vers un disque sans lettre.
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox, shot } from './app';
import { motsInterdits } from './helpers/w4-3-mots';
import { join } from 'node:path';

async function stubChoose(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, dir) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
  }, path);
}

test('rubrique « Disques montés dans un dossier » : s’ouvre depuis « Plus », listes vides, un geste de document marche', async () => {
  const s = sandbox();
  const template = writeDocx(join(s.root, 'Compte rendu.docx'), [p('Projet : {{projet}}')].join(''));
  let { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace disques');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace disques'));
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace disques');
    await page.evaluate(async (definition) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke('methods.importDefinition', { definition });
      if (!r.ok) throw new Error(r.error.message);
    }, documentsSimpleMethod());

    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    const dialog = page.getByRole('dialog');

    // Un geste de document : importer puis publier un modèle (un fichier est écrit dans les documents de l'espace).
    await nav.getByRole('button', { name: 'Modèles de documents', exact: true }).click();
    await stubChoose(app, template);
    await page.getByRole('button', { name: 'Importer un modèle…' }).click();
    await dialog.getByRole('button', { name: 'Parcourir…' }).click();
    await dialog.getByRole('combobox', { name: 'Méthode', exact: true }).selectOption({ label: 'Méthode simple — exemple documentaire (1.0.0)' });
    await dialog.getByRole('button', { name: 'Importer' }).click();
    await expect(dialog).toBeHidden();
    const tpl = page.locator('.documents-template[data-template="Compte rendu"]');
    await tpl.getByLabel('Donnée pour « projet »').selectOption({ label: 'Projet — Nom' });
    await tpl.getByLabel('Donnée pour « reference »').selectOption({ label: 'Document — Référence' });
    await tpl.getByRole('button', { name: 'Enregistrer les liens' }).click();
    await tpl.getByRole('button', { name: 'Publier la version 1' }).click();
    await expect(tpl.locator('.documents-header')).toContainText('Publiée v1');

    // La rubrique : depuis « Plus » (le harnais l'ouvre ; son repliement réel est éprouvé par a1-menu-simple).
    const entree = nav.getByRole('button', { name: 'Disques montés dans un dossier', exact: true });
    await expect(entree).toBeVisible();
    await entree.click();
    const ecran = page.getByTestId('mounts-page');
    await expect(ecran.getByRole('heading', { name: 'Disques montés dans un dossier', level: 1 })).toBeVisible();
    await expect(ecran).toContainText(
      'Sous Windows, un disque peut être monté dans un dossier sans lettre de lecteur. Project OS ne peut pas vérifier où mène un tel dossier : il refuse de s’en servir quand c’est un dossier qu’il a créé lui-même. Le reste du logiciel continue de fonctionner.',
    );

    // Les deux listes sont vides : le geste de document n'a rien refusé.
    await expect(ecran.getByRole('heading', { name: 'Refusés récemment sur ce poste' })).toBeVisible();
    await expect(page.getByTestId('mounts-refused')).toContainText('Aucun dossier refusé depuis le lancement de Project OS.');
    await expect(ecran.getByRole('heading', { name: 'Autorisés sur ce poste' })).toBeVisible();
    await expect(page.getByTestId('mounts-allowed')).toContainText('Aucun dossier autorisé sur ce poste.');
    await expect(ecran.getByRole('button', { name: 'Autoriser ce dossier sur ce poste…' })).toHaveCount(0);
    await expect(ecran.getByRole('button', { name: 'Retirer l’autorisation' })).toHaveCount(0);

    // Espace individuel : la personne peut toujours, aucune explication de droit.
    await expect(page.getByTestId('mounts-who')).toHaveCount(0);

    // Aucun mot proscrit, aucun identifiant.
    expect(motsInterdits(await ecran.innerText()).map(([nom]) => nom)).toEqual([]);
    await shot(page, 'd233-01-rubrique-disques', { hideNotifications: true });

    // Actualiser la liste : aucune erreur, listes toujours vides.
    await ecran.getByRole('button', { name: 'Actualiser la liste' }).click();
    await expect(page.getByTestId('mounts-refused')).toContainText('Aucun dossier refusé depuis le lancement de Project OS.');
    await expect(ecran.getByRole('alert')).toHaveCount(0);

    // « Toutes les rubriques » la liste aussi.
    await nav.getByRole('button', { name: 'Toutes les rubriques', exact: true }).click();
    await expect(page.locator('.all-sections-row[data-section="disques-montes"]')).toBeVisible();

    // Relance : la rubrique est toujours là, listes vides (rien n'est écrit par une simple visite).
    await app.close();
    ({ app, page } = await launch(s));
    const nav2 = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await nav2.getByRole('button', { name: 'Disques montés dans un dossier', exact: true }).click();
    await expect(page.getByTestId('mounts-refused')).toContainText('Aucun dossier refusé depuis le lancement de Project OS.');
    await expect(page.getByTestId('mounts-allowed')).toContainText('Aucun dossier autorisé sur ce poste.');
  } finally {
    await app.close().catch(() => undefined);
  }
});
