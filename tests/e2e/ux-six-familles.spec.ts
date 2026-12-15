/**
 * CH-70 tranche B.1, application assemblée — UI-06 « Projet en six familles » et UI-10 « Repères de session ».
 * Vérifié : les six familles nommées autour des mêmes onglets (clés conservées, `tab:meetings`, registre au second
 * niveau), l'assistant « Nouveau projet » annonçant « Étape 1 sur 2 » / « Étape 2 sur 2 » avec les champs réellement
 * obligatoires de la méthode, le retour sans perte, et le parcours « liste filtrée → fiche → fermeture → filtre
 * conservé », repris à la réouverture du projet dans la session.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { launch, sandbox } from './app';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';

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

test('UI-06/UI-10 — six familles, liens directs conservés, liste filtrée reprise dans la session', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Familles');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Familles'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();

  // Assistant (UI-07) : étapes annoncées, retour à l'étape 1 sans perdre la saisie.
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  const wizard = page.getByRole('dialog', { name: /Nouveau projet/ });
  await expect(wizard.getByTestId('wizard-step')).toHaveText('Étape 1 sur 2');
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

  // Familles : sept intitulés, « Documents » comprise (la méthode simple a un type « Document » depuis sa version 1.6.0).
  await expect.poll(async () => (await ongletsProjet(page)).map((f) => f.famille)).toEqual(['Synthèse', 'Travail', 'Pilotage', 'Réunions', 'Documents', 'Projet', 'Suivi']);
  // Onglets : mêmes clés et libellés, rangés — le lien « tab:meetings » mène à la famille Réunions.
  await expect.poll(async () => ongletsProjet(page)).toEqual([
    { famille: 'Synthèse', onglets: ['Tableau de bord'] },
    { famille: 'Travail', onglets: ['Actions', 'Kanban', 'Planning', 'Calendrier', 'Mises en production'] }, // D-317 : « Décisions » remplacée par le registre ; D-335 : vue « Mises en production » de la méthode simple 1.8.0
    // Outils offerts à tout projet depuis D-259 (intégration D-260) ; « Analyses » selon la méthode depuis D-264 (BAO-22 R-1).
    { famille: 'Pilotage', onglets: ['Points d’avancement', 'RAID', 'Parties prenantes', 'Registre des décisions', 'Dépendances', 'Sondages'] }, // D-352 : « Parties prenantes » de la méthode simple 1.9.0
    { famille: 'Réunions', onglets: ['Réunions', 'Registre des réunions'] },
    { famille: 'Documents', onglets: ['Documents', 'Schémas'] },
    { famille: 'Projet', onglets: ['Fiche projet', 'Historique', 'Éléments supprimés', 'Imports'] },
    { famille: 'Suivi', onglets: ['Communications'] },
  ]);
  await ongletProjet(page, 'Réunions', { exact: true });
  await expect(page.getByRole('tab', { name: 'Réunions', exact: true })).toHaveAttribute('aria-selected', 'true');
  await ongletProjet(page, 'Registre des réunions');
  await expect(page.getByRole('tab', { name: 'Registre des réunions' })).toHaveAttribute('aria-selected', 'true');

  // UI-10 : liste filtrée → fiche → fermeture → filtre conservé.
  await ongletProjet(page, 'Actions');
  const search = page.getByPlaceholder('Rechercher par titre ou référence');
  await search.fill('Alpha');
  await expect(page.locator('.view-list tr[data-item-ref]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Alpha tâche' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('tab', { name: 'Actions' })).toHaveAttribute('aria-selected', 'true');
  await expect(search).toHaveValue('Alpha');
  await expect(page.locator('.view-list tr[data-item-ref]')).toHaveCount(1);

  // Quitter le projet puis le rouvrir dans la session : même sous-onglet et même filtre (aucun lien demandé).
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: /Projet famille/ }).first().click();
  await expect(page.getByRole('tab', { name: 'Actions' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByPlaceholder('Rechercher par titre ou référence')).toHaveValue('Alpha');
  await app.close();
});

test('UI-07 — méthode avec champ de fiche obligatoire : la phrase le nomme, la création l’exige', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Requis');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Requis'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await api(page, 'methods.importDefinition', { definition: requiredFieldMethod() });

  await page.getByRole('button', { name: 'Nouveau projet' }).click();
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
