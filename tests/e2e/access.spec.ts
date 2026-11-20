/**
 * Chantier K — comptes, rôles et permissions (UC-36) dans l'application assemblée (Electron réel) : passage en équipe
 * → rôle personnalisé (copie d'un préréglage, puis modifié) → attribution par projet → changement de compte → action
 * permise → action refusée avec message clair (suppression d'un objet ; la création de projet est permise depuis RC-16) → aperçu des permissions → relance : état conservé.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { ensureTestVault, launch, sandbox, shot, creerCompte, reporterLaCleDeRecuperation } from './app';
import { ongletProjet } from './helpers/onglets-projet';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

/** Le coffre applicatif est verrouillé à la relance : réponse à l'invite réelle, quand elle se présente. */
async function unlockIfAsked(page: Page): Promise<void> {
  const unlock = page.getByRole('dialog', { name: 'Déverrouiller le coffre', exact: true });
  if (await unlock.isVisible({ timeout: 5000 }).catch(() => false)) {
    await unlock.getByLabel('Mot de passe du coffre').fill('mot-de-passe-coffre-fictif-QA-004');
    await unlock.getByRole('button', { name: 'Déverrouiller et réessayer' }).click();
    await expect(unlock).toBeHidden();
  }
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

test('espace d’équipe : rôle personnalisé, attribution, changement de compte, refus expliqué, aperçu, relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await createProject(page, 'Alpha');
  // Code par défaut en équipe (D-50) : le coffre du poste garde le code du compte, posé au passage en équipe.
  await ensureTestVault(page);

  // Mode individuel : aucun compte ; passage explicite en équipe.
  await nav(page, 'Membres et rôles');
  await expect(page.getByRole('heading', { name: 'Mode individuel' })).toBeVisible();
  await expect(page.getByRole('note').filter({ hasText: 'Contrôle local :' })).toContainText('ne protège pas contre une personne qui accède directement aux fichiers');
  await page.getByRole('button', { name: 'Passer en espace d’équipe…' }).click();
  await page.getByRole('dialog').getByLabel('Code de votre compte').fill('code-camille');
  await page.getByRole('dialog').getByLabel('Confirmer le code').fill('code-camille');
  await page.getByRole('dialog').getByRole('button', { name: 'Passer en équipe' }).click();
  await reporterLaCleDeRecuperation(page);
  await expect(page.getByRole('heading', { name: 'Espace d’équipe' })).toBeVisible();
  await expect(page.getByTestId('access-current-account')).toHaveText('Camille Test');

  // Compte de Bob.
  await page.getByRole('tab', { name: 'Comptes' }).click();
  await creerCompte(page, 'Bob');
  await expect(page.getByRole('table', { name: 'Comptes' })).toContainText('Bob');

  // Rôle personnalisé : copie du préréglage « Observateur », puis ajout de « Créer un objet ».
  await page.getByRole('tab', { name: 'Rôles', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau rôle…' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom du rôle').fill('Lecteur contributeur');
  await dialog.getByLabel('Partir de').selectOption('preset:observateur');
  await dialog.getByRole('button', { name: 'Créer le rôle' }).click();
  dialog = page.getByRole('dialog', { name: 'Rôle « Lecteur contributeur »' });
  // Préréglage « Observateur » depuis T8a (Q-AP-8) : la lecture de chaque groupe, sauf l'assistant ; plus de formule globale.
  await expect(dialog).toContainText('(lecture) — tout l’espace');
  await dialog.getByLabel('Capacité', { exact: true }).selectOption('items.create');
  await dialog.getByRole('button', { name: 'Ajouter la permission' }).click();
  await expect(dialog).toContainText('« Créer un objet » (items.create)');
  await shot(page, 'access-01-role');
  await dialog.getByRole('button', { name: 'Enregistrer le rôle' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('table', { name: 'Rôles' })).toContainText('« Créer un objet » (items.create)');

  // Attribution sur le projet Alpha.
  await page.getByRole('tab', { name: 'Attributions' }).click();
  await page.getByLabel('Compte', { exact: true }).selectOption({ label: 'Bob' });
  await page.getByLabel('Rôle', { exact: true }).selectOption({ label: 'Lecteur contributeur' });
  await page.getByLabel('Portée', { exact: true }).selectOption({ label: 'Projet « Alpha »' });
  await page.getByRole('button', { name: 'Attribuer' }).click();
  await expect(page.getByRole('table', { name: 'Attributions' })).toContainText('le projet « Alpha »');

  // Bob n'a pas encore de code sur ce poste : plus de « premier arrivé » (C5), l'administrateur l'invite (code à usage unique).
  await page.getByRole('tab', { name: 'Comptes' }).click();
  await page.getByRole('button', { name: 'Inviter Bob' }).click();
  const invite = page.getByRole('dialog', { name: 'Inviter Bob' });
  await invite.getByLabel('Votre code').fill('code-camille');
  await invite.getByRole('button', { name: 'Émettre l’invitation' }).click();
  const issued = page.getByRole('dialog', { name: 'Invitation pour Bob' });
  const invitation = ((await issued.getByTestId('invitation-value').textContent()) ?? '').trim();
  await issued.getByLabel('J’ai remis le code').check();
  await issued.locator('button.btn-primary', { hasText: 'Fermer' }).click();
  // Changement de compte : Bob prend son compte avec l'invitation et choisit lui-même son code.
  await page.getByLabel('Choisir mon compte').selectOption({ label: 'Bob' });
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  const bobCode = page.getByRole('dialog', { name: 'Prendre le compte Bob' });
  await bobCode.getByLabel('Code d’invitation').fill(invitation);
  await bobCode.getByLabel('Choisissez votre code').fill('code-bob');
  await bobCode.getByLabel('Confirmez votre code').fill('code-bob');
  await bobCode.getByRole('button', { name: 'Prendre le compte' }).click();
  await expect(page.getByTestId('access-current-account')).toHaveText('Bob');
  await expect(page.getByRole('tab', { name: 'Comptes' })).toHaveCount(0);

  // Action permise dans Alpha : créer une action.
  await nav(page, 'Projets');
  await page.getByRole('button', { name: /Alpha/ }).first().click();
  await ongletProjet(page, 'Actions');
  await page.getByRole('button', { name: '+ Action' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titre').fill('Action de Bob');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.view-list')).toContainText('Action de Bob');

  // RC-16 : « Créer un projet » est permis à tout compte actif ; Bob crée son projet et n'obtient rien sur les autres.
  await nav(page, 'Projets');
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet de Bob');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Projet de Bob/ })).toBeVisible();

  // Action refusée : supprimer un objet d'Alpha (Bob n'y a que « Créer un objet »), avec un message qui dit quelle permission manque.
  const refusal = await page.evaluate(async () => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const projects = await b.invoke('projects.list', undefined);
    if (!projects.ok) return `projects.list : ${projects.error.message}`;
    const alpha = (projects.data as { id: string; name: string }[]).find((p) => p.name === 'Alpha');
    if (!alpha) return 'Alpha absent de la liste';
    const items = await b.invoke('items.list', { projectId: alpha.id } as never);
    if (!items.ok) return `items.list : ${items.error.message}`;
    const mine = (items.data as { id: string; rev: number; title: string }[]).find((i) => i.title === 'Action de Bob');
    if (!mine) return 'Action de Bob absente';
    const r = await b.invoke('items.delete', { id: mine.id, rev: mine.rev } as never);
    return r.ok ? 'SUPPRIMÉ' : r.error.message;
  });
  expect(refusal).toContain('Opération refusée : le compte « Bob » n’a pas la permission « Supprimer un objet » (items.delete)');

  // Aperçu de ses permissions : le pourquoi.
  await nav(page, 'Membres et rôles');
  const table = page.getByRole('table', { name: 'Permissions effectives' });
  await expect(table.locator('tr[data-method="projects.create"]')).toContainText('accordée');
  await expect(table.locator('tr[data-method="items.create"]')).toContainText('le projet « Alpha »');
  await page.getByLabel('Pour', { exact: true }).selectOption({ label: 'Projet « Alpha »' });
  await expect(table.locator('tr[data-method="items.create"]')).toContainText('accordée');
  await expect(table.locator('tr[data-method="items.create"]')).toContainText('rôle « Lecteur contributeur »');
  // Suppression : accordée seulement sur le projet de Bob, pas sur Alpha (le refus réel est prouvé plus haut).
  await expect(table.locator('tr[data-method="items.delete"]')).toContainText('accordée ailleurs ou sous condition');
  await expect(table.locator('tr[data-method="items.delete"]')).toContainText('seulement pour le projet « Projet de Bob »');
  // Règles et limites du contrôle, affichées avec l'aperçu (revue R1-K-12).
  await page.getByText('Règles et limites du contrôle des droits').click();
  await expect(page.locator('.access-notices')).toContainText('Pas d’élévation de privilèges');
  await expect(page.locator('.access-notices')).toContainText('Écritures indirectes');
  await shot(page, 'access-03-apercu');

  // Relance : espace rouvert, compte choisi et droits conservés.
  await app.close();
  ({ app, page } = await launch(s));
  await unlockIfAsked(page);
  await nav(page, 'Membres et rôles');
  await expect(page.getByTestId('access-current-account')).toHaveText('Bob');
  await expect(page.getByRole('table', { name: 'Permissions effectives' }).locator('tr[data-method="projects.create"]')).toContainText('accordée');

  // Retour au compte administrateur : le refus est tracé dans le journal (libellé et sujet lisibles, demande K-1 ;
  // assertions adaptées par la coordination à l'intégration de K).
  // Le libellé d'un compte protégé porte le suffixe « — code » : choix par le nom contenu.
  const accountSelect = page.getByLabel('Choisir mon compte');
  await accountSelect.selectOption(await accountSelect.locator('option', { hasText: 'Camille Test' }).getAttribute('value'));
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  await unlockIfAsked(page);
  const camilleCode = page.getByRole('dialog', { name: 'Code du compte « Camille Test »' });
  await camilleCode.getByLabel('Code').fill('code-camille');
  await camilleCode.getByRole('button', { name: 'Choisir ce compte' }).click();
  await expect(page.getByTestId('access-current-account')).toHaveText('Camille Test');
  await nav(page, 'Journal');
  const row = page.getByRole('row').filter({ hasText: 'Refus d’accès · Refus : « Supprimer un objet » (items.delete)' });
  await expect(row).toContainText('Bob');
  await expect(row).toContainText('Comptes et droits');
  await row.getByRole('button', { name: /Détail/ }).click();
  await expect(page.locator('.history-audit-detail')).toContainText('Refus : « Supprimer un objet » (items.delete) pour le compte « Bob »');
  // Aucun refus parasite pendant l'administration : seuls les refus des actions de Bob sont tracés.
  await expect(page.getByRole('row').filter({ hasText: /Refus d’accès · Refus : « [^»]* » \(access\./ })).toHaveCount(0);
  await shot(page, 'access-04-journal');
  await app.close();
});
