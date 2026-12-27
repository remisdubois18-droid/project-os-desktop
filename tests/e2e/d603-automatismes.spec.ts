/**
 * D-603 sur l'application assemblée : un modèle prêt ajouté depuis l'écran, un automatisme composé, son effet sur la fiche, sa trace, l'arrêt,
 * la pause, la suppression annulée et une échéance vue à l'ouverture.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet } from './helpers/espaces';
import { appelPont } from './helpers/pont';
import { fenetre } from './helpers/sm29-releves';

const CAPTURES = process.env.D600_CAPTURES;
const PROJET = 'Refonte de l’intranet';

test('D-603 : composer un automatisme, le voir agir, l’arrêter', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const capture = async (nom: string) => {
    if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/${nom}.png` });
  };
  try {
    await fenetre(app, 1366, 768, 1);
    await page.getByLabel('Nom de l’Espace de travail').fill('Bureau Projets');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Bureau Projets'));
    await page.getByLabel('Votre nom').fill('Camille Martin');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Bureau Projets');
    const plusTard = page.getByRole('button', { name: 'Plus tard' });
    if (await plusTard.count()) await plusTard.first().click();
    const projet = (await appelPont(page, 'projects.create', { name: PROJET, code: 'INTRA', methodKey: 'builtin.simple', fields: {} })) as { id: string };
    await page.reload();
    await ouvrirProjet(page, PROJET);
    await ongletProjet(page, 'Automatismes');
    const ecran = page.getByTestId('flows');
    await expect(ecran).toContainText('Aucun automatisme');
    await capture('automatismes-vide');

    // Un modèle prêt : la fenêtre s'ouvre remplie, il ne reste qu'à enregistrer.
    await ecran.getByRole('button', { name: 'Donner une échéance de 7 jours à ce qui n’en a pas' }).click();
    const fen = page.getByRole('dialog', { name: 'Nouvel automatisme' });
    await expect(fen.getByTestId('flow-preview')).toContainText('alors fixer « Échéance » dans 7 jours');
    await capture('automatismes-modele');
    await fen.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(fen).toHaveCount(0);
    await expect(ecran.locator('[data-flow]')).toHaveCount(1);
    await expect(ecran.locator('.flow-recipe')).toHaveCount(6);

    // Composé à la main : une ligne incomplète est refusée, puis acceptée.
    await page.getByRole('button', { name: 'Nouvel automatisme' }).click();
    await fen.getByLabel('Ce qui arrive').selectOption({ label: 'son statut change' });
    await fen.getByLabel('Action 1').selectOption({ label: 'créer un élément' });
    await fen.getByRole('button', { name: 'Ajouter une condition' }).click();
    await expect(fen.getByLabel('Condition 1', { exact: true })).toBeFocused();
    // Une saisie commencée ne se perd pas sans question.
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Continuer la saisie' }).click();
    await fen.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(fen.getByRole('alert')).toContainText('Complétez chaque ligne');
    await fen.getByLabel('Statut', { exact: true }).selectOption({ index: 1 });
    await fen.getByLabel('Est ou n’est pas').selectOption({ label: 'n’est pas' });
    await fen.getByLabel('Titre du nouvel élément').fill('Vérifier : {titre}');
    await fen.getByLabel('Nom (facultatif)').fill('Vérification');
    await capture('automatismes-fenetre');
    await fen.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(ecran.locator('[data-flow]')).toHaveCount(2);

    // Il agit, et sa trace mène à l'élément.
    const tache = (await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Relire le cahier des charges', fields: {} })) as { id: string; fields: Record<string, unknown> };
    expect(tache.fields.echeance).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await expect(ecran.locator('[data-flow-run="done"]')).toHaveCount(1);
    await capture('automatismes-liste');
    if (CAPTURES) {
      await page.locator('html').evaluate((el) => el.setAttribute('data-theme', 'dark'));
      await capture('automatismes-liste-sombre');
      await page.locator('html').evaluate((el) => el.setAttribute('data-theme', 'light'));
    }
    await ecran.getByRole('button', { name: /Relire le cahier des charges/ }).click();
    await expect(page.getByRole('dialog')).toContainText('Relire le cahier des charges');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Arrêté, puis en pause : plus rien n'agit.
    const premier = ecran.locator('[data-flow]').first();
    await premier.getByRole('switch').click();
    await expect(premier.getByRole('switch')).not.toBeChecked();
    await expect(premier.getByRole('switch')).toBeFocused();
    const seconde = (await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Sans échéance', fields: {} })) as { fields: Record<string, unknown> };
    expect(seconde.fields.echeance ?? null).toBe(null);
    await page.getByRole('button', { name: 'Mettre les automatismes en pause' }).click();
    await expect(ecran.getByRole('status')).toContainText('En pause');
    await page.getByRole('button', { name: 'Reprendre les automatismes' }).click();
    await expect(ecran.getByRole('status')).toHaveCount(0);

    // Arrêté, puis changé ailleurs pendant la saisie : la fenêtre enregistre quand même, sans rien faire retaper.
    const liste = async () => ((await appelPont(page, 'flow.list', { projectId: projet.id })) as { flows: { id: string; rev: number; name: string; spec: unknown; enabled: boolean }[] }).flows;
    const change = page.getByRole('dialog', { name: 'Modifier l’automatisme' });
    await ecran.getByRole('button', { name: 'Modifier : Vérification' }).click();
    await change.getByLabel('Nom (facultatif)').fill('Contrôle');
    const ouvert = (await liste()).find((f) => f.name === 'Vérification')!;
    await appelPont(page, 'flow.setEnabled', { projectId: projet.id, id: ouvert.id, rev: ouvert.rev, enabled: false });
    await change.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(change).toHaveCount(0);
    expect((await liste()).find((f) => f.id === ouvert.id)).toMatchObject({ name: 'Contrôle', enabled: false });
    await ecran.getByRole('button', { name: 'Modifier : Contrôle' }).click();
    await change.getByLabel('Nom (facultatif)').fill('Ma version');
    const encore = (await liste()).find((f) => f.id === ouvert.id)!;
    await appelPont(page, 'flow.save', { projectId: projet.id, id: encore.id, rev: encore.rev, name: 'Autre version', spec: encore.spec });
    await change.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(change.getByRole('alert')).toContainText('a changé ailleurs');
    await change.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(change).toHaveCount(0);
    expect((await liste()).find((f) => f.id === ouvert.id)).toMatchObject({ name: 'Ma version' });

    // Supprimé, puis remis.
    await premier.getByRole('button', { name: /^Supprimer/ }).click();
    await expect(ecran.locator('[data-flow]')).toHaveCount(1);
    // Le bouton de création est dans l'en-tête du projet (D-646) : le focus l'y rejoint.
    await expect(page.getByRole('button', { name: 'Nouvel automatisme' })).toBeFocused();
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(ecran.locator('[data-flow]')).toHaveCount(2);

    // Une échéance : réglé, il agit sans rien d'autre à faire, une seule fois.
    await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Livrer la page', fields: { echeance: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10) } });
    await ecran.getByRole('button', { name: 'Me prévenir 3 jours avant une échéance' }).click();
    await fen.getByRole('button', { name: 'Enregistrer' }).click();
    const parEcheance = ecran.locator('[data-flow-run]', { hasText: 'Livrer la page' });
    await expect(parEcheance).toHaveCount(1);
    await page.reload();
    await ouvrirProjet(page, PROJET);
    await ongletProjet(page, 'Automatismes');
    await expect(parEcheance).toHaveCount(1);
  } finally {
    await app.close();
  }
});
