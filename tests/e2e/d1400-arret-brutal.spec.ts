/**
 * D-1400 et D-1401 sur l'application construite : elle est tuée pendant la saisie, puis relancée.
 * - formulaire, sondage, analyse et modèle : tout se reprend, questions et choix compris, et s'enregistre ;
 * - autres écrans (fiche du projet, fiche pas encore créée) : le texte se retrouve dans l'encadré « Saisie retrouvée » ;
 * - sortie voulue, ou texte enregistré : rien n'est annoncé au lancement suivant ;
 * - verrouillage de l'espace : une seule annonce, et la saisie se reprend.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import { arretBrutal, launch, sandbox, shot, type Sandbox } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { questionDeSortie } from './helpers/quitter';

const PW = 'essai-chiffrement';
const TEXTE = 'Texte tapé juste avant la panne 5R8W';

async function debut(s: Sandbox, remember = true): Promise<{ app: ElectronApplication; page: Page; projectId: string }> {
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Panne');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Panne'));
  await page.locator('#ws-password').fill(PW);
  await page.locator('#ws-password2').fill(PW);
  if (remember) await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Panne');
  const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Agence', methodKey: 'builtin.simple' });
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Agence');
  return { app, page, projectId };
}
/** Tue l'application dès que la partie locale tient `n` copies, puis la relance. */
async function panne(s: Sandbox, app: ElectronApplication, page: Page, method: 'ui.waitingDrafts' | 'ui.unsaved', seen: string): Promise<{ app: ElectronApplication; page: Page }> {
  await expect.poll(async () => JSON.stringify(await kept(page, method)), { timeout: 30_000 }).toContain(seen);
  await arretBrutal(app);
  const next = await launch(s);
  await expect(next.page.locator('.sidebar-ws-name')).toHaveText('Panne');
  return next;
}
async function kept(page: Page, method: 'ui.waitingDrafts' | 'ui.unsaved'): Promise<unknown> {
  const list = await appelPont<{ id: string }[]>(page, method, {});
  return method === 'ui.unsaved' ? list : Promise.all(list.map((d) => appelPont(page, 'ui.readDraft', { id: d.id })));
}
const annonce = (page: Page) => page.locator('[data-interrupted-draft]');
const retrouvee = (page: Page) => page.locator('[data-unsaved-copy]');
const drafts = (page: Page) => appelPont<unknown[]>(page, 'ui.waitingDrafts', {});
const attente = (page: Page) => page.locator('[data-waiting-draft]');
/** Ni brouillon ni copie : la personne ne lit aucune annonce. */
async function rienNAttend(page: Page): Promise<void> {
  await expect.poll(async () => [(await drafts(page)).length, (await appelPont<unknown[]>(page, 'ui.unsaved')).length]).toEqual([0, 0]);
  await expect(annonce(page)).toHaveCount(0);
  await expect(retrouvee(page)).toHaveCount(0);
}

test('formulaire jamais enregistré : il se reprend avec ses questions, et le quitter demande encore', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const first = await debut(s);
  await ongletProjet(first.page, 'Formulaires', { exact: true });
  await first.page.getByRole('button', { name: 'Nouveau formulaire' }).click();
  const before = first.page.getByRole('dialog', { name: 'Nouveau formulaire' });
  await before.getByLabel('Titre du formulaire').fill(TEXTE);
  // Une question ajoutée d'un clic : aucune frappe ne la montre.
  await before.getByRole('button', { name: 'Ajouter une question' }).click();
  const questions = await before.getByLabel('Où va la réponse').count();
  const keptQuestions = async () => ((await kept(first.page, 'ui.waitingDrafts')) as { content: string }[]).map((d) => (JSON.parse(d.content) as { questionnaire: { questions: unknown[] } }).questionnaire.questions.length);
  await expect.poll(keptQuestions, { timeout: 30_000 }).toEqual([questions]);
  const { app, page } = await panne(s, first.app, first.page, 'ui.waitingDrafts', TEXTE);
  await expect(annonce(page)).toHaveCount(1);
  await expect(annonce(page)).toContainText('Vous étiez en train d’écrire un nouveau formulaire.');
  await expect(retrouvee(page)).toHaveCount(0);
  await shot(page, 'd1401-formulaire-annonce');
  await annonce(page).getByRole('button', { name: 'Voir les formulaires' }).click();
  await expect(attente(page)).toContainText('Reprenez-le pour continuer');
  await shot(page, 'd1401-formulaire-attend');
  await attente(page).getByRole('button', { name: 'Reprendre ce texte' }).click();
  const after = page.getByRole('dialog', { name: 'Nouveau formulaire' });
  await expect(after.getByLabel('Titre du formulaire')).toHaveValue(TEXTE);
  await expect(after.getByLabel('Où va la réponse')).toHaveCount(questions);
  await expect(annonce(page)).toHaveCount(0);
  // La fermer demande encore : rien n'est enregistré.
  await page.keyboard.press('Escape');
  await questionDeSortie(page).getByRole('button', { name: 'Continuer' }).click();
  await expect(after).toBeVisible();
  await app.close().catch(() => undefined);
});

