/**
 * ONGLETS-PLUS, relance D-267 — essai de l'aide `ongletProjet` (`tests/e2e/helpers/onglets-projet.ts`) sur une page
 * minimale (navigateur seul, pas l'application) : barre « Rubriques du projet », bouton « Plus », menu.
 *
 * 1. Clic bloqué : un calque recouvre l'onglet ; il n'est retiré que quand l'aide relit la barre au tour suivant (le
 *    deuxième `count()` de la liste, par un `page` enveloppé). Avec le délai propre de 2 s par clic, le premier clic échoue
 *    vite, le tour suivant réussit. Sans lui, le premier clic reste bloqué au-delà des 15 s de `toPass` et l'essai
 *    rougit, sans attente minutée de la page.
 * 2. Message d'erreur : onglet absent → il liste les onglets de la barre et les entrées du menu « Plus ».
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { ongletProjet } from './helpers/onglets-projet';

/** Calque posé sur toute la page (le premier clic de l'aide est bloqué) ; la page de l'essai « message » n'en a pas. */
const CALQUE = '<div id="calque" style="position:fixed;inset:0;z-index:10"></div>';

const pageHtml = (avecCalque: boolean) => `<!doctype html><meta charset="utf-8"><title>aide</title>
${avecCalque ? CALQUE : ''}<div class="tab-bar">
  <div role="tablist" aria-label="Rubriques du projet">
    <button class="onglet" role="tab" aria-selected="true" data-tab="a">Tableau de bord</button>
    <button class="onglet" role="tab" aria-selected="false" data-tab="b">Liste</button>
  </div>
  <button type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="menu-plus" aria-label="Plus (2) : onglets rangés" id="plus">Plus (2) ▾</button>
  <div role="menu" id="menu-plus" hidden>
    <button role="menuitem">Réunions</button>
    <button role="menuitem">Historique</button>
  </div>
</div>
<script>
  for (const t of document.querySelectorAll('.onglet')) t.addEventListener('click', () => {
    for (const o of document.querySelectorAll('.onglet')) o.setAttribute('aria-selected', String(o === t));
  });
  const plus = document.getElementById('plus'), menu = document.getElementById('menu-plus');
  plus.addEventListener('click', () => { const ouvert = menu.hidden; menu.hidden = !ouvert; plus.setAttribute('aria-expanded', String(ouvert)); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { menu.hidden = true; plus.setAttribute('aria-expanded', 'false'); } });
</script>`;

/** Page dont la lecture de la liste d'onglets (`count()`) appelle `auDeuxiemeTour` la deuxième fois : le tour suivant. */
function pageObservee(page: Page, auDeuxiemeTour: () => Promise<void>): Page {
  let lectures = 0;
  const surveille = (loc: Locator): Locator =>
    new Proxy(loc, {
      get(cible, prop) {
        if (prop === 'count') {
          return async () => {
            lectures += 1;
            if (lectures === 2) await auDeuxiemeTour();
            return cible.count();
          };
        }
        const v = Reflect.get(cible, prop, cible);
        return typeof v === 'function' ? v.bind(cible) : v;
      },
    });
  return new Proxy(page, {
    get(cible, prop) {
      if (prop === 'getByRole') return (role: Parameters<Page['getByRole']>[0], options?: Parameters<Page['getByRole']>[1]) => (role === 'tablist' ? surveille(cible.getByRole(role, options)) : cible.getByRole(role, options));
      const v = Reflect.get(cible, prop, cible);
      return typeof v === 'function' ? v.bind(cible) : v;
    },
  });
}

test('clic bloqué : le premier clic échoue vite (2 s), le tour suivant relit la barre et réussit', async ({ page }) => {
  test.setTimeout(60_000);
  await page.setContent(pageHtml(true));
  const retirer = () => page.locator('#calque').evaluate((n) => (n as unknown as { remove(): void }).remove());
  const debut = Date.now();
  await ongletProjet(pageObservee(page, retirer), 'Liste', { exact: true });
  const duree = Date.now() - debut;
  await expect(page.getByRole('tab', { name: 'Liste', exact: true })).toHaveAttribute('aria-selected', 'true');
  expect(await page.locator('#calque').count(), 'le calque est retiré au tour suivant').toBe(0);
  expect(duree, 'un seul tour bloqué (2 s), pas les 15 s de toPass').toBeLessThan(10_000);
});

test('onglet absent : le message nomme les onglets de la barre et les entrées du menu « Plus »', async ({ page }) => {
  test.setTimeout(60_000);
  await page.setContent(pageHtml(false));
  const erreur = await ongletProjet(page, 'Inconnu', { exact: true }).then(
    () => null,
    (e: unknown) => (e instanceof Error ? e.message : String(e)),
  );
  expect(erreur, 'l’aide doit échouer').not.toBeNull();
  expect(erreur).toContain('« Tableau de bord »');
  expect(erreur).toContain('« Liste »');
  expect(erreur).toContain('entrées du menu « Plus » : « Réunions », « Historique »');
  await expect(page.locator('#menu-plus'), 'menu refermé').toBeHidden();
  await expect(page.locator('#plus')).toHaveAttribute('aria-expanded', 'false');
});
