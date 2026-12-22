/** Parcours au clavier seul : prouve qu'un contrôle est atteignable par Tab, sans lui donner le focus d'autorité. */
import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Appuie sur Tab jusqu'à ce que `target` ait le focus (au plus `max` appuis, chacun suivi d'un contrôle) et rend le
 * nombre d'appuis. Contrairement à `locator.focus()`, échoue si le contrôle est hors de l'ordre de tabulation
 * (désactivé, `tabindex="-1"`, masqué, piégé). Une cible absente (sélecteur cassé, fiche non ouverte) échoue d'abord, au
 * délai des attentes, au lieu de bloquer l'essai jusqu'à son délai global.
 *
 * DSA-17 (audit du 21/12/2026) : une carte du Kanban ou de la galerie des méthodes s'atteint par Tab (un arrêt par colonne ou par
 * section), puis par les flèches, puis par Tab jusqu'à sa commande : l'aide fait ces mêmes gestes, jamais un focus d'autorité.
 */
export async function tabUntilFocused(page: Page, target: Locator, max = 80): Promise<number> {
  await expect(target, 'contrôle visé par le parcours au clavier : absent de la page').toBeAttached();
  // Types du navigateur décrits ici : les tests sont compilés sans la bibliothèque DOM. Délai propre : une cible
  // détachée entre deux appuis (nouveau rendu) échoue ici au lieu d'attendre le délai global de l'essai.
  const focused = () =>
    target.evaluate((el) => (globalThis as unknown as { document: { activeElement: unknown } }).document.activeElement === el, undefined, { timeout: 5_000 });
  let arrows = 0;
  for (let presses = 0; ; presses++) {
    if (await focused()) return presses + arrows;
    if (presses === max) break;
    arrows += await arrowsToCard(page, target);
    if (await focused()) return presses + arrows;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Le contrôle visé n'a pas reçu le focus après ${max} appuis sur Tab : il n'est pas atteignable au clavier.`);
}

/**
 * Si le focus est sur une carte du même groupe que celle de `target`, y va avec les flèches ; rend le nombre d'appuis (0 : la cible
 * n'est pas dans une carte, ou le focus n'est pas encore dans son groupe).
 */
async function arrowsToCard(page: Page, target: Locator): Promise<number> {
  // Écart de rang entre la carte qui a le focus et celle de la cible ; `null` hors de ce cas.
  const gap = () =>
    target.evaluate((el) => {
      type Noeud = { closest(s: string): Noeud | null; querySelectorAll(s: string): Iterable<Noeud> };
      const actif = (globalThis as unknown as { document: { activeElement: Noeud | null } }).document.activeElement;
      const carte = '.kanban-card, .studio-gallery-card';
      const groupe = '.kanban-cards, .studio-gallery-cards';
      const cible = (el as unknown as Noeud).closest(carte);
      const ici = actif?.closest(carte);
      const liste = cible?.closest(groupe);
      if (!cible || !ici || !liste || ici.closest(groupe) !== liste) return null;
      const cartes = [...liste.querySelectorAll(carte)];
      return { ecart: cartes.indexOf(cible) - cartes.indexOf(ici), colonne: cible.closest('.kanban-cards') !== null };
    }, undefined, { timeout: 5_000 });
  let presses = 0;
  for (let g = await gap(); g !== null && g.ecart !== 0; g = await gap()) {
    const before = g.ecart;
    await page.keyboard.press(g.colonne ? (before > 0 ? 'ArrowDown' : 'ArrowUp') : before > 0 ? 'ArrowRight' : 'ArrowLeft');
    presses++;
    const after = await gap();
    if (after === null || Math.abs(after.ecart) >= Math.abs(before)) throw new Error('Les flèches ne mènent pas à la carte visée.');
  }
  return presses;
}
