/**
 * Audit du 18/12/2026, chantier C8 — mesuré sur l'application assemblée.
 *
 * VIS-08 — RAID : au plus six colonnes visibles, sans défilement horizontal à 1366 px ; « Colonnes… » montre les autres.
 *          Portefeuille : titres des colonnes chiffrées alignés comme leurs chiffres ; nom du projet (et de la personne, dans la
 *          Liste des personnes) à 14 px, couleur du texte.
 * VIS-14 — à 1024×700 (menu du projet ouvert sur « Tâches ») et dans les Paramètres à 1024×700 et 1366×768 : le menu de gauche
 *          n'a pas sa propre barre de défilement et « Modifier mon nom » se voit en entier ; un nom de personne tient sur une ligne.
 * VIS-16 — Studio : une carte de méthode porte un seul bouton, plus son nom (qui ouvre) et « Plus ▾ ».
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, partie, rubrique } from './helpers/espaces';
import { appelPont } from './helpers/pont';

async function fenetre(app: ElectronApplication, largeur: number, hauteur: number): Promise<void> {
  await app.evaluate(
    ({ BrowserWindow }, [l, h]) => {
      const win = BrowserWindow.getAllWindows().find((x) => x.isVisible()) ?? BrowserWindow.getAllWindows()[0];
      if (!win) return;
      win.setMinimumSize(200, 200);
      win.setContentSize(l as number, h as number);
    },
    [largeur, hauteur] as const,
  );
  await expect.poll(() => (page_ ? page_.evaluate('innerWidth') : 0)).toBe(largeur);
}
let page_: Page | null = null;

/** Menu de gauche : sans barre propre, et « Modifier mon nom » entier dans la fenêtre. */
async function menuSansBarre(page: Page, quand: string): Promise<void> {
  const m = (await page.evaluate(`(() => {
    const s = document.querySelector('.sidebar');
    const b = [...document.querySelectorAll('.sidebar .sidebar-link')].find((e) => e.textContent.trim() === 'Modifier mon nom');
    const r = b ? b.getBoundingClientRect() : null;
    return { trop: s.scrollHeight - s.clientHeight, bas: r ? r.bottom : null, haut: innerHeight };
  })()`)) as { trop: number; bas: number | null; haut: number };
  expect(m.trop, `${quand} : le menu de gauche défile seul`).toBeLessThanOrEqual(1);
  expect(m.bas, `${quand} : « Modifier mon nom » coupé`).not.toBeNull();
  expect(m.bas!, `${quand} : « Modifier mon nom » coupé`).toBeLessThanOrEqual(m.haut);
}