test('sondage, analyse et modèle : repris là où ils s’écrivaient', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page, projectId } = await debut(s);

  await ongletProjet(page, 'Sondages', { exact: true });
  await page.getByRole('button', { name: 'Nouveau sondage' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Créer le brouillon' }).click();
  await page.getByLabel('Consigne (facultatif)').fill(TEXTE);
  ({ app, page } = await panne(s, app, page, 'ui.waitingDrafts', TEXTE));
  await expect(annonce(page)).toContainText('Vous étiez en train d’écrire le sondage');
  await annonce(page).getByRole('button', { name: 'Ouvrir le sondage' }).click();
  await attente(page).getByRole('button', { name: 'Reprendre ce texte' }).click();
  await expect(page.getByLabel('Consigne (facultatif)')).toHaveValue(TEXTE);
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await rienNAttend(page);

  await appelPont(page, 'analysis.create', { projectId, kind: 'swot', title: 'Forces et faiblesses' });
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Agence');
  await ongletProjet(page, 'Analyses', { exact: true });
  await page.getByRole('button', { name: /Forces et faiblesses/ }).click();
  await page.getByRole('button', { name: 'Ajouter une ligne à Forces' }).click();
  await page.getByLabel('Forces, ligne 1').fill(TEXTE);
  ({ app, page } = await panne(s, app, page, 'ui.waitingDrafts', TEXTE));
  await annonce(page).getByRole('button', { name: 'Ouvrir l’analyse' }).click();
  await attente(page).getByRole('button', { name: 'Reprendre ce texte' }).click();
  await expect(page.getByLabel('Forces, ligne 1')).toHaveValue(TEXTE);
  await page.locator('[data-analyses="editeur"]').getByRole('button', { name: 'Enregistrer' }).click();
  await rienNAttend(page);

  const list = await appelPont<{ id: string }[]>(page, 'survey.list', { projectId });
  const q = await appelPont<{ title: string; intro: string; info: string; questions: unknown[] }>(page, 'survey.get', { id: list[0]!.id });
  await appelPont(page, 'worktemplate.create', { title: 'Avis à chaud', content: { kind: 'survey', questionnaire: { title: q.title, intro: q.intro, info: q.info, questions: q.questions } } });
  await rubrique(page, 'Modèles');
  await page.getByRole('button', { name: /Avis à chaud/ }).first().click();
  await page.getByTestId('survey-template-editor').getByLabel('Consigne (facultatif)').fill(`${TEXTE} bis`);
  ({ app, page } = await panne(s, app, page, 'ui.waitingDrafts', `${TEXTE} bis`));
  await expect(annonce(page)).toContainText('Avis à chaud');
  await annonce(page).getByRole('button', { name: 'Ouvrir le modèle' }).click();
  const model = page.getByTestId('survey-template-editor');
  await model.getByRole('button', { name: 'Reprendre ce texte' }).click();
  await expect(model.getByLabel('Consigne (facultatif)')).toHaveValue(`${TEXTE} bis`);
  await shot(page, 'd1401-modele-repris');
  await model.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(model).toContainText('Tout est enregistré');
  await rienNAttend(page);
  await app.close();
});

