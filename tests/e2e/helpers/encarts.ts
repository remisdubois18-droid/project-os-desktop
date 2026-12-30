/** Gestes sur les encarts d'une page composée à la souris (D-698) : tableau de bord d'un projet, Rapports, Studio. */
import { expect, type Locator, type Page } from '@playwright/test';

/** L'encart qui porte ce nom, pendant la composition. */
export const encart = (page: Page, nom: string): Locator => page.locator('.block', { has: page.getByRole('button', { name: `Déplacer « ${nom} »`, exact: true }) });

/** Choisit un geste dans le menu d'un encart (« Retirer », « Régler… », « Largeur : la moitié »). */
export async function gesteEncart(page: Page, nom: string, geste: string): Promise<void> {
  await page.getByRole('button', { name: `Gestes pour « ${nom} »`, exact: true }).click();
  await page.getByRole('menuitem', { name: geste, exact: true }).click();
}

export async function ajouterEncart(page: Page, nom: string): Promise<void> {
  await page.getByRole('button', { name: 'Ajouter un encart' }).click();
  await page.getByRole('menuitem', { name: nom, exact: true }).click();
}

/** Les encarts ont fini de rejoindre leur place. */
const poses = (page: Page) => expect.poll(() => page.evaluate(`document.querySelector('.blocks').getAnimations({ subtree: true }).every((a) => a.timeline !== document.timeline || a.playState !== 'running')`)).toBe(true);

/** Prend l'encart par sa poignée et le lâche sur un autre : à sa gauche ou à sa droite. */
export async function glisserEncart(page: Page, nom: string, vers: string, cote: 'avant' | 'apres'): Promise<void> {
  const poignee = page.getByRole('button', { name: `Déplacer « ${nom} »`, exact: true });
  await poses(page);
  await poignee.hover();
  const de = (await poignee.boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(de.x + de.width / 2 + 20, de.y + de.height / 2 + 10);
  const a = (await encart(page, vers).boundingBox())!;
  // Assez loin des bords de la fenêtre pour que la page ne défile pas pendant le geste.
  await page.mouse.move(a.x + a.width * (cote === 'avant' ? 0.1 : 0.9), a.y + (cote === 'avant' ? 20 : a.height - 12), { steps: 5 });
  await page.mouse.up();
}

/** Tire le coin d'un encart de (dx, dy) points. */
export async function etirerEncart(page: Page, nom: string, dx: number, dy: number): Promise<void> {
  const coin = page.getByRole('button', { name: `Étirer « ${nom} »`, exact: true });
  await poses(page);
  await coin.hover();
  const b = (await coin.boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy, { steps: 5 });
  await page.mouse.up();
}
