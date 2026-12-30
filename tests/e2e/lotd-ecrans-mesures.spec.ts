/**
 * Lot D, retouches d'écrans (audit du 16/12/2026, D-423), mesurées sur l'application assemblée à 1366×768, en clair et en sombre.
 *
 * UI-N03 — une notification ne recouvre jamais le pied (« Annuler », « Créer ») de la fenêtre ouverte, à 1366×768 et 960×600.
 * UI-N05 — Liste des actions : aucune référence coupée sur deux lignes ; le cadre du tableau n'a pas sa propre barre
 *          verticale ; en sombre, la piste des barres de défilement n'est pas blanche.
 * ACC-N06 — couleurs forcées (émulées) : la partie, la rubrique, la vue et l'onglet actifs ont un repère (soulignement, cadre)
 *           que les inactifs n'ont pas.
 * ACC-N07 — « Rechercher », « Modifier mon nom », titre de colonne du Kanban et liens de la matrice des risques : 24 px de haut
 *           au moins.
 * FUN-N25 — « Procédure 1 » est dite valeur d'exemple (onglet Marchés et achats, aide du champ dans la fiche) ; la fin d'une
 *           campagne de recette au format JJ/MM/AAAA est prouvée par l'essai unitaire tests/unit-web/lotd-ecrans.test.ts.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, partie, rubrique } from './helpers/espaces';
import { appelPont } from './helpers/pont';
import { SAMPLE_OPTIONS_NOTE } from '../../src/core/domain/sample-options';

type Boite = { x: number; y: number; w: number; h: number };

async function fenetre(app: ElectronApplication, largeur: number, hauteur: number): Promise<void> {
  await app.evaluate(
    ({ BrowserWindow }, [l, h]) => {
      const win = BrowserWindow.getAllWindows().find((x) => x.isVisible()) ?? BrowserWindow.getAllWindows()[0];
      if (!win) return;
      win.setMinimumSize(200, 200);
      win.setContentSize(l as number, h as number);
    },
    [largeur, hauteur] as const,
  );
}

/** Animations d'entrée finies (0,18 s) avant toute mesure de position. */
const calme = (page: Page) =>
  expect.poll(() => page.evaluate('document.getAnimations().filter((a) => a.timeline === document.timeline && a.playState === "running").length'), { timeout: 5_000 }).toBe(0);

const boite = (page: Page, selecteur: string): Promise<Boite[]> =>
  page.evaluate(`[...document.querySelectorAll(${JSON.stringify(selecteur)})].filter((e) => e.getClientRects().length > 0).map((e) => {
    const r = e.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  })`);

const croise = (a: Boite, b: Boite) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Repère d'un élément en couleurs forcées : trait de soulignement et cadre (outline). */
const repere = (page: Page, selecteur: string): Promise<{ souligne: string; cadre: string }[]> =>
  page.evaluate(`[...document.querySelectorAll(${JSON.stringify(selecteur)})].filter((e) => e.getClientRects().length > 0).map((e) => {
    const s = getComputedStyle(e);
    return { souligne: s.textDecorationLine, cadre: s.outlineStyle + ' ' + s.outlineWidth };
  })`);

