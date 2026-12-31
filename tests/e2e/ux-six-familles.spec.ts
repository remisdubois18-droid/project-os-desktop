/**
 * CH-70 tranche B.1 puis D-348, application assemblée — menu du projet en trois familles (Piloter, Gouverner, Produire)
 * et UI-10 « Repères de session ». Vérifié : les trois familles autour des mêmes rubriques (clés conservées,
 * `tab:meetings`, registre au second niveau), l'assistant « Nouveau projet » annonçant « Étape 1 » / « Étape 2 sur 2 »
 * avec les champs réellement obligatoires de la méthode, le retour sans perte, et le parcours « liste filtrée → fiche →
 * fermeture → filtre conservé », repris à la réouverture du projet dans la session.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { launch, sandbox } from './app';
import { ongletProjet, ongletsProjet, rubriqueProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';
import { fermerFiche } from './helpers/fiche';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

/** Méthode d'essai exigeant un champ de fiche projet (UI-07 : la phrase « obligatoire » doit le nommer). */
function requiredFieldMethod(): MethodDefinition {
  return {
    format: 'project-os/method',
    formatVersion: 1,
    key: 'essai.requis',
    version: '1.0.0',
    name: 'Méthode exigeante',
    description: 'Méthode d’essai : un champ de fiche projet obligatoire.',
    projectFields: [{ key: 'code_affaire', label: 'Code affaire', type: 'text', required: true }],
    objectTypes: [
      {
        key: 'action',
        label: 'Action',
        pluralLabel: 'Actions',
        refPrefix: 'A',
        traits: ['action'],
        workflow: 'action',
        fields: [],
      },
    ],
    workflows: [{ key: 'action', label: 'Suivi', initial: 'a_faire', states: [{ key: 'a_faire', label: 'À faire', category: 'todo' }, { key: 'fait', label: 'Fait', category: 'done' }] }],
    phases: [],
    views: [{ key: 'liste', label: 'Liste', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'state'] }],
  };
}

