/**
 * D-348, puis S6 de l'audit de simplicité (D-443) — aide commune d'essai pour le menu du projet ouvert (`ProjectMenu`, posé dans la
 * barre de gauche ; nom lu « Menu du projet »). Le menu montre les **espaces** du projet (Tableau de bord, Tâches, Planning…) ; seul
 * l'espace ouvert déplie ses rubriques. Chaque bouton qui ouvre une rubrique porte `data-tab` (clé) et `data-rubrique` (nom) ; la
 * rubrique affichée porte `aria-current="page"`. Chaque espace porte `data-espace` et la liste de ses rubriques (`data-rubriques`,
 * JSON) : l'aide trouve ainsi une rubrique rangée dans un espace fermé et ouvre d'abord cet espace. Les noms des fonctions ne
 * changent pas (« onglet » désigne une rubrique du projet).
 *
 * - `ongletProjet(page, nom)` : ouvre la rubrique (et son espace) et attend qu'elle soit la rubrique affichée ;
 * - `ongletsProjet(page)` : liste des espaces et de leurs rubriques, dans l'ordre (`famille` = nom de l'espace) ;
 * - `rubriqueProjet(page, nom)` : la rubrique (bouton) du menu, pour une assertion (`aria-current`, visibilité) — seules les
 *   rubriques de l'espace ouvert (ou un espace à rubrique unique) sont dans la page ;
 * - `espaceProjet(page, nom)` : le bouton d'un espace du menu.
 */
import { expect, type Locator, type Page } from '@playwright/test';
import { montrerMenu } from './espaces';

/** Nom lu du menu du projet (`PROJECT_MENU_LABEL`, `ProjectMenu.tsx`). */
const LIBELLE_MENU = 'Menu du projet';

/** Un espace tel que l'écran le montre : son nom (`famille`, nom gardé pour les essais existants) et les noms de ses rubriques. */
export interface FamilleOnglets {
  famille: string;
  onglets: string[];
}

const menu = (page: Page): Locator => page.getByRole('navigation', { name: LIBELLE_MENU, includeHidden: true });

/** Délai propre à l'aide pour trouver la rubrique, plus court que celui de l'essai : échec rapide et nommé. */
const ATTENTE_ONGLET_MS = 15_000;
/** Délai de chaque clic dans `toPass` : un clic bloqué échoue vite, le tour suivant relit le menu. */
const CLIC_MS = 2_000;

const attr = (v: string) => v.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

/**
 * Rubrique du menu du projet (bouton), par son nom (attribut `data-rubrique` : sans tenir compte de la casse et en partie, sauf
 * `exact`) ; `cle` (valeur de `data-tab`, ex. `view:documents`) départage deux homonymes.
 */
export function rubriqueProjet(page: Page, nom: string, options: { exact?: boolean; cle?: string } = {}): Locator {
  const parNom = options.exact ? `[data-rubrique="${attr(nom)}"]` : `[data-rubrique*="${attr(nom)}" i]`;
  return menu(page).locator(`[data-tab]${parNom}${options.cle ? `[data-tab="${attr(options.cle)}"]` : ''}`);
}

/** Bouton d'un espace du menu du projet, par son nom exact (« Planning », « Risques et décisions »…). */
export function espaceProjet(page: Page, nom: string): Locator {
  return menu(page).locator('[data-espace]').filter({ has: page.getByText(nom, { exact: true }) });
}

/** Erreur levée sans nouvel essai (nom ambigu) : `toPass` ne recommence pas sur elle. */
class ErreurDefinitive extends Error {}

interface Lu {
  espace: string;
  nomEspace: string;
  rubriques: { key: string; label: string }[];
}

async function lireEspaces(page: Page): Promise<Lu[]> {
  if ((await menu(page).count()) === 0) return [];
  return menu(page)
    .locator('[data-espace]')
    .evaluateAll((els) =>
      els.map((e) => {
        const n = e as unknown as { getAttribute(a: string): string | null; textContent: string | null };
        let rubriques: { key: string; label: string }[] = [];
        try {
          rubriques = JSON.parse(n.getAttribute('data-rubriques') ?? '[]') as { key: string; label: string }[];
        } catch {
          rubriques = [];
        }
        return { espace: n.getAttribute('data-espace') ?? '', nomEspace: (n.textContent ?? '').trim(), rubriques };
      }),
    );
}

