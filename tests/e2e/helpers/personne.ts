/**
 * Fiches de personnes uniques (D-319) : un champ « personne » est une liste déroulante (aucune saisie libre). `pickPerson` choisit la
 * personne si elle est dans la liste, sinon l'ajoute par « Ajouter une personne… » (fiche inscrite), comme une personne le ferait.
 * Un champ resté en saisie de texte (hors liste : Studio, champ texte) est simplement rempli. Valeur vide : « — ».
 */
import { expect, type Locator } from '@playwright/test';

export async function pickPerson(field: Locator, name: string): Promise<void> {
  const tag = await field.evaluate((el) => el.tagName.toLowerCase());
  if (tag !== 'select') return field.fill(name);
  const wanted = name.trim();
  if (wanted === '') {
    await field.selectOption('');
    return;
  }
  const listed = await field.evaluate((el, n) => Array.from((el as unknown as { options: ArrayLike<{ value: string; text: string }> }).options).some((o) => o.value === n && !o.text.endsWith('(hors liste)')), wanted);
  if (listed) {
    await field.selectOption(wanted);
    return;
  }
  await field.selectOption({ label: 'Ajouter une personne…' });
  const box = field.locator('xpath=following-sibling::span[@data-person-add][1]');
  await box.getByLabel('Nom de la nouvelle personne').fill(wanted);
  await box.getByRole('button', { name: /^(Ajouter à la liste|Choisir «\s.+\s»)$/ }).click();
  await expect(field).toHaveValue(wanted);
}
