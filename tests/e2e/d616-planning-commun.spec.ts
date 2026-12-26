/**
 * D-616 — « Toutes les tâches », affichage Planning : une seule frise pour des projets de méthodes différentes, sur l'application assemblée.
 * Bloqué, en retard, jalon et livrable ; repli d'un projet, échelle, éléments terminés ; ouverture d'une fiche et retour sur la frise.
 */
import { expect, test, type Locator } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { rubrique } from './helpers/espaces';
import { appelPont } from './helpers/pont';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { addDays, formatDateFr, toIsoDate } from '../../src/core/domain/dates';

const CAPTURES = process.env.D616_CAPTURES;
const jour = (delta: number): string => addDays(toIsoDate(new Date()), delta);

/** Application ouverte sur un espace neuf, en 1440 × 900. */
async function ouvrir() {
  const s = sandbox();
  const { app, page } = await launch(s);
  const fenetre = (largeur: number, hauteur: number) => app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0]!.setContentSize(w!, h!), [largeur, hauteur]);
  await fenetre(1440, 900);
  await page.getByLabel('Nom de l’espace').fill('Essai');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Essai'));
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Essai');
  const main = page.locator('main');
  return { app, page, fenetre, main, frise: main.getByRole('region', { name: 'Planning de tous les projets' }) };
}