test('D-348/UI-10 — trois familles du menu du projet, liens directs conservés, liste filtrée reprise dans la session', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Familles');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Familles'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  // Assistant (UI-07) : étapes annoncées, retour à l'étape 1 sans perdre la saisie.
  await nouveauProjet(page);
  const wizard = page.getByRole('dialog', { name: /Nouveau projet/ });
  // MC-10 : le nombre d'étapes dépend du type ; il n'est dit qu'une fois le type choisi.
  await expect(wizard.getByTestId('wizard-step')).toHaveText('Étape 1');
  await wizard.getByRole('button', { name: 'Continuer' }).click();
  await expect(wizard.getByTestId('wizard-step')).toHaveText('Étape 2 sur 2');
  await expect(wizard.getByText('Seul le nom du projet est obligatoire.')).toBeVisible(); // méthode simple : vrai
  await wizard.getByLabel('Nom du projet').fill('Projet famille');
  await wizard.getByRole('button', { name: 'Retour' }).click();
  await expect(wizard.getByTestId('wizard-step')).toHaveText('Étape 1 sur 2');
  await wizard.getByRole('button', { name: 'Continuer' }).click();
  await expect(wizard.getByLabel('Nom du projet')).toHaveValue('Projet famille');
  await wizard.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Projet famille/ })).toBeVisible();

  // Deux éléments pour la liste filtrée.
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const project = projects.find((p) => p.name === 'Projet famille')!;
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Alpha tâche', fields: {} });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Bêta tâche', fields: {} });

  // S6 (D-443, après D-348) : menu du projet en huit espaces, mêmes clés et libellés — le lien « tab:meetings » mène à « Réunions et communication ».
  await expect.poll(async () => (await ongletsProjet(page)).map((f) => f.famille)).toEqual(['Tableau de bord', 'Tâches', 'Planning', 'Risques et décisions', 'Réunions et communication', 'Budget et achats', 'Documents', 'Fiche projet']);
  await expect.poll(async () => ongletsProjet(page)).toEqual([
    // Outils offerts à tout projet depuis D-259 (intégration D-260) ; « Analyses » selon la méthode depuis D-264 (BAO-22 R-1).
    // D-393 (FUN-N17) : budget générique de la Méthode simple (depuis la 1.12.0).
    { famille: 'Tableau de bord', onglets: ['Tableau de bord', 'Points d’avancement'] },
    // D-674 : la Méthode simple 1.17.0 suit la charge (« Temps », « Charge », « Ressources », « Lissage »).
    // D-803 et D-791 : la Méthode simple 1.18.0 a ses enseignements et les suites après la clôture.
    { famille: 'Tâches', onglets: ['Actions', 'Kanban', 'Calendrier', 'Temps'] },
    { famille: 'Planning', onglets: ['Planning', 'Dépendances', 'Charge', 'Ressources', 'Lissage'] },
    // D-317 : la vue « Décisions » de la méthode est remplacée par le registre.
    { famille: 'Risques et décisions', onglets: ['RAID', 'Registre des décisions'] },
    // D-363 : « Registre des réunions » est un onglet de l'écran « Réunions », plus une rubrique.
    { famille: 'Réunions et communication', onglets: ['Réunions', 'Parties prenantes', 'Communications', 'Sondages', 'Formulaires'] },
    { famille: 'Budget et achats', onglets: ['Budget'] },
    { famille: 'Documents', onglets: ['Documents', 'Schémas', 'Imports', 'Mises en production'] },
    { famille: 'Fiche projet', onglets: ['Fiche projet', 'Historique', 'Enseignements', 'Suites du projet', 'Automatismes', 'Éléments supprimés'] },
  ]);
  await ongletProjet(page, 'Réunions', { exact: true });
  await expect(rubriqueProjet(page, 'Réunions', { exact: true })).toHaveAttribute('aria-current', 'page');
  const registre = page.locator('[data-register-tabs="meetings"]').getByRole('tab', { name: 'Registre des réunions' });
  await registre.click();
  await expect(registre).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('[data-project-panel] .view-list')).toBeVisible();
  await expect(rubriqueProjet(page, 'Réunions', { exact: true })).toHaveAttribute('aria-current', 'page');

  // UI-10 : liste filtrée → fiche → fermeture → filtre conservé.
  await ongletProjet(page, 'Actions');
  const search = page.getByPlaceholder('Rechercher', { exact: true });
  await search.fill('Alpha');
  await expect(page.locator('.view-list tr[data-item-ref]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Alpha tâche' }).click();
  await fermerFiche(page.getByRole('dialog'));
  await expect(rubriqueProjet(page, 'Actions')).toHaveAttribute('aria-current', 'page');
  await expect(search).toHaveValue('Alpha');
  await expect(page.locator('.view-list tr[data-item-ref]')).toHaveCount(1);

  // Quitter le projet puis le rouvrir dans la session : même sous-onglet et même filtre (aucun lien demandé).
  await rubrique(page, 'Projets');
  await page.getByRole('button', { name: /Projet famille/ }).first().click();
  await expect(page.getByRole('heading', { name: /Projet famille/ })).toBeVisible();
  await expect(rubriqueProjet(page, 'Actions')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByPlaceholder('Rechercher', { exact: true })).toHaveValue('Alpha');
  await app.close();
});

test('UI-07 — méthode avec champ de fiche obligatoire : la phrase le nomme, la création l’exige', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Requis');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Requis'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: requiredFieldMethod() });

  await nouveauProjet(page);
  const wizard = page.getByRole('dialog', { name: /Nouveau projet/ });
  await wizard.getByRole('radio', { name: /Méthode exigeante/ }).check();
  await wizard.getByRole('button', { name: 'Continuer' }).click();
  await expect(wizard.getByTestId('wizard-step')).toHaveText('Étape 2 sur 2');
  // Jamais « seul le nom » : le champ exigé par la méthode est nommé.
  await expect(wizard.getByText('Champs obligatoires : Nom du projet, Code affaire.')).toBeVisible();
  await wizard.getByLabel('Nom du projet').fill('Projet exigeant');
  await wizard.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(wizard.locator('#np-f-code_affaire-error')).toHaveText('Le champ « Code affaire » est obligatoire.');
  await wizard.getByLabel('Code affaire').fill('AF-12');
  await wizard.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Projet exigeant/ })).toBeVisible();
  await app.close();
});
