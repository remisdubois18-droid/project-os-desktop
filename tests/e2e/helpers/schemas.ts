/** Barre d'un schéma ou d'un tableau blanc : ses exports sont réunis dans le menu « Exporter ». */
import { expect, type Locator, type Page } from '@playwright/test';

/** Ouvre le menu « Exporter » et le rend. */
export async function menuExporter(portee: Page | Locator): Promise<Locator> {
  const bouton = portee.getByTestId('diagram-export');
  if ((await bouton.getAttribute('aria-expanded')) !== 'true') await bouton.click();
  await expect(bouton).toHaveAttribute('aria-expanded', 'true');
  return bouton.locator('xpath=..').getByRole('menu');
}

export async function exporterSchema(portee: Page | Locator, format: 'svg' | 'pdf' | 'png' | 'vsdx'): Promise<void> {
  await (await menuExporter(portee)).getByTestId(`diagram-export-${format}`).click();
}
