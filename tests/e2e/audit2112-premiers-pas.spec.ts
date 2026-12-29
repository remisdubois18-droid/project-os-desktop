/**
 * Audit du 21/12/2026, chantier « Premiers pas et aide » — application assemblée, blocs repliés laissés tels quels
 * (`depliages: false`), comme une personne qui découvre l'outil :
 * 1) accueil d'un poste neuf : « Votre nom » visible (NOV-10, FDP-15), lien « Restaurer une sauvegarde… » visible (FSE-15),
 *    mot de passe trop court refusé par un seul message (ERG-17) ;
 * 2) « Rechercher ou demander » sans projet ouvert : « aide » mène à l'Aide, « ajouter une tâche » ouvre la fiche de l'Aide
 *    (NOV-16, NOV-02) ; critères repliés ;
 * 3) Aide : « Comment faire… », « Guide complet » rangé par thème et liens d'un chapitre à l'autre, plus d'« État de vérification »
 *    (NOV-02, NOV-15) ;
 * 4) « Nouveau projet » : ni numéro de version, détail replié, cadrage replié, « Moi (nom) » en tête du responsable
 *    (NOV-09, ERG-08, NOV-10) ;
 * 5) réouverture : « Afficher le mot de passe », puis « Mot de passe oublié ? » après un refus (NOV-23).
 */
import { expect, test } from '@playwright/test';
import { userInfo } from 'node:os';
import { join } from 'node:path';
import { displayNameFromAccount } from '../../src/core/domain/account-name';
import { HOW_TO } from '../../src/core/ui/how-to';
import { launch, sandbox, shot } from './app';
import { partie } from './helpers/espaces';

