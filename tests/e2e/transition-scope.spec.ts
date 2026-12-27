/**
 * Écart EC-11 (réponse D-B3) dans l'application assemblée : dans un workflow partagé par deux types, le Studio limite
 * une transition au type « Action » ; après publication, une décision ne se voit plus proposer cette transition,
 * une action si ; la simulation ne signale plus de condition impossible pour la décision.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { rubrique, nouveauProjet } from './helpers/espaces';
import { ouvrirReglagesSiEditeur } from './helpers/studio-reglages';
import { fermerFiche } from './helpers/fiche';

const METHOD: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 1,
  key: 'test.portee_e2e',
  version: '1.0.0',
  name: 'Portée des transitions',
  description: 'Méthode de test : un workflow partagé par deux types.',
  projectFields: [],
  objectTypes: [
    { key: 'action', label: 'Action', pluralLabel: 'Actions', refPrefix: 'A', traits: ['action'], fields: [{ key: 'responsable', label: 'Responsable', type: 'person' }], workflow: 'suivi' },
    { key: 'decision', label: 'Décision', pluralLabel: 'Décisions', refPrefix: 'D', traits: ['decision'], fields: [{ key: 'motif', label: 'Motif', type: 'text' }], workflow: 'suivi' },
  ],
  workflows: [
    {
      key: 'suivi',
      label: 'Suivi',
      initial: 'a_faire',
      states: [
        { key: 'a_faire', label: 'À faire', category: 'todo' },
        { key: 'termine', label: 'Terminé', category: 'done' },
        { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
      ],
      transitions: [
        { from: ['a_faire'], to: 'termine', conditions: [{ op: 'filled', field: 'responsable' }] },
        { from: ['a_faire'], to: 'abandonne' },
      ],
    },
  ],
  phases: [],
  views: [{ key: 'liste', label: 'Liste', kind: 'list', typeKeys: ['action', 'decision'] }],
};

test('transition limitée à un type dans le Studio, puis appliquée aux éléments du projet', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Portée');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Portée'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await page.evaluate(async (definition) => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const r = await b.invoke('methods.importDefinition', { definition });
    if (!r.ok) throw new Error(r.error.message);
  }, METHOD);
  const dialog = page.getByRole('dialog');

  // Studio : copie de la méthode, la condition « Responsable » est impossible pour une décision (simulation).
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: 'Copier « Portée des transitions » v1.0.0' }).click();
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await expect(page.getByText(/ne peut jamais être franchie.*/).first()).toContainText('(type « Décision »)');

  // Transition « À faire → Terminé » limitée au type Action.
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Statuts' }).click();
  const card = page.getByRole('group', { name: 'Transition À faire → Terminé' });
  const scope = card.getByRole('group', { name: 'Types concernés par la transition' });
  await scope.getByLabel('Tous les types de ces statuts').uncheck();
  await expect(scope.getByLabel('Action')).toBeChecked();
  await expect(scope.getByLabel('Action')).toBeDisabled(); // au moins un type reste visé
  await expect(scope.getByLabel('Décision')).not.toBeChecked();
  await shot(page, 'ec11-01-portee');
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await expect(page.getByText(/ne peut jamais être franchie/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  // Effet voulu, signalé par la simulation : une décision ne peut plus atteindre « Terminé » ; confirmation explicite.
  await expect(dialog).toContainText('Terminé');
  await expect(dialog).toContainText('Décision');
  // SM-10 (ARB-I-11) : le bouton dit les points à vérifier et remplace la case « J’ai pris connaissance… ».
  await expect(dialog.getByRole('checkbox')).toHaveCount(0);
  const publier = dialog.getByRole('button', { name: /^Publier définitivement la version 1\.0\.0 malgré \d+ points? à vérifier$/ });
  await expect(publier).toBeEnabled();
  await publier.click();
  await expect(page.getByRole('heading', { name: /Portée des transitions \(copie\) v1\.0\.0/ })).toBeVisible();

  // Projet sur la copie : une décision ne se voit plus proposer « Terminé » ; une action si.
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Portée des transitions \(copie\)/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet portée');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Liste');

  await page.getByRole('button', { name: 'Autre élément… : créer un autre type d’élément' }).click();
  await page.getByRole('menuitem', { name: 'Décision' }).click();
  await dialog.getByLabel('Titre').fill('Choisir l’hébergement');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await page.locator('tr[data-item-ref="D-1"]').getByRole('button', { name: 'Choisir l’hébergement' }).click();
  await expect(dialog.getByRole('button', { name: 'Abandonné' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Terminé' })).toHaveCount(0);
  await shot(page, 'ec11-02-decision');
  await fermerFiche(dialog);

  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Préparer le serveur');
  await pickPerson(dialog.getByLabel('Responsable'), 'Alice');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await page.locator('tr[data-item-ref="A-1"]').getByRole('button', { name: 'Préparer le serveur' }).click();
  await expect(dialog.getByRole('button', { name: 'Terminé' })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Terminé' }).click();
  await expect(dialog.locator('[data-state="termine"]')).toBeVisible();
  await app.close();
});
