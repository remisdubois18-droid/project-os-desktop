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
 * bouton d'un autre écran.
 * Point à resserrer à l'étape 2 : aujourd'hui (`TabGroups`, `ui.tsx`), le parent de la liste est le conteneur de toute
 * la page du projet (liste et panneau de l'onglet ouvert) : un bouton « Plus (N) » d'une barre placée dans un onglet du
 * projet (ex. réunion ouverte) y serait pris. L'étape 2 pose un conteneur propre à la barre (`.tab-bar`) et l'aide le
 * vise alors directement.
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
 * Délai propre à l'aide pour trouver l'onglet (barre ou menu « Plus ») : borné, plus court que le délai de l'essai
 * (120 s, `playwright.config.ts`), pour échouer vite et clairement quand l'aide est appelée hors de la barre du projet.
 */
const ATTENTE_ONGLET_MS = 15_000;

/** Fin de message commune : l'aide ne sert qu'à la barre « Rubriques du projet ». */
const SEULEMENT_BARRE =
  'L’aide ne sert qu’à la barre du projet (« Rubriques du projet ») ; un onglet d’une autre barre (Studio, portefeuille, ' +
  'réunion, parties prenantes…) se clique directement (`getByRole(\'tab\', { name })`).';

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
export async function ongletProjet(page: Page, nom: string, options: { exact?: boolean } = {}): Promise<void> {
  const exact = options.exact ?? false;
  const liste = barre(page);
  const onglet = liste.getByRole('tab', { name: nom, exact });
  const cherche = `ongletProjet(« ${nom} »${exact ? ', exact' : ''})`;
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
        await onglet.click();
        return;
      }
      const plus = boutonPlus(page);
      if ((await plus.count()) === 0) throw new Error(`${cherche} : l’onglet n’est pas (encore) dans la barre du projet.`);
      await plus.click();
      const entree = (await menuPlus(page, plus)).getByRole('menuitem', { name: nom, exact });
      if ((await entree.count()) === 0) {
        await page.keyboard.press('Escape');
        throw new Error(`${cherche} : l’onglet n’est ni dans la barre ni (encore) dans le menu « Plus ».`);
      }
      await entree.click();
    }).toPass({ timeout: ATTENTE_ONGLET_MS });
  } catch (e) {
    if (e instanceof ErreurDefinitive) throw e;
    const presents = (await liste.count()) === 0 ? [] : await liste.getByRole('tab').allTextContents();
    const etat =
      presents.length === 0
        ? `la barre « ${LIBELLE_BARRE} » est absente de la page`
        : `l’onglet cherché n’y est pas ; onglets présents : ${presents.map((t) => `« ${t.trim()} »`).join(', ')}`;
    throw new Error(`${cherche} : après ${ATTENTE_ONGLET_MS / 1000} s, ${etat}. ${SEULEMENT_BARRE}`, { cause: e });
  }
  if (definitive) throw definitive;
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
