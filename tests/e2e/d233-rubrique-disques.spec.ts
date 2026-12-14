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
import { IPC_INVOKE_CHANNEL, type ProjectOsBridge } from '../../src/core/contracts/bridge';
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
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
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

/**
 * Les gestes de la rubrique (avenant D-234, session 1c, partie écran) : « Autoriser ce dossier sur ce poste… » (fenêtre, case,
 * « Autoriser ») puis « Retirer l’autorisation », cliqués dans l'application assemblée. Un disque monté sans lettre n'existe pas
 * sous Linux : le serveur réel ne peut donc pas produire de dossier refusé ici. Le harnais remplace, côté processus principal et
 * pour ces trois méthodes seulement, la réponse du canal d'appels (le reste passe au serveur réel) ; il garde les paramètres reçus.
 * Prouvé ici : l'écran réel, sans aucune donnée de droit, laisse les deux boutons actifs et envoie les paramètres exacts.
 * Non prouvé ici : le serveur (essais d'intégration `d233-disque-sans-lettre.test.ts`) et Windows.
 */
test('rubrique « Disques montés dans un dossier » : « Autoriser » puis « Retirer » sont cliquables, jamais inactifs pour un compte actif', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace gestes');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace gestes'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace gestes');

    await app.evaluate(({ ipcMain }, channel) => {
      type Mount = { place: string; path: string; label: string; at: string; seenIn?: string };
      const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (event: unknown, payload: unknown) => Promise<unknown>> })._invokeHandlers;
      const real = handlers.get(channel)!;
      const refused: Mount[] = [
        { place: 'documents', path: 'files/documents/aaaaaaaa-0000-4000-8000-000000000001/versions', label: 'Dossier du document « Plan de charge »', at: '2026-11-16T09:30:00.000Z', seenIn: 'documents' },
      ];
      let allowed: Mount[] = [];
      const calls: { method: string; params: unknown }[] = [];
      (globalThis as unknown as { __mountCalls: typeof calls }).__mountCalls = calls;
      const lists = () => ({ ok: true, data: { refused: [...refused], allowed: [...allowed] } });
      ipcMain.removeHandler(channel);
      ipcMain.handle(channel, async (event, payload: { method?: string; params?: { place: string; path: string } }) => {
        const m = payload?.method ?? '';
        if (m === 'workspace.mounts') return lists();
        if (m === 'workspace.allowMount') {
          calls.push({ method: m, params: payload.params });
          const i = refused.findIndex((r) => r.path === payload.params!.path);
          if (i >= 0) allowed = [{ ...refused.splice(i, 1)[0]!, seenIn: undefined }, ...allowed];
          return lists();
        }
        if (m === 'workspace.forgetMount') {
          calls.push({ method: m, params: payload.params });
          allowed = allowed.filter((a) => a.path !== payload.params!.path);
          return lists();
        }
        return real(event, payload);
      });
    }, IPC_INVOKE_CHANNEL);

    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await nav.getByRole('button', { name: 'Disques montés dans un dossier', exact: true }).click();
    const ecran = page.getByTestId('mounts-page');
    const refuses = page.getByTestId('mounts-refused');
    const autorises = page.getByTestId('mounts-allowed');

    // Aucune explication de droit, bouton actif.
    await expect(page.getByTestId('mounts-who')).toHaveCount(0);
    await expect(refuses).toContainText('Dossier du document « Plan de charge »');
    const autoriser = refuses.getByRole('button', { name: 'Autoriser ce dossier sur ce poste…' });
    await expect(autoriser).toBeEnabled();
    await autoriser.click();

    // Fenêtre : « Autoriser » inactif tant que la case n'est pas cochée.
    const dialog = page.getByRole('dialog');
    const confirmer = dialog.getByRole('button', { name: 'Autoriser', exact: true });
    await expect(confirmer).toBeDisabled();
    await dialog.getByRole('checkbox').check();
    await expect(confirmer).toBeEnabled();
    await confirmer.click();
    await expect(dialog).toBeHidden();
    await expect(ecran.getByRole('status')).toContainText('Dossier autorisé sur ce poste.');
    await expect(refuses).toContainText('Aucun dossier refusé depuis le lancement de Project OS.');
    await expect(autorises).toContainText('Dossier du document « Plan de charge »');

    // Retirer : actif lui aussi, sans explication de droit.
    const retirer = autorises.getByRole('button', { name: 'Retirer l’autorisation' });
    await expect(retirer).toBeEnabled();
    await expect(page.getByTestId('mounts-who')).toHaveCount(0);
    await retirer.click();
    await expect(ecran.getByRole('status')).toContainText('Autorisation retirée.');
    await expect(autorises).toContainText('Aucun dossier autorisé sur ce poste.');

    // Paramètres exacts reçus par le serveur, dans l'ordre des gestes.
    const path = 'files/documents/aaaaaaaa-0000-4000-8000-000000000001/versions';
    const calls = await app.evaluate(() => (globalThis as unknown as { __mountCalls: unknown }).__mountCalls);
    expect(calls).toEqual([
      { method: 'workspace.allowMount', params: { place: 'documents', path, acknowledged: true } },
      { method: 'workspace.forgetMount', params: { place: 'documents', path } },
    ]);
    expect(motsInterdits(await ecran.innerText()).map(([nom]) => nom)).toEqual([]);
  } finally {
    await app.close().catch(() => undefined);
  }
});
