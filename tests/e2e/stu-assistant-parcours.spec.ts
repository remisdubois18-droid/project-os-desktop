/**
 * Audit du 21/12/2026, chantier studio-assistant — parcours dans l'application assemblée :
 * 1. NOV-01 : projet neuf en Méthode simple, rubrique Documents. Le bouton bleu est « Créer un livrable (note de cadrage…) » ;
 *    « Générer un document » sans modèle prêt propose « Créer une note de cadrage » (plus de fenêtre vide) ; la fenêtre nomme les
 *    rubriques vides de la fiche et « Remplir la fiche projet » ouvre la fiche, section « Cadrage » dépliée ; la fiche remplie, la
 *    note de cadrage est générée dans la même fenêtre, sans la seconde fenêtre « Générer un document ».
 * 2. STU-02 : assistant « Créer ma méthode », étapes saisies, « Préciser davantage » : le brouillon est créé avec les étapes et
 *    s'ouvre dans l'éditeur.
 * 3. STU-10 : la carte d'une méthode publiée dont un brouillon est en cours offre « Reprendre le brouillon 1.1.0 ».
 * 4. STU-05 : l'export de la Méthode simple (format 1) montre la case « Signer » grisée, avec la raison.
 * 5. STU-14 : espace sans modèle, page « Modèles de documents » : les exemples fournis sont montrés d'office.
 * Données fictives ; aucune requête hors du poste.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { gesteVersion } from './helpers/documents';
import { nouveauProjet, rubrique } from './helpers/espaces';
import { BOUTON_LIVRABLE } from './helpers/livrable';
import { ongletProjet } from './helpers/onglets-projet';
import { carte, cartesCompletes, nouvelleMethode } from './helpers/studio-galerie';
import { ajouterDocument } from './helpers/documents';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

async function espace(page: Page, nom: string, workspaces: string): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(workspaces, nom));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
}

const BLEUS = '.project-header .btn-primary, .documents-bar .btn-primary';

test('NOV-01 : la note de cadrage par le bouton évident, fiche remplie depuis l’avertissement, générée dans la même fenêtre', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await espace(page, 'Espace cadrage', s.workspaces);

  // STU-14 : espace sans modèle, les exemples fournis sont montrés d'office, et le message le dit.
  await rubrique(page, 'Modèles de documents');
  await expect(page.locator('details[data-templates-new]')).toHaveAttribute('open', '');
  await expect(page.getByText(/Aucun modèle à vous pour l’instant — \d+ exemples fournis ci-dessus/)).toBeVisible();

  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Portail des demandes');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Portail des demandes/ })).toBeVisible();
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });

  // Un seul bouton bleu, « Ajouter » (D-902) ; en tête de sa liste, le chemin qui aboutit.
  await expect(page.locator(BLEUS)).toHaveText(['Ajouter']);
  await page.getByTestId('documents-add').click();
  await expect(page.getByRole('menuitem')).toHaveText([BOUTON_LIVRABLE, 'Générer un document', 'Écrire une page', 'Ajouter un document…']);
  await page.keyboard.press('Escape');
  await ajouterDocument(page, 'Générer un document');
  const gen = page.getByRole('dialog', { name: 'Générer un document' });
  await expect(gen.locator('[data-generate-none]')).toContainText('Ce projet n’a pas encore de modèle de document prêt.');
  await expect(gen.getByRole('button', { name: 'Générer', exact: true })).toHaveCount(0);
  await shot(page, 'nov01-generer-sans-modele');
  await gen.getByRole('button', { name: 'Créer une note de cadrage' }).click();

  // Avant de générer : les rubriques vides de la fiche reprises par la note sont nommées.
  const avant = page.getByRole('dialog', { name: 'Avant de générer : Note de cadrage' });
  await expect(avant).toContainText('rubriques de la fiche projet reprises par « Note de cadrage » sont vides : les remplir maintenant ?');
  await expect(avant.getByRole('listitem')).toContainText(['Objectifs', 'Contexte', 'Critères de réussite']);
  // La personne qui crée le projet en est déjà responsable : rien à remplir là.
  await expect(avant.getByRole('listitem').filter({ hasText: 'Responsable du projet' })).toHaveCount(0);
  await shot(page, 'nov01-rubriques-vides');
  await avant.getByRole('button', { name: 'Remplir la fiche projet' }).click();
  await expect(avant).toBeHidden();

  // La fiche s'ouvre, section « Cadrage » dépliée.
  const cadrage = page.locator('details[data-section="cadrage"]');
  await expect(cadrage).toHaveAttribute('open', '');
  await expect(page.getByLabel('Contexte', { exact: true })).toBeVisible();
  const p = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((x) => x.name === 'Portail des demandes')!;
  const cur = (await api<{ project: { rev: number } }>(page, 'projects.get', { id: p.id })).project;
  // Fiche remplie par l'API (le sujet est l'enchaînement, pas la saisie) ; les rubriques restantes sont dites ensuite.
  await api(page, 'projects.update', {
    id: p.id,
    rev: cur.rev,
    fields: {
      objectifs: 'Réduire le délai',
      chef_projet: 'Camille Exemple',
      contexte: 'Outil vieillissant',
      besoin: 'Suivre chaque demande',
      perimetre: 'Services techniques',
      exclusions: 'Écoles',
      parties_prenantes: 'Accueil',
      contraintes: 'Avant l’été',
      hypotheses: 'Données reprenables',
      jalons: 'Pilote en mars',
      enveloppe_budgetaire: 45000,
      moyens: 'Deux personnes',
      organisation: 'Comité mensuel',
      decisions_attendues: 'Lancer',
      criteres_reussite: 'Délai sous dix jours',
    },
  });

  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  // Le modèle est prêt : « Générer un document » passe en tête de la liste.
  await expect(page.locator(BLEUS)).toHaveText(['Ajouter']);
  await page.getByTestId('documents-add').click();
  await expect(page.getByRole('menuitem').first()).toHaveText('Générer un document');
  await page.keyboard.press('Escape');
  await ajouterDocument(page, BOUTON_LIVRABLE);
  const choix = page.getByRole('dialog', { name: 'Créer un livrable', exact: true });
  await expect(choix.locator('.btn-primary')).toHaveCount(1);
  await choix.getByRole('button', { name: 'Créer ce livrable : Note de cadrage' }).click();
  await expect(choix).toBeHidden();
  await expect(page.getByRole('dialog', { name: /Avant de générer|Générer un document/ })).toHaveCount(0);
  await expect(page.locator('[data-deliverable-generated]')).toContainText('« Note de cadrage » est généré');
  const lu = page.getByTestId('native-editor').getByTestId('native-read');
  await expect(lu).toContainText('Outil vieillissant');
  await expect(lu).not.toContainText('À compléter : ');
  await shot(page, 'nov01-note-generee');

  // Point 4, modèle déjà prêt : fiche complète, la fenêtre « Générer un document » ne dit rien ; une rubrique vidée, elle la nomme,
  // avec un lien vers la section de la fiche, et le document produit la marque « À compléter : contexte ».
  await ajouterDocument(page, 'Générer un document');
  await expect(gen.getByRole('button', { name: 'Générer', exact: true })).toBeEnabled();
  await expect(gen.locator('[data-generate-sheet-gaps]')).toHaveCount(0);
  await gen.getByRole('button', { name: 'Annuler' }).click();
  await ongletProjet(page, 'Tableau de bord');
  const rev = (await api<{ project: { rev: number } }>(page, 'projects.get', { id: p.id })).project.rev;
  await api(page, 'projects.update', { id: p.id, rev, fields: { contexte: null } });
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await ajouterDocument(page, 'Générer un document');
  await expect(gen.locator('[data-generate-sheet-gaps]')).toContainText('Une rubrique de la fiche projet reprise par ce modèle est vide : Contexte.');
  await shot(page, 'nov01-generer-rubrique-vide');
  // Une saisie commencée n'est pas perdue sans question.
  await gen.getByLabel('Titre du document').fill('Titre commencé');
  await gen.getByRole('button', { name: 'Remplir la fiche projet' }).click();
  const question = page.getByRole('dialog', { name: 'Fermer cette fenêtre ?' });
  await question.getByRole('button', { name: 'Rester ici' }).click();
  await expect(gen.getByLabel('Titre du document')).toHaveValue('Titre commencé');
  await gen.getByLabel('Titre du document').fill('');
  await gen.getByRole('button', { name: 'Remplir la fiche projet' }).click();
  await expect(gen).toBeHidden();
  await expect(page.getByLabel('Contexte', { exact: true })).toBeVisible();
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await ajouterDocument(page, 'Générer un document');
  await gen.getByLabel('Titre du document').fill('Note à compléter');
  await gen.getByRole('button', { name: 'Générer', exact: true }).click();
  await expect(gen).toBeHidden();
  await gesteVersion(page, 1, 'Lire la version 1 dans Project OS');
  await expect(lu).toContainText('À compléter : contexte');
  await expect(lu).not.toContainText('Valeur absente');
  await expect(lu.locator('mark.native-missing')).toContainText(['À compléter : contexte']);
  await shot(page, 'nov01-repere-a-completer');

  expect(requests.filter((u) => !/^(app|data|blob|devtools|chrome-extension|about):/i.test(u))).toEqual([]);
  await app.close();
});

test('Studio : « Préciser davantage » garde les réponses, brouillon repris depuis la carte, signature grisée au format 1', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, 'Espace méthodes', s.workspaces);

  // STU-02 : étapes saisies, puis « Préciser davantage » : brouillon créé avec elles, ouvert dans l'éditeur.
  await rubrique(page, 'Méthodes');
  await cartesCompletes(page);
  await nouvelleMethode(page);
  await page.getByRole('button', { name: 'Créer avec un assistant' }).click();
  const wizard = page.getByRole('dialog', { name: 'Créer ma méthode' });
  await wizard.getByLabel('Nom de la méthode').fill('Suivi atelier');
  await wizard.getByRole('button', { name: 'Suivant' }).click();
  await wizard.getByLabel('Vos étapes, une par ligne').fill('Préparer\nFaire\nClore');
  await wizard.getByRole('button', { name: 'Préciser davantage' }).click();
  await expect(wizard).toBeHidden();
  await expect(page.getByRole('heading', { name: /Suivi atelier v1\.0\.0/ })).toBeVisible();
  const def = await api<{ definition: { phases: { label: string }[] } }>(page, 'methods.get', { key: 'user.suivi_atelier', version: '1.0.0' });
  expect(def.definition.phases.map((x) => x.label)).toEqual(['Préparer', 'Faire', 'Clore']);

  // STU-10 : méthode publiée + brouillon 1.1.0 : la carte offre « Reprendre le brouillon 1.1.0 ».
  await api(page, 'methods.publish', { key: 'user.suivi_atelier', version: '1.0.0' });
  await api(page, 'methods.createDraft', { from: { key: 'user.suivi_atelier', version: '1.0.0' }, version: '1.1.0' });
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await cartesCompletes(page);
  const c = carte(page, 'Suivi atelier');
  await expect(c).toContainText('Brouillon en cours');
  await c.getByRole('button', { name: 'Reprendre le brouillon 1.1.0 de « Suivi atelier »' }).click();
  await expect(page.getByRole('heading', { name: /Suivi atelier v1\.1\.0/ })).toBeVisible();
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();

  // STU-05 : la Méthode simple (format 1) ne se signe pas : case grisée, raison dite.
  await cartesCompletes(page);
  const simple = carte(page, 'Méthode simple');
  await simple.getByRole('button', { name: /^Plus d’actions pour «\sMéthode simple\s»/ }).click();
  await simple.getByRole('button', { name: /^Exporter la version .* de «\sMéthode simple\s»/ }).click();
  const exp = page.getByRole('dialog');
  await expect(exp.locator('[data-studio-export-unsignable]')).toContainText('cette version est dans l’ancien format, qui ne se signe pas');
  await expect(exp.getByLabel('Signer avec la clé de ce poste')).toBeDisabled();
  await shot(page, 'stu05-signature-grisee');
  await exp.getByRole('button', { name: 'Annuler' }).click();
  await app.close();
});
