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
 * Étape 1 : la barre seule. Étape 2 (`src/renderer/features/projects/tab-bar/ProjectTabBar.tsx`) : la branche du menu est
 * employée (bouton « Plus (N) : onglets rangés », entrées au libellé exact de l'onglet) ; `ongletsProjet` lit la barre et
 * le menu, par la famille (`data-famille`) et le rang d'affichage (`data-rang`) que porte chaque onglet et chaque entrée,
 * que l'en-tête de famille soit un intitulé ou un trait. La forme des deux fonctions est inchangée.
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
 * Conteneur propre à la barre (`.tab-bar`, étape 2) : le bouton « Plus » est **voisin** de la liste (hors du `tablist`).
 * Le chercher là, et non dans la page ni dans le panneau du projet, évite de prendre le bouton d'une autre barre (une
 * réunion ouverte dans un onglet du projet, par exemple). Resserré à l'étape 2 (le parent de la liste n'est plus toute
 * la page du projet).
 */
const conteneurBarre = (page: Page): Locator => page.locator(`.tab-bar:has(> [role="tablist"][aria-label="${LIBELLE_BARRE}"])`);

/** Bouton « Plus » de la barre (étape 2) : texte visible « Plus (N) ▾ », nom lu « Plus (N) : onglets rangés ». */
const boutonPlus = (page: Page): Locator => conteneurBarre(page).getByRole('button', { name: /^Plus \(\d+\)/ });

/** Menu ouvert par le bouton « Plus » : la liste que nomme son `aria-controls` (`MenuButton`, `Menu.tsx`). */
async function menuPlus(page: Page, plus: Locator): Promise<Locator> {
  const id = await plus.getAttribute('aria-controls');
  if (!id) throw new Error('ongletProjet : le bouton « Plus » ouvert ne nomme pas son menu (aria-controls absent).');
  return page.locator(`[id="${id}"][role="menu"]`);
}

/**
 * Délai propre à l'aide pour trouver l'onglet (barre ou menu « Plus ») : borné, plus court que le délai de l'essai
 * (120 s, `playwright.config.ts`), pour échouer vite et clairement quand l'aide est appelée hors de la barre du projet.
 */
const ATTENTE_ONGLET_MS = 15_000;

/**
 * Délai propre à chaque clic de l'aide dans `toPass` (D-267) : sous charge, un clic bloqué (onglet recouvert, barre en
 * train de se ranger) attendrait sinon au-delà des `ATTENTE_ONGLET_MS` de `toPass`. Court, il échoue vite : le tour
 * suivant relit la barre et recommence. Pas une tolérance : le délai total reste `ATTENTE_ONGLET_MS`.
 */
const CLIC_MS = 2_000;

/** Fin de message commune : l'aide ne sert qu'à la barre « Rubriques du projet ». */
const SEULEMENT_BARRE =
  'L’aide ne sert qu’à la barre du projet (« Rubriques du projet ») ; un onglet d’une autre barre (Studio, portefeuille, ' +
  'réunion, parties prenantes…) se clique directement (`getByRole(\'tab\', { name })`).';

/** Entrées du menu « Plus » pour le message d'erreur (ouvre puis referme le menu) ; « aucune » sans bouton « Plus ». */
async function entreesPlusLues(page: Page): Promise<string> {
  const plus = boutonPlus(page);
  if ((await plus.count()) === 0) return 'aucune (pas de bouton « Plus »)';
  try {
    if ((await plus.getAttribute('aria-expanded')) !== 'true') await plus.click({ timeout: CLIC_MS });
    await expect(plus).toHaveAttribute('aria-controls', /.+/, { timeout: CLIC_MS });
    const noms = await (await menuPlus(page, plus)).getByRole('menuitem').allTextContents();
    await page.keyboard.press('Escape');
    return noms.length === 0 ? 'aucune (menu vide)' : noms.map((t) => `« ${t.trim()} »`).join(', ');
  } catch (e) {
    return `illisibles (${e instanceof Error ? e.message.split('\n')[0] : String(e)})`;
  }
}

/** Erreur levée sans nouvel essai (nom ambigu) : `toPass` ne recommence pas sur elle. */
class ErreurDefinitive extends Error {}

