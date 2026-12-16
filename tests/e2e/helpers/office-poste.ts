/**
 * D-373 (recette Windows du 16/12/2026, poste avec Office 2024) — l'application installée ignore `PROJECT_OS_CONVERTER`
 * (SEC-A-2) : un parcours « sans convertisseur » ne peut pas y imposer l'absence d'outil quand Word, Excel ou PowerPoint
 * sont installés sur le poste (D-341 : ils prennent le relais). Sur les sources, la variable suffit et le parcours est joué.
 */
import { spawnSync } from 'node:child_process';

let cache: boolean | undefined;

/** Word, Excel ou PowerPoint inscrits sur ce poste Windows (même recherche que le produit : ProgID dans HKCR). */
export function officeDuPoste(): boolean {
  if (cache !== undefined) return cache;
  cache = false;
  if (process.platform === 'win32') {
    for (const progId of ['Word.Application', 'Excel.Application', 'PowerPoint.Application']) {
      const r = spawnSync('reg', ['query', `HKCR\\${progId}\\CLSID`], { encoding: 'utf8', windowsHide: true, timeout: 10_000 });
      if (r.status === 0) {
        cache = true;
        break;
      }
    }
  }
  return cache;
}

/** Motif d'un `test.skip` : application installée sur un poste qui a Office (absence de convertisseur impossible à poser). */
export const OFFICE_DU_POSTE =
  'application installée sur un poste qui a Word, Excel ou PowerPoint : PROJECT_OS_CONVERTER y est ignoré (SEC-A-2) et Office prend le relais (D-341) ; parcours joué sur les sources';

/** Vrai quand un parcours qui exige l'absence de tout convertisseur ne peut pas être joué ici. */
export function absenceDeConvertisseurImpossible(): boolean {
  return !!process.env.PROJECT_OS_E2E_EXECUTABLE && officeDuPoste();
}
