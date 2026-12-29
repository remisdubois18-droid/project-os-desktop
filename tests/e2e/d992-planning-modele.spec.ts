/** D-992 à D-995, dans l'application assemblée : un modèle composé sur son planning, à la souris et au clavier, avec ses réunions, puis un projet. */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { graves, decrire, mesurerAccessibilite } from './helpers/accessibilite';
import { rubrique } from './helpers/espaces';
import { geste } from './helpers/modeles';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { appelPont } from './helpers/pont';

/** Glisse depuis un point d'un élément, en plusieurs pas comme une main. */
async function glisser(page: Page, from: Locator, by: { x: number; y: number }, at: 'center' | 'end' = 'center', release = true) {
  const b = (await from.boundingBox())!;
  const p = { x: at === 'end' ? b.x + b.width - 2 : b.x + b.width / 2, y: b.y + b.height / 2 };
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x + by.x, p.y + by.y, { steps: 6 });
  if (release) await page.mouse.up();
}

test('D-992 : composer un modèle sur son planning, puis en tirer un projet', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Mes projets');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Planning'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Mes projets');
  const dialog = page.getByRole('dialog');
  await rubrique(page, 'Modèles');
  await page.locator('[data-create="project"]').click();
  await page.locator('[data-create="from-method"]').click();
  await dialog.getByLabel('Nom du modèle').fill('Salon professionnel');
  await dialog.getByRole('button', { name: 'Créer et composer' }).click();
  const editeur = page.getByTestId('project-template-editor');
  await editeur.getByRole('button', { name: 'Ajouter un rôle' }).click();
  await expect(page.getByLabel('Nom du rôle 1')).toBeFocused();
  await page.keyboard.type('Organisateur');

  // Les titres se tapent l'un après l'autre, sans quitter la ligne.
  const saisie = page.getByLabel('Titre à ajouter');
  await saisie.click();
  for (const t of ['Réserver le lieu', 'Inviter', 'Installer', 'Relancer']) {
    await page.keyboard.type(t);
    await page.keyboard.press('Enter');
    await expect(saisie).toHaveValue('');
  }
  await expect(saisie).toBeFocused();
  const ligne = (t: string) => page.locator(`[data-template-item="${t}"]`);
  const barre = (t: string) => page.locator(`[data-template-bar="${t}"]`);
  const point = (t: string) => page.locator(`[data-template-dot="${t}"]`);
  await expect(ligne('Relancer')).toContainText('Jour 4');

  // Le bord droit allonge et repousse la suite ; un jour fait 24 points.
  await glisser(page, barre('Réserver le lieu'), { x: 48, y: 0 }, 'end');
  await expect(ligne('Réserver le lieu')).toContainText('Jour 1 à 3');
  await expect(ligne('Relancer')).toContainText('Jour 6');
  // Glisser déplace ; ce qu'il attend le retient.
  await glisser(page, barre('Inviter'), { x: 72, y: 0 });
  await expect(ligne('Inviter')).toContainText('Jour 7');
  await glisser(page, barre('Inviter'), { x: -240, y: 0 });
  await expect(ligne('Inviter')).toContainText('Jour 4');
  await expect(editeur.getByText('Ce qu’il attend l’empêche de commencer plus tôt.')).toBeAttached();
  await expect(dialog).toBeHidden(); // un glissement n'ouvre pas la fiche
  // Échap annule le geste.
  await expect(ligne('Relancer')).toContainText('Jour 9');
  await glisser(page, barre('Relancer'), { x: 96, y: 0 }, 'center', false);
  await expect(ligne('Relancer')).toContainText('Jour 13');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(ligne('Relancer')).toContainText('Jour 9');

  // Un enchaînement se choisit, se retire, et se tire de nouveau vers une autre ligne.
  const liens = page.locator('[data-template-link]');
  await expect(liens).toHaveCount(3);
  await page.locator('[data-template-link="Installer > Relancer"]').focus();
  await page.keyboard.press('Enter');
  await editeur.getByRole('button', { name: 'Retirer l’enchaînement' }).click();
  await expect(liens).toHaveCount(2);
  await barre('Réserver le lieu').hover();
  const cible = (await barre('Relancer').boundingBox())!;
  const depart = (await point('Réserver le lieu').boundingBox())!;
  await glisser(page, point('Réserver le lieu'), { x: 60, y: cible.y - depart.y }, 'center', false);
  await shot(page, 'd992-01-enchainer');
  await page.mouse.up();
  await expect(page.locator('[data-template-link="Réserver le lieu > Relancer"]')).toBeAttached();
  // Un tour complet est refusé.
  await barre('Installer').hover();
  await glisser(page, point('Installer'), { x: 0, y: -80 });
  await expect(liens).toHaveCount(3);

  // Au clavier : les flèches déplacent, Maj change la durée, Entrée ouvre.
  await barre('Installer').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(ligne('Installer')).toContainText('Jour 9 à 10');
  await page.keyboard.press('Enter');
  await expect(dialog.getByLabel('Durée (jours de travail)')).toHaveValue('2');
  await dialog.getByLabel(/\(rôle\)/).first().selectOption({ label: 'Organisateur' });
  await dialog.getByRole('button', { name: 'Appliquer' }).click();

  // Une réunion qui se répète, posée sur le planning puis glissée .
  await editeur.getByRole('button', { name: 'Ajouter une réunion' }).click();
  await dialog.getByLabel('Titre').fill('Point d’avancement');
  await dialog.locator('#ptm-day').fill('2');
  await dialog.getByLabel('Début').fill('09:00');
  await dialog.getByLabel('Fin', { exact: true }).fill('09:30');
  await dialog.getByLabel('Répétition').selectOption({ label: 'Chaque semaine' });
  await dialog.getByLabel('Nombre de réunions').fill('3');
  await dialog.getByLabel('Organisateur').check();
  await dialog.getByLabel('Ordre du jour').fill('Avancement\nRisques');
  await shot(page, 'd994-01-reunion');
  const sain = async (ecran: string) => {
    const v = graves((await mesurerAccessibilite(page)).violations);
    expect(v, `${ecran}\n${decrire(v)}`).toEqual([]);
  };
  await sain('fenêtre d’une réunion');
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await glisser(page, barre('Point d’avancement'), { x: 24, y: 0 });
  await expect(page.locator('[data-template-meeting="Point d’avancement"]')).toContainText('Jour 3, de 09 h 00 à 09 h 30, chaque semaine, 3 fois, 1 participant');
  await shot(page, 'd992-02-planning');
  await sain('planning');
  await page.getByText('Tableau', { exact: true }).click();
  await expect(page.locator('tr[data-template-item="Installer"]')).toContainText('Jour 9 à 10');
  await page.getByText('Planning', { exact: true }).first().click();
  await page.keyboard.press('Control+s');
  await expect(editeur).toContainText('Tout est enregistré');
  await page.getByRole('button', { name: 'Retour aux modèles' }).click();

  // Le projet a ses tâches et ses trois réunions, à leurs jours.
  await geste(page, 'Salon professionnel', 'Créer un projet…');
  await dialog.getByLabel('Nom du projet').fill('Salon 2027');
  await dialog.getByLabel('Date de début').fill('2027-03-01');
  await pickPerson(dialog.getByLabel('Organisateur'), 'Camille Petit');
  await dialog.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  const projet = (await appelPont<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Salon 2027')!;
  const reunions = await appelPont<{ date: string; item: { title: string } }[]>(page, 'meetings.list', { projectId: projet.id });
  expect(reunions.filter((m) => m.item.title === 'Point d’avancement').map((m) => m.date).sort()).toEqual(['2027-03-03', '2027-03-10', '2027-03-17']);

  // Un automatisme ajouté là-bas est gardé avec le reste, par son rôle.
  await appelPont(page, 'flow.save', { projectId: projet.id, name: 'Accueillir', spec: { typeKey: 'action', when: { kind: 'created' }, only: [], then: [{ kind: 'person', field: 'responsable', name: 'Camille Petit' }] } });
  await ongletProjet(page, 'Fiche projet');
  await page.getByTestId('project-template-keep').click();
  await expect(dialog.getByLabel('Réunions (3)')).toBeChecked();
  await expect(dialog.getByLabel('Automatismes (1)')).toBeChecked();
  await dialog.getByLabel(/^Camille Petit/).fill('Organisateur');
  await dialog.getByLabel('Nom du modèle').fill('Salon type');
  await shot(page, 'd994-02-garder');
  await sain('fenêtre « Garder »');
  await dialog.getByRole('button', { name: 'Garder le modèle' }).click();
  await expect(dialog).toBeHidden();
  await rubrique(page, 'Modèles');
  await page.getByRole('button', { name: /^Salon type/ }).click();
  const automatisme = page.locator('[data-template-flow="Accueillir"]');
  await expect(automatisme).toContainText('« Organisateur »');
  await automatisme.getByLabel('En marche').uncheck();
  await automatisme.scrollIntoViewIfNeeded();
  await shot(page, 'd995-01-automatismes');
  await page.keyboard.press('Control+s');
  await expect(editeur).toContainText('Tout est enregistré');
  await page.getByRole('button', { name: 'Retour aux modèles' }).click();
  await geste(page, 'Salon type', 'Créer un projet…');
  await dialog.getByLabel('Nom du projet').fill('Salon 2028');
  await pickPerson(dialog.getByLabel('Organisateur'), 'Camille Petit');
  await expect(dialog.getByLabel('Ajouter l’automatisme du modèle')).toBeChecked();
  await expect(dialog.getByText('Accueillir (arrêté)')).toBeVisible();
  await shot(page, 'd995-02-creer');
  await sain('fenêtre de création');
  await dialog.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  const suite = (await appelPont<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Salon 2028')!;
  expect((await appelPont<{ flows: { name: string; enabled: boolean }[] }>(page, 'flow.list', { projectId: suite.id })).flows).toMatchObject([{ name: 'Accueillir', enabled: false }]);
  await app.close();
});
