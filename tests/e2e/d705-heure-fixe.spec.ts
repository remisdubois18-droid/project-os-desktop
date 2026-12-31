/**
 * D-705 à D-707 sur l'application assemblée : un message préparé à heure fixe, composé à l'écran, écrit à l'heure dite sans que la personne fasse
 * rien, ouvert depuis son avis ; puis « sinon » sur un élément.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet } from './helpers/espaces';
import { appelPont } from './helpers/pont';
import { fenetre } from './helpers/sm29-releves';

const CAPTURES = process.env.D705_CAPTURES;
const PROJET = 'Refonte de l’intranet';

test('D-705 à D-707 : un message se prépare à l’heure dite, « sinon » agit', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const capture = async (nom: string) => {
    if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/${nom}.png` });
  };
  try {
    await fenetre(app, 1366, 900, 1);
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
    const fen = page.getByRole('dialog', { name: 'Nouvel automatisme' });

    // « Sinon », sur un élément : une condition d'abord.
    await page.getByRole('button', { name: 'Nouvel automatisme' }).click();
    await expect(fen.getByRole('heading', { name: 'Sinon' })).toHaveCount(0);
    await fen.getByRole('button', { name: 'Ajouter une condition' }).click();
    await fen.getByLabel('Condition 1', { exact: true }).selectOption({ label: 'un champ rempli ou vide' });
    await fen.getByLabel('Champ', { exact: true }).selectOption({ label: 'Responsable' });
    await fen.getByLabel('Action 1', { exact: true }).selectOption({ label: 'écrire un commentaire' });
    await fen.getByLabel('Commentaire').fill('Confiée');
    await fen.getByRole('button', { name: 'Ajouter une action au « sinon »' }).click();
    await expect(fen.getByLabel('Sinon, action 1')).toBeFocused();
    await fen.getByLabel('Texte du rappel').fill('Personne sur {titre}');
    await expect(fen.getByTestId('flow-preview')).toContainText('; sinon, me prévenir : « Personne sur {titre} ».');
    await capture('sinon');
    await fen.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(fen).toHaveCount(0);
    await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Relire', fields: {} });
    await expect(ecran.locator('[data-flow-run="done"]')).toHaveCount(1);
    const rappels = (await appelPont(page, 'reminder.list', {})) as { note: string }[];
    expect(rappels.map((r) => r.note)).toEqual(['Personne sur Relire']);

    // À heure fixe : la minute qui vient, ou la suivante si elle est trop proche pour finir la saisie.
    await page.getByRole('button', { name: 'Nouvel automatisme' }).click();
    await fen.getByLabel('Ce qui le lance').selectOption({ label: 'une heure fixe arrive' });
    await expect(fen.getByLabel('Type d’élément')).toHaveCount(0);
    for (const jour of ['mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']) await fen.getByLabel(jour).check();
    await fen.getByLabel('Action 1', { exact: true }).selectOption({ label: 'préparer un message' });
    await fen.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(fen.getByRole('alert')).toContainText('Complétez chaque ligne');
    await fen.getByLabel('Partir d’un modèle').selectOption({ label: 'Point d’avancement' });
    await fen.getByRole('button', { name: 'Reprendre ce modèle' }).click();
    await expect(fen.getByLabel('Texte du message')).toHaveValue(/\{\{retards\}\}/);
    await fen.getByLabel('Objet').fill('Point du {date}');
    await fen.getByLabel('Nom (facultatif)').fill('Point du jour');
    const maintenant = new Date();
    const venue = new Date(Math.ceil((maintenant.getTime() + 5000) / 60_000) * 60_000);
    await fen.getByLabel('Heure').fill(`${String(venue.getHours()).padStart(2, '0')}:${String(venue.getMinutes()).padStart(2, '0')}`);
    await expect(fen.getByTestId('flow-preview')).toContainText('Chaque jour à');
    await capture('heure-fixe');
    await fen.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(fen).toHaveCount(0);
    await expect(ecran.locator('[data-flow-next]')).toContainText('Prochaine fois : ');
    await capture('liste');

    // Personne ne fait rien : l'avis arrive, et mène au message.
    const avis = page.getByText('Un message est prêt dans « Refonte de l’intranet ».');
    await expect(avis).toBeVisible({ timeout: 90_000 });
    await expect(ecran.locator('[data-flow-run="done"]', { hasText: 'Pour tout le projet' })).toHaveCount(1);
    await capture('avis');
    // Le rappel de « sinon » peut arriver au même moment, avec son propre « Ouvrir ».
    await page.locator('.toast', { hasText: 'Un message est prêt' }).getByRole('button', { name: 'Ouvrir', exact: true }).click();
    const objet = page.getByLabel('Objet', { exact: true });
    await expect(objet).toHaveValue(/^Point du \d{2}\/\d{2}\/\d{4}$/);
    await expect(page.getByLabel('Titre', { exact: true })).toHaveValue(/^Point du jour · /);
    await capture('message');
  } finally {
    await app.close();
  }
});
