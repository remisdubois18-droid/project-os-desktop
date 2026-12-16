/**
 * D-348 — aide commune d'essai pour le menu du projet ouvert (`ProjectMenu`, posé dans la barre de gauche ; nom lu
 * « Menu du projet »). Remplace l'aide de la barre d'onglets et de son menu « Plus » (D-260) : les rubriques du projet sont
 * des boutons, toujours visibles ; celle qui est affichée porte `aria-current="page"`. Les noms des fonctions ne changent
 * pas (« onglet » désigne une rubrique du projet).
 *
 * - `ongletProjet(page, nom)` : ouvre la rubrique et attend qu'elle soit la rubrique affichée ;
 * - `ongletsProjet(page)` : liste des familles (Piloter, Gouverner, Produire) et de leurs rubriques, dans l'ordre ;
 * - `rubriqueProjet(page, nom)` : la rubrique (bouton) du menu, pour une assertion (`aria-current`, visibilité).
 * - `deplierMenuProjet(page)` : déplie chaque famille dont des rubriques sont rangées derrière « Plus » (B2, UX-N01, D-370) ;
 *   `ongletProjet` et `ongletsProjet` le font d'eux-mêmes, `rubriqueProjet` non (assertion sur l'état affiché).
 */
import { expect, type Locator, type Page } from '@playwright/test';

/** Nom lu du menu du projet (`PROJECT_MENU_LABEL`, `ProjectMenu.tsx`). */
const LIBELLE_MENU = 'Menu du projet';

/** Un groupe de rubriques tel que l'écran le montre : famille (Piloter, Gouverner, Produire) et libellés des rubriques. */
export interface FamilleOnglets {
  famille: string;
  onglets: string[];
}

const menu = (page: Page): Locator => page.getByRole('navigation', { name: LIBELLE_MENU });

/** Délai propre à l'aide pour trouver la rubrique, plus court que celui de l'essai : échec rapide et nommé. */
const ATTENTE_ONGLET_MS = 15_000;
/** Délai de chaque clic dans `toPass` : un clic bloqué échoue vite, le tour suivant relit le menu. */
const CLIC_MS = 2_000;

/** Rubrique du menu du projet (bouton), par son nom ; `cle` (valeur de `data-tab`, ex. `view:documents`) départage deux homonymes. */
export function rubriqueProjet(page: Page, nom: string, options: { exact?: boolean; cle?: string } = {}): Locator {
  const parNom = menu(page).getByRole('button', { name: nom, exact: options.exact ?? false });
  return options.cle ? menu(page).locator(`[data-tab="${options.cle}"]`).and(parNom) : parNom;
}

/**
 * B2 (UX-N01, D-370) : déplie toutes les familles du menu du projet qui rangent des rubriques derrière « Plus » (bouton
 * `data-plus`, `aria-expanded="false"`). Le choix est gardé sur le poste de l'essai, comme pour une personne.
 */
export async function deplierMenuProjet(page: Page): Promise<void> {
  const plus = menu(page).locator('[data-plus][aria-expanded="false"]');
  for (let n = await plus.count(); n > 0; n = await plus.count()) await plus.first().click();
}

/** Erreur levée sans nouvel essai (nom ambigu) : `toPass` ne recommence pas sur elle. */
class ErreurDefinitive extends Error {}

/**
 * Ouvre la rubrique `nom` du menu du projet, puis attend qu'elle porte `aria-current="page"`. `exact` a le sens de
 * Playwright (`getByRole`) : par défaut, le nom est cherché sans tenir compte de la casse, en partie. Échec rapide et
 * nommé : menu absent, rubrique absente (message avec les rubriques présentes), ou nom partiel qui en désigne plusieurs.
 */
export async function ongletProjet(page: Page, nom: string, options: { exact?: boolean; cle?: string } = {}): Promise<void> {
  const exact = options.exact ?? false;
  const entree = rubriqueProjet(page, nom, options);
  const cherche = `ongletProjet(« ${nom} »${exact ? ', exact' : ''}${options.cle ? `, clé ${options.cle}` : ''})`;
  let definitive: Error | null = null;
  try {
    await expect(async () => {
      if (definitive) return;
      if ((await menu(page).count()) === 0) throw new Error(`${cherche} : le menu du projet n’est pas (encore) affiché.`);
      const trouves = await entree.count();
      if (trouves > 1) {
        const noms = (await entree.allTextContents()).map((t) => `« ${t.trim()} »`).join(', ');
        definitive = new ErreurDefinitive(`${cherche} : nom ambigu, ${trouves} rubriques du projet y répondent (${noms}) ; préciser le nom ou passer { exact: true }.`);
        return;
      }
      if (trouves === 0) {
        // Rubrique rangée derrière « Plus » de sa famille : le menu est déplié, le tour suivant la relit.
        await deplierMenuProjet(page);
        throw new Error(`${cherche} : la rubrique n’est pas (encore) dans le menu du projet.`);
      }
      await entree.click({ timeout: CLIC_MS });
    }).toPass({ timeout: ATTENTE_ONGLET_MS });
  } catch (e) {
    if (e instanceof ErreurDefinitive) throw e;
    const presentes = (await menu(page).count()) === 0 ? [] : await menu(page).locator('[data-tab]').allTextContents();
    const etat = presentes.length === 0 ? 'le menu du projet est absent de la page' : `rubriques du menu : ${presentes.map((t) => `« ${t.trim()} »`).join(', ')}`;
    throw new Error(`${cherche} : après ${ATTENTE_ONGLET_MS / 1000} s, ${etat}.`, { cause: e });
  }
  if (definitive) throw definitive;
  await expect(entree).toHaveAttribute('aria-current', 'page');
}

/**
 * Liste complète des rubriques du menu du projet, par famille et dans l’ordre : `{ famille, onglets }[]` ; les familles repliées sont d’abord dépliées (B2). Aucune rubrique n’est
 * activée, rien n'est attendu : sans menu affiché, la liste est vide. Pour attendre, l'essai enveloppe l'appel dans
 * `expect.poll(…)`.
 */
export async function ongletsProjet(page: Page): Promise<FamilleOnglets[]> {
  if ((await menu(page).count()) === 0) return [];
  await deplierMenuProjet(page);
  const lus = await menu(page)
    .locator('[data-tab]')
    .evaluateAll((els) =>
      els.map((e) => {
        const n = e as unknown as { getAttribute(a: string): string | null; textContent: string | null };
        return { famille: n.getAttribute('data-famille') ?? '', rang: Number(n.getAttribute('data-rang') ?? 'NaN'), texte: (n.textContent ?? '').trim() };
      }),
    );
  lus.sort((a, b) => a.rang - b.rang);
  const familles: FamilleOnglets[] = [];
  for (const o of lus) {
    const derniere = familles[familles.length - 1];
    if (derniere && derniere.famille === o.famille) derniere.onglets.push(o.texte);
    else familles.push({ famille: o.famille, onglets: [o.texte] });
  }
  return familles;
}
