/**
 * D-1389 (UC-16), dans la vraie application : l'arbre se range à la souris comme le Gantt, dans le même ordre que lui ; le clic droit ouvre
 * le même menu sur une ligne, une barre et une pastille, aussi au clavier, et dans « Toutes les tâches ».
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { sandbox } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { partie, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { api, setupFree } from './helpers/t6-colonnes';

interface Lite {
  id: string;
  ref: string;
  state: string;
  parentId?: string | null;
  fields: Record<string, unknown>;
}
const menu = (page: Page) => page.getByRole('menu');
const entree = (page: Page, name: string) => menu(page).getByRole('menuitem', { name, exact: true });
const ouvrir = async (page: Page, sur: Locator, ref: string, position?: { x: number; y: number }) => {
  await sur.click({ button: 'right', ...(position ? { position } : {}) });
  await expect(page.getByRole('menu', { name: `Menu de ${ref}` })).toBeVisible();
};

test('arbre rangé à la souris, et le même menu au clic droit dans chaque affichage', async () => {
  test.setTimeout(300_000);
  const { app, page, projectId } = await setupFree(sandbox(), 'Chantier', 0, false, /Méthode simple/, 'action');
  const creer = (title: string, fields: Record<string, string> = {}) => api<Lite>(page, 'items.create', { projectId, typeKey: 'action', title, fields });
  const lire = (i: Lite) => api<Lite>(page, 'items.get', { id: i.id });
  const jour = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const lot = await creer('Installer le réseau', { debut: jour(0), echeance: jour(6) });
  const b = await creer('Tirer les câbles', { debut: jour(0), echeance: jour(2) });
  const c = await creer('Poser les bornes', { debut: jour(1), echeance: jour(3) });
  const d = await creer('Mesurer le débit', { debut: jour(2), echeance: jour(2) });
  await ongletProjet(page, 'Actions', { exact: true });
  const ligne = (i: Lite) => page.locator(`.view-list tr[data-item-ref="${i.ref}"]`);
  const refs = () => page.locator('.view-list tbody tr[data-item-ref]').evaluateAll((l) => l.map((r) => `${r.getAttribute('data-wbs-number') ?? ''} ${r.getAttribute('data-item-ref')}`.trim()));

  await test.step('liste : le menu s’ouvre au curseur, Échap rend le clavier à la ligne', async () => {
    await expect(ligne(b)).toBeVisible();
    await ouvrir(page, ligne(b), b.ref);
    await expect(menu(page).getByRole('menuitem')).toHaveText(['Ouvrir la fiche', 'Copier le lien', 'Terminer', 'Changer le statut…', 'Changer le responsable…', 'Changer l’échéance…', 'Ranger sous…', 'Mettre à la corbeille…']);
    await expect(entree(page, 'Ouvrir la fiche')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(entree(page, 'Copier le lien')).toBeFocused();
    await lisibleClairEtSombre(page, 'menu du clic droit');
    await page.keyboard.press('Escape');
    await expect(menu(page)).toHaveCount(0);
    await expect(ligne(b).locator(':focus')).toHaveCount(1);
  });

  await test.step('Maj + F10 l’ouvre aussi ; un geste se défait par Ctrl + Z', async () => {
    await page.keyboard.press('Shift+F10');
    await expect(page.getByRole('menu', { name: `Menu de ${b.ref}` })).toBeVisible();
    await entree(page, 'Terminer').click();
    await expect.poll(async () => (await lire(b)).state).not.toBe(b.state);
    await expect(page.getByText(`« Tirer les câbles » (${b.ref})`).first()).toBeVisible();
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await lire(b)).state).toBe(b.state);
  });

  await test.step('une fenêtre par geste, qui nomme l’élément', async () => {
    await ouvrir(page, ligne(c), c.ref);
    await entree(page, 'Changer le responsable…').click();
    const fenetre = page.getByRole('dialog', { name: 'Changer le responsable' });
    await expect(fenetre).toContainText(`${c.ref} « Poser les bornes »`);
    await pickPerson(fenetre.locator('#list-bulk-value'), 'Alix');
    await fenetre.getByRole('button', { name: 'Appliquer' }).click();
    await expect.poll(async () => (await lire(c)).fields.responsable).toBe('Alix');
    await expect(fenetre).toHaveCount(0);
  });

  await test.step('dans un champ, le menu du texte garde sa place', async () => {
    await page.locator('.view-list').getByRole('searchbox').click({ button: 'right' });
    await expect(menu(page)).toHaveCount(0);
  });

  await test.step('arbre : un titre se glisse sous une ligne, puis entre deux autres', async () => {
    await page.getByRole('radiogroup', { name: 'Affichage de la liste' }).getByRole('radio', { name: 'Arbre' }).check();
    await expect.poll(refs).toEqual([`1 ${lot.ref}`, `2 ${b.ref}`, `3 ${c.ref}`, `4 ${d.ref}`]);
    const nom = (i: Lite) => ligne(i).locator('.link-button');
    const haut = async (i: Lite) => (await ligne(i).boundingBox())!.height;
    await nom(d).dragTo(ligne(lot), { targetPosition: { x: 200, y: (await haut(lot)) / 2 } });
    await expect.poll(refs).toEqual([`1 ${lot.ref}`, `1.1 ${d.ref}`, `2 ${b.ref}`, `3 ${c.ref}`]);
    await nom(c).dragTo(ligne(d), { targetPosition: { x: 200, y: 3 } });
    await expect.poll(refs).toEqual([`1 ${lot.ref}`, `1.1 ${c.ref}`, `1.2 ${d.ref}`, `2 ${b.ref}`]);
    expect((await lire(c)).parentId).toBe(lot.id);
    // Une ligne ne va pas sous l'un des siens : dit, rien d'écrit.
    await nom(lot).dragTo(ligne(d), { targetPosition: { x: 200, y: (await haut(d)) / 2 } });
    await expect(page.getByText('Une ligne ne peut pas être déposée sous elle-même.')).toBeVisible();
    await page.locator('main h1').first().click();
    await page.keyboard.press('Control+z');
    await expect.poll(refs).toEqual([`1 ${lot.ref}`, `1.1 ${d.ref}`, `2 ${b.ref}`, `3 ${c.ref}`]);
  });

  await test.step('arbre au clavier : Alt + flèche range la ligne ; le menu sort une ligne de son parent', async () => {
    await ligne(c).focus();
    await page.keyboard.press('Alt+ArrowUp');
    await expect.poll(refs).toEqual([`1 ${lot.ref}`, `1.1 ${d.ref}`, `2 ${c.ref}`, `3 ${b.ref}`]);
    await expect(ligne(c)).toBeFocused();
    await ouvrir(page, ligne(d), d.ref);
    await entree(page, 'Ranger sous…').click();
    const fenetre = page.getByRole('dialog', { name: 'Ranger sous un autre élément' });
    await fenetre.locator('#list-bulk-value').selectOption('');
    await fenetre.getByRole('button', { name: 'Appliquer' }).click();
    await expect.poll(async () => (await lire(d)).parentId ?? null).toBeNull();
  });

  await test.step('le Gantt a le même ordre, et le même menu sur sa ligne et sur sa barre', async () => {
    await ongletProjet(page, 'Planning', { exact: true });
    await page.getByRole('radiogroup', { name: 'Affichage du planning' }).getByRole('radio', { name: 'Gantt' }).check();
    const gantt = page.getByTestId('gantt-view');
    await expect(gantt).toBeVisible();
    const ordre = () => gantt.locator('.plan-table tr[data-plan-row] .ref').allTextContents();
    await expect.poll(ordre).toEqual([lot.ref, c.ref, b.ref, d.ref]);
    await ouvrir(page, gantt.locator(`.plan-table tr[data-plan-row="${b.id}"] .plan-table-title`), b.ref);
    await page.keyboard.press('Escape');
    await ouvrir(page, gantt.locator(`.wx-bar[data-task-id=":${b.id}"]`), b.ref);
    await entree(page, 'Ouvrir la fiche').click();
    await expect(page.getByRole('dialog').locator('#item-title')).toHaveValue('Tirer les câbles');
    await page.keyboard.press('Escape');
  });

  await test.step('calendrier : la pastille et chaque jour d’une barre', async () => {
    await ongletProjet(page, 'Calendrier', { exact: true });
    const jours = page.locator(`.calendar-grid li[data-item-id="${b.id}"]`);
    await expect(jours.first()).toBeVisible();
    await ouvrir(page, jours.first(), b.ref);
    await page.keyboard.press('Escape');
    await ouvrir(page, page.locator(`.calendar-grid td[data-date="${jour(0)}"] [data-span-of="${b.id}"]`), b.ref);
    await page.keyboard.press('Escape');
  });

  await test.step('« Toutes les tâches » : même menu, dans le projet de la tâche', async () => {
    await rubrique(page, 'Toutes les tâches');
    await ouvrir(page, page.locator(`.all-tasks [data-item-id="${c.id}"]`), c.ref);
    await entree(page, 'Terminer').click();
    await expect.poll(async () => (await lire(c)).state).not.toBe(c.state);
  });

  await test.step('projet clôturé : le menu dit pourquoi les gestes ne servent pas', async () => {
    const projet = (await api<{ project: { id: string; rev: number } }>(page, 'projects.get', { id: projectId })).project;
    await api(page, 'projects.close', { id: projet.id, rev: projet.rev, kind: 'approved', comment: 'Clôture pour l’essai.' });
    await partie(page, 'Projet');
    await ongletProjet(page, 'Actions', { exact: true });
    await ouvrir(page, ligne(b), b.ref);
    await expect(entree(page, 'Terminer')).toHaveAttribute('aria-disabled', 'true');
    await expect(menu(page)).toContainText('Ce projet est clôturé');
    await expect(entree(page, 'Mettre à la corbeille…')).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Escape');
  });
  await app.close();
});
