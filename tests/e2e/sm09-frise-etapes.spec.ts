/**
 * SM-09 — Frise des étapes et panneau d'étape (§16, §17 ; UC-09, UC-13), dans l'application assemblée. Au clavier seul :
 * quatre étapes créées, renommées, déplacées (boutons et Alt + flèches), dupliquées, retirées (la confirmation liste ce
 * qui cite l'étape, puis « Annuler le retrait » rend l'état d'avant) ; focus rendu ; les 10 onglets (SM-29 : « Règles de la méthode » s'ajoute) restent atteignables
 * sous « Plus d’options ▸ Réglages détaillés » ; écrans de 1024×640 et de 1366×768.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, optionsCreation } from './app';
import { tabUntilFocused } from './helpers/keyboard';
import { ouvrirToutesLesVersions } from './helpers/studio-galerie';
import { ouvrirReglagesDetailles, ouvrirVueSimple } from './helpers/studio-reglages';
import { rubrique } from './helpers/espaces';

async function ouvrirBrouillon(copie: string | RegExp, nom: string, options: { depliages?: boolean; pret?: RegExp } = {}) {
  const s = sandbox();
  const { app, page } = await launch(s, options);
  await page.getByLabel('Nom de l’Espace de travail').fill('Frise');
  await optionsCreation(page);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Frise'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Frise');
  await rubrique(page, 'Méthodes');
  if (options.pret) {
    await page.getByRole('button', { name: 'Méthodes prêtes à l’emploi…' }).click();
    await page.getByRole('dialog').getByRole('button', { name: options.pret }).last().click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  }
  // SM-12 : le tableau de toutes les versions est sous « Plus d’options » ; lancé avec `depliages: false`, on l'ouvre d'abord.
  await ouvrirToutesLesVersions(page);
  await page.getByRole('button', { name: copie }).last().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom de la méthode').fill(nom);
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: new RegExp(nom) })).toBeVisible();
  return { app, page };
}

/** Au clavier seul : Tab jusqu'au contrôle, puis Entrée. */
async function activer(page: Page, name: string | RegExp, exact = true) {
  const cible = page.getByRole('button', { name, exact });
  await tabUntilFocused(page, cible, 120);
  await page.keyboard.press('Enter');
}
const frise = (page: Page) => page.getByRole('region', { name: 'Frise des étapes' });
const annonce = (page: Page) => page.getByRole('status', { name: 'Annonce de la frise' });
/** Noms des étapes, dans l'ordre : le bouton de chaque colonne du schéma (D-763), sans ses cases ni la colonne « Fin du projet ». */
const ordre = async (page: Page) => (await frise(page).locator('.studio-frise-button').allTextContents()).map((t) => t.replace(/\s+/g, ' ').trim());

