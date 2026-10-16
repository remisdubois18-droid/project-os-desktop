/** Parcours au clavier seul : prouve qu'un contrôle est atteignable par Tab, sans lui donner le focus d'autorité. */
import type { Locator, Page } from '@playwright/test';

/**
 * Appuie sur Tab jusqu'à ce que `target` ait le focus (au plus `max` appuis) et rend le nombre d'appuis. Contrairement à
 * `locator.focus()`, échoue si le contrôle est hors de l'ordre de tabulation (désactivé, `tabindex="-1"`, masqué, piégé).
 */
export async function tabUntilFocused(page: Page, target: Locator, max = 80): Promise<number> {
  for (let presses = 0; presses <= max; presses++) {
    // Types du navigateur décrits ici : les tests sont compilés sans la bibliothèque DOM.
    const focused = await target.evaluate((el) => (globalThis as unknown as { document: { activeElement: unknown } }).document.activeElement === el);
    if (focused) return presses;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Le contrôle visé n'a pas reçu le focus après ${max} appuis sur Tab : il n'est pas atteignable au clavier.`);
}
