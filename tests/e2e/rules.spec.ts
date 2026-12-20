/** UC-11 — calculs, contrôles et dérogations dans l'application assemblée. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

test('durée calculée, contrôle bloquant, alerte au tableau de bord, dérogation tracée', async () => {
  const s = sandbox();
  const today = isoToday();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Règles');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Regles'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  // Méthode de l'espace dérivée de la méthode simple, avec une transition dérogeable (préparée par l'API).
  await page.evaluate(async () => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const draft = (await b.invoke('methods.createDraft', { from: { key: 'builtin.simple', version: '1.2.0' }, key: 'org.derog', name: 'Méthode avec dérogation' })) as {
      ok: true;
      data: { key: string; version: string; definition: { workflows: { key: string; transitions?: { derogable?: boolean }[] }[] } };
    };
    const def = draft.data.definition;
    def.workflows.find((w) => w.key === 'decision')!.transitions![0]!.derogable = true;
    await b.invoke('methods.updateDraft', { key: draft.data.key, version: draft.data.version, definition: def });
    await b.invoke('methods.publish', { key: draft.data.key, version: draft.data.version });
  });

  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode avec dérogation/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet règles');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const dialog = page.getByRole('dialog');

  // Calcul : la durée s'affiche avant même l'enregistrement puis est conservée.
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Rédiger le cahier des charges');
  await dialog.getByLabel('Début').fill(today);
  await dialog.getByLabel('Échéance', { exact: true }).fill(addDays(today, 4));
  await expect(dialog.locator('#item-f-duree')).toContainText('5');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  // Contrôle bloquant : échéance avant le début.
  await ongletProjet(page, 'Actions');
  // Ce clic ouvre le dialogue d'édition : dispatchEvent évite la course où le fond du dialogue intercepte le clic retenté.
  await page.getByRole('button', { name: 'Rédiger le cahier des charges' }).dispatchEvent('click');
  await expect(dialog.locator('#item-f-duree')).toContainText('5');
  await dialog.getByLabel('Échéance', { exact: true }).fill(addDays(today, -2));
  await expect(dialog.locator('.rule-error')).toContainText('L’échéance ne peut pas précéder la date de début.');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog.getByRole('alert').first()).toContainText('L’échéance ne peut pas précéder la date de début.');
  await dialog.getByRole('button', { name: 'Annuler' }).dispatchEvent('click');
  // Échéance modifiée : la garde de sortie demande confirmation avant de fermer.
  await page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' }).getByRole('button', { name: 'Abandonner les modifications' }).click();
  await expect(page.locator('tr[data-item-ref="A-1"]')).toContainText(new Date(`${addDays(today, 4)}T12:00:00`).toLocaleDateString('fr-FR'));

  // Alerte : action en cours sans responsable → « À vérifier » au tableau de bord.
  await page.getByRole('button', { name: 'Rédiger le cahier des charges' }).dispatchEvent('click');
  await dialog.getByRole('button', { name: 'En cours' }).click();
  await expect(dialog.locator('.rule-warning')).toContainText('devrait avoir un responsable');
  await dialog.getByRole('button', { name: 'Annuler' }).dispatchEvent('click');
  await ongletProjet(page, 'Tableau de bord');
  await expect(page.locator('[data-cockpit="alertes"]')).toContainText('A-1');

  // Dérogation : décision prise sans décideur ni date, avec justification.
  await page.getByRole('button', { name: 'Autre… : créer un autre type d’élément' }).click();
  await page.getByRole('menuitem', { name: 'Décision' }).click();
  await dialog.getByLabel('Titre').fill('Lancer la consultation');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Registre des décisions');
  await page.getByRole('button', { name: 'Lancer la consultation' }).dispatchEvent('click');
  await expect(dialog.getByRole('button', { name: 'Enregistrer la décision' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Exception justifiée…' }).click();
  await dialog.getByLabel(/Motif de l’exception justifiée/).fill('Urgence : délai légal, décideur confirmé en comité');
  await dialog.getByRole('button', { name: 'Passer avec une exception justifiée', exact: true }).click();
  await expect(dialog.locator('[data-state="prise"]')).toBeVisible();
  await dialog.getByRole('button', { name: 'Annuler' }).dispatchEvent('click');
  await ongletProjet(page, 'Historique');
  await page.getByLabel('Seulement les exceptions justifiées (règle passée outre, avec sa raison)').check();
  const rows = page.locator('.project-history tbody tr');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('EXCEPTION JUSTIFIÉE : « Urgence : délai légal, décideur confirmé en comité »');
  await expect(rows.first()).toContainText('Le champ « Décideur » doit être renseigné.');
  await shot(page, '10-derogation');
  await app.close();
});
