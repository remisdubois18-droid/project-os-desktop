/**
 * D-1313 à D-1316 — clavier et lecture à voix haute : le clavier suit l'écran qui s'ouvre, une confirmation dit sa conséquence, une carte dit
 * son échéance, une annonce n'est faite qu'une fois, le clavier reste visible sur une barre en retard, une fenêtre reste lisible à 400 %.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

/** Ce que dit un élément après son nom : le texte des éléments qui le décrivent, comme le lit un lecteur d'écran. */
const description = (page: Page, selecteur: string): Promise<string> =>
  page.evaluate(`(() => {
    const lire = (n) => n.nodeType === 3 ? n.textContent : n.nodeType !== 1 || n.getAttribute('aria-hidden') === 'true' ? '' : [...n.childNodes].map(lire).join('');
    const el = document.querySelector(${JSON.stringify(selecteur)});
    return (el.getAttribute('aria-describedby') || '').split(' ').map((id) => { const d = document.getElementById(id); return d ? lire(d).replace(/\\s+/g, ' ').trim() : ''; }).filter(Boolean).join(' | ');
  })()`) as Promise<string>;

/** Niveaux de titre de l'écran, dans l'ordre, et titres vides. */
const titres = (page: Page): Promise<{ niveau: number; texte: string }[]> =>
  page.evaluate(`[...document.querySelectorAll('main :is(h1,h2,h3,h4,h5,h6,[role="heading"])')].filter((h) => h.checkVisibility()).map((h) => ({ niveau: Number(h.getAttribute('aria-level') || h.tagName.slice(1)), texte: h.textContent.trim() }))`) as Promise<{ niveau: number; texte: string }[]>;