/**
 * Ouvre l'onglet `nom` de la barre du projet : clic sur l'onglet s'il est dans la barre, sinon choix de l'entrée du
 * menu « Plus » ; attend ensuite que l'onglet ouvert porte `aria-selected="true"`.
 * `exact` a le sens de Playwright (`getByRole`) : par défaut, le nom est cherché sans tenir compte de la casse, en partie.
 *
 * Attente : sans délai fixe ni choix prématuré. Chaque essai relit la barre ; tant que l'onglet n'y est pas, il regarde
 * le menu « Plus » s'il existe (refermé si l'entrée n'y est pas encore), puis recommence, au plus `ATTENTE_ONGLET_MS`
 * (limite propre à `toPass`). Un onglet qui arrive après le premier rendu (ex. « Propositions », lu à part) est donc pris
 * dans la barre dès qu'il y paraît, au lieu d'être cherché trop tôt dans le menu.
 * Échec rapide et nommé : barre du projet absente, onglet absent de la barre et du menu (message avec l'onglet cherché
 * et les onglets présents), ou nom partiel qui désigne plusieurs onglets (erreur immédiate, sans attendre le délai).
 */
export async function ongletProjet(page: Page, nom: string, options: { exact?: boolean; cle?: string } = {}): Promise<void> {
  const exact = options.exact ?? false;
  const cle = options.cle;
  const liste = barre(page);
  // `cle` (valeur de `data-tab`, ex. `view:documents`) : seulement pour deux onglets homonymes de la barre du projet
  // (D-262) ; le nom reste écrit pour le message et doit être celui de l'onglet visé.
  // Dans la barre, la clé est la valeur de `data-tab` ; dans le menu « Plus », l'entrée porte `data-testid="plus:<clé>"`
  // (`ProjectTabBar.tsx`).
  const parCle = (racine: Locator, valeur: string, attribut: string) => racine.locator(`[${attribut}="${valeur}"]`);
  const onglet = cle ? parCle(liste, cle, 'data-tab').and(liste.getByRole('tab', { name: nom, exact })) : liste.getByRole('tab', { name: nom, exact });
  const cherche = `ongletProjet(« ${nom} »${exact ? ', exact' : ''}${cle ? `, clé ${cle}` : ''})`;
  let definitive: Error | null = null;
  try {
    await expect(async () => {
      if (definitive) return;
      if ((await liste.count()) === 0) throw new Error(`${cherche} : la barre « ${LIBELLE_BARRE} » n’est pas (encore) affichée.`);
      const trouves = await onglet.count();
      if (trouves > 1) {
        const noms = (await onglet.allTextContents()).map((t) => `« ${t.trim()} »`).join(', ');
        definitive = new ErreurDefinitive(`${cherche} : nom ambigu, ${trouves} onglets de la barre du projet y répondent (${noms}) ; préciser le nom ou passer { exact: true }.`);
        return;
      }
      if (trouves === 1) {
        await onglet.click({ timeout: CLIC_MS });
        return;
      }
      const plus = boutonPlus(page);
      if ((await plus.count()) === 0) throw new Error(`${cherche} : l’onglet n’est pas (encore) dans la barre du projet.`);
      if ((await plus.getAttribute('aria-expanded')) !== 'true') await plus.click({ timeout: CLIC_MS });
      await expect(plus).toHaveAttribute('aria-controls', /.+/, { timeout: 2_000 });
      const menu = await menuPlus(page, plus);
      const entree = cle ? parCle(menu, `plus:${cle}`, 'data-testid').and(menu.getByRole('menuitem', { name: nom, exact })) : menu.getByRole('menuitem', { name: nom, exact });
      const entrees = await entree.count();
      if (entrees > 1) {
        const noms = (await entree.allTextContents()).map((t) => `« ${t.trim()} »`).join(', ');
        await page.keyboard.press('Escape');
        definitive = new ErreurDefinitive(`${cherche} : nom ambigu, ${entrees} onglets du menu « Plus » y répondent (${noms}) ; préciser le nom ou passer { exact: true }.`);
        return;
      }
      if (entrees === 0) {
        await page.keyboard.press('Escape');
        throw new Error(`${cherche} : l’onglet n’est ni dans la barre ni (encore) dans le menu « Plus ».`);
      }
      await entree.click({ timeout: CLIC_MS });
    }).toPass({ timeout: ATTENTE_ONGLET_MS });
  } catch (e) {
    if (e instanceof ErreurDefinitive) throw e;
    const presents = (await liste.count()) === 0 ? [] : await liste.getByRole('tab').allTextContents();
    const nomme = (noms: string[]) => noms.map((t) => `« ${t.trim()} »`).join(', ');
    const etat =
      presents.length === 0
        ? `la barre « ${LIBELLE_BARRE} » est absente de la page`
        : `l’onglet cherché n’y est pas ; onglets de la barre : ${nomme(presents)} ; entrées du menu « Plus » : ${await entreesPlusLues(page)}`;
    throw new Error(`${cherche} : après ${ATTENTE_ONGLET_MS / 1000} s, ${etat}. ${SEULEMENT_BARRE}`, { cause: e });
  }
  if (definitive) throw definitive;
  await expect(onglet).toHaveAttribute('aria-selected', 'true');
}

