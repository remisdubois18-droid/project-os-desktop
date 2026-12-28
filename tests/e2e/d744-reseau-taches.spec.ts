/**
 * Réseau des tâches (D-744 à D-746, UC-16, UC-20) sur le produit construit : quatrième affichage du Planning, cases et flèches, enchaîner à la souris
 * avec « Annuler », retirer une flèche, chemin critique, clair et sombre mesurés par axe, puis « Garder comme schéma ». Dates fixes lointaines.
 */
import { expect, test } from '@playwright/test';
import type { Item, Link } from '../../src/core/contracts/entities';
import { launch, sandbox, shot } from './app';
import { decrire, mesurerAccessibilite } from './helpers/accessibilite';
import { ouvrirProjet } from './helpers/espaces';
import { creerMesProjets, reposer } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

test('réseau des tâches : lire, enchaîner, annuler, retirer, chemin critique, garder comme schéma', async () => {
  test.setTimeout(120_000);
  const { app, page } = await launch(sandbox());
  try {
    await creerMesProjets(page);
    const projectId = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple', fields: {} })).id;
    const tache = (title: string, debut?: string, echeance?: string) => appelPont<Item>(page, 'items.create', { projectId, typeKey: 'action', title, fields: debut ? { debut, echeance } : {} });
    const cadrer = await tache('Cadrer', '2031-10-13', '2031-10-17');
    const rediger = await tache('Rédiger', '2031-10-20', '2031-10-24');
    const maquetter = await tache('Maquetter', '2031-10-20', '2031-10-21');
    const tester = await tache('Tester', '2031-10-24', '2031-10-28');
    const idee = await tache('Idée sans date');
    const lier = (suivante: Item, attendue: Item) => appelPont<Link>(page, 'links.create', { projectId, fromId: suivante.id, toId: attendue.id, kind: 'depends_on' });
    await lier(rediger, cadrer);
    await lier(maquetter, cadrer);
    const liens = async () => (await appelPont<Link[]>(page, 'links.list', { projectId, kind: 'depends_on' })).map((l) => `${l.toId}>${l.fromId}`);

    await page.reload();
    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Planning', { exact: true });
    await page.getByRole('radiogroup', { name: 'Affichage du planning' }).getByRole('radio', { name: 'Réseau' }).check();
    const reseau = page.getByRole('region', { name: 'Réseau des tâches' });
    const caseDe = (i: Item) => reseau.locator(`[data-network-box="${i.id}"]`);
    const fleches = reseau.locator('.react-flow__edge');
    await expect(reseau.locator('[data-network-box]')).toHaveCount(5);
    await expect(fleches).toHaveCount(2);
    await expect(reseau).toContainText('Sans enchaînement (2)');
    await expect(caseDe(idee)).toContainText('Sans date');
    const boite = async (i: Item) => (await caseDe(i).boundingBox())!;
    expect((await boite(rediger)).x).toBeGreaterThan((await boite(cadrer)).x + (await boite(cadrer)).width);

    /** Tire le point de droite d'une case jusqu'au milieu d'une autre. */
    const tirer = async (de: Item, vers: Item) => {
      const point = (await caseDe(de).locator('.network-out').boundingBox())!;
      const but = await boite(vers);
      await page.mouse.move(point.x + point.width / 2, point.y + point.height / 2);
      await page.mouse.down();
      await page.mouse.move(but.x + but.width / 2, but.y + but.height / 2, { steps: 8 });
      await page.mouse.up();
    };
    // Enchaîner : la suivante est repoussée comme dans le Gantt ; un seul « Annuler » rend le lien et les dates.
    await tirer(rediger, tester);
    await expect(fleches).toHaveCount(3);
    await expect(page.getByTestId('gantt-announce')).toContainText(tester.ref);
    expect(await liens()).toContain(`${rediger.id}>${tester.id}`);
    expect((await appelPont<Item>(page, 'items.get', { id: tester.id })).fields.debut).toBe('2031-10-27');
    await shot(page, 'd744-reseau');
    await page.getByTestId('gantt-undo').click();
    await expect(page.getByTestId('gantt-announce')).toHaveText('Changement annulé.');
    await expect(fleches).toHaveCount(2);
    expect((await appelPont<Item>(page, 'items.get', { id: tester.id })).fields.debut).toBe('2031-10-24');

    // Une tâche sans date s'enchaîne aussi ; un clic sur la flèche la retire.
    await tirer(cadrer, idee);
    await expect(fleches).toHaveCount(3);
    await expect(reseau).toContainText('Sans enchaînement (1)');
    const fleche = (await reseau.locator('.react-flow__edge').last().locator('.react-flow__edge-interaction').elementHandle())!;
    const milieu = (await fleche.evaluate((el) => {
      const p = el as unknown as { getTotalLength(): number; getPointAtLength(n: number): { matrixTransform(m: unknown): { x: number; y: number } }; getScreenCTM(): unknown };
      const { x, y } = p.getPointAtLength(p.getTotalLength() * 0.9).matrixTransform(p.getScreenCTM());
      return { x, y };
    })) as { x: number; y: number };
    await page.mouse.click(milieu.x, milieu.y);
    const choisie = page.getByTestId('network-arrow');
    await expect(choisie).toContainText('attend');
    await choisie.getByRole('button', { name: 'Retirer cet enchaînement' }).click();
    await expect(fleches).toHaveCount(2);
    await page.getByTestId('gantt-undo').click();
    await expect(fleches).toHaveCount(3);

    // Le même enchaînement une seconde fois est refusé ; relâcher sur la case de départ n'ouvre rien.
    await tirer(cadrer, idee);
    await expect(page.getByTestId('gantt-announce')).toContainText('existe déjà');
    await expect(fleches).toHaveCount(3);
    await tirer(cadrer, cadrer);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // Au clavier, un lien vers une tâche sans date se change et se retire dans la liste.
    const sansDate = page.locator('.unplanned li').filter({ hasText: 'Idée sans date' }).first();
    await expect(sansDate.getByTestId('gantt-pred-text')).toContainText(cadrer.ref);
    await expect(sansDate.getByRole('button', { name: /^Changer/ })).toBeVisible();
    await expect(page.getByTestId('gantt-link-succ').locator('option', { hasText: 'Idée sans date' })).toHaveCount(1);

    // Un clic sur une case ouvre sa fiche.
    await caseDe(maquetter).click();
    await expect(page.locator('input, textarea, h1, h2, h3').filter({ hasText: 'Maquetter' }).or(page.getByRole('dialog')).first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    for (const theme of ['light', 'dark']) {
      await page.evaluate(`document.documentElement.setAttribute('data-theme', '${theme}')`);
      await reposer(page);
      const { violations } = await mesurerAccessibilite(page);
      expect(violations, decrire(violations)).toEqual([]);
    }
    await shot(page, 'd744-reseau-sombre');
    await page.evaluate(`document.documentElement.setAttribute('data-theme', 'light')`);

    // Le chemin critique seul : Tester finit en dernier.
    await page.getByTestId('gantt-critical-only').check();
    await expect(reseau.locator('[data-network-box]')).toHaveCount(1);
    await expect(caseDe(tester)).toContainText('!');
    await page.getByTestId('gantt-critical-only').uncheck();
    await expect(reseau.locator('[data-network-box]')).toHaveCount(5);

    // Le réseau devient un schéma du projet, ouvert aussitôt ; chaque case garde sa tâche.
    await page.getByTestId('gantt-more').click();
    await page.getByTestId('network-keep').click();
    await expect(page.getByTestId('diagram-canvas').locator('[data-diagram-node]')).toHaveCount(5);
    await expect(page.locator('[data-diagram-task]').first()).toContainText('Cadrer');
    const [schema] = await appelPont<{ item: Item }[]>(page, 'documents.listDiagrams', { projectId });
    expect(schema!.item.title).toMatch(/^Réseau des tâches du \d\d\/\d\d\/\d{4}$/);
  } finally {
    await app.close();
  }
});
