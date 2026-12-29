/**
 * Reste de RCI-03 (audit du 21/12/2026) — application assemblée : une lecture en échec que son écran ne disait pas est dite par
 * l'encart commun « Une partie de cet écran n'a pas pu être chargée », avec « Réessayer ». Pannes simulées dans le processus
 * principal, dans cinq écrans (projets, réunions, documents, enregistrements, assistant), dans une fenêtre, et là où un
 * enregistrement serait parti d'une valeur jamais lue.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { installerPannes, lecturesRefusees, pannes } from './helpers/pannes';
import { appelPont as api } from './helpers/pont';
import { tousLesProjets } from './helpers/projets-filtre';

const encart = (page: Page) => page.locator('main [data-read-failures]');
const PHRASE = 'Une partie de cet écran n’a pas pu être chargée.';
const PANNE = 'Panne de lecture simulée.';

/** Compte les contenus ajoutés dans une zone d'alerte, donc lus à voix haute (texte : ce projet n'a pas la bibliothèque DOM). */
const COMPTER_LES_ANNONCES = `(() => {
  window.__annonces = 0;
  new MutationObserver((changes) => {
    for (const c of changes) {
      const at = c.target instanceof Element ? c.target : c.target.parentElement;
      const added = Array.from(c.addedNodes).some((n) => n instanceof Element && (n.matches('[role="alert"]') || n.querySelector('[role="alert"]')));
      if (added || (at && at.closest('[role="alert"]'))) window.__annonces++;
    }
  }).observe(document.querySelector('main'), { childList: true, subtree: true, characterData: true });
})();`;