test('le clavier et la lecture à voix haute suivent les écrans', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    // 1. Mot de passe : l'erreur est reliée à son champ. Elle n'est annoncée à part que si le curseur y était déjà.
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace clavier');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace clavier'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('autre-chiffrement');
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('#ws-password2')).toBeFocused();
    expect(await description(page, '#ws-password2')).toContain('ne sont pas identiques');
    await expect(page.locator('#ws-password2-error')).not.toHaveAttribute('role', 'alert');
    await page.keyboard.press('Enter');
    await expect(page.locator('#ws-password2-error')).toHaveAttribute('role', 'alert');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.locator('#ws-password2').press('Enter');

    // 2. L'Espace de travail s'ouvre : le clavier est sur son titre, sans cadre ; Tab continue dans l'écran.
    const titre = page.locator('main h1').first();
    await expect(titre).toHaveText('Mon travail');
    await expect(titre).toBeFocused();
    expect(await page.evaluate(`getComputedStyle(document.activeElement).outlineStyle`)).toBe('none');
    // L'écran a fini de lire ses données : avant, il n'a rien où aller.
    await expect(page.locator('main .spinner')).toHaveCount(0);
    await expect(page.locator('main').getByRole('button').first()).toBeVisible();
    await page.keyboard.press('Tab');
    expect(await page.evaluate(`!!document.activeElement.closest('main') && document.activeElement !== document.querySelector('main')`)).toBe(true);

    const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Projet clavier', methodKey: 'builtin.simple', fields: {} });
    await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Préparer la recette', fields: { responsable: 'Camille Test', debut: addDays(isoToday(), -9), echeance: addDays(isoToday(), -4), priorite: 'haute' } });

    // 3. Ouvrir un projet au clavier.
    await rubrique(page, 'Projets');
    await page.locator('.project-card', { hasText: 'Projet clavier' }).first().focus();
    await page.keyboard.press('Enter');
    await expect(titre).toContainText('Projet clavier');
    await expect(titre).toBeFocused();

    // 4. La carte du Kanban dit son échéance, son retard et sa priorité ; la colonne dit les deux gestes ; un menu ouvert a un nom.
    await ongletProjet(page, 'Kanban', { exact: true });
    const carte = page.locator('.kanban-card', { hasText: 'Préparer la recette' });
    await expect(carte).toBeVisible();
    const dit = await description(page, '.kanban-card-open');
    expect(dit).toMatch(/Échéance \d\d\/\d\d\/\d{4} \| En retard \| Priorité Haute/);
    await expect(page.locator('#kanban-col-hint')).toContainText('Alt + flèche déplace la carte');
    await carte.getByTestId('kanban-card-menu').click();
    await expect(page.getByRole('menu')).toHaveAttribute('aria-labelledby', /.+/);
    await expect(page.getByRole('menu')).toHaveAccessibleName(/.+/);
    await page.keyboard.press('Escape');

    // 5. Une fiche s'ouvre sur son titre ; une touche n'y change rien ; Tab va à sa première commande.
    await carte.locator('.kanban-card-open').focus();
    await page.keyboard.press('Enter');
    const fiche = page.getByRole('dialog');
    await expect(fiche.locator('.modal-header h2')).toBeFocused();
    await page.keyboard.type('x');
    await expect(fiche.locator('#item-title')).toHaveValue('Préparer la recette');
    await page.keyboard.press('Shift+Tab');
    expect(await page.evaluate(`!!document.activeElement.closest('[role="dialog"]')`)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(fiche).toHaveCount(0);
    await expect(carte.locator('.kanban-card-open')).toBeFocused();

    // 6. « Quitter sans enregistrer ? » : la conséquence est dite avec le titre.
    await page.keyboard.press('Control+n');
    const creation = page.getByRole('dialog');
    await creation.locator('#item-title').fill('Une saisie');
    await page.keyboard.press('Escape');
    const question = page.getByRole('dialog', { name: /Quitter sans enregistrer/ });
    await expect(question).toBeVisible();
    await expect(question).toHaveAccessibleDescription(/enregistr/);
    await question.getByRole('button').last().click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // 7. Frise : le contour du clavier se voit sur une barre en retard.
    await ongletProjet(page, 'Planning', { exact: true });
    const barre = page.locator('.timeline-bar.is-overdue').first();
    await expect(barre).toBeVisible();
    await page.keyboard.press('Tab');
    await barre.focus();
    expect(await page.evaluate(`(() => { const c = getComputedStyle(document.activeElement); return c.outlineStyle + ' ' + c.outlineWidth; })()`)).toBe('solid 2px');

    // 8. Calendrier : le mois n'est pas annoncé à l'ouverture, il l'est quand il change.
    await ongletProjet(page, 'Calendrier', { exact: true });
    const mois = page.locator('.calendar-title');
    await expect(mois).toHaveAttribute('aria-live', 'off');
    await expect(mois).toHaveAttribute('aria-live', 'polite');

    // 9. Écrans ouverts à l'intérieur d'un projet : assistant d'import, puis schéma neuf.
    await ongletProjet(page, 'Imports', { exact: true });
    await page.getByRole('button', { name: 'Importer un fichier…' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: /^1\. Projet/ })).toBeFocused();
    await ongletProjet(page, 'Schémas', { exact: true });
    await page.getByTestId('diagram-new').click();
    await page.getByRole('dialog').getByLabel('Titre du schéma').fill('Carte de la recette');
    await page.keyboard.press('Enter');
    await expect(page.locator('.diagrams-toolbar-title')).toHaveText('Carte de la recette');
    await expect(page.locator('.diagrams-toolbar-title')).toBeFocused();

    // 10. Titres dans l'ordre, aucun vide, blocs repliés ouverts.
    for (const nom of ['Liste des personnes', 'Mes jours de travail', 'Extensions', 'Types de fichiers lus']) {
      await rubrique(page, nom);
      await expect(titre).toHaveText(nom);
      await expect(page.locator('main .spinner')).toHaveCount(0);
      await page.evaluate(`document.querySelectorAll('main details').forEach((d) => { d.open = true; })`);
      const vus = await titres(page);
      expect.soft(vus.filter((t) => t.texte === ''), `${nom} : titres vides`).toEqual([]);
      expect.soft(vus.filter((t, i) => i > 0 && t.niveau > vus[i - 1]!.niveau + 1), `${nom} : ${vus.map((t) => `${t.niveau} ${t.texte}`).join(', ')}`).toEqual([]);
    }

    // 11. À 400 %, toute la fenêtre de création défile : le titre s'en va, le contenu a toute la hauteur.
    await rubrique(page, 'Projets');
    await page.locator('.project-card', { hasText: 'Projet clavier' }).first().click();
    await ongletProjet(page, 'Kanban', { exact: true });
    await page.keyboard.press('Control+n');
    await expect(page.locator('#item-title')).toBeFocused();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.setZoomFactor(4));
    const mesure = () => page.evaluate(`(() => { const d = document.querySelector('[role="dialog"]'); const b = d.querySelector('.modal-body'); return { page: innerHeight, defile: getComputedStyle(d).overflowY, reste: d.scrollHeight - d.clientHeight, contenu: b.scrollHeight - b.clientHeight }; })()`) as Promise<{ page: number; defile: string; reste: number; contenu: number }>;
    await expect.poll(async () => (await mesure()).page).toBeLessThan(320);
    const vu = await mesure();
    expect(vu.defile).toBe('auto');
    expect(vu.reste).toBeGreaterThan(100);
    expect(vu.contenu).toBeLessThanOrEqual(1);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.setZoomFactor(1));
  } finally {
    await app.close();
  }
});
