/**
 * ONGLETS-PLUS, étape 1 (D-260) — aide commune d'essai pour la barre d'onglets de l'écran du projet
 * (liste « Rubriques du projet », `TabGroups` dans `src/renderer/features/projects/ProjectPage.tsx`).
 *
 * Règle : un e2e n'ouvre ni ne liste un onglet du projet que par `ongletProjet` / `ongletsProjet`. La garde statique
 * `tests/unit/onglets-projet-garde.test.ts` refuse ailleurs dans `tests/e2e/**` les accès directs à cette barre.
 *
 * Pourquoi : à l'étape 2 (`docs/chantiers/ONGLETS-PLUS.md`), les onglets qui ne tiennent pas sur la ligne passent dans
 * un menu « Plus » au bout de la barre. Un onglet rangé n'est plus trouvé par `getByRole('tab')` : un clic direct
 * échouerait, et une assertion d'absence deviendrait vraie sans rien prouver. L'aide cherche l'onglet dans la barre,
 * puis dans le menu.
 *
 * Étape 1 : la barre n'a pas encore de menu « Plus ». L'aide marche sur la barre seule ; la branche du menu suit le
 * nom prévu par la fiche (bouton « Plus (N) : onglets rangés », entrées au libellé exact de l'onglet) et sera éprouvée
 * à l'étape 2, qui seule peut lire le menu et le trait (forme des deux fonctions inchangée).
 */
import { expect, type Locator, type Page } from '@playwright/test';

/** Libellé de la liste d'onglets de l'écran du projet (`ProjectPage.tsx`, propriété `label` de la barre). */
const LIBELLE_BARRE = 'Rubriques du projet';

/** Un groupe d'onglets tel que l'écran le montre : intitulé de famille (Synthèse, Travail…) et libellés des onglets. */
export interface FamilleOnglets {
  famille: string;
  onglets: string[];
}

const barre = (page: Page): Locator => page.getByRole('tablist', { name: LIBELLE_BARRE });

/**
 * Conteneur immédiat de la liste « Rubriques du projet » : le bouton « Plus » de l'étape 2 est **voisin** de la liste
 * (hors du `tablist`, fiche ONGLETS-PLUS, « Composant »). Le chercher là, et non dans toute la page, évite de prendre le
 * bouton d'un autre écran ou d'une autre barre.
 */
const conteneurBarre = (page: Page): Locator => barre(page).locator('xpath=..');

/** Bouton « Plus » de la barre (étape 2) : texte visible « Plus (N) ▾ », nom lu « Plus (N) : onglets rangés ». */
const boutonPlus = (page: Page): Locator => conteneurBarre(page).getByRole('button', { name: /^Plus \(\d+\)/ });

/** Menu ouvert par le bouton « Plus » : la liste que nomme son `aria-controls` (`MenuButton`, `Menu.tsx`). */
async function menuPlus(page: Page, plus: Locator): Promise<Locator> {
  const id = await plus.getAttribute('aria-controls');
  if (!id) throw new Error('ongletProjet : le bouton « Plus » ouvert ne nomme pas son menu (aria-controls absent).');
  return page.locator(`[id="${id}"][role="menu"]`);
}

/**
 * Ouvre l'onglet `nom` de la barre du projet : clic sur l'onglet s'il est dans la barre, sinon choix de l'entrée du
 * menu « Plus » ; attend ensuite que l'onglet ouvert porte `aria-selected="true"`.
 * `exact` a le sens de Playwright (`getByRole`) : par défaut, le nom est cherché sans tenir compte de la casse, en partie.
 *
 * Attente : sans délai fixe ni choix prématuré. Chaque essai relit la barre ; tant que l'onglet n'y est pas, il regarde
 * le menu « Plus » s'il existe (refermé si l'entrée n'y est pas encore), puis recommence (`toPass`, sans limite propre :
 * comme le clic direct qu'elle remplace, l'aide attend jusqu'au délai de l'essai). Un onglet qui arrive après le premier
 * rendu (ex. « Propositions », lu à part) est donc pris dans la barre dès qu'il y paraît, au lieu d'être cherché trop
 * tôt dans le menu.
 */
export async function ongletProjet(page: Page, nom: string, options: { exact?: boolean } = {}): Promise<void> {
  const exact = options.exact ?? false;
  const liste = barre(page);
  const onglet = liste.getByRole('tab', { name: nom, exact });
  await expect(async () => {
    if ((await onglet.count()) > 0) {
      await onglet.click();
      return;
    }
    const plus = boutonPlus(page);
    if ((await plus.count()) === 0) throw new Error(`ongletProjet : « ${nom} » n’est pas (encore) dans la barre du projet.`);
    await plus.click();
    const entree = (await menuPlus(page, plus)).getByRole('menuitem', { name: nom, exact });
    if ((await entree.count()) === 0) {
      await page.keyboard.press('Escape');
      throw new Error(`ongletProjet : « ${nom} » n’est ni dans la barre ni (encore) dans le menu « Plus ».`);
    }
    await entree.click();
  }).toPass();
  await expect(liste.getByRole('tab', { name: nom, exact })).toHaveAttribute('aria-selected', 'true');
}

/**
 * Liste complète des onglets de la barre du projet, dans l'ordre des familles : `{ famille, onglets }[]`.
 * Rien n'est activé, rien n'est attendu : sans barre affichée, la liste est vide (comme un `count()` direct). Pour
 * attendre, l'essai enveloppe l'appel dans `expect.poll(…)`. Étape 1 : barre seule (aucun menu « Plus » n'existe
 * encore) ; si un bouton « Plus » est présent, l'aide le dit au lieu de rendre une liste incomplète.
 */
export async function ongletsProjet(page: Page): Promise<FamilleOnglets[]> {
  const liste = barre(page);
  if ((await liste.count()) === 0) return [];
  if ((await boutonPlus(page).count()) > 0) {
    throw new Error('ongletsProjet : un menu « Plus » est présent ; sa lecture appartient à l’étape 2 d’ONGLETS-PLUS (aide à compléter).');
  }
  // Enfants directs de la liste, dans l'ordre : intitulés de famille (`aria-hidden`) et onglets.
  const enfants = await liste.locator(':scope > .tab-group-label, :scope > [role="tab"]').evaluateAll((els) =>
    els.map((e) => {
      const n = e as unknown as { className: string; textContent: string | null };
      return { intitule: n.className.split(' ').includes('tab-group-label'), texte: (n.textContent ?? '').trim() };
    }),
  );
  const familles: FamilleOnglets[] = [];
  for (const e of enfants) {
    if (e.intitule) familles.push({ famille: e.texte, onglets: [] });
    else {
      if (familles.length === 0) familles.push({ famille: '', onglets: [] });
      familles[familles.length - 1]!.onglets.push(e.texte);
    }
  }
  return familles;
}