test('Lectures en échec : dites une fois, « Réessayer » rétablit l’écran, rien ne part d’une valeur non lue', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  page.setDefaultTimeout(8_000);
  const main = page.locator('main');
  /** Réessaie tant qu'un bandeau de lecture reste à l'écran (encart commun, puis bandeaux propres à l'écran). */
  const reessayer = async () => {
    await pannes(app, []);
    const boutons = main.locator('.banner-error').getByRole('button', { name: 'Réessayer' });
    await expect(async () => {
      if (await boutons.count()) await boutons.first().click({ timeout: 1_000 });
      await expect(main.locator('.banner-error')).toHaveCount(0, { timeout: 1_000 });
    }).toPass({ timeout: 10_000 });
  };
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Lectures en panne');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Pannes'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toBeVisible();
    const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Portail', methodKey: 'builtin.simple', fields: {} });
    await api(page, 'meetings.schedule', { projectId: projet.id, title: 'Comité de décembre', date: '2026-12-29' });
    await installerPannes(app);
    await rubrique(page, 'Mon travail');
    await expect(encart(page)).toHaveCount(0);

    // Projets.
    await pannes(app, ['projects.list']);
    await rubrique(page, 'Projets');
    await expect(main).toContainText(PANNE);
    await expect(main).not.toContainText('Aucun projet');
    await shot(page, 'lectures-en-echec-01-projets', { hideNotifications: true });
    await reessayer();
    await tousLesProjets(page);
    await expect(page.locator('.project-card', { hasText: 'Portail' })).toBeVisible();

    // Enregistrements : la liste des réunions n'est pas lue, « Aucune réunion » serait faux.
    await rubrique(page, 'Enregistrements');
    await expect(page.getByLabel('Réunion', { exact: true }).locator('option', { hasText: 'Comité de décembre' })).toBeAttached();
    await rubrique(page, 'Mon travail');
    await pannes(app, ['items.list']);
    await rubrique(page, 'Enregistrements');
    await expect(encart(page)).toContainText(PHRASE);
    await expect(encart(page)).toContainText(PANNE);
    await expect(main).not.toContainText('Aucune réunion dans ce projet');
    // Annonce : une seule fois, sans prendre le focus, et sans revenir à chaque relecture de l'écran.
    await page.getByLabel('Projet', { exact: true }).focus();
    await page.evaluate(COMPTER_LES_ANNONCES);
    for (const n of [1, 2, 3]) {
      const avant = await lecturesRefusees(app);
      await api(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: `Action ${n}` });
      await expect.poll(() => lecturesRefusees(app)).toBeGreaterThan(avant);
    }
    await expect(encart(page)).toHaveCount(1);
    expect(await page.evaluate('window.__annonces')).toBe(0);
    await expect(page.getByLabel('Projet', { exact: true })).toBeFocused();
    await shot(page, 'lectures-en-echec-02-enregistrements', { hideNotifications: true });
    // Au clavier : l'encart disparaît avec son bouton, le focus reste dans la page.
    await pannes(app, []);
    await encart(page).getByRole('button', { name: 'Réessayer' }).press('Enter');
    await expect(encart(page)).toHaveCount(0);
    expect(await page.evaluate('document.activeElement !== document.body')).toBe(true);
    await expect(page.getByLabel('Réunion', { exact: true }).locator('option', { hasText: 'Comité de décembre' })).toBeAttached();

    // Assistant IA : l'écran dit lui-même l'échec, l'encart ne le répète pas.
    await pannes(app, ['providers.list']);
    await rubrique(page, 'Assistant IA');
    await expect(main.locator('.banner-error')).toContainText(PANNE);
    await expect(encart(page)).toHaveCount(0);
    await shot(page, 'lectures-en-echec-03-assistant', { hideNotifications: true });
    await reessayer();

    // Réunions et documents d'un projet.
    await rubrique(page, 'Projets');
    await tousLesProjets(page);
    await page.locator('.project-card', { hasText: 'Portail' }).click();
    await ongletProjet(page, 'Tableau de bord');
    await pannes(app, ['meetings.list']);
    await ongletProjet(page, 'Réunions');
    await expect(main).toContainText(PANNE);
    await expect(main).not.toContainText(/Aucune réunion (à venir|passée|pour l’instant)/);
    await shot(page, 'lectures-en-echec-04-reunions', { hideNotifications: true });
    await reessayer();
    await expect(main).toContainText('Comité de décembre');
    await pannes(app, ['documents.list', 'documents.listTemplates']);
    await ongletProjet(page, 'Documents');
    await expect(main).toContainText(PANNE);
    await expect(encart(page)).toHaveCount(1);
    await expect(main).not.toContainText('Aucun document pour l’instant');
    await shot(page, 'lectures-en-echec-05-documents', { hideNotifications: true });
    await reessayer();
    await expect(main).toContainText('Aucun document pour l’instant');

    // Fenêtre : l'encart est dedans, pas derrière, et « Créer le projet » attend les champs obligatoires de la méthode.
    await rubrique(page, 'Projets');
    await pannes(app, ['methods.get']);
    await page.getByRole('button', { name: 'Nouveau projet', exact: true }).first().click();
    const fenetre = page.getByRole('dialog', { name: /Nouveau projet/ });
    await expect(fenetre.locator('[data-read-failures]')).toContainText(PHRASE);
    await expect(encart(page).and(page.locator(':not([role="dialog"] *)'))).toHaveCount(0);
    await fenetre.getByRole('button', { name: 'Continuer' }).click();
    await fenetre.getByLabel('Nom du projet').fill('Second');
    await expect(fenetre.getByRole('button', { name: 'Créer le projet', exact: true })).toBeDisabled();
    await shot(page, 'lectures-en-echec-06-fenetre', { hideNotifications: true });
    await pannes(app, []);
    await fenetre.locator('[data-read-failures]').getByRole('button', { name: 'Réessayer' }).click();
    await expect(fenetre.locator('[data-read-failures]')).toHaveCount(0);
    await expect(fenetre.getByRole('button', { name: 'Créer le projet', exact: true })).toBeEnabled();
    await expect(fenetre.getByLabel('Nom du projet')).toHaveValue('Second');
    // Autre méthode choisie, non lue : la précédente, encore en mémoire, ne permet pas de créer.
    await fenetre.getByRole('button', { name: 'Retour' }).click();
    await pannes(app, ['methods.get']);
    await fenetre.getByTestId('wizard-methods').locator('> summary').click();
    await fenetre.getByRole('group', { name: 'Méthode du projet' }).getByRole('radio').and(page.locator(':not(:checked)')).first().check();
    await fenetre.getByRole('button', { name: 'Continuer' }).click();
    await expect(fenetre.locator('[data-read-failures]')).toContainText(PHRASE);
    await expect(fenetre.getByRole('button', { name: 'Créer le projet', exact: true })).toBeDisabled();
    await expect(fenetre).not.toContainText('Méthode :');
    await pannes(app, []);
    await fenetre.getByRole('button', { name: 'Annuler' }).click();
    await page.getByRole('button', { name: /Abandonner/ }).click();

    // Politique des extensions non lue : rien ne s'enregistre, les éditeurs approuvés ne sont pas remplacés par du vide.
    await api(page, 'extensions.setPolicy', { requireSignature: true, approvedPublishers: [{ fingerprint: 'a'.repeat(64), name: 'Éditeur connu' }] });
    await pannes(app, ['extensions.policy']);
    await rubrique(page, 'Extensions');
    const politique = page.locator('.extension-policy');
    await expect(politique).toContainText('Impossible de lire la politique des extensions.');
    await expect(politique.getByRole('checkbox', { name: /Exiger une signature/ })).toBeDisabled();
    await pannes(app, []);
    await politique.getByRole('button', { name: 'Réessayer' }).click();
    await expect(politique).toContainText('Éditeur connu');
    await expect(politique.getByRole('checkbox', { name: /Exiger une signature/ })).toBeEnabled();
  } finally {
    await app.close();
  }
});
