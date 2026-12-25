/**
 * Images du guide prises par un parcours écrit pour lui : l'écran tel qu'une personne le voit. Les blocs que le harnais ouvre
 * d'office (`DEPLIER_LES_REPLIABLES`) sont refermés, et les chemins du dossier temporaire remplacés par ceux d'un vrai poste. L'écran
 * reprend ensuite son état : le parcours continue.
 */
import type { Page } from '@playwright/test';
import { shot } from '../app';

/** Scripts en texte : le projet TypeScript des essais n'a pas la bibliothèque DOM. */
const remplacer = (paires: readonly (readonly [string, string])[]): string => `(() => {
  const marche = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (marche.nextNode()) {
    const n = marche.currentNode;
    const neuf = ${JSON.stringify(paires)}.reduce((t, [de, par]) => t.split(de).join(par), n.nodeValue);
    if (neuf !== n.nodeValue) n.nodeValue = neuf;
  }
})()`;
const FERMER = `(() => {
  for (const d of document.querySelectorAll('details[open]')) {
    d.open = false;
    d.dataset.photo = '';
  }
})()`;
const ROUVRIR = `(() => {
  for (const d of document.querySelectorAll('details[data-photo]')) {
    d.open = true;
    delete d.dataset.photo;
  }
})()`;

/** `chemins` : dossier de l'essai, puis dossier montré. `plis` : faux pour laisser ouverts les blocs repliables. */
export async function photoGuide(page: Page, nom: string, { chemins = [], plis = true }: { chemins?: readonly (readonly [string, string])[]; plis?: boolean } = {}): Promise<void> {
  if (plis) await page.evaluate(FERMER);
  await page.evaluate(remplacer(chemins));
  await shot(page, nom);
  await page.evaluate(remplacer(chemins.map(([de, par]) => [par, de] as const)));
  if (plis) await page.evaluate(ROUVRIR);
}
