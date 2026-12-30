/**
 * SONDAGES sur l'application assemblée — urne plein écran d'un sondage anonyme (résultat attendu 9 de la fiche) : la page se vide
 * après chaque réponse et ne montre jamais la réponse précédente ; aucune « Annuler » ; on ne quitte pas l'urne sans le code de
 * l'organisateur (Échap, raccourcis, navigation, fermeture de la fenêtre) ; aucune suggestion ni saisie automatique ; aucun
 * événement — en particulier aucun `access.denied` — pendant une urne.
 */
import { expect, test } from '@playwright/test';
import { reglerRappels, shot } from './app';
import { api, evenements, ouvrirSondages, type SurveyLite } from '../fixtures/sondages/e2e';
import { fromTemplate } from '../../src/core/surveys';
import { URN_NOTICE } from '../../src/renderer/features/surveys/messages';

const REPERE = 'Texte repère secret 7391';

test('urne : réponse enregistrée puis page vide, sortie protégée par le code, aucun événement', async () => {
  test.setTimeout(240_000);
  const { app, page, projectId } = await ouvrirSondages('Urne');
  const draft = await api<SurveyLite>(page, 'survey.create', { projectId, mode: 'anonymous', questionnaire: fromTemplate('satisfaction') });
  await api(page, 'survey.open', { id: draft.id, rev: draft.rev });
  await page.locator('[data-survey="liste"] button').first().click();
  const detail = page.locator('[data-survey="detail"]');
  await expect(detail).toHaveAttribute('data-survey-mode', 'anonymous');
  await expect(detail.locator('[data-survey="compteur"]')).toContainText('0 bulletin reçu');
  // Sondage anonyme ouvert : aucune synthèse à l'écran, seulement le nombre de bulletins.
  await expect(detail.locator('[data-survey="resultats"]')).toHaveCount(0);
  const before = await evenements(page, projectId);

  // 1. Code de l'urne : choisi par l'organisateur, saisi deux fois.
  await detail.getByRole('button', { name: 'Ouvrir l’urne' }).click();
  const codeDialog = page.getByRole('dialog');
  await codeDialog.getByLabel('Code de l’urne', { exact: true }).fill('2468');
  await codeDialog.getByLabel('Code de l’urne, une seconde fois').fill('2469');
  await codeDialog.getByRole('button', { name: 'Ouvrir l’urne', exact: true }).click();
  await expect(codeDialog).toContainText('Les deux saisies du code ne sont pas identiques.');
  await codeDialog.getByLabel('Code de l’urne, une seconde fois').fill('2468');
  await codeDialog.getByRole('button', { name: 'Ouvrir l’urne', exact: true }).click();

  // 2. L'urne recouvre la fenêtre ; l'application derrière est inerte ; l'avertissement est en tête.
  const urn = page.locator('[data-survey="urne"]');
  await expect(urn).toBeVisible();
  await expect(urn.locator('[data-survey="urne-avertissement"]')).toHaveText(URN_NOTICE);
  expect(await page.evaluate<boolean>(`document.getElementById('root').hasAttribute('inert')`)).toBe(true);
  const box = await urn.boundingBox();
  expect(box).toMatchObject({ x: 0, y: 0, width: 1280, height: 813 });
  // Aucune « Annuler », aucun nom de personne, aucune liste de suggestions ; chaque champ refuse la saisie automatique.
  await expect(urn.getByRole('button', { name: /annuler/i })).toHaveCount(0);
  await expect(urn).not.toContainText('Léa Test');
  await expect(urn.locator('datalist')).toHaveCount(0);
  const fields = urn.locator('input, textarea, select');
  expect(await fields.count()).toBeGreaterThan(5);
  expect(await fields.evaluateAll((els) => els.every((el) => el.getAttribute('autocomplete') === 'off'))).toBe(true);
  expect(await urn.locator('form').evaluateAll((els) => els.every((el) => el.getAttribute('autocomplete') === 'off'))).toBe(true);
  // Aucun menu au clic droit (D-1297) : ni correction, ni copie d'une réponse.
  await app.evaluate(({ webContents }) => {
    const g = globalThis as { __menus?: number };
    g.__menus = 0;
    for (const w of webContents.getAllWebContents()) w.on('context-menu', () => (g.__menus! += 1));
  });
  await page.evaluate(`window.__clicsDroits = 0; addEventListener('contextmenu', () => (window.__clicsDroits += 1), true)`);
  await fields.last().click({ button: 'right' });
  await expect.poll(() => page.evaluate<number>('window.__clicsDroits')).toBe(1);
  expect(await app.evaluate(() => (globalThis as { __menus?: number }).__menus)).toBe(0);
  await shot(page, 'sondages-04-urne');

  // 3. Réponse incomplète (note obligatoire) : dite, rien n'est enregistré.
  await urn.getByRole('button', { name: 'Envoyer ma réponse' }).click();
  await expect(urn.locator('[data-survey="urne-erreur"]')).toBeVisible();
  await expect(urn.locator('[data-survey="urne-accuse"]')).toHaveCount(0);

  // 4. Réponse complète : accusé sans rien recopier ; la page est vide ; le texte saisi n'est plus nulle part dans le DOM.
  await urn.locator('[data-survey-scale="note"]').getByText('4', { exact: true }).click();
  await urn.locator('[data-survey-question="duree"]').getByLabel('Oui').check();
  await urn.locator('textarea').fill(REPERE);
  expect(await page.content()).toContain(REPERE);
  await urn.getByRole('button', { name: 'Envoyer ma réponse' }).click();
  await expect(urn.locator('[data-survey="urne-accuse"]')).toBeVisible();
  await expect(urn.locator('[data-survey="urne-accuse"]')).not.toContainText('4');
  expect(await page.content()).not.toContain(REPERE);
  expect(await page.evaluate<boolean>(`[...document.querySelectorAll('input, textarea')].some((el) => el.value.includes(${JSON.stringify(REPERE)}))`)).toBe(false);
  await expect(urn.locator('textarea')).toHaveValue('');
  // Aucune note, ni « Oui » ni « Non » : seul l'état de départ « Sans réponse » est coché.
  expect(await urn.locator('[data-survey-scale="note"] input:checked').count()).toBe(0);
  await expect(urn.locator('[data-survey-question="duree"]').getByLabel('Oui')).not.toBeChecked();
  await expect(urn.locator('[data-survey-question="duree"]').getByLabel('Sans réponse')).toBeChecked();
  // Le retour arrière du navigateur ne ramène rien.
  await page.keyboard.press('Alt+ArrowLeft');
  await expect(urn.locator('textarea')).toHaveValue('');

  // 5. Échap, recherche (Ctrl + K), F5, navigation : l'urne reste, rien ne s'ouvre derrière. Une sonde écoute les touches là où
  // le produit pose ses raccourcis (le document) : pendant l'urne, aucune touche ne lui parvient.
  await page.evaluate(`window.__touchesVues = 0; document.addEventListener('keydown', () => { window.__touchesVues += 1; });`);
  for (const key of ['Escape', 'Control+k', 'F5', 'Control+r', 'Control+w', 'Alt+ArrowLeft', 'f', 'x', '?']) {
    await page.keyboard.press(key);
    await expect(urn).toBeVisible();
  }
  expect(await page.evaluate<number>(`window.__touchesVues`)).toBe(0);
  await expect(page.getByRole('dialog')).toHaveCount(1); // l'urne seule
  // Un clic derrière l'urne n'atteint pas l'application.
  expect(await page.evaluate<boolean>(`document.elementFromPoint(40, 170)?.closest('[data-survey="urne"]') !== null`)).toBe(true);
  // Arrière-plan actif (EP-14, défaut) : la croix cache la fenêtre ; rouverte, elle montre toujours l'urne, rien n'est sorti.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
  await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.isVisible())).toBe(false);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.show());
  await expect(urn).toBeVisible();
  // Arrière-plan coupé : la fermeture de la fenêtre demandée est refusée, l'urne dit pourquoi.
  await reglerRappels(page, { background: false });
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
  await expect(urn.locator('[data-survey="urne-fenetre"]')).toBeVisible();
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(1);

  // 6. Seul le code ferme l'urne.
  await urn.getByRole('button', { name: 'Fermer l’urne (organisateur)' }).click();
  await urn.getByLabel('Code de l’urne').fill('0000');
  await urn.getByRole('button', { name: 'Fermer l’urne', exact: true }).click();
  await expect(urn).toContainText('Ce n’est pas le code de l’urne.');
  await expect(urn).toBeVisible();
  await urn.getByLabel('Code de l’urne').fill('2468');
  await urn.getByRole('button', { name: 'Fermer l’urne', exact: true }).click();
  await expect(urn).toHaveCount(0);
  expect(await page.evaluate<boolean>(`document.getElementById('root').hasAttribute('inert')`)).toBe(false);
  await expect(detail.locator('[data-survey="compteur"]')).toContainText('1 bulletin reçu');
  // L'urne fermée, les touches reviennent au produit (la sonde les revoit).
  await page.keyboard.press('Shift');
  expect(await page.evaluate<number>(`window.__touchesVues`)).toBe(1);

  // 7. Aucun événement pendant l'urne : ni ouverture, ni bulletin, ni fermeture, ni refus d'accès.
  const after = await evenements(page, projectId);
  expect(after).toHaveLength(before.length);
  expect(after.filter((e) => e.action === 'access.denied')).toEqual([]);
  // Le code n'est gardé nulle part.
  expect(await page.evaluate<string>(`JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage })`)).not.toContain('2468');

  // 8. Recopie d'un bulletin : aucun champ de nom.
  await detail.locator('summary', { hasText: 'Recopier un bulletin' }).click();
  const recopy = detail.locator('[data-survey="recopie"]');
  await expect(recopy.getByLabel(/nom/i)).toHaveCount(0);
  await recopy.locator('[data-survey-scale="note"]').getByText('2', { exact: true }).click();
  await recopy.getByRole('button', { name: 'Enregistrer ce bulletin' }).click();
  await expect(detail.locator('[data-survey="compteur"]')).toContainText('2 bulletins reçus');
  expect(await evenements(page, projectId)).toHaveLength(before.length);
  await app.close();
});