test('lot D : notifications au-dessus du pied des fenêtres, liste sans coupure, cibles de 24 px, couleurs forcées', async () => {
  test.setTimeout(600_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace lot D');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace lot D'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace lot D');
  await fenetre(app, 1366, 768);

  const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Projet lot D', code: 'LOTD', methodKey: 'builtin.phases', fields: {} });
  for (let i = 1; i <= 15; i += 1) {
    await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: `Action numéro ${i} du projet`, fields: { responsable: 'Camille Test' } });
  }
  for (const t of ['Retard de livraison', 'Départ d’un agent', 'Panne du serveur']) {
    await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'risque', title: t, fields: { probabilite: 'probable', impact: 'fort' } });
  }
  await ouvrirProjet(page, 'Projet lot D');

  // ---------- ACC-N07 : cibles d'au moins 24 px de haut ----------
  const petites: string[] = [];
  const hauteurs = async (nom: string, selecteur: string, attendus = 1) => {
    // La rubrique est ouverte avant que ses données soient lues (le Kanban n'affiche rien avant ses colonnes).
    await expect.poll(async () => (await boite(page, selecteur)).length, `${nom} : présent`).toBeGreaterThanOrEqual(attendus);
    const b = await boite(page, selecteur);
    for (const x of b) if (x.h < 24) petites.push(`${nom} : ${Math.round(x.w)}×${Math.round(x.h)}`);
  };
  await hauteurs('Rechercher', '.search-open');
  await hauteurs('Modifier mon nom', '.sidebar-footer .sidebar-link');
  await ongletProjet(page, 'Kanban', { exact: true });
  await calme(page);
  await hauteurs('Titre de colonne du Kanban', '.kanban-col-title');
  await ongletProjet(page, 'RAID', { exact: true });
  await calme(page);
  await hauteurs('Lien de la matrice des risques', '.risks-cell-refs .link-button', 3);
  expect(petites, 'commandes de moins de 24 px de haut').toEqual([]);

  // ---------- UI-N05 : Liste des actions, en clair puis en sombre ----------
  await ongletProjet(page, 'Actions', { exact: true });
  await expect(page.locator('.view-list tr[data-item-ref]')).toHaveCount(15);
  await calme(page);
  for (const theme of ['light', 'dark'] as const) {
    await page.evaluate(`document.documentElement.setAttribute('data-theme', '${theme}'); document.documentElement.style.colorScheme = '${theme}'`);
    const liste = await page.evaluate(`(() => {
      const refs = [...document.querySelectorAll('.view-list tr[data-item-ref] .ref')];
      const ligne = (e) => parseFloat(getComputedStyle(e).lineHeight) || e.getBoundingClientRect().height;
      const coupees = refs.filter((e) => e.getClientRects().length > 1 || e.getBoundingClientRect().height > ligne(e) * 1.5).map((e) => e.textContent);
      const cadre = document.querySelector('.view-list .table-wrap');
      const s = getComputedStyle(cadre);
      return { refs: refs.length, coupees, defileDedans: cadre.scrollHeight > cadre.clientHeight + 1, piste: s.scrollbarColor, fond: getComputedStyle(cadre).backgroundColor };
    })()`) as { refs: number; coupees: string[]; defileDedans: boolean; piste: string; fond: string };
    expect(liste.refs, `${theme} : références mesurées`).toBe(15);
    expect(liste.coupees, `${theme} : références coupées`).toEqual([]);
    expect(liste.defileDedans, `${theme} : le tableau défile dans la page`).toBe(false);
    if (theme === 'dark') {
      expect(liste.piste, 'sombre : couleur des barres posée').not.toBe('auto');
      expect(liste.piste, 'sombre : piste blanche').not.toMatch(/rgb\(255, 255, 255\)\s*$/);
    }
    await shot(page, `lotd-liste-actions-${theme}`);
  }
  await page.evaluate(`document.documentElement.setAttribute('data-theme', 'light'); document.documentElement.style.colorScheme = 'light'`);

  // ---------- ACC-N06 : couleurs forcées (émulation) ----------
  await ongletProjet(page, 'Calendrier', { exact: true });
  await calme(page);
  await page.emulateMedia({ forcedColors: 'active' });
  const NIVEAUX: [string, string, string][] = [
    ['partie', '.space-tab.active', '.space-tab:not(.active)'],
    ['rubrique du projet', '.nav-item.active', '.nav-item:not(.active)'],
    ['vue Mois / Semaine', 'button[aria-pressed="true"]', 'button[aria-pressed="false"]'],
  ];
  for (const [nom, actif, inactif] of NIVEAUX) {
    for (const x of [actif, inactif]) await expect.poll(async () => (await repere(page, x)).length, `${nom} : ${x} présent`).toBeGreaterThanOrEqual(1);
    const a = await repere(page, actif);
    const b = await repere(page, inactif);
    for (const x of a) {
      expect(x.souligne, `${nom} actif : souligné`).toContain('underline');
      expect(x.cadre, `${nom} actif : cadre`).toMatch(/^solid 2px/);
    }
    for (const x of b) expect(x.souligne, `${nom} inactif : non souligné`).not.toContain('underline');
  }
  await shot(page, 'lotd-couleurs-forcees-calendrier');
  // Onglets d'une page (composant Tabs) : l'aide en a (Sauvegarde et restauration n'en a plus).
  await partie(page, 'Paramètres');
  await rubrique(page, 'Aide');
  await expect.poll(async () => (await repere(page, '.tab.active')).length, 'onglet actif de la page').toBeGreaterThanOrEqual(1);
  const onglets = await repere(page, '.tab.active');
  for (const x of onglets) expect(x.souligne, 'onglet actif : souligné').toContain('underline');
  await page.emulateMedia({ forcedColors: 'none' });
  // Hors couleurs forcées, le cadre s'en va. La partie active, dans la barre de gauche, garde son trait (DSA-03, D-513).
  // L'aide se marque seule (UXI-20) : revenir à une partie.
  await partie(page, 'Paramètres');
  await expect(page.locator('.space-tab.active')).toHaveCount(1);
  for (const x of await repere(page, '.space-tab.active')) {
    expect(x.cadre).not.toMatch(/^solid 2px/);
    expect(x.souligne).not.toContain('underline');
  }
  expect(await page.evaluate(`getComputedStyle(document.querySelector('.space-tab.active')).boxShadow`)).toContain('3px 0px 0px');

  // ---------- UI-N03 : notification et pied de la fenêtre ouverte ----------
  await ouvrirProjet(page, 'Projet lot D');
  await ongletProjet(page, 'Actions', { exact: true });
  for (const [l, h] of [[1366, 768], [960, 600]] as const) {
    await fenetre(app, l, h);
    await expect.poll(() => page.evaluate('[window.innerWidth, window.innerHeight]')).toEqual([l, h]);
    const dialogue = page.getByRole('dialog');
    await page.getByRole('button', { name: '+ Action' }).click();
    await dialogue.getByLabel('Titre').fill(`Créée à ${l}×${h}`);
    await dialogue.getByRole('button', { name: 'Créer' }).click();
    await expect(dialogue).toBeHidden();
    await expect(page.locator('.toasts .toast')).not.toHaveCount(0);
    // Deuxième saisie à la suite : la notification de la première est encore affichée.
    await page.getByRole('button', { name: '+ Action' }).click();
    await expect(dialogue).toBeVisible();
    await calme(page);
    // La zone des notifications se replace à l'image suivante (requestAnimationFrame, `toast.tsx`) : on attend qu'elle ait
    // quitté le pied de la fenêtre ; les contrôles ci-dessous restent les mêmes (EFC-02, relecture).
    await expect
      .poll(async () => {
        const p = (await boite(page, '.modal-backdrop .modal-footer'))[0];
        const n = await boite(page, '.toasts > *');
        return !!p && n.length > 0 && !n.some((x) => croise(x, p));
      }, `${l}×${h} : notifications placées hors du pied de la fenêtre`)
      .toBe(true);
    const pied = (await boite(page, '.modal-backdrop .modal-footer'))[0]!;
    const notes = await boite(page, '.toasts > *');
    expect(notes.length, `${l}×${h} : notification affichée`).toBeGreaterThan(0);
    const recouvre = notes.filter((n) => croise(n, pied));
    expect(recouvre, `${l}×${h} : notification sur le pied de la fenêtre`).toEqual([]);
    const boutons = await boite(page, '.modal-backdrop .modal-footer button');
    for (const b of boutons) expect(notes.some((n) => croise(n, b)), `${l}×${h} : bouton du pied recouvert`).toBe(false);
    await shot(page, `lotd-notification-fenetre-${l}x${h}`, { hideNotifications: false });
    await page.keyboard.press('Escape');
    await expect(dialogue).toBeHidden();
    // Fenêtre fermée : les notifications reviennent en bas à droite.
    await expect.poll(() => page.evaluate(`document.querySelector('.toasts').style.bottom`), { message: `${l}×${h} : position par défaut rendue` }).toBe('');
  }

  // ---------- FUN-N25 : valeurs d'exemple « Procédure 1, 2, 3 » ----------
  await fenetre(app, 1366, 768);
  await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'marche', title: 'Maintenance du parc', fields: { procedure: 'procedure_1' } });
  await ongletProjet(page, 'Marchés et achats', { exact: true });
  const marche = page.locator('[data-procurement="marche"][data-item-ref="MC-1"]');
  await expect(marche).toContainText('Procédure : Procédure 1');
  await expect(marche.locator('[data-procurement="valeur-exemple"]')).toContainText('valeur d’exemple : renommez-la dans le Studio');
  await marche.getByRole('button', { name: 'Maintenance du parc' }).click();
  await expect(page.getByRole('dialog').locator('#item-f-procedure-hint')).toContainText(SAMPLE_OPTIONS_NOTE);
  await shot(page, 'lotd-procedure-valeurs-exemple');
  await app.close();
});
