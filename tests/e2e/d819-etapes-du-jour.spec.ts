/**
 * D-819 (UC-15, UC-16) sur le produit construit : préparer un déroulé depuis la fiche d'une vague, puis retrouver ses étapes du jour dans « Mon
 * travail » et dans les rappels, et ouvrir le déroulé d'un clic ; clair et sombre mesurés par axe.
 */
import { expect, test } from '@playwright/test';
import type { Runsheet } from '../../src/core/runsheets/model';
import { simpleMethod } from '../../src/core/methods/builtin';
import { withRecommendedRollout } from '../../src/core/rollout';
import { launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { creerMesProjets } from './helpers/guide-exemple';
import { appelPont } from './helpers/pont';

test('déroulé depuis une vague, étapes du jour dans « Mon travail » et les rappels', async () => {
  test.setTimeout(150_000);
  const { app, page } = await launch(sandbox());
  try {
    await creerMesProjets(page);
    await appelPont(page, 'methods.importDefinition', { definition: { ...withRecommendedRollout(simpleMethod), key: 'test.vagues', name: 'Avec déploiement', version: '1.0.0' } });
    const projectId = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Nouveaux postes', methodKey: 'test.vagues', fields: {} })).id;
    const me = (await appelPont<{ name: string }>(page, 'profile.get', undefined)).name;
    const methode = withRecommendedRollout(simpleMethod).modules!.rollout as { waveType: string; grids: { typeKey: string; waveField: string }[] };
    const vague = await appelPont<{ id: string; title: string }>(page, 'items.create', { projectId, typeKey: methode.waveType, title: 'Vague du siège', fields: {} });
    for (const [title, who] of [['Poste accueil', me], ['Poste atelier', '']] as const) {
      await appelPont(page, 'items.create', { projectId, typeKey: methode.grids[0]!.typeKey, title, fields: { [methode.grids[0]!.waveField]: vague.id, ...(who ? { responsable: who } : {}) } });
    }
    await page.reload();
    await ouvrirProjet(page, 'Nouveaux postes');
    await page.keyboard.press('Control+k');
    await page.keyboard.type(vague.title);
    await page.getByRole('option', { name: /Vague du siège/ }).first().click();
    await page.getByTestId('item-runsheets').getByRole('button', { name: 'Préparer un déroulé' }).click();
    const creer = page.getByRole('dialog', { name: 'Ajouter : Déroulé' });
    await expect(creer.getByLabel('Une étape par ligne de la vague')).toBeChecked();
    await expect(creer).toContainText('2 lignes à faire, 30 minutes chacune');
    await shot(page, 'd819-depuis-la-vague');
    await creer.getByRole('button', { name: 'Créer le déroulé' }).click();
    const fenetre = page.getByRole('dialog', { name: 'Déroulé heure par heure' });
    await expect(fenetre.locator('tr[data-step="Poste atelier"]')).toContainText('20:30');
    await fenetre.getByRole('button', { name: 'Fermer', exact: true }).last().click();
    await page.keyboard.press('Escape');

    // L'opération est maintenant : le début se règle, puis elle est lancée.
    const [r] = await appelPont<Runsheet[]>(page, 'runsheet.list', { projectId });
    await appelPont(page, 'runsheet.update', { id: r!.id, rev: r!.rev, title: r!.title, startAt: new Date().toISOString(), itemId: vague.id, notes: '' });
    // En même temps que l'autre : l'essai ne passe pas minuit s'il tourne tard le soir.
    const atelier = r!.steps[1]!;
    await appelPont(page, 'runsheet.updateStep', { id: r!.id, stepId: atelier.id, rev: atelier.rev, title: atelier.title, offsetMin: 0, durationMin: 5 });
    await appelPont(page, 'runsheet.start', { id: r!.id });
    await page.reload();

    await rubrique(page, 'Mon travail');
    const etapes = page.getByTestId('my-work-steps');
    await page.getByRole('button', { name: 'Ce qui me concerne' }).click();
    await expect(etapes.locator('li')).toHaveCount(1);
    await expect(etapes).toContainText('Poste accueil');
    await page.getByRole('button', { name: 'Tous mes projets' }).click();
    await expect(etapes.getByRole('heading')).toContainText('Étapes de déroulé du jour');
    await expect(etapes).toContainText('sans responsable');
    await shot(page, 'd819-mon-travail');
    await lisibleClairEtSombre(page, 'Étapes du jour');

    await page.getByTestId('reminders-button').click();
    const rappels = page.getByTestId('reminders-steps');
    await expect(rappels.getByRole('heading')).toHaveText('Vos étapes de déroulé (1)');
    await expect(page.getByTestId('reminders-breakdown')).toContainText('1 étape de déroulé');
    await shot(page, 'd819-rappels');
    await rappels.getByRole('button', { name: /Poste accueil/ }).click();
    await expect(page.getByTestId('runsheet')).toContainText('Vague du siège');
    await expect(page.locator('tr[data-step="Poste accueil"]')).toBeVisible();
    await shot(page, 'd819-deroule-ouvert');
  } finally {
    await app.close();
  }
});
