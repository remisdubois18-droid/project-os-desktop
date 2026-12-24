/**
 * D-615 — « Toutes les tâches », affichage Calendrier : les dates de projets de méthodes différentes sur une même grille, sur l'application
 * assemblée. Glisser ou Alt + flèche change la date dans le projet, « Annuler » la remet ; la fiche s'ouvre et ramène au calendrier.
 */
import { expect, test, type Locator } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { rubrique } from './helpers/espaces';
import { appelPont } from './helpers/pont';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { addDays, toIsoDate } from '../../src/core/domain/dates';

const CAPTURES = process.env.D615_CAPTURES;

test('le calendrier réunit les dates de tous les projets et les change dans leur projet', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const fenetre = (largeur: number, hauteur: number) => app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0]!.setContentSize(w!, h!), [largeur, hauteur]);
  await fenetre(1440, 900);
  const photo = async (nom: string) => {
    if (!CAPTURES) return;
    for (const [w, h] of [[1280, 800], [1440, 900]] as const) {
      await fenetre(w, h);
      await expect.poll(() => page.evaluate('innerWidth')).toBe(w);
      await page.screenshot({ path: join(CAPTURES, `${nom}-${w}.png`) });
    }
  };
  await page.getByLabel('Nom de l’espace').fill('Essai');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Essai'));
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Essai');
  await appelPont(page, 'methods.importDefinition', { definition: METHOD_LIBRARY.map((e) => e.definition).filter((d) => d.key === 'pret.flux').at(-1)! });

  const projet = async (name: string, code: string | undefined, methodKey: string) => (await appelPont<{ id: string }>(page, 'projects.create', { name, ...(code ? { code } : {}), methodKey, fields: {} })).id;
  const site = await projet('Nouveau site', 'SITE', 'builtin.simple');
  const paie = await projet('Paie 2027', 'PAIE', 'builtin.phases');
  const support = await projet('Support utilisateurs', 'SUPP', 'pret.flux');
  const idees = await projet('Idées en vrac', undefined, 'builtin.board');
  const element = async (projectId: string, typeKey: string, title: string, fields: Record<string, unknown>, ...passages: string[]) => {
    const { id } = await appelPont<{ id: string }>(page, 'items.create', { projectId, typeKey, title, fields });
    for (const to of passages) await appelPont(page, 'items.transition', { id, rev: (await appelPont<{ rev: number }>(page, 'items.get', { id })).rev, to, comment: 'Essai' });
    return id;
  };
  const champs = async (id: string) => (await appelPont<{ fields: Record<string, unknown> }>(page, 'items.get', { id })).fields;
  // Deuxième semaine entière du mois affiché : toujours visible, quel que soit le jour de l'essai.
  const mois = toIsoDate(new Date()).slice(0, 7);
  const lundi = addDays(`${mois}-01`, ((8 - new Date(`${mois}-01T12:00:00Z`).getUTCDay()) % 7) + 7);
  const j = (n: number): string => addDays(lundi, n);
  await appelPont(page, 'workcal.setTeam', { rhythm: null, rhythms: [], closed: [{ from: j(4), to: j(4), part: 'day' }], worked: [], alsaceMoselle: false, holidaysOff: [] });

  const pages = await element(site, 'action', 'Rédiger les pages', { responsable: 'Camille Martin', debut: j(0), echeance: j(2) });
  const suite = await element(site, 'action', 'Relire les pages', { responsable: 'Nadia Benali', debut: j(3), echeance: j(3) });
  await appelPont(page, 'links.create', { projectId: site, fromId: suite, toId: pages, kind: 'depends_on' });
  await element(site, 'reunion', 'Point du site', { date_reunion: j(1) });
  await element(site, 'action', 'Prévoir la suite', {});
  const contrats = await element(paie, 'action', 'Reprendre les contrats', { responsable: 'Nadia Benali', echeance: j(1) }, 'en_cours', 'bloquee');
  const dossier = await element(paie, 'livrable', 'Dossier de reprise', { echeance: j(8) });
  await element(support, 'carte', 'Remplacer les postes', { debut: j(7), echeance: j(10) });
  const salon = await element(idees, 'carte', 'Visiter un salon', { echeance: j(9) });

  await rubrique(page, 'Toutes les tâches');
  const main = page.locator('main');
  await main.getByRole('radio', { name: 'Calendrier' }).check();
  const jour = (iso: string): Locator => main.locator(`td[data-date="${iso}"]`);
  const pastille = (titre: string): Locator => main.locator('.calendar-chip', { hasText: titre });

  await test.step('quatre projets sur une grille, chacun dit devant ses titres', async () => {
    await expect(jour(j(2)).locator('.calendar-chip')).toContainText('Rédiger les pages');
    await expect(jour(j(0)).locator('.calendar-tail')).toContainText('SITE');
    await expect(pastille('Reprendre les contrats').locator('.project-code')).toHaveText('PAIE');
    await expect(pastille('Reprendre les contrats')).toHaveClass(/is-blocked/);
    await expect(pastille('Visiter un salon').locator('.project-code')).toHaveText('Idées en vrac');
    await expect(pastille('Point du site')).toContainText('Réunion');
    await expect(pastille('Dossier de reprise')).toBeVisible();
    await expect(main.getByText('1 élément sans date non affiché')).toBeVisible();
    await expect(jour(j(4))).toHaveClass(/is-off/);
    await lisibleClairEtSombre(page, 'calendrier de tous les projets');
    await photo('calendrier');
  });

  await test.step('glisser change la date dans le projet, garde la durée et parle des suivantes', async () => {
    await pastille('Rédiger les pages').dragTo(jour(j(3)));
    const gestes = main.getByTestId('calendar-move');
    await expect(gestes.getByRole('status')).toContainText('SITE · A-1 déplacé au'.replace(/ · /, '\u00a0·\u00a0'));
    expect(await champs(pages)).toMatchObject({ debut: j(1), echeance: j(3) });
    await expect(jour(j(3)).locator('.calendar-chip', { hasText: 'Rédiger les pages' })).toBeVisible();
    await gestes.getByRole('button', { name: 'Repousser les suivantes' }).click();
    // Le lendemain est fermé, puis le week-end : la suivante passe au lundi.
    await expect.poll(async () => (await champs(suite)).echeance).toBe(j(7));
    await gestes.getByRole('button', { name: 'Annuler' }).click();
    await expect.poll(async () => (await champs(pages)).echeance).toBe(j(2));
    expect((await champs(suite)).echeance).toBe(j(3));
  });

  await test.step('au clavier, dans un autre projet ; le focus suit la pastille', async () => {
    await pastille('Visiter un salon').focus();
    await page.keyboard.press('Alt+ArrowRight');
    await expect.poll(async () => (await champs(salon)).echeance).toBe(j(10));
    await expect(jour(j(10)).locator('.calendar-chip', { hasText: 'Visiter un salon' })).toBeFocused();
    // Deux gestes de suite dans deux projets : aucun ne se perd, et le focus reste sur le dernier élément.
    await page.keyboard.press('Alt+ArrowLeft');
    await pastille('Dossier de reprise').focus();
    await page.keyboard.press('Alt+ArrowRight');
    await page.keyboard.press('Alt+ArrowRight');
    await expect.poll(async () => (await champs(salon)).echeance).toBe(j(9));
    await expect.poll(async () => (await champs(dossier)).echeance).toBe(j(10));
    await expect(jour(j(10)).locator('.calendar-chip', { hasText: 'Dossier de reprise' })).toBeFocused();
    await page.keyboard.press('Alt+ArrowLeft');
    await page.keyboard.press('Alt+ArrowLeft');
    await expect.poll(async () => (await champs(dossier)).echeance).toBe(j(8));
  });

  await test.step('semaine, liste, filtres', async () => {
    await main.getByRole('button', { name: 'Liste', exact: true }).click();
    await expect(main.getByTestId('calendar-list').locator('[data-item-ref]')).toHaveCount(7);
    await photo('liste');
    // La fiche ouverte d'une ligne y ramène.
    const ligne = main.getByTestId('calendar-list').locator('[data-item-ref]', { hasText: 'Dossier de reprise' }).getByRole('button');
    await ligne.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Fermer', exact: true }).last().click();
    await expect(ligne).toBeFocused();
    await main.getByRole('button', { name: 'Semaine', exact: true }).click();
    await expect(main.locator('.calendar-week-grid')).toBeVisible();
    await main.getByRole('button', { name: 'Mois', exact: true }).click();
    await main.getByLabel('Projet', { exact: true }).selectOption({ label: 'Paie 2027' });
    await expect(main.locator('.calendar-chip')).toHaveCount(2);
    await main.getByRole('button', { name: 'Tout montrer' }).click();
  });

  await test.step('la fiche s’ouvre dans son projet et ramène au calendrier', async () => {
    await pastille('Reprendre les contrats').click();
    const fiche = page.getByRole('dialog');
    await expect(fiche.getByRole('heading', { name: /Reprendre les contrats/ }).first()).toBeVisible();
    await fiche.getByRole('button', { name: 'Fermer', exact: true }).last().click();
    await expect(main.getByRole('radio', { name: 'Calendrier' })).toBeChecked();
    await expect(pastille('Reprendre les contrats')).toBeFocused();
  });

  await test.step('« +N autres » : la fiche ouverte de là y ramène ; revenir par le menu ne prend pas le focus', async () => {
    for (let n = 1; n <= 5; n++) await element(support, 'carte', `Changer l’écran ${n}`, { echeance: j(8) });
    const autres = jour(j(8)).locator('.calendar-more');
    await autres.click();
    await page.getByTestId('calendar-day-list').getByRole('button', { name: /Changer l’écran 5/ }).click();
    const fiche = page.getByRole('dialog');
    await expect(fiche.getByRole('heading', { name: /Changer l’écran 5/ }).first()).toBeVisible();
    await fiche.getByRole('button', { name: 'Fermer', exact: true }).last().click();
    await expect(autres).toBeFocused();
    await pastille('Point du site').click();
    await expect(fiche.getByRole('heading', { name: /Point du site/ }).first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(pastille('Point du site')).toBeFocused();
    await rubrique(page, 'Rapports');
    await rubrique(page, 'Toutes les tâches');
    await expect(pastille('Point du site')).toBeVisible();
    await expect(pastille('Point du site')).not.toBeFocused();
  });

  await test.step('une tâche débloquée ailleurs se voit sans rien relancer', async () => {
    await appelPont(page, 'items.transition', { id: contrats, rev: (await appelPont<{ rev: number }>(page, 'items.get', { id: contrats })).rev, to: 'en_cours', comment: 'Essai' });
    await expect(pastille('Reprendre les contrats')).not.toHaveClass(/is-blocked/);
  });
  await app.close();
});
