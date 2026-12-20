/**
 * T7b — la case se précise (UC-16 partiel, UC-42) : un responsable et une échéance par case enregistrés au départ du champ, « En retard » en
 * mots (date passée fixe : 2020-01-01, jamais « aujourd'hui »), « 1 case en retard » sur la carte du tableau sans recharger (rien sur une
 * carte « Terminé » : essai d'écran `t7-ecrans.test.ts`, la case « Terminé » n'existe pas dans la méthode simple), « Créer une carte » depuis la case (fenêtre, colonne, carte sous l'original, « Carte créée : A-3 », « Ouvrir »),
 * relance, colonne de 154 px. Cliquer puis attendre l'état (L4).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { nouveauProjet } from './helpers/espaces';
import { fermerFiche, plusDOptions } from './helpers/fiche';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

async function setup(s: Sandbox, projectName: string, count: number) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Cases');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Cases'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(projectName);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle(/Méthode du projet : Méthode simple,/)).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === projectName)!.id;
  for (let n = 1; n <= count; n++) await api(page, 'items.create', { projectId, typeKey: 'action', title: `Carte ${n}` });
  await ongletProjet(page, 'Kanban');
  await expect(page.locator('.kanban-card')).toHaveCount(count);
  return { app, page, projectId };
}

const card = (page: Page, ref: string) => page.locator(`.kanban-card[data-item-ref="${ref}"]`);
const late = (page: Page, ref: string) => card(page, ref).locator('[data-count="late"]');

test('responsable, échéance, « En retard », « 1 case en retard », créer une carte depuis une case, relance, 154 px', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page } = await setup(s, 'Projet cases', 2);
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Projet cases')!.id;
  const first = await card(page, 'A-1').getAttribute('data-item-id');
  for (const text of ['Écrire le scénario', 'Faire valider']) await api(page, 'checklist.add', { itemId: first, text });
  await expect(late(page, 'A-1')).toHaveCount(0);

  await card(page, 'A-1').locator('.kanban-card-open').click();
  const dialog = page.getByRole('dialog');
  await plusDOptions(dialog); // D5 : sections secondaires sous « Plus d’options »
  const block = dialog.getByTestId('checklist-block');
  const who = block.getByLabel('Responsable de la case « Écrire le scénario »');
  const due = block.getByLabel('Échéance de la case « Écrire le scénario »');

  // Enregistré au départ du champ : aucun bouton par case ; erreurs en clair.
  await pickPerson(who, 'Camille'); // D-319 : choisie dans la liste (ajoutée), enregistrée dès le choix
  await due.fill('2020-01-01');
  await due.blur(); // dans un champ de date, Tab passe d'un segment au suivant : on quitte le champ comme à la souris
  await expect(block.locator('[data-checklist-entry="Écrire le scénario"] [data-testid="checklist-case-late"]')).toHaveText('En retard');
  await expect(dialog.getByTestId('item-close')).toBeVisible(); // pied de la fiche enregistrée : « Fermer » seul (D5) ; aucun bouton par case
  await expect(dialog.getByRole('button', { name: 'Enregistrer' })).toHaveCount(0);
  await expect(block.locator('[data-checklist-entry="Faire valider"] [data-testid="checklist-case-late"]')).toHaveCount(0);

  // Une échéance lointaine n'est pas en retard.
  const due2 = block.getByLabel('Échéance de la case « Faire valider »');
  await due2.fill('2099-12-31');
  await due2.blur();
  await expect(block.getByLabel('Échéance de la case « Faire valider »')).toHaveValue('2099-12-31');
  await expect(block.locator('[data-checklist-case-late], [data-testid="checklist-case-late"]')).toHaveCount(1);

  // Cocher la case en retard : l'échéance reste visible, « En retard » disparaît.
  await block.getByRole('checkbox', { name: 'Case « Écrire le scénario »' }).click();
  await expect(block.getByRole('checkbox', { name: 'Case « Écrire le scénario »' })).toBeChecked();
  await expect(block.getByTestId('checklist-case-late')).toHaveCount(0);
  await expect(due).toHaveValue('2020-01-01');
  await block.getByRole('checkbox', { name: 'Case « Écrire le scénario »' }).click();
  await expect(block.getByRole('checkbox', { name: 'Case « Écrire le scénario »' })).not.toBeChecked();
  await expect(block.getByTestId('checklist-case-late')).toHaveCount(1);
  await shot(page, 't7b-01-case-en-retard');
  await fermerFiche(dialog);
  await expect(dialog).toBeHidden();

  // Le repère du tableau suit sans recharger ; la carte B n'en a pas ; la ligne des repères tient dans la colonne.
  await expect(late(page, 'A-1')).toHaveText(/^1 case en retard/);
  await expect(late(page, 'A-2')).toHaveCount(0);
  const fit = await card(page, 'A-1').locator('.kanban-card-meta').evaluate((el) => ({ over: el.scrollWidth - el.clientWidth, width: el.getBoundingClientRect().width }));
  expect(fit.over).toBeLessThanOrEqual(0);
  console.log(`[t7b] largeur de la ligne des repères : ${Math.round(fit.width)} px`);

  // Créer une carte depuis la case « Faire valider » (échéance lointaine : la carte ne sera pas en retard).
  await card(page, 'A-1').locator('.kanban-card-open').click();
  const convertButton = block.getByRole('button', { name: 'Créer une carte depuis la case « Faire valider »' });
  await convertButton.click();
  const win = page.getByTestId('convert-window');
  await expect(win).toContainText('Titre de la carte : « Faire valider »');
  await expect(win).toContainText('L’échéance de la case est reprise');
  await expect(win).toContainText('l’un après l’autre');
  await expect(win).not.toContainText('en retard');
  await shot(page, 't7b-02-fenetre');
  // Échap ferme ; le focus revient au bouton de la case.
  await page.keyboard.press('Escape');
  await expect(win).toBeHidden();
  await expect(convertButton).toBeFocused();
  await convertButton.click();
  await page.getByRole('button', { name: 'Créer la carte' }).click();
  await expect(win).toBeHidden();
  await expect(block.getByTestId('convert-status')).toContainText('Carte créée : A-3, notée sur la case.');
  const entry = block.locator('[data-checklist-entry="Faire valider"]');
  await expect(entry.getByTestId('checklist-case-converted')).toContainText('Carte créée : A-3');
  await expect(entry.getByRole('button', { name: /Créer une carte/ })).toHaveCount(0);
  // La case n'est ni retirée ni cochée ; une seconde conversion n'est pas proposée.
  await expect(block.getByRole('checkbox', { name: 'Case « Faire valider »' })).not.toBeChecked();
  await expect(block.getByRole('button', { name: 'Ouvrir la carte A-3' })).toBeFocused();
  await fermerFiche(dialog);
  await expect(dialog).toBeHidden();
  await expect(card(page, 'A-3')).toBeVisible();
  const items = await api<{ ref: string; title: string; fields: Record<string, unknown> }[]>(page, 'items.list', { projectId });
  const made = items.find((i) => i.ref === 'A-3')!;
  expect(made.title).toBe('Faire valider');
  expect(Object.values(made.fields)).toContain('2099-12-31');

  // Relance : détails et référence relus depuis l'espace.
  await app.close();
  ({ app, page } = await launch(s));
  await applyHostedDisplay(app);
  await page.getByRole('link', { name: 'Projet cases' }).or(page.getByRole('button', { name: 'Projet cases' })).first().click();
  await ongletProjet(page, 'Kanban');
  await expect(late(page, 'A-1')).toHaveText(/^1 case en retard/);
  await card(page, 'A-1').locator('.kanban-card-open').click();
  await plusDOptions(page.getByRole('dialog')); // D5 : sections secondaires sous « Plus d’options »
  const again = page.getByRole('dialog').getByTestId('checklist-block');
  await expect(again.getByLabel('Responsable de la case « Écrire le scénario »')).toHaveValue('Camille');
  await expect(again.getByLabel('Échéance de la case « Écrire le scénario »')).toHaveValue('2020-01-01');
  await expect(again.locator('[data-checklist-entry="Faire valider"]').getByTestId('checklist-case-converted')).toContainText('Carte créée : A-3');
  // « Ouvrir » ouvre la carte créée dans la fiche.
  await again.getByRole('button', { name: 'Ouvrir la carte A-3' }).click();
  await expect(page.getByRole('dialog').locator('#item-title')).toHaveValue('Faire valider');
  await fermerFiche(page.getByRole('dialog'));
  await app.close();
});

test('une case cochée n’est jamais en retard ; décochée, le repère revient sans recharger (la carte « Terminé » est essayée dans `t7-ecrans.test.ts`)', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet terminé', 1);
  const id = await card(page, 'A-1').getAttribute('data-item-id');
  const entry = (await api<{ entries: { id: string }[] }>(page, 'checklist.add', { itemId: id, text: 'Une case' })).entries[0]!;
  await api(page, 'checklist.setDetails', { id: entry.id, assignee: null, dueOn: '2020-01-01' });
  await expect(late(page, 'A-1')).toHaveText(/^1 case en retard/);
  await api(page, 'checklist.toggle', { id: entry.id, done: true });
  await expect(late(page, 'A-1')).toHaveCount(0);
  await api(page, 'checklist.toggle', { id: entry.id, done: false });
  await expect(late(page, 'A-1')).toHaveCount(1);
  void projectId;
  await app.close();
});