test('premiers pas : nom, aide, recherche, nouveau projet et réouverture', async () => {
  const s = sandbox();
  let { app, page } = await launch(s, { depliages: false });
  try {
    // 1) Accueil d'un poste neuf.
    const creer = page.locator('[data-create-card]');
    await expect(creer.getByRole('heading', { name: 'Créer mon Espace de travail' })).toBeVisible();
    const nom = creer.getByLabel('Votre nom');
    await expect(nom).toBeVisible();
    // Nom tiré du compte du poste d'essai : rien pour un identifiant technique (« root », « runner »), un nom lisible sinon.
    await expect(nom).toHaveValue(displayNameFromAccount(userInfo().username));
    await expect(page.locator('[data-welcome-restore]').getByRole('button', { name: 'Restaurer une sauvegarde…' })).toBeVisible();
    await expect(page.locator('main.welcome .btn-primary:visible')).toHaveCount(1);
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace Agnès');
    await nom.fill('Agnès Dupont');
    await page.getByText('Changer l’emplacement', { exact: true }).click();
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace Agnes'));
    // ERG-17 : un mot de passe trop court est refusé par un seul message, sous le champ (plus de doublon dans l'indicateur).
    await page.locator('#ws-password').fill('court');
    await page.locator('#ws-password2').fill('court');
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.getByText(/fait au moins 12 caractères/)).toHaveCount(1);
    await expect(page.locator('#ws-password-error')).toContainText('fait au moins 12 caractères');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace Agnès');

    // 2) Recherche sans projet ouvert.
    await page.getByRole('button', { name: 'Rechercher ou demander' }).click();
    const dialog = page.getByRole('dialog', { name: 'Rechercher ou demander' });
    const champ = dialog.getByRole('combobox', { name: 'Rechercher ou demander' });
    await expect(dialog).toContainText('« ajouter une tâche »');
    await expect(dialog.getByLabel('Chercher aussi dans la corbeille')).toBeHidden();
    await expect(dialog.getByText('Plus de critères')).toBeVisible();
    await champ.fill('aide');
    await expect(dialog.getByRole('option', { name: /Ouvrir «\sAide\s»/ })).toBeVisible();
    await champ.fill('ajouter une tâche');
    const fiche = dialog.getByRole('option', { name: /Aide\s: Ajouter une tâche \(une action\)/ });
    await expect(fiche).toBeVisible();
    await fiche.click();

    // 3) L'Aide s'ouvre sur la fiche demandée.
    await expect(page.getByRole('heading', { name: 'Aide', exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Comment faire…' })).toHaveAttribute('aria-selected', 'true');
    const tache = page.locator('[data-how-to="ajouter-tache"]');
    await expect(tache).toHaveAttribute('open', '');
    await expect(tache).toContainText('« + Action »');
    await expect(page.getByTestId('help-how-to').locator('summary')).toHaveCount(HOW_TO.length);
    await expect(page.locator('[data-how-to="budget"]')).not.toHaveAttribute('open', '');
    await expect(page.getByRole('tab', { name: 'État de vérification' })).toHaveCount(0);
    await page.getByRole('tab', { name: 'Guide complet' }).click();
    const guide = page.getByTestId('help-guide');
    await expect(guide.getByRole('heading', { name: 'Départ rapide', exact: true })).toBeVisible();
    // Un lien du guide ouvre l'autre chapitre, au clavier aussi.
    await guide.getByRole('button', { name: 'Travailler en équipe', exact: true }).click();
    await expect(guide.getByRole('heading', { name: 'Travailler en équipe (chapitre 17)' })).toBeFocused();
    await expect(guide.getByLabel('Chapitre', { exact: true }).locator('optgroup').first()).toHaveAttribute('label', 'Pour commencer');
    await guide.getByLabel('Chapitre', { exact: true }).selectOption({ label: 'Risques et budget (chapitre 6)' });
    await expect(guide.getByRole('heading', { name: 'Risques et budget (chapitre 6)' })).toBeVisible();
    // Les images du guide se lisent dans l'application, sans réseau.
    const image = guide.getByRole('img').first();
    await image.scrollIntoViewIfNeeded();
    await expect(image).toHaveJSProperty('naturalWidth', 900);
    await shot(page, 'aide-guide-image');
    await expect(guide).not.toContainText(/UC-\d|vérifié sous Linux|STATUS\.md/);

    // 4) « Nouveau projet ».
    await partie(page, 'Ma journée');
    await page.getByRole('button', { name: 'Créer mon premier projet' }).click();
    const wizard = page.getByRole('dialog', { name: /Nouveau projet — choisir une méthode/ });
    await expect(wizard).toBeVisible();
    await expect(wizard).not.toContainText(/\bv\d+\.\d+\.\d+/);
    await expect(wizard.getByText('Voir le détail')).toBeVisible();
    await expect(wizard.getByText(/Contenu\s:/)).toBeHidden();
    await expect(wizard.getByTestId('closed-lessons')).toHaveCount(0);
    await wizard.getByRole('button', { name: 'Continuer' }).click();
    const infos = page.getByRole('dialog', { name: /Nouveau projet — informations/ });
    await expect(infos.getByText('Compléter le cadrage maintenant (facultatif)')).toBeVisible();
    await expect(infos.getByLabel('Description')).toBeHidden();
    const responsable = infos.getByLabel('Responsable du projet');
    await expect(responsable).toBeVisible();
    await expect(infos.getByLabel('Date de fin prévue')).toBeVisible();
    await expect(responsable.locator('option').nth(1)).toHaveText('Moi (Agnès Dupont)');
    await infos.getByLabel('Nom du projet').fill('Premier projet');
    await responsable.selectOption('Agnès Dupont');
    await page.getByRole('button', { name: 'Créer le projet' }).click();
    await expect(page.getByRole('heading', { name: 'Premier projet' }).first()).toBeVisible();
    await app.close();

    // 5) Réouverture : mot de passe en clair à la demande, aide en cas d'oubli après un refus.
    ({ app, page } = await launch(s, { depliages: false }));
    const invite = page.locator('[data-workspace-key-prompt]');
    await expect(invite.getByRole('heading', { name: 'Ouvrir « Espace Agnès »' })).toBeVisible();
    const mdp = invite.getByLabel('Mot de passe de l’Espace de travail');
    await mdp.fill('pas-le-bon-mot');
    await invite.getByLabel('Afficher le mot de passe').check();
    await expect(mdp).toHaveAttribute('type', 'text');
    await expect(invite.locator('[data-password-forgotten]')).toHaveCount(0);
    await invite.getByRole('button', { name: 'Ouvrir l’Espace de travail' }).click();
    const oubli = invite.locator('[data-password-forgotten]');
    await expect(oubli).toBeVisible();
    await oubli.getByText('Mot de passe oublié ?').click();
    await expect(oubli).toContainText('Personne ne peut retrouver ce mot de passe');
    await mdp.fill('essai-chiffrement');
    await invite.getByRole('button', { name: 'Ouvrir l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace Agnès');
  } finally {
    await app.close();
  }
});
