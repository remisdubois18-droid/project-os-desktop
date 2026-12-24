/**
 * BAO-2 (D-259, UC-16, UC-18 en lecture) — arbre du découpage sur le produit construit : bascule « Liste | Arbre » (liste
 * par défaut et inchangée), `treegrid` (niveaux, déplié), cumuls affichés, abaisser au clavier (Alt + Maj + →) avec
 * annonce et « Annuler » atteint au clavier, Entrée ouvre la fiche, section « Découpage » qui crée un sous-élément, thème
 * sombre. Dates fixes lointaines (octobre 2031) : aucun essai ne dépend du jour.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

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
type ItemLite = { id: string; ref: string; title: string; parentId?: string };

test('Arbre : bascule, niveaux, cumuls, abaisser au clavier, Annuler, fiche « Découpage », thème sombre, liste inchangée', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Découpage');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Decoupage'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Refonte intranet')!.id;
  const mk = (title: string, fields: Record<string, string>, parentId?: string) =>
    api<ItemLite>(page, 'items.create', { projectId, typeKey: 'carte', title, fields, ...(parentId ? { parentId } : {}) });
  const lot = await mk('Lot conception', {});
  const a = await mk('Cadrer', { debut: '2031-10-13', echeance: '2031-10-17' }, lot.id);
  const b = await mk('Maquetter', { debut: '2031-10-20', echeance: '2031-10-24' }, lot.id);
  const c = await mk('Recetter', { debut: '2031-10-27', echeance: '2031-10-28' });
  const get = async (it: ItemLite) => api<ItemLite>(page, 'items.get', { id: it.id });

  await ongletProjet(page, 'Liste', { exact: true });
  const sw = page.getByRole('radiogroup', { name: 'Affichage de la liste' });
  await expect(sw.getByRole('radio', { name: 'Liste' })).toBeChecked();
  // Liste inchangée : un tableau ordinaire, une ligne par élément, pas d'arbre.
  await expect(page.locator('.view-list table.table tbody tr')).toHaveCount(4);
  await expect(page.getByRole('treegrid')).toHaveCount(0);

  await sw.getByRole('radio', { name: 'Arbre' }).check();
  const tree = page.getByRole('treegrid', { name: 'Découpage du projet' });
  await expect(tree).toBeVisible();
  const row = (it: ItemLite) => tree.locator(`tr[data-item-ref="${it.ref}"]`);
  await expect(row(lot)).toHaveAttribute('aria-level', '1');
  await expect(row(lot)).toHaveAttribute('aria-expanded', 'true');
  await expect(row(a)).toHaveAttribute('aria-level', '2');
  await expect(row(b)).toHaveAttribute('data-wbs-number', '1.2');
  await expect(row(c)).toHaveAttribute('data-wbs-number', '2');
  // Cumuls : dates du lot = début le plus tôt, fin la plus tardive de ses sous-éléments ; la méthode ne suit pas la charge.
  await expect(row(lot)).toContainText('13/10/2031 → 24/10/2031');
  await expect(page.getByTestId('wbs-load-note')).toHaveText('La méthode ne suit pas la charge : pas de cumul de charge.');
  await shot(page, 'bao2-arbre');

  // Clavier : ← replie le lot, → le déplie.
  await row(lot).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(row(lot)).toHaveAttribute('aria-expanded', 'false');
  await expect(row(a)).toHaveCount(0);
  await page.keyboard.press('ArrowRight');
  await expect(row(lot)).toHaveAttribute('aria-expanded', 'true');
  // ↓ jusqu'à « Recetter », puis Alt + Maj + → : il devient sous-élément du lot (la ligne de même niveau au-dessus).
  await page.keyboard.press('End');
  await expect(row(c)).toBeFocused();
  await page.keyboard.press('Alt+Shift+ArrowRight');
  const live = page.getByTestId('wbs-live');
  await expect(live).toContainText(`${c.ref} est maintenant sous ${lot.ref}.`);
  await expect.poll(async () => (await get(c)).parentId).toBe(lot.id);
  await expect(row(c)).toHaveAttribute('aria-level', '2');
  await expect(row(c)).toHaveAttribute('data-wbs-number', '1.3');
  await expect(row(lot)).toContainText('13/10/2031 → 28/10/2031');
  // « Annuler » atteint au clavier.
  await page.getByTestId('wbs-undo').focus();
  await page.keyboard.press('Enter');
  await expect(live).toContainText(`Annulé : ${c.ref} est revenu à sa place.`);
  await expect.poll(async () => (await get(c)).parentId ?? null).toBeNull();
  await expect(row(c)).toHaveAttribute('aria-level', '1');

  // Thème sombre : la surface du tableau suit les jetons du produit.
  const colors = async () =>
    tree.evaluate((el) => {
      const g = globalThis as unknown as { getComputedStyle(e: unknown): { color: string }; document: { body: unknown } };
      return { text: g.getComputedStyle(el).color, body: (g.getComputedStyle(g.document.body) as unknown as { backgroundColor: string }).backgroundColor };
    });
  const light = await colors();
  await page.evaluate(() => (globalThis as unknown as { document: { documentElement: { setAttribute(n: string, v: string): void } } }).document.documentElement.setAttribute('data-theme', 'dark'));
  const dark = await colors();
  expect(dark.text).not.toBe(light.text);
  expect(dark.body).not.toBe(light.body);
  await shot(page, 'bao2-arbre-sombre');
  await page.evaluate(() => (globalThis as unknown as { document: { documentElement: { setAttribute(n: string, v: string): void } } }).document.documentElement.setAttribute('data-theme', 'light'));

  // Entrée ouvre la fiche ; section « Découpage » : parent dit, ajout d'un sous-élément qui rejoint la liste sans quitter la fiche.
  await row(a).focus();
  await page.keyboard.press('Enter');
  const section = page.getByTestId('wbs-section');
  await expect(section).toBeVisible();
  await expect(section.getByTestId('wbs-parent')).toHaveValue(lot.id);
  await section.getByTestId('wbs-add-title').fill('Atelier utilisateurs');
  await section.getByTestId('wbs-add').click();
  await expect.poll(async () => (await api<ItemLite[]>(page, 'items.list', { projectId })).find((i) => i.title === 'Atelier utilisateurs')?.parentId).toBe(a.id);
  await expect(section.locator('.task-line').filter({ hasText: 'Atelier utilisateurs' })).toBeVisible();
  await expect(section.getByTestId('wbs-add-title')).toHaveValue('');
  await shot(page, 'bao2-fiche-decoupage');
  await page.keyboard.press('Escape');

  // Le choix reste pour la session ; retour à la liste : inchangée.
  await ongletProjet(page, 'Historique', { exact: true });
  await ongletProjet(page, 'Liste', { exact: true });
  await expect(page.getByRole('radiogroup', { name: 'Affichage de la liste' }).getByRole('radio', { name: 'Arbre' })).toBeChecked();
  await page.getByRole('radiogroup', { name: 'Affichage de la liste' }).getByRole('radio', { name: 'Liste' }).check();
  await expect(page.locator('.view-list table.table tbody tr')).toHaveCount(5);
  await expect(page.getByRole('treegrid')).toHaveCount(0);
  await app.close();
});
