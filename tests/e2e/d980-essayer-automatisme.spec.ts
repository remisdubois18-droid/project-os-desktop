/** D-980 à D-982 sur l'application assemblée : essayer un automatisme avant de l'activer, l'enregistrer arrêté, l'essayer depuis sa ligne. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { fenetre } from './helpers/sm29-releves';

const CAPTURES = process.env.D980_CAPTURES;
const PROJET = 'Refonte de l’intranet';

test('D-980 : voir ce qu’un automatisme ferait, sans rien changer', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const capture = async (nom: string) => {
    if (!CAPTURES) return;
    await page.screenshot({ path: `${CAPTURES}/${nom}.png` });
    await page.locator('html').evaluate((el) => el.setAttribute('data-theme', 'dark'));
    await page.screenshot({ path: `${CAPTURES}/${nom}-sombre.png` });
    await page.locator('html').evaluate((el) => el.setAttribute('data-theme', 'light'));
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
    for (const [title, fields] of [['Relire le cahier des charges', {}], ['Préparer la formation', { echeance: '2099-05-04' }], ['Choisir le prestataire', {}]] as const) await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title, fields });
    const elements = async () => JSON.stringify(await appelPont(page, 'items.list', { projectId: projet.id }));
    const avant = await elements();
    await page.reload();
    await ouvrirProjet(page, PROJET);
    await ongletProjet(page, 'Automatismes');
    const ecran = page.getByTestId('flows');

    // Dans la fenêtre, avant d'enregistrer.
    await ecran.getByRole('button', { name: 'Donner une échéance de 7 jours à ce qui n’en a pas' }).click();
    const fen = page.getByRole('dialog', { name: 'Nouvel automatisme' });
    await fen.getByRole('button', { name: 'Essayer sans rien changer' }).click();
    const essai = fen.getByTestId('flow-trial');
    await expect(essai).toContainText('Il agirait sur 2 éléments sur 3.');
    await expect(fen.getByRole('region', { name: 'Résultat de l’essai' })).toBeFocused();
    await expect(essai.locator('[data-flow-trial="acts"]')).toHaveCount(2);
    await expect(essai.locator('[data-flow-trial]').first()).toContainText('« Échéance » : vide →');
    await expect(essai.locator('[data-flow-trial-left]')).toContainText('Préparer la formation');
    await capture('essai-fenetre');
    expect(await elements()).toBe(avant);

    // Le réglage change : l'essai d'avant ne vaut plus.
    await fen.getByRole('button', { name: 'Retirer la condition 1' }).click();
    await expect(essai).toHaveCount(0);
    await fen.getByRole('button', { name: 'Essayer sans rien changer' }).click();
    await expect(essai).toContainText('Il agirait sur 3 éléments sur 3.');

    // Enregistré arrêté : il n'agit pas, mais s'essaie encore.
    await fen.getByLabel('Actif dès l’enregistrement').uncheck();
    await fen.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(fen).toHaveCount(0);
    const ligne = ecran.locator('[data-flow]');
    await expect(ligne.getByRole('switch')).not.toBeChecked();
    const neuve = (await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Sans effet', fields: {} })) as { fields: Record<string, unknown> };
    expect(neuve.fields.echeance ?? null).toBe(null);
    await ligne.getByRole('button', { name: /^Essayer/ }).click();
    const seul = page.getByRole('dialog', { name: /^Essayer/ });
    await expect(seul).toContainText('Il agirait sur 4 éléments sur 4.');
    await capture('essai-ligne');
    await seul.getByRole('button', { name: 'Fermer' }).last().click();
    await expect(seul).toHaveCount(0);

    // Deux automatismes qu'on croirait enchaînés : c'est dit.
    await ligne.getByRole('switch').click();
    const spec = { typeKey: 'action', when: { kind: 'field', field: 'echeance' }, only: [], then: [{ kind: 'remind', text: '{titre}' }] };
    await appelPont(page, 'flow.save', { projectId: projet.id, name: 'Prévenir du report', spec });
    await expect(ecran.locator('[data-flow-unwoken]')).toContainText('« Prévenir du report »');
    await capture('liste');
  } finally {
    await app.close();
  }
});