test('au clavier seul : quatre étapes créées, renommées, déplacées, dupliquées, retirées', async () => {
  const { app, page } = await ouvrirBrouillon('Copier « Méthode simple » v1.3.0', 'Atelier clavier');
  await expect(frise(page)).toBeVisible();
  await expect(frise(page)).toContainText('Aucune étape');

  // Créer et renommer : « Ajouter une étape » donne le focus au nom de l'étape, sélectionné.
  for (const nom of ['Demande', 'Étude', 'Réalisation', 'Bilan']) {
    await activer(page, 'Ajouter une étape');
    const champ = page.getByLabel('Nom de l’étape', { exact: true });
    await expect(champ).toBeFocused();
    await page.keyboard.type(nom);
    await expect(champ).toHaveValue(nom);
  }
  await expect.poll(() => ordre(page)).toEqual(['1. Demande', '2. Étude', '3. Réalisation', '4. Bilan']);

  // Alt + flèche : l'étape garde le focus ; l'annonce dit la position.
  const realisation = frise(page).getByRole('button', { name: '3. Réalisation', exact: true });
  await tabUntilFocused(page, realisation, 120);
  await page.keyboard.press('Alt+ArrowLeft');
  await expect(annonce(page)).toHaveText('Étape déplacée en position 2 sur 4');
  await expect.poll(() => ordre(page)).toEqual(['1. Demande', '2. Réalisation', '3. Étude', '4. Bilan']);
  await expect(frise(page).getByRole('button', { name: '2. Réalisation', exact: true })).toBeFocused();

  // Boutons : « plus tard » remet l'étape en troisième position.
  await activer(page, 'Déplacer l’étape plus tard');
  await expect(annonce(page)).toHaveText('Étape déplacée en position 3 sur 4');
  await expect.poll(() => ordre(page)).toEqual(['1. Demande', '2. Étude', '3. Réalisation', '4. Bilan']);

  // Dupliquer l'étude : la copie suit, avec son propre nom.
  await tabUntilFocused(page, frise(page).getByRole('button', { name: '2. Étude', exact: true }), 120);
  await page.keyboard.press('Enter');
  await activer(page, 'Dupliquer l’étape');
  await expect.poll(() => ordre(page)).toEqual(['1. Demande', '2. Étude', '3. Étude (copie)', '4. Réalisation', '5. Bilan']);

  // Retirer la copie (aucune citation) : confirmation, focus sur « Annuler », puis « Annuler le retrait ».
  await activer(page, 'Retirer l’étape…');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Retirer l’étape « Étude (copie) » ?');
  await expect(dialog).toContainText('Aucun point de validation, élément ni autre réglage de la méthode ne la cite.');
  await expect(dialog).toContainText('Les projets qui suivent une version publiée ne changent pas.');
  await expect(dialog.getByRole('button', { name: 'Annuler', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => ordre(page)).toEqual(['1. Demande', '2. Étude', '3. Réalisation', '4. Bilan']);
  await activer(page, 'Annuler le retrait');
  await expect.poll(() => ordre(page)).toEqual(['1. Demande', '2. Étude', '3. Étude (copie)', '4. Réalisation', '5. Bilan']);

  // La clé de la copie retirée puis remise n'a pas changé : le brouillon reste valide.
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  await app.close();
});

test('retrait confirmé avec la liste des citations, focus rendu, annulation du retrait', async () => {
  const { app, page } = await ouvrirBrouillon(/^Copier « Méthode par phases » v/, 'Atelier citations');
  const avant = await ordre(page);
  expect(avant[0]).toContain('Cadrage');

  await tabUntilFocused(page, frise(page).getByRole('button', { name: /^1\. Cadrage/ }), 120);
  await page.keyboard.press('Enter');
  // Focus sur le titre du panneau ; Échap rend le focus à l'étape de la frise.
  await expect(page.getByRole('heading', { level: 2, name: 'Cadrage' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(frise(page).getByRole('button', { name: /^1\. Cadrage/ })).toBeFocused();
  await page.keyboard.press('Enter');

  await activer(page, 'Retirer l’étape…');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Retirer l’étape « Cadrage » ?');
  await expect(dialog).toContainText('Elle est citée par 1 point de validation et 2 types d’éléments attendus.');
  // Annuler : l'étape reste, le focus revient au bouton qui a ouvert la confirmation.
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  expect(await ordre(page)).toEqual(avant);

  await activer(page, 'Retirer l’étape…');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  expect((await ordre(page)).length).toBe(avant.length - 1);
  // Focus sur l'étape voisine.
  await expect(frise(page).getByRole('button', { name: /^1\. Réalisation/ })).toBeFocused();
  await activer(page, 'Annuler le retrait');
  expect((await ordre(page)).map((t) => t.replace(/^\d+\.\s*/, ''))).toEqual(avant.map((t) => t.replace(/^\d+\.\s*/, '')));
  await app.close();
});

test('V2-1 — retrait d’une étape qui porte des documents et une réunion attendus : la fenêtre les liste', async () => {
  const { app, page } = await ouvrirBrouillon(/^Copier « Étapes contrôlées[^»]*» v2\.0\.0$/, 'Atelier documents attendus', { pret: /^Ajouter à l’Espace de travail « Étapes contrôlées[^»]*» v2\.0\.0/ });
  await tabUntilFocused(page, frise(page).getByRole('button', { name: /^1\. Lancement/ }), 120);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 2, name: 'Lancement' })).toBeFocused();
  await page.getByRole('button', { name: 'Retirer l’étape…', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Retirer l’étape « Lancement » ?');
  await expect(dialog.getByRole('listitem').filter({ hasText: 'Document attendu : Lettre de mission' })).toHaveCount(1);
  await expect(dialog.getByRole('listitem').filter({ hasText: 'Document attendu : Dossier de justification' })).toHaveCount(1);
  await expect(dialog.getByRole('listitem').filter({ hasText: 'Réunion attendue : Comité de lancement' })).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await app.close();
});

test('les 10 parties restent atteignables d’un clic sur « Réglages avancés » (audit du 21/12, ERG-01), écrans 1024×640 et 1366×768', async () => {
  // `depliages: false` : le harnais n'ouvre rien seul ; la bascule de l'éditeur est celle du produit.
  const { app, page } = await ouvrirBrouillon(/^Copier « Méthode par phases » v/, 'Atelier réglages', { depliages: false });
  // À l'ouverture : la vue simple, qui n'a aucun onglet ; plus aucun repli dans l'éditeur.
  await expect(page.getByRole('tab')).toHaveCount(0);
  await expect(page.locator('#studio-mode-simple')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.studio-editor details.studio-more, .studio-editor details.studio-reglages')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Validation de la méthode' })).toBeVisible();
  await ouvrirReglagesDetailles(page);
  const noms = ['Général', 'Étapes', 'Champs du projet', 'Types d’éléments', 'Statuts', 'Modules', 'Règles de la méthode', 'Simulation', 'Vues', 'Tableau de bord'];
  const tablist = page.getByRole('tablist', { name: 'Parties de la méthode' });
  await expect(tablist.getByRole('tab')).toHaveText(noms);
  for (const n of noms) {
    await tablist.getByRole('tab', { name: n, exact: true }).click();
    await expect(tablist.getByRole('tab', { name: n, exact: true })).toHaveAttribute('aria-selected', 'true');
  }
  await ouvrirVueSimple(page);
  await expect(page.getByRole('tab')).toHaveCount(0);
  // Au clavier : Entrée sur « Réglages avancés » rouvre les réglages, Entrée sur « Vue simple » revient à la frise.
  await page.locator('#studio-mode-advanced').focus();
  await page.keyboard.press('Enter');
  await expect(tablist.getByRole('tab')).toHaveCount(10);
  await page.locator('#studio-mode-simple').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('tab')).toHaveCount(0);

  // Frise chargée : huit étapes de plus, dont une au libellé très long, pour que la frise doive réellement se replier.
  for (let i = 0; i < 8; i++) await page.getByRole('button', { name: 'Ajouter une étape', exact: true }).click();
  await page.getByLabel('Nom de l’étape', { exact: true }).fill('Une étape au libellé volontairement très long pour éprouver le repli de la frise sur un écran étroit');
  await expect.poll(async () => (await ordre(page)).length).toBe(11);
  const url = page.url();
  for (const [w, h] of [[1024, 640], [1366, 768]] as const) {
    await app.evaluate(({ BrowserWindow }, [cw, ch]) => {
      const win = BrowserWindow.getAllWindows()[0]!;
      win.setContentSize(cw, ch);
    }, [w, h] as const);
    await expect.poll(() => page.evaluate('window.innerWidth') as Promise<number>).toBeLessThanOrEqual(w);
    // C'est `.content` qui défile, pas le document : on mesure ses dimensions et celles de la frise, sans rien faire défiler
    // (un défilement mettrait n'importe quel bouton « en vue » et masquerait le débordement).
    const mesure = (await page.evaluate(`(() => {
      const c = document.querySelector('.content');
      const f = document.querySelector('section.studio-frise');
      const boutons = Array.from(f.querySelectorAll('.studio-frise-button, .studio-frise-actions button')).map((b) => { const r = b.getBoundingClientRect(); return { nom: b.textContent.trim().slice(0, 30), gauche: r.left, droite: r.right }; });
      return { contenu: c.scrollWidth - c.clientWidth, document: document.documentElement.scrollWidth - document.documentElement.clientWidth, frise: f.scrollWidth - f.clientWidth, largeur: window.innerWidth, boutons };
    })()`)) as { contenu: number; document: number; frise: number; largeur: number; boutons: { nom: string; gauche: number; droite: number }[] };
    expect(mesure.contenu, `${w}×${h} : .content défile horizontalement`).toBeLessThanOrEqual(1);
    expect(mesure.document, `${w}×${h} : le document défile horizontalement`).toBeLessThanOrEqual(1);
    expect(mesure.frise, `${w}×${h} : la frise déborde de son cadre`).toBeLessThanOrEqual(1);
    expect(mesure.boutons.length).toBeGreaterThanOrEqual(11 + 4);
    for (const b of mesure.boutons) {
      expect(b.gauche, `« ${b.nom} » à ${w}×${h} : coupé à gauche`).toBeGreaterThanOrEqual(0);
      expect(b.droite, `« ${b.nom} » à ${w}×${h} : coupé à droite`).toBeLessThanOrEqual(mesure.largeur + 1);
    }
  }
  expect(url).toBe(page.url());
  await app.close();
});

/* ------------------------------------------------------------------ Relance 1 (D-158) : essais rouges d'abord */

// Partie « Étapes » : une seule fiche est rendue ; on ouvre chaque étape de la liste, l'une après l'autre, pour lire sa clé.
const cles = async (page: Page) => {
  const boutons = page.getByRole('navigation', { name: 'Étapes et réglages communs' }).locator('ol.studio-phases button');
  const n = await boutons.count();
  const lues: string[] = [];
  for (let i = 0; i < n; i++) {
    await boutons.nth(i).click();
    await expect(boutons.nth(i)).toHaveAttribute('aria-current', 'true');
    lues.push((await page.locator('#studio-phases code.studio-key').textContent()) ?? '');
  }
  return lues;
};
const actif = (page: Page) =>
  page.evaluate(() => {
    const d = (globalThis as unknown as { document: { activeElement: { tagName: string; textContent: string | null; closest(s: string): unknown } | null } }).document;
    const a = d.activeElement;
    return { tag: a?.tagName ?? '', texte: (a?.textContent ?? '').replace(/\s+/g, ' ').trim(), dansFrise: !!a?.closest('section.studio-frise') };
  });

test('point 1 — l’onglet « Phases » ne reprend pas la clé d’une étape retirée dans la frise (ARB-I-12)', async () => {
  const { app, page } = await ouvrirBrouillon(/^Copier « Méthode par phases » v/, 'Atelier clés onglet');
  await tabUntilFocused(page, frise(page).getByRole('button', { name: /^3\. Clôture/ }), 120);
  await page.keyboard.press('Enter');
  await activer(page, 'Retirer l’étape…');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect.poll(() => ordre(page)).toHaveLength(2);
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Étapes', exact: true }).click();
  await page.getByLabel('Libellé de la nouvelle étape').fill('Clôture');
  await page.getByRole('button', { name: 'Ajouter l’étape' }).click();
  const k = await cles(page);
  expect(k).toHaveLength(3);
  expect(k[2], 'la clé de l’étape 1.0.0 « cloture » ne doit pas être reprise').not.toBe('cloture');
  await app.close();
});

test('point 4 — une étape neuve ne reprend pas la clé d’une étape retirée pendant la session', async () => {
  const { app, page } = await ouvrirBrouillon(/^Copier « Méthode par phases » v/, 'Atelier clés retirées');
  await activer(page, 'Ajouter une étape');
  await expect(page.getByLabel('Nom de l’étape', { exact: true })).toHaveValue('Étape 4');
  await activer(page, 'Retirer l’étape…');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect.poll(() => ordre(page)).toHaveLength(3);
  await activer(page, 'Ajouter une étape');
  await expect(page.getByLabel('Nom de l’étape', { exact: true })).toHaveValue('Étape 4');
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Étapes', exact: true }).click();
  const k = await cles(page);
  expect(k).toHaveLength(4);
  expect(k[3]).not.toBe('etape_4');
  await app.close();
});

test('point 2 — « Annuler le retrait » ne ment jamais : clé reprise entre-temps, l’étape revient quand même', async () => {
  const { app, page } = await ouvrirBrouillon(/^Copier « Méthode par phases » v/, 'Atelier annulation');
  await tabUntilFocused(page, frise(page).getByRole('button', { name: /^2\. Réalisation/ }), 120);
  await page.keyboard.press('Enter');
  await activer(page, 'Retirer l’étape…');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect.poll(() => ordre(page)).toHaveLength(2);
  // Une autre étape reprend la clé « realisation » par l'onglet « Phases » (cas que ARB-I-12 écarte aujourd'hui ; ici on force la clé par le nom).
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Étapes', exact: true }).click();
  await page.getByLabel('Libellé de la nouvelle étape').fill('Réalisation');
  await page.getByRole('button', { name: 'Ajouter l’étape' }).click();
  await ouvrirVueSimple(page);
  await expect.poll(() => ordre(page)).toHaveLength(3);
  const avant = await ordre(page);
  await activer(page, 'Annuler le retrait');
  // Soit l'étape est revenue, soit le bandeau reste et dit pourquoi : jamais d'annonce fausse ni de bandeau effacé sans effet.
  const apres = await ordre(page);
  const revenue = apres.length === avant.length + 1;
  const bandeau = await page.locator('.studio-undo').count();
  expect(revenue || bandeau > 0, 'ni étape remise ni bandeau conservé : le retrait est perdu sans avertissement').toBe(true);
  if (revenue) await expect(annonce(page)).toContainText('Retrait annulé');
  await app.close();
});

test('point 5 — vue simple : ni clé de méthode, ni message de validation avec chemin technique', async () => {
  const { app, page } = await ouvrirBrouillon(/^Copier « Méthode par phases » v/, 'Atelier vue simple', { depliages: false });
  await expect(page.locator('#studio-mode-simple')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('code')).toHaveCount(0);
  // Une erreur de validation : nom vide (dans les réglages), puis retour à la vue simple.
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Général', exact: true }).click();
  await page.getByLabel('Nom de la méthode').fill('');
  await expect(page.locator('.studio-validation.has-errors')).toBeVisible();
  await ouvrirVueSimple(page);
  const zone = page.getByRole('region', { name: 'Validation de la méthode' });
  await expect(zone).toContainText(/\d+ problèmes? détectés?\s: [1-9]\d* bloquants?/);
  expect(await zone.innerText()).not.toMatch(/\([a-zA-Z][\w.[\]]*\)/);
  await expect(page.locator('code')).toHaveCount(0);
  await app.close();
});

test('point 6a — Alt + flèche sans effet en première position ne vole pas le focus au rendu suivant', async () => {
  const { app, page } = await ouvrirBrouillon(/^Copier « Méthode par phases » v/, 'Atelier focus a');
  await tabUntilFocused(page, frise(page).getByRole('button', { name: /^1\. Cadrage/ }), 120);
  await page.keyboard.press('Alt+ArrowLeft');
  const champ = page.getByLabel('Nom de l’étape', { exact: true });
  await tabUntilFocused(page, champ, 40);
  await page.keyboard.press('End'); // Tab sélectionne le texte du champ : la frappe le remplacerait
  await page.keyboard.type('x');
  await expect(champ).toHaveValue('Cadragex');
  await expect(champ).toBeFocused();
  await app.close();
});

test('point 6b — « Déplacer plus tard » devenu inutile rend le focus à un contrôle présent', async () => {
  const { app, page } = await ouvrirBrouillon(/^Copier « Méthode par phases » v/, 'Atelier focus b');
  await tabUntilFocused(page, frise(page).getByRole('button', { name: /^2\. Réalisation/ }), 120);
  await page.keyboard.press('Enter');
  await activer(page, 'Déplacer l’étape plus tard');
  await expect.poll(() => ordre(page)).toEqual(['1. Cadrage', '2. Clôture', '3. Réalisation']);
  const a = await actif(page);
  expect(a.tag, 'le focus est tombé sur la page').not.toBe('BODY');
  expect(a.dansFrise).toBe(true);
  await app.close();
});

test('point 6c — retrait de la seule étape : focus à un contrôle présent ; annuler le retrait rend le focus à l’étape', async () => {
  const { app, page } = await ouvrirBrouillon('Copier « Méthode simple » v1.3.0', 'Atelier focus c');
  await activer(page, 'Ajouter une étape');
  await page.keyboard.type('Seule');
  await activer(page, 'Retirer l’étape…');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => ordre(page)).toEqual([]);
  expect((await actif(page)).tag, 'le focus est tombé sur la page').not.toBe('BODY');
  await activer(page, 'Annuler le retrait');
  await expect(frise(page).getByRole('button', { name: '1. Seule', exact: true })).toBeFocused();
  await app.close();
});