test('le planning réunit les périodes de tous les projets, projet par projet', async () => {
  test.setTimeout(240_000);
  const { app, page, fenetre, main, frise } = await ouvrir();
  const photo = async (nom: string) => {
    if (!CAPTURES) return;
    for (const [w, h] of [[1280, 800], [1440, 900]] as const) {
      await fenetre(w, h);
      await expect.poll(() => page.evaluate('innerWidth')).toBe(w);
      await page.screenshot({ path: join(CAPTURES, `${nom}-${w}.png`) });
    }
  };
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
  const pages = await element(site, 'action', 'Rédiger les pages', { responsable: 'Camille Martin', debut: jour(-4), echeance: jour(8) }, 'en_cours');
  const maquette = await element(site, 'action', 'Valider la maquette', { responsable: 'Nadia Benali', debut: jour(-15), echeance: jour(-3) }, 'en_cours');
  const terminee = await element(site, 'action', 'Choisir l’hébergeur', { debut: jour(-20), echeance: jour(-12) }, 'en_cours', 'terminee');
  const ouverture = await element(site, 'mise_en_production', 'Ouverture du site', { debut: jour(21) });
  await element(site, 'action', 'Prévoir la suite', {});
  const contrats = await element(paie, 'action', 'Reprendre les contrats', { responsable: 'Nadia Benali', debut: jour(-10), echeance: jour(-2) }, 'en_cours', 'bloquee');
  const livrable = await element(paie, 'livrable', 'Dossier de reprise', { echeance: jour(15) });
  await element(paie, 'action', 'Former les équipes', { debut: jour(16), echeance: jour(40) });
  await element(support, 'carte', 'Remplacer les postes', { debut: jour(3), echeance: jour(12) });
  await element(idees, 'carte', 'Visiter un salon', { echeance: jour(6) });
  await element(idees, 'carte', 'Écrire un guide', {});

  await rubrique(page, 'Toutes les tâches');
  await main.getByRole('radio', { name: 'Planning', exact: true }).check();
  const partieDe = (id: string): Locator => frise.locator(`[data-project-id="${id}"]`);
  const titre = (id: string): Locator => partieDe(id).getByRole('heading', { level: 2 });
  const ligne = (id: string): Locator => frise.locator(`[data-item-id="${id}"]`);
  const barre = (id: string): Locator => ligne(id).locator('.timeline-bar');
  const affichage = main.getByRole('button', { name: 'Affichage', exact: true });
  const defilement = () => frise.evaluate((el) => el.scrollLeft);

  // Quatre méthodes sur une frise ; chaque projet dit son nom, son nombre d'éléments et ceux qui n'ont pas de date.
  await expect(titre(site)).toContainText('Nouveau site');
  await expect(titre(site)).toContainText('4 éléments · 1 sans date');
  await expect(titre(paie)).toContainText('3 éléments');
  await expect(titre(paie)).not.toContainText('sans date');
  await expect(titre(idees)).toContainText('2 éléments · 1 sans date');
  await expect(titre(idees).locator('.project-code')).toHaveCount(0);
  // Rangés par début : la maquette, les pages, puis le jalon.
  expect(await partieDe(site).locator('.timeline-row[data-item-id]').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-item-id')))).toEqual([maquette, pages, ouverture]);

  // Un retard en jaune ; un blocage passe avant : ni pastille ni barre de retard sur l'élément bloqué.
  await expect(barre(maquette)).toHaveClass(/is-overdue/);
  await expect(ligne(maquette).locator('.overdue-tag')).toContainText(/\d+ jours? de travail de retard|En retard/);
  await expect(barre(maquette)).toHaveAccessibleName(`SITE\u00a0·\u00a0A-2 Valider la maquette, du ${formatDateFr(jour(-15))} au ${formatDateFr(jour(-3))}, projet Nouveau site, en retard`);
  await expect(barre(contrats)).toHaveClass(/is-blocked/);
  await expect(barre(contrats)).not.toHaveClass(/is-overdue/);
  await expect(ligne(contrats).locator('.blocked-tag')).toBeVisible();
  await expect(ligne(contrats).locator('.overdue-tag')).toHaveCount(0);
  await expect(barre(contrats)).toHaveAccessibleName(/projet Paie 2027, bloquée?$/);
  // Un jalon est un point, un livrable une barre à son échéance.
  await expect(barre(ouverture)).toHaveClass(/is-milestone/);
  await expect(barre(ouverture)).toHaveAccessibleName(/Ouverture du site, jalon le .*, projet Nouveau site$/);
  await expect(barre(livrable)).not.toHaveClass(/is-milestone/);

  // La frise s'ouvre une semaine avant aujourd'hui (26 px par jour) ; le début est plus tôt.
  const debutFrise = (await frise.locator('.timeline-day').first().getAttribute('data-day'))!;
  const jours = (iso: string) => Math.round((Date.parse(iso) - Date.parse(debutFrise)) / 86_400_000);
  expect(jours(jour(-7))).toBe(11);
  await expect.poll(defilement).toBe(11 * 26);
  // Jours non travaillés de l'équipe grisés à cette échelle, comme dans le Planning d'un projet.
  await expect(frise.locator('.timeline-day.off').first()).toBeAttached();
  await expect(frise.locator('.timeline-off-band').first()).toBeAttached();
  await photo('planning-clair');

  // Terminés cachés au départ, comptés sous la frise ; le réglage les montre.
  await expect(ligne(terminee)).toHaveCount(0);
  await expect(main.getByTestId('all-tasks-done-hidden')).toContainText('1 élément terminé n’est pas montré');
  await expect(affichage).toHaveAttribute('aria-expanded', 'false');
  await affichage.click();
  await expect(affichage).toHaveAttribute('aria-expanded', 'true');
  await photo('affichage-clair');
  await main.getByLabel('Montrer les éléments terminés').check();
  await expect(barre(terminee)).toHaveClass(/cat-done/);
  await expect(main.getByTestId('all-tasks-done-hidden')).toHaveCount(0);
  await expect(titre(site)).toContainText('5 éléments · 1 sans date');

  // Échelle : la date de gauche reste à gauche ; Échap ferme le panneau et rend le focus, un clic ailleurs le ferme aussi.
  const gauche = () => frise.evaluate((el) => {
    const bord = el.getBoundingClientRect().left + 320;
    return [...el.querySelectorAll('.timeline-day')].find((d) => d.getBoundingClientRect().right > bord + 2)?.getAttribute('data-day');
  });
  const avant = await gauche();
  expect(avant).toBe(jour(-7));
  const echelle = main.getByRole('radiogroup', { name: 'Échelle du temps' });
  await echelle.getByRole('radio', { name: 'Par semaine' }).check();
  expect(await barre(pages).evaluate((el) => (el as unknown as { offsetWidth: number }).offsetWidth)).toBe(13 * 10);
  await echelle.getByRole('radio', { name: 'Par mois' }).check();
  expect(await barre(pages).evaluate((el) => (el as unknown as { offsetWidth: number }).offsetWidth)).toBe(13 * 4);
  await expect(frise.locator('.timeline-off-band')).toHaveCount(0);
  await photo('par-mois-clair');
  await echelle.getByRole('radio', { name: 'Par jour' }).check();
  await expect.poll(gauche).toBe(avant);
  await page.keyboard.press('Escape');
  await expect(affichage).toHaveAttribute('aria-expanded', 'false');
  await expect(affichage).toBeFocused();
  await affichage.click();
  await main.getByRole('heading', { level: 1 }).click();
  await expect(affichage).toHaveAttribute('aria-expanded', 'false');

  // Repli au clavier : les lignes partent, une barre fine dit la période.
  const replier = titre(paie).getByRole('button');
  await expect(replier).toHaveAttribute('aria-expanded', 'true');
  await replier.press('Enter');
  await expect(replier).toHaveAttribute('aria-expanded', 'false');
  await expect(ligne(contrats)).toHaveCount(0);
  await expect(partieDe(paie).locator('.all-tasks-period')).toHaveAttribute('title', `Paie 2027, du ${formatDateFr(jour(-10))} au ${formatDateFr(jour(40))}`);
  // Replié, il dit encore ce qui bloque ; ouvert, chaque ligne le dit elle-même.
  await expect(titre(paie).locator('.blocked-tag')).toContainText('1 bloqué');
  await expect(titre(site).locator('.badge-late')).toHaveCount(0);
  await photo('replie-clair');
  await lisibleClairEtSombre(page, 'Planning commun');

  // Filtres communs : une seule ligne reste ; sans rien, une phrase et pas de frise.
  await main.getByLabel('Rechercher', { exact: true }).fill('maquette');
  await expect(frise.locator('.timeline-row[data-item-id]')).toHaveCount(1);
  await main.getByLabel('Rechercher', { exact: true }).fill('introuvable');
  await expect(main.getByText('Aucun élément avec ces filtres')).toBeVisible();
  await expect(frise).toHaveCount(0);
  await main.getByLabel('Rechercher', { exact: true }).fill('guide');
  await expect(main.getByText('Aucun élément daté avec ces filtres')).toBeVisible();
  await main.getByRole('button', { name: 'Tout montrer' }).click();

  // La fiche s'ouvre d'une barre, dans son projet, et se referme ici ; réglages et projet replié sont gardés.
  await frise.evaluate((el) => (el.scrollLeft += 78));
  const place = await defilement();
  await barre(pages).click();
  const fiche = page.getByRole('dialog');
  await expect(fiche.getByRole('heading', { name: /Rédiger les pages/ }).first()).toBeVisible();
  await fiche.getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await expect(main.getByRole('heading', { name: 'Toutes les tâches', level: 1 })).toBeVisible();
  // La frise revient au même endroit, et le focus sur la barre d'où la fiche s'est ouverte.
  await expect(ligne(pages).locator(':focus')).toHaveCount(1);
  expect(await defilement()).toBe(place);
  await expect(ligne(terminee)).toHaveCount(1);
  await expect(titre(paie).getByRole('button')).toHaveAttribute('aria-expanded', 'false');
  // Au clavier, par le nom.
  await titre(paie).getByRole('button').press('Enter');
  await ligne(livrable).locator('.timeline-label-col button').press('Enter');
  await expect(fiche.getByRole('heading', { name: /Dossier de reprise/ }).first()).toBeVisible();
  await fiche.getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await expect(barre(livrable)).toBeVisible();

  if (CAPTURES) {
    await rubrique(page, 'Apparence');
    await page.getByTestId('appearance-page').getByRole('radio', { name: 'Sombre', exact: true }).check();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await rubrique(page, 'Toutes les tâches');
    await expect(barre(livrable)).toBeVisible();
    await photo('planning-sombre');
    await affichage.click();
    await photo('affichage-sombre');
    await page.keyboard.press('Escape');
  }

  // Une date lointaine arrive d'ailleurs : l'échelle trop fine le dit et « Automatique » prend le relais ; à plus de dix ans, l'élément est seulement compté.
  await element(support, 'carte', 'Fin de garantie', { echeance: jour(1500) });
  await element(support, 'carte', 'Année mal tapée', { echeance: jour(5000) });
  await expect(titre(support)).toContainText('3 éléments');
  await expect(main.getByText('1 élément daté à plus de dix ans d’aujourd’hui : il n’est pas dessiné.')).toBeVisible();
  await affichage.click();
  await expect(echelle.getByRole('radio', { name: 'Automatique' })).toBeChecked();
  await expect(echelle.getByRole('radio', { name: 'Par jour' })).toHaveAttribute('aria-disabled', 'true');
  await expect(main.getByText('« Par jour » : trop de détail pour une durée aussi longue.')).toBeVisible();
  await photo('echelle-trop-fine');
  await lisibleClairEtSombre(page, 'Panneau « Affichage »');
  await app.close();
});

test('au-delà de 200 lignes, les projets s’ouvrent repliés et un projet se lit par tranches de 100', async () => {
  test.setTimeout(120_000);
  const { app, page, main, frise } = await ouvrir();
  for (const name of ['Archives', 'Bureaux']) {
    const projectId = (await appelPont<{ id: string }>(page, 'projects.create', { name, methodKey: 'builtin.simple', fields: {} })).id;
    for (let i = 1; i <= 120; i++) await appelPont(page, 'items.create', { projectId, typeKey: 'action', title: `Tâche ${i}`, fields: { debut: jour(i), echeance: jour(i + 3) } });
  }
  await rubrique(page, 'Toutes les tâches');
  await main.getByRole('radio', { name: 'Planning', exact: true }).check();
  const lignes = frise.locator('.timeline-row[data-item-id]');
  const titres = frise.getByRole('heading', { level: 2 }).getByRole('button');
  await expect(titres).toHaveCount(2);
  await expect(titres.first()).toHaveAttribute('aria-expanded', 'false');
  await expect(lignes).toHaveCount(0);
  await titres.first().click();
  await expect(lignes).toHaveCount(100);
  // La suite s'ajoute quand la fin de la tranche approche ; le titre du projet et les dates restent en vue.
  await lignes.last().scrollIntoViewIfNeeded();
  await expect(lignes).toHaveCount(120);
  await expect(titres.first()).toBeInViewport();
  await expect(frise.locator('.timeline-header')).toBeInViewport();
  // Retour d'une fiche ouverte dans la seconde tranche : la ligne est là, avec le focus.
  await lignes.last().locator('.timeline-label-col button').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await expect(lignes).toHaveCount(120);
  await expect(lignes.last().locator('.timeline-label-col button')).toBeFocused();
  // Un projet choisi seul s'ouvre, même après 200 lignes au total.
  await main.getByLabel('Projet', { exact: true }).selectOption({ label: 'Bureaux' });
  await expect(titres).toHaveCount(1);
  await expect(titres.first()).toHaveAttribute('aria-expanded', 'true');
  await expect(lignes).toHaveCount(100);
  await app.close();
});
