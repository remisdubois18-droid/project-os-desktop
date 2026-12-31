/**
 * D-1393 (UC-16), dans la vraie application : un second projet dans une fenêtre à côté, en lecture. Elle suit ce qui change dans la principale, refuse
 * toute écriture même demandée directement, montre toutes les rubriques sans lecture manquante, et se ferme avec l'Espace de travail.
 */
import { expect, test, type Page } from '@playwright/test';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { sandbox } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';
import { api, setupFree } from './helpers/t6-colonnes';

const appel = (page: Page, method: string, params: unknown) =>
  page.evaluate(({ method, params }) => (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method, params).then((r) => (r.ok ? 'fait' : `${r.error.code} ${r.error.message}`)), { method, params });

test('deux projets côte à côte : le second en lecture, à jour, et fermé avec l’Espace de travail', async () => {
  test.setTimeout(300_000);
  const { app, page, projectId } = await setupFree(sandbox(), 'Chantier', 0, false, /Méthode simple/, 'action');
  const refuses = new Set<string>();
  for (const flux of [app.process().stdout, app.process().stderr]) flux?.on('data', (d: Buffer) => [...String(d).matchAll(/\[a-cote\] appel refusé : (\S+)/g)].forEach((m) => refuses.add(m[1]!)));
  const cote = page.getByRole('button', { name: 'Regarder un autre projet à côté' });
  await expect(cote, 'un seul projet : rien à proposer').toHaveCount(0);
  const autre = (await api<{ id: string }>(page, 'projects.create', { name: 'Déménagement', code: 'DM', methodKey: 'builtin.simple', fields: {} })).id;
  const camion = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: autre, typeKey: 'action', title: 'Réserver le camion', fields: { echeance: '2027-03-13' } });
  await api(page, 'items.create', { projectId, typeKey: 'action', title: 'Brancher le réseau', fields: { echeance: '2027-03-12' } });
  const fenetres = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.isVisible()).map((w) => w.getBounds()));
  const avant = (await fenetres())[0]!;

  const [b] = await Promise.all([app.waitForEvent('window'), cote.click()]);
  await expect(b.locator('.project-heading h1')).toContainText('Déménagement');
  await expect(page.locator('.project-heading h1')).toContainText('Chantier');

  await test.step('les deux fenêtres se partagent l’écran', async () => {
    const [un, deux] = (await fenetres()).sort((x, y) => x.x - y.x);
    expect(un!.x + un!.width).toBeLessThanOrEqual(deux!.x + 4);
  });
  await test.step('en lecture : ni ajout, ni modification, ni appel qui écrit', async () => {
    await expect(b.locator('.beside-bar')).toContainText('Lecture seule');
    // Moitié d'un petit écran : le menu s'ouvre par-dessus la page, et se replie après un choix.
    const menu = b.getByRole('button', { name: 'Menu', exact: true });
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await menu.click();
    await expect(b.locator('#beside-menu .nav-item').first()).toBeFocused();
    await b.keyboard.press('Escape');
    await expect(menu).toBeFocused();
    await menu.click();
    await ongletProjet(b, 'Actions', { exact: true });
    await expect(b.locator('.view-list')).toContainText('Réserver le camion');
    await expect(b.getByRole('button', { name: '+ Action' })).toHaveCount(0);
    await expect(b.getByText('Partagé', { exact: true })).toHaveCount(0);
    await b.locator('.view-list').getByRole('button', { name: 'Réserver le camion' }).click();
    await expect(b.getByRole('dialog')).toContainText('Cette fenêtre montre le projet en lecture');
    // Ni presse-papiers, ni assistant : ces gestes n'y sont pas.
    await expect(b.getByRole('dialog').getByRole('button', { name: 'Copier le lien' })).toHaveCount(0);
    await expect(b.getByRole('dialog').getByText('n’a pas pu être chargée')).toHaveCount(0);
    await expect(b.getByRole('dialog').getByRole('button', { name: 'Suivre' })).toHaveCount(0);
    expect([...refuses], 'la fiche se lit en entier').toEqual([]);
    await b.keyboard.press('Escape');
    const refus = /^FORBIDDEN Cette fenêtre sert à regarder/;
    expect(await appel(b, 'items.update', { id: camion.id, rev: camion.rev, title: 'Changé' })).toMatch(refus);
    expect(await appel(b, 'items.create', { projectId: autre, typeKey: 'action', title: 'Ajouté' })).toMatch(refus);
    expect(await appel(b, 'batch.begin', undefined)).toMatch(refus);
    expect(await appel(b, 'vault.status', undefined)).toMatch(refus);
    expect((await api<{ title: string }>(page, 'items.get', { id: camion.id })).title).toBe('Réserver le camion');
    // Le canal de la fenêtre principale n'est pas à sa portée.
    expect(await b.evaluate(() => Object.keys(globalThis).filter((k) => k.startsWith('projectOs')).sort())).toEqual(['projectOs', 'projectOsBesideView']);
    await lisibleClairEtSombre(b, 'fenêtre à côté');
  });
  await test.step('ce qui change dans la fenêtre principale s’y voit', async () => {
    await api(page, 'items.create', { projectId: autre, typeKey: 'action', title: 'Commander les cartons', fields: {} });
    await expect(b.locator('.view-list')).toContainText('Commander les cartons');
  });
  await test.step('chaque rubrique se lit, sans lecture refusée', async () => {
    refuses.clear();
    // Assez large pour garder le menu à côté de la page.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.getTitle().includes('à côté')).forEach((w) => w.setBounds({ x: 0, y: 0, width: 1100, height: 700 })));
    await expect(b.getByRole('button', { name: 'Menu', exact: true })).toHaveAttribute('aria-expanded', 'true');
    for (const { onglets } of await ongletsProjet(b)) {
      for (const nom of onglets) {
        await ongletProjet(b, nom, { exact: true });
        await expect.soft(b.locator('main .spinner'), nom).toHaveCount(0, { timeout: 5_000 });
      }
    }
    // Le seul appel attendu : le projet quitté ne met pas sa copie à jour d'ici.
    expect([...refuses].filter((m) => m !== 'projectcopy.leave')).toEqual([]);
  });
  await test.step('un autre projet, puis le même dans la fenêtre principale, à la même rubrique', async () => {
    await b.getByLabel('Projet montré à côté').selectOption({ label: 'Chantier' });
    await expect(b.locator('.project-heading h1')).toContainText('Chantier');
    await b.getByLabel('Projet montré à côté').selectOption({ label: 'Déménagement' });
    await ongletProjet(b, 'Kanban', { exact: true });
    await b.getByRole('button', { name: 'Ouvrir dans la fenêtre principale' }).click();
    await expect(page.locator('.project-heading h1')).toContainText('Déménagement');
    await expect(page.getByRole('navigation', { name: 'Menu du projet', includeHidden: true }).locator('[aria-current="page"]')).toHaveAttribute('data-rubrique', 'Kanban');
    // De nouveau « à côté » : la même fenêtre, sur l'autre projet.
    await page.getByRole('button', { name: 'Regarder un autre projet à côté', includeHidden: true }).dispatchEvent('click');
    await expect(b.locator('.project-heading h1')).toContainText('Chantier');
    expect((await fenetres()).length).toBe(2);
  });
  await test.step('fermée, la fenêtre principale reprend sa place', async () => {
    await b.close();
    await expect.poll(async () => (await fenetres())[0]!.width).toBe(avant.width);
  });
  await test.step('elle se ferme avec l’Espace de travail', async () => {
    const [c] = await Promise.all([app.waitForEvent('window'), page.getByRole('button', { name: 'Regarder un autre projet à côté' }).click()]);
    await expect(c.locator('.project-heading h1')).toBeVisible();
    const fermee = c.waitForEvent('close');
    await api(page, 'workspace.close', undefined);
    await fermee;
  });
  await app.close();
});