test('point 7 — deux annonces identiques de suite sont chacune relues (région live modifiée à chaque geste)', async () => {
  const { app, page } = await ouvrirBrouillon('Copier « Méthode simple » v1.3.0', 'Atelier annonces');
  for (const nom of ['A', 'B']) {
    await activer(page, 'Ajouter une étape');
    await page.keyboard.type(nom);
  }
  await page.evaluate(() => {
    const g = globalThis as unknown as { document: { querySelector(s: string): { textContent: string | null } | null }; MutationObserver: new (f: () => void) => { observe(n: unknown, o: unknown): void }; __annonces: string[] };
    const el = g.document.querySelector('section.studio-frise [role="status"]')!;
    g.__annonces = [];
    new g.MutationObserver(() => g.__annonces.push(el.textContent ?? '')).observe(el, { childList: true, characterData: true, subtree: true });
  });
  const lire = () => page.evaluate(() => (globalThis as unknown as { __annonces: string[] }).__annonces.filter((t) => t === 'Étape déplacée en position 2 sur 2').length);
  await tabUntilFocused(page, frise(page).getByRole('button', { name: '1. A', exact: true }), 120);
  await page.keyboard.press('Alt+ArrowRight');
  await expect.poll(lire).toBe(1);
  await tabUntilFocused(page, frise(page).getByRole('button', { name: '1. B', exact: true }), 120);
  await page.keyboard.press('Alt+ArrowRight');
  await expect.poll(lire, 'la seconde annonce identique n’a pas été relue').toBe(2);
  await app.close();
});