/** Un onglet lu dans la barre ou dans le menu, avec sa famille et son rang d'affichage. */
interface OngletLu {
  famille: string;
  rang: number;
  texte: string;
}

const lireOnglets = (l: Locator): Promise<OngletLu[]> =>
  l.evaluateAll((els) =>
    els.map((e) => {
      const n = e as unknown as { getAttribute(a: string): string | null; textContent: string | null };
      return { famille: n.getAttribute('data-famille') ?? '', rang: Number(n.getAttribute('data-rang') ?? 'NaN'), texte: (n.textContent ?? '').trim() };
    }),
  );

/**
 * Liste complète des onglets de la barre du projet, barre et menu « Plus », dans l'ordre des familles :
 * `{ famille, onglets }[]`. Rien n'est activé, rien n'est attendu : sans barre affichée, la liste est vide (comme un
 * `count()` direct). Pour attendre, l'essai enveloppe l'appel dans `expect.poll(…)`.
 * Le menu « Plus », s'il existe, est ouvert, lu puis refermé ; le focus est rendu à l'élément qui l'avait. L'aide vérifie
 * que barre et menu ne perdent aucun onglet : le nombre du bouton « Plus (N) » est celui des entrées, chaque rang
 * d'affichage paraît une fois, sans trou.
 */
export async function ongletsProjet(page: Page): Promise<FamilleOnglets[]> {
  const liste = barre(page);
  if ((await liste.count()) === 0) return [];
  const lus = await lireOnglets(liste.locator(':scope > [role="tab"]'));
  const plus = boutonPlus(page);
  if ((await plus.count()) > 0) {
    const attendu = Number(/^Plus \((\d+)\)/.exec((await plus.getAttribute('aria-label')) ?? '')?.[1] ?? 'NaN');
    // Focus d'avant, rendu à la fin : la lecture ne doit pas déplacer l'essai.
    const avant = await page.evaluateHandle(() => (globalThis as unknown as { document: { activeElement: unknown } }).document.activeElement);
    const dejaOuvert = (await plus.getAttribute('aria-expanded')) === 'true';
    if (!dejaOuvert) await plus.click();
    await expect(plus).toHaveAttribute('aria-controls', /.+/, { timeout: 2_000 });
    const entrees = await lireOnglets((await menuPlus(page, plus)).locator('[role="menuitem"] > [data-famille]'));
    if (!dejaOuvert) {
      await page.keyboard.press('Escape');
      await expect(plus).toHaveAttribute('aria-expanded', 'false');
      await avant.evaluate((e) => {
        const el = e as { isConnected?: boolean; focus?: () => void } | null;
        if (el && el.isConnected && typeof el.focus === 'function') el.focus();
      });
    }
    await avant.dispose();
    if (entrees.length !== attendu) throw new Error(`ongletsProjet : le bouton « Plus » annonce ${attendu} onglets rangés, le menu en montre ${entrees.length}.`);
    lus.push(...entrees);
  }
  lus.sort((a, b) => a.rang - b.rang);
  if (lus.some((o, i) => o.rang !== i)) {
    throw new Error(`ongletsProjet : barre et menu « Plus » ne rendent pas chaque onglet une fois (rangs lus : ${lus.map((o) => o.rang).join(', ')}).`);
  }
  const familles: FamilleOnglets[] = [];
  for (const o of lus) {
    const derniere = familles[familles.length - 1];
    if (derniere && derniere.famille === o.famille) derniere.onglets.push(o.texte);
    else familles.push({ famille: o.famille, onglets: [o.texte] });
  }
  return familles;
}
