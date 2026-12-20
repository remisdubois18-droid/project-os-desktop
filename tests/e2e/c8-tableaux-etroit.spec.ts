/**
 * Audit du 18/12/2026, chantier C8 — mesuré sur l'application assemblée.
 *
 * VIS-08 — Risques et points ouverts : liste des risques sans défilement horizontal à 1366 px ; autres sections à six colonnes
 *          visibles au plus, « Colonnes… » montre les autres.
 *          Portefeuille : « En retard » aligné comme ses chiffres (« Blocages », en toutes lettres, suit C9) ; nom du projet (et de la personne, dans la
 *          Liste des personnes) à 14 px, couleur du texte.
 * VIS-14 — à 1024×700 (menu du projet ouvert sur « Tâches ») et dans les Paramètres à 1024×700 et 1366×768 : le menu de gauche
 *          n'a pas sa propre barre de défilement et « Modifier mon nom » se voit en entier ; un nom de personne tient sur une ligne.
 * VIS-16 — Studio : une carte de méthode porte un seul bouton, plus son nom (qui ouvre) et « Autres choix ▾ ».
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
  await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'probleme', title: 'Matériau livré non conforme', fields: { pilote: 'Camille Martin' } });
  await ouvrirProjet(page, 'Projet C8');

  // ---------- VIS-14 : fenêtre étroite ----------
  await fenetre(app, 1024, 700);
  await ongletProjet(page, 'Liste des tâches');
  await menuSansBarre(page, '1024×700, projet, Tâches ouvert');
  const personne = page.locator('.view-list td.cell-person, td.cell-person').first();
  await expect(personne).toHaveText('Camille Martin');
  expect((await style(page, 'td.cell-person', ['white-space']))['white-space']).toBe('nowrap');
  await shot(page, 'c8-etroit-1024-actions');

  // ---------- VIS-08 : Risques et points ouverts ----------
  // La liste des risques est celle du chantier D3 (cinq colonnes) : elle ne déborde pas à 1366 px. Les autres sections gardent
  // six colonnes visibles d'office, les autres derrière « Colonnes… ».
  await ongletProjet(page, 'Risques et points ouverts', { exact: true });
  const liste = page.locator('[data-raid="liste-risques"]');
  await expect(liste.locator('tbody tr')).toHaveCount(2);
  await fenetre(app, 1366, 768);
  const debord = await page.locator('.table-wrap:has([data-raid="liste-risques"])').evaluate((w) => (w as unknown as { scrollWidth: number; clientWidth: number }).scrollWidth - (w as unknown as { clientWidth: number }).clientWidth);
  expect(debord, 'la liste des risques défile en largeur à 1366 px').toBeLessThanOrEqual(1);
  const problemes = page.locator('[data-raid-section="problems"]');
  const titres = problemes.locator('.raid-table thead th');
  await expect(problemes.locator('.raid-table tbody tr')).toHaveCount(1);
  const visibles = async () => (await titres.evaluateAll((ths) => ths.filter((t) => (t as unknown as { offsetParent: unknown }).offsetParent !== null).map((t) => (t.textContent ?? '').trim())));
  await expect.poll(async () => (await visibles()).length).toBeLessThanOrEqual(6);
  expect(await visibles()).not.toContain('Type');
  const part = await problemes.locator('.raid-table').evaluate((t) => t.querySelector('thead th.raid-title')!.getBoundingClientRect().width / t.getBoundingClientRect().width);
  expect(part, 'la colonne du titre fait moins de 30 % du tableau').toBeGreaterThanOrEqual(0.29);
  await shot(page, 'c8-raid-1366');
  await problemes.locator('summary', { hasText: /^Colonnes…/ }).click();
  await problemes.getByRole('checkbox', { name: 'Type' }).check();
  await expect.poll(visibles).toContain('Type');
  await problemes.getByRole('button', { name: 'Revenir aux colonnes de départ' }).click();
  await expect.poll(visibles).not.toContain('Type');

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
  for (const nom of ['En retard']) {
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
  await expect(carte.getByRole('button')).toHaveText(['Méthode par phases', 'Utiliser', 'Autres choix ▾']);
  await carte.getByRole('button', { name: /^Ouvrir la version .* de « Méthode par phases »$/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Méthode par phases/ })).toBeVisible();
  await shot(page, 'c8-studio-1366');
  await app.close();
});
