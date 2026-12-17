/**
 * PERF-N02 (audit du 2026-12-16) : dans une longue colonne du Kanban, les cartes au-delà de la 40e ne sont dessinées
 * qu'à l'approche de l'écran (`content-visibility: auto`, feuille `kanban-volume.css`). Elles restent dans la page :
 * comptées, trouvées par leur nom, ouvertes au clavier. Une carte qui a le focus est toujours dessinée.
 */
import { expect, test } from '@playwright/test';
import { sandbox } from './app';
import { setupBoard } from './helpers/tl2-menus';

type Styled = { ownerDocument: { defaultView: { getComputedStyle(n: unknown): { contentVisibility: string } } } };
const visibility = (el: unknown): string => (el as Styled).ownerDocument.defaultView.getComputedStyle(el).contentVisibility;

test('longue colonne : cartes lointaines dessinées à la demande, toujours atteignables', async () => {
  const s = sandbox();
  const { app, page } = await setupBoard(s, 'Longue colonne', 60);
  const cards = page.locator('.kanban-card');
  await expect(cards).toHaveCount(60);
  expect(await cards.nth(9).evaluate(visibility)).toBe('visible');
  expect(await cards.nth(39).evaluate(visibility)).toBe('visible');
  expect(await cards.nth(40).evaluate(visibility)).toBe('auto');
  expect(await cards.nth(54).evaluate(visibility)).toBe('auto');

  // La carte lointaine se trouve par son nom et s'ouvre au clavier ; avec le focus, elle est dessinée.
  const loin = page.locator('.kanban-card[data-item-ref]').filter({ hasText: 'Carte 55' });
  const ouvrir = loin.locator('.kanban-card-open');
  await ouvrir.focus();
  expect(await loin.evaluate(visibility)).toBe('visible');
  await expect(loin).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('Carte 55');
  await app.close();
});