test('autres écrans : le texte d’une fiche pas encore créée se retrouve après l’arrêt, sans rien créer', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const first = await debut(s);
  await first.page.getByRole('button', { name: '+ Action' }).click();
  const sheet = first.page.getByRole('dialog');
  await sheet.getByLabel('Titre').fill(TEXTE);
  await sheet.getByRole('textbox', { name: 'Description' }).fill('Deuxième champ 3H6J');
  const { app, page } = await panne(s, first.app, first.page, 'ui.unsaved', '3H6J');
  await expect(retrouvee(page)).toHaveCount(1);
  await expect(retrouvee(page)).toContainText('L’application s’est arrêtée pendant que vous écriviez');
  await expect(retrouvee(page)).toContainText(TEXTE);
  await expect(retrouvee(page)).toContainText('Deuxième champ 3H6J');
  await shot(page, 'd1400-saisie-retrouvee');
  await retrouvee(page).getByRole('button', { name: 'Supprimer cette saisie…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click();
  await rienNAttend(page);
  await app.close();
});

test('sortie voulue ou texte enregistré : rien n’est annoncé au lancement suivant', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  let { app, page } = await debut(s);
  // Fiche créée après une copie : la copie part.
  await page.getByRole('button', { name: '+ Action' }).click();
  await page.getByRole('dialog').getByLabel('Titre').fill('Poser la baie');
  await expect.poll(async () => (await appelPont<unknown[]>(page, 'ui.unsaved')).length, { timeout: 30_000 }).toBe(1);
  await page.getByRole('dialog').getByRole('button', { name: /^Créer/ }).first().click();
  await expect.poll(async () => (await appelPont<unknown[]>(page, 'ui.unsaved')).length, { timeout: 30_000 }).toBe(0);
  // Formulaire abandonné : son brouillon part.
  await ongletProjet(page, 'Formulaires', { exact: true });
  await page.getByRole('button', { name: 'Nouveau formulaire' }).click();
  await page.getByRole('dialog').getByLabel('Titre du formulaire').fill(TEXTE);
  await expect.poll(async () => (await drafts(page)).length, { timeout: 30_000 }).toBe(1);
  await page.keyboard.press('Escape');
  await questionDeSortie(page).getByRole('button', { name: 'Quitter sans enregistrer' }).click();
  await expect.poll(async () => (await drafts(page)).length).toBe(0);
  // Application fermée en acceptant de perdre le texte.
  await page.getByRole('button', { name: 'Nouveau formulaire' }).click();
  await page.getByRole('dialog').getByLabel('Titre du formulaire').fill(TEXTE);
  await expect.poll(async () => (await drafts(page)).length, { timeout: 30_000 }).toBe(1);
  const closed = app.waitForEvent('close');
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu()!.items.flatMap((i) => i.submenu?.items ?? []).find((i) => i.label.startsWith('Quitter'))!.click());
  await page.getByRole('button', { name: 'Abandonner les modifications' }).click();
  await closed;
  ({ app, page } = await launch(s));
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Panne');
  await rienNAttend(page);
  await app.close();
});

test('espace verrouillé pendant l’écriture d’un formulaire : une seule annonce, et tout se reprend', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await debut(s, false);
  await ongletProjet(page, 'Formulaires', { exact: true });
  await page.getByRole('button', { name: 'Nouveau formulaire' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nouveau formulaire' });
  await dialog.getByLabel('Titre du formulaire').fill(TEXTE);
  await dialog.getByRole('button', { name: 'Ajouter une question' }).click();
  await app.evaluate(({ powerMonitor }) => void (powerMonitor as unknown as { emit(n: string): boolean }).emit('lock-screen'));
  await expect(page.locator('[data-workspace-locked]')).toBeVisible();
  await page.locator('[data-workspace-key-prompt] input[type="password"]').first().fill(PW);
  await page.locator('[data-workspace-key-prompt]').getByRole('button', { name: /Ouvrir/ }).click();
  await expect(annonce(page)).toHaveCount(1);
  await expect(retrouvee(page)).toHaveCount(0);
  await annonce(page).getByRole('button', { name: 'Voir les formulaires' }).click();
  await attente(page).getByRole('button', { name: 'Reprendre ce texte' }).click();
  await expect(page.getByRole('dialog', { name: 'Nouveau formulaire' }).getByLabel('Titre du formulaire')).toHaveValue(TEXTE);
  await app.close().catch(() => undefined);
});