/**
 * Ouvre la rubrique `nom` du menu du projet (en ouvrant d'abord son espace), puis attend qu'elle porte `aria-current="page"`.
 * `exact` : par défaut, le nom est cherché sans tenir compte de la casse, en partie. Échec rapide et nommé : menu absent, rubrique
 * absente (message avec les rubriques présentes), ou nom partiel qui en désigne plusieurs ; un nom entier passe avant.
 */
export async function ongletProjet(page: Page, nom: string, options: { exact?: boolean; cle?: string } = {}): Promise<void> {
  const exact = options.exact ?? false;
  const cherche = `ongletProjet(« ${nom} »${exact ? ', exact' : ''}${options.cle ? `, clé ${options.cle}` : ''})`;
  const correspond = (label: string) => (exact ? label === nom : label.toLowerCase().includes(nom.toLowerCase()));
  let definitive: Error | null = null;
  let cle: string | null = null;
  try {
    await expect(async () => {
      if (definitive) return;
      await montrerMenu(page);
      if ((await menu(page).count()) === 0) throw new Error(`${cherche} : le menu du projet n’est pas (encore) affiché.`);
      const espaces = await lireEspaces(page);
      const tous = espaces.flatMap((e) => e.rubriques.filter((r) => correspond(r.label) && (!options.cle || r.key === options.cle)).map((r) => ({ ...r, espace: e.espace })));
      // Un nom entier l'emporte sur ceux qui le contiennent : « Planning » n'est pas « Références du planning ».
      const entiers = tous.filter((t) => t.label === nom);
      const trouves = entiers.length === 1 ? entiers : tous;
      if (trouves.length > 1) {
        const noms = trouves.map((t) => `« ${t.label} »`).join(', ');
        definitive = new ErreurDefinitive(`${cherche} : nom ambigu, ${trouves.length} rubriques du projet y répondent (${noms}) ; préciser le nom ou passer { exact: true }.`);
        return;
      }
      if (trouves.length === 0) throw new Error(`${cherche} : la rubrique n’est pas (encore) dans le menu du projet.`);
      const cible = trouves[0]!;
      cle = cible.key;
      const bouton = menu(page).locator(`[data-tab="${attr(cible.key)}"]`);
      // Rubrique d'un espace fermé : l'espace est ouvert d'abord, le tour suivant clique la rubrique.
      if ((await bouton.count()) === 0) {
        await menu(page).locator(`[data-espace="${attr(cible.espace)}"]`).click({ timeout: CLIC_MS });
        // Rubrique peu utilisée, rangée sous « Voir N de plus » hors du menu complet (D-1185) : l'espace est ouvert, on la montre.
        const plus = menu(page).locator('[data-testid="project-menu-more"][aria-expanded="false"]');
        if ((await bouton.count()) === 0 && (await plus.count()) > 0) await plus.click({ timeout: CLIC_MS });
        throw new Error(`${cherche} : espace « ${cible.espace} » ouvert, rubrique pas encore montrée.`);
      }
      if ((await bouton.getAttribute('aria-current')) !== 'page') await bouton.click({ timeout: CLIC_MS });
      // En petite fenêtre, choisir une rubrique referme le menu : l'attribut se lit alors sur le bouton masqué.
      await expect(bouton).toHaveAttribute('aria-current', 'page', { timeout: CLIC_MS });
    }).toPass({ timeout: ATTENTE_ONGLET_MS });
  } catch (e) {
    if (e instanceof ErreurDefinitive) throw e;
    const espaces = await lireEspaces(page);
    const etat =
      espaces.length === 0
        ? 'le menu du projet est absent de la page'
        : `rubriques du menu : ${espaces.flatMap((x) => x.rubriques.map((r) => `« ${r.label} »`)).join(', ')}`;
    throw new Error(`${cherche} : après ${ATTENTE_ONGLET_MS / 1000} s, ${etat}.`, { cause: e });
  }
  if (definitive) throw definitive;
  await expect(menu(page).locator(`[data-tab="${attr(cle!)}"]`)).toHaveAttribute('aria-current', 'page');
}

/**
 * Liste complète des rubriques du menu du projet, par espace et dans l’ordre : `{ famille, onglets }[]` (`famille` = nom de
 * l'espace). Aucune rubrique n’est activée, rien n'est attendu : sans menu affiché, la liste est vide. Pour attendre, l'essai
 * enveloppe l'appel dans `expect.poll(…)`.
 */
export async function ongletsProjet(page: Page): Promise<FamilleOnglets[]> {
  return (await lireEspaces(page)).map((e) => ({ famille: e.nomEspace, onglets: e.rubriques.map((r) => r.label) }));
}
