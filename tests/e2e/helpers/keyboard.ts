/** Parcours au clavier seul : prouve qu'un contrôle est atteignable par Tab, sans lui donner le focus d'autorité. */
import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Appuie sur Tab jusqu'à ce que `target` ait le focus (au plus `max` appuis, chacun suivi d'un contrôle) et rend le
 * nombre d'appuis. Contrairement à `locator.focus()`, échoue si le contrôle est hors de l'ordre de tabulation
 * (désactivé, `tabindex="-1"`, masqué, piégé). Une cible absente (sélecteur cassé, fiche non ouverte) échoue d'abord, au
 * délai des attentes, au lieu de bloquer l'essai jusqu'à son délai global.
 */
export async function tabUntilFocused(page: Page, target: Locator, max = 80): Promise<number> {
  await expect(target, 'contrôle visé par le parcours au clavier : absent de la page').toBeAttached();
  // Types du navigateur décrits ici : les tests sont compilés sans la bibliothèque DOM. Délai propre : une cible
  // détachée entre deux appuis (nouveau rendu) échoue ici au lieu d'attendre le délai global de l'essai.
  const focused = () =>
    target.evaluate((el) => (globalThis as unknown as { document: { activeElement: unknown } }).document.activeElement === el, undefined, { timeout: 5_000 });
  for (let presses = 0; ; presses++) {
    if (await focused()) return presses;
    if (presses === max) break;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Le contrôle visé n'a pas reçu le focus après ${max} appuis sur Tab : il n'est pas atteignable au clavier.`);
}
