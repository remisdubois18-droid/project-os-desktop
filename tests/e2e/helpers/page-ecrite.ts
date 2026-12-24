/** Éditeur de page (D-590) : remplacer le texte d'un bloc, comme une personne le fait (clic, sélection de la ligne, frappe). */
import { expect, type Locator, type Page } from '@playwright/test';

/** Bloc numéroté à partir de 1, comme dans « Tableau du document, bloc 7 ». */
export const blocDePage = (editor: Locator, numero: number): Locator => editor.locator(`[data-page-block="${numero}"]`);

export async function ecrireBloc(page: Page, editor: Locator, numero: number, texte: string): Promise<void> {
  const bloc = blocDePage(editor, numero);
  await bloc.click();
  await page.keyboard.press('Home');
  await page.keyboard.press('Shift+End');
  await page.keyboard.type(texte);
  await expect(bloc).toHaveText(texte);
}