const style = (page: Page, selecteur: string, props: string[]): Promise<Record<string, string>> =>
  page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selecteur)}); const s = getComputedStyle(e); return Object.fromEntries(${JSON.stringify(props)}.map((p) => [p, s.getPropertyValue(p)])); })()`);

test('C8 : tableaux lisibles, menu sans barre propre en petite fenêtre, cartes du Studio à un bouton', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  page_ = page;
  await page.getByLabel('Nom de l’espace').fill('Espace C8');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace C8'));
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace C8');
  const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Projet C8', code: 'C8', methodKey: 'builtin.phases', fields: {} });
  for (let i = 1; i <= 4; i += 1) await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: `Action ${i}`, fields: { responsable: 'Camille Martin' } });
  for (const t of ['Les services ne libèrent pas de temps', 'Départ d’un agent']) {
    await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'risque', title: t, fields: { probabilite: 'probable', impact: 'fort', proprietaire: 'Camille Martin', strategie: 'reduire', echeance_traitement: '2027-01-15' } });
  }
  await ouvrirProjet(page, 'Projet C8');

  // ---------- VIS-14 : fenêtre étroite ----------
  await fenetre(app, 1024, 700);
  await ongletProjet(page, 'Actions');
  await menuSansBarre(page, '1024×700, projet, Tâches ouvert');
  const personne = page.locator('.view-list td.cell-person, td.cell-person').first();
  await expect(personne).toHaveText('Camille Martin');
  expect((await style(page, 'td.cell-person', ['white-space']))['white-space']).toBe('nowrap');
  await shot(page, 'c8-etroit-1024-actions');

  // ---------- VIS-08 : RAID ----------
  await ongletProjet(page, 'RAID');
  const risques = page.locator('[data-raid-section="risks"]');
  const titres = risques.locator('.raid-table thead th');
  await expect(risques.locator('.raid-table tbody tr')).toHaveCount(2);
  const visibles = async () => (await titres.evaluateAll((ths) => ths.filter((t) => (t as unknown as { offsetParent: unknown }).offsetParent !== null).map((t) => (t.textContent ?? '').trim())));
  await expect.poll(visibles).toEqual(['Réf.', 'Titre', 'État', 'Personne en charge', 'Niveau', 'Traitement']);
  await fenetre(app, 1366, 768);
  const debord = await risques.locator('.table-wrap:has(.raid-table)').evaluate((w) => (w as unknown as { scrollWidth: number; clientWidth: number }).scrollWidth - (w as unknown as { clientWidth: number }).clientWidth);
  expect(debord, 'le tableau des risques défile en largeur à 1366 px').toBeLessThanOrEqual(1);
  const part = await risques.locator('.raid-table').evaluate((t) => {
    const titre = t.querySelector('thead th.raid-title')!.getBoundingClientRect().width;
    return titre / t.getBoundingClientRect().width;
  });
  expect(part, 'la colonne du titre fait moins de 30 % du tableau').toBeGreaterThanOrEqual(0.29);
  await shot(page, 'c8-raid-1366');
  // « Colonnes… » : la criticité s'affiche quand on la coche, puis le réglage de départ revient.
  await risques.locator('summary', { hasText: /^Colonnes…/ }).click();
  await risques.getByRole('checkbox', { name: 'Criticité' }).check();
  await expect.poll(visibles).toContain('Criticité');
  await risques.getByRole('button', { name: 'Revenir aux colonnes de départ' }).click();
  await expect.poll(visibles).not.toContain('Criticité');

  // ---------- VIS-14 : Paramètres à 1366×768 et 1024×700 ----------
  await partie(page, 'Paramètres');
  await menuSansBarre(page, '1366×768, Paramètres');
  await shot(page, 'c8-parametres-1366');
  await fenetre(app, 1024, 700);
  await menuSansBarre(page, '1024×700, Paramètres');
  await fenetre(app, 1366, 768);

  // ---------- VIS-08 : Portefeuille et Liste des personnes ----------
  await rubrique(page, 'Portefeuille');
  const priorites = page.locator('[data-portfolio="priorites"]');
  await expect(priorites.locator('tbody th[scope="row"]')).toContainText('Projet C8');
  for (const nom of ['En retard', 'Blocages']) {
    const align = await priorites.getByRole('columnheader', { name: nom, exact: true }).evaluate((e) => (globalThis as unknown as { getComputedStyle(x: unknown): { textAlign: string } }).getComputedStyle(e).textAlign);
    expect(align, `titre « ${nom} »`).toBe('right');
  }
  const texte = (await style(page, 'body', ['color'])).color;
  const nomProjet = await style(page, '[data-portfolio="priorites"] tbody th[scope="row"]', ['font-size', 'color']);
  expect(nomProjet['font-size']).toBe('14px');
  expect(nomProjet.color).toBe(texte);
  await shot(page, 'c8-portefeuille-1366');
  await rubrique(page, 'Liste des personnes');
  await expect(page.locator('tr[data-person="Camille Martin"] th[scope="row"]')).toBeVisible();
  const nomPersonne = await style(page, 'tr[data-person="Camille Martin"] th[scope="row"]', ['font-size', 'color']);
  expect(nomPersonne['font-size']).toBe('14px');
  expect(nomPersonne.color).toBe(texte);

  // ---------- VIS-16 : Studio ----------
  await partie(page, 'Studio');
  const carte = page.locator('[data-gallery-card]').filter({ has: page.getByRole('heading', { name: 'Méthode par phases' }) });
  await expect(carte.getByRole('button')).toHaveText(['Méthode par phases', 'Utiliser', 'Plus ▾']);
  await carte.getByRole('button', { name: /^Ouvrir la version .* de « Méthode par phases »$/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Méthode par phases/ })).toBeVisible();
  await shot(page, 'c8-studio-1366');
  await app.close();
});
