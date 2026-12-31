/**
 * Relecture d'ensemble de la version 2, deuxième série, dans l'application assemblée : gomme (documents-22), tâche reliée et double
 * clic (documents-23), couloirs et recadrage (documents-24), « Rétablir » (documents-25), écriture ouverte d'un clic (documents-26),
 * image lisible en thème sombre (acces-9).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { AnyDiagramModel } from '../../src/core/diagrams';
import { launch, sandbox, shot, type Sandbox } from './app';
import { nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { ajouterDocument } from './helpers/documents';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

async function projet(s: Sandbox) {
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace seul');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace seul'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await nouveauProjet(page);
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Portail');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Portail/ })).toBeVisible();
  const project = (await api<{ id: string; name: string }[]>(page, 'projects.list')).find((p) => p.name === 'Portail')!;
  const task = await api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Rédiger les pages' });
  const schema = (title: string, content: AnyDiagramModel) => api(page, 'documents.createDiagram', { projectId: project.id, typeKey: 'document', title, content });
  return { app, page, projectId: project.id, taskId: task.id, schema };
}
const ouvrirSchema = async (page: Page, title: string) => {
  await ongletProjet(page, 'Schémas');
  await page.locator('.diagrams-row', { hasText: title }).click();
};

test('tableau blanc : la gomme a une marge et se glisse, un geste s’annule en une fois ; note reliée à une tâche', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page, taskId, schema } = await projet(s);
  const line = (id: string, y: number) => ({ id, color: 'blue' as const, width: 'medium' as const, points: [0, y, 300, y] });
  await schema('Atelier', { schemaVersion: 2, kind: 'whiteboard', nodes: [{ id: 'n1', label: 'Pages', shape: 'note', x: -100, y: -220, itemId: taskId }, { id: 'n2', label: 'Fin', shape: 'text', x: 340, y: 200 }], edges: [], strokes: [line('t1', 0), line('t2', 60), line('t3', 120)] });
  await ouvrirSchema(page, 'Atelier');
  const strokes = page.locator('[data-whiteboard-stroke]');
  await expect(strokes).toHaveCount(3);
  await page.getByTestId('whiteboard-tool-eraser').click();
  await page.getByTestId('whiteboard-canvas').scrollIntoViewIfNeeded();
  // Cinq pixels à côté du trait : la marge suffit.
  const at = (await page.locator('[data-whiteboard-stroke="t1"]').boundingBox())!;
  const y = at.y + at.height / 2;
  await page.mouse.click(at.x + at.width / 2, y - 5);
  await expect(strokes).toHaveCount(2);
  await page.getByTestId('diagram-undo').click();
  await expect(strokes).toHaveCount(3);
  // Un glisser rapide en travers retire les trois ; « Annuler » les rend d'un coup.
  const last = (await page.locator('[data-whiteboard-stroke="t3"]').boundingBox())!;
  await page.mouse.move(at.x + 40, y - 30);
  await page.mouse.down();
  await page.mouse.move(at.x + 40, last.y + 30, { steps: 2 });
  await page.mouse.up();
  await expect(strokes).toHaveCount(0);
  await page.getByTestId('diagram-undo').click();
  await expect(strokes).toHaveCount(3);
  // Double clic : le texte passe en saisie ; la tâche s'ouvre d'un bouton.
  await page.getByTestId('whiteboard-tool-select').click();
  await page.locator('[data-whiteboard-node="n1"]').dblclick();
  await expect(page.locator('#whiteboard-element-text')).toBeFocused();
  await page.keyboard.press('Control+s');
  await expect(page.getByTestId('diagram-announce')).toHaveText(/Version 2 /);
  await page.getByTestId('whiteboard-open-task').click();
  await expect(page.getByRole('dialog')).toContainText('Rédiger les pages');
  await app.close();
});

test('procédure : couloir en double refusé, couloir vide dessiné, tout reste visible après la disposition, « Rétablir »', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page, taskId, schema } = await projet(s);
  await schema('Demande', {
    schemaVersion: 1,
    kind: 'procedure',
    lanes: [{ id: 'l1', label: 'Direction' }, { id: 'l2', label: 'Accueil' }],
    nodes: ['Recevoir', 'Instruire', 'Décider', 'Notifier', 'Classer'].map((label, i) => ({ id: `s${i}`, label, shape: 'step', x: i * 30, y: i * 90, lane: i % 2 ? 'l1' : 'l2', ...(i === 0 ? { itemId: taskId } : {}) })),
    edges: [0, 1, 2, 3].map((i) => ({ from: `s${i}`, to: `s${i + 1}` })),
  });
  await ouvrirSchema(page, 'Demande');
  const canvas = page.getByTestId('diagram-canvas');
  // Des étapes qui alternent entre deux acteurs dessinent plusieurs bandes par acteur (D-1423) : les acteurs se comptent par leur nom.
  const acteurs = async () => [...new Set(await canvas.locator('.diagram-lane__header').allInnerTexts())].length;
  await expect(canvas.locator('[data-diagram-node]')).toHaveCount(5);
  await page.locator('#diagrams-lane-new').fill('direction');
  await page.getByTestId('diagram-lane-add').click();
  await expect(page.getByTestId('diagram-announce')).toHaveText('Un couloir « direction » existe déjà. Donnez un autre nom.');
  await expect(page.locator('#diagrams-lane-new')).toHaveValue('direction');
  await page.locator('#diagrams-lane-new').fill('Service vide');
  await page.getByTestId('diagram-lane-add').click();
  await expect(canvas.locator('.diagram-lane', { hasText: 'Service vide' })).toBeVisible();
  await page.getByTestId('diagram-layout').click();
  // Le nom de chaque couloir tient dans le dessin. Un acteur peut avoir plusieurs bandes : toutes se lisent.
  await expect
    .poll(async () => {
      const frame = (await canvas.boundingBox())!;
      // Lus d'un seul coup : la disposition peut retirer une bande entre deux lectures, et mesurer une bande partie attendrait sans fin.
      const heads = await canvas.locator('.diagram-lane__header').evaluateAll((all) => all.map((h) => {
        const { x, y, height } = h.getBoundingClientRect();
        return { nom: h.textContent ?? '', b: { x, y, height } };
      }));
      const dehors = heads.filter(({ b }) => b.height === 0 || b.x < frame.x || b.y < frame.y || b.y + b.height > frame.y + frame.height);
      return { acteurs: new Set(heads.map((h) => h.nom)).size, dehors: dehors.map((d) => JSON.stringify({ ...d, frame })) };
    })
    .toEqual({ acteurs: 3, dehors: [] });
  await shot(page, 'relecture-procedure-couloirs');
  // Annuler, rétablir ; au clavier aussi.
  await page.getByTestId('diagram-undo').click();
  await page.getByTestId('diagram-undo').click();
  await expect.poll(acteurs).toBe(2);
  await page.getByTestId('diagram-redo').click();
  await expect.poll(acteurs).toBe(3);
  await page.getByTestId('diagram-plan').focus();
  await page.keyboard.press('Control+Z');
  await expect.poll(acteurs).toBe(2);
  await page.keyboard.press('Control+Y');
  await expect.poll(acteurs).toBe(3);
  // Double clic sur une étape ; panneau en mots de la procédure ; la tâche s'ouvre.
  // Le dessin vient d'être recadré (50 ms après le changement) : le double clic se refait s'il est tombé à côté.
  await expect(async () => {
    await canvas.locator('[data-diagram-node="s1"]').dblclick();
    await expect(page.locator('#diagrams-node-label')).toBeFocused({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await expect(page.getByTestId('diagram-node-panel')).toContainText('L’étape désigne une tâche du projet');
  await expect(page.getByTestId('diagram-node-panel')).not.toContainText('branche');
  await canvas.locator('[data-diagram-node="s0"]').click();
  await page.getByTestId('diagram-node-panel').scrollIntoViewIfNeeded();
  await shot(page, 'relecture-procedure-panneau');
  await page.getByTestId('diagram-save').click();
  await expect(page.getByTestId('diagram-editor')).toHaveAttribute('data-dirty', 'false');
  await page.getByTestId('diagram-open-task').click();
  await expect(page.getByRole('dialog')).toContainText('Rédiger les pages');
  await app.close();
});

test('page Word : « Modifier dans Project OS » écrit tout de suite, puis la version enregistrée se lit ; image lisible en thème sombre', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await projet(s);
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await ajouterDocument(page, 'Écrire une page');
  const dialog = page.getByRole('dialog', { name: 'Écrire une page' });
  await dialog.getByLabel('Titre de la page').fill('Choix du portail');
  await dialog.getByRole('button', { name: 'Créer la page' }).click();
  const input = page.getByTestId('page-input');
  await expect(input).toBeFocused();
  // Image à traits noirs sur fond transparent, dessinée ici.
  const png = await page.evaluate<string>(`(() => {
    const c = Object.assign(document.createElement('canvas'), { width: 200, height: 80 });
    const g = c.getContext('2d');
    g.lineWidth = 6;
    g.strokeRect(10, 10, 180, 60);
    return c.toDataURL('image/png').split(',')[1];
  })()`);
  await page.getByTestId('page-picture-file').setInputFiles({ name: 'schema.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(page.locator('.page-picture')).toBeVisible();
  await page.getByTestId('native-save').click();
  const editor = page.getByTestId('native-editor');
  await expect(editor).toHaveAttribute('data-native-mode', 'read');
  await page.evaluate(`document.documentElement.setAttribute('data-theme', 'dark')`);
  await expect(page.locator('.page-picture').first()).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await shot(page, 'relecture-image-sombre');
  // Un seul bouton de ce nom à la fois, et il mène droit à l'écriture.
  await editor.getByRole('button', { name: 'Fermer', exact: true }).click();
  await expect(editor).toHaveCount(0);
  const edit = page.getByRole('button', { name: 'Modifier dans Project OS', exact: true });
  await expect(edit).toHaveCount(1);
  await edit.click();
  await expect(input).toBeFocused();
  await expect(edit).toHaveCount(0);
  await page.keyboard.type('Suite. ');
  // Pendant l'écriture, la liste des versions est masquée : rien ne remplace le texte en cours.
  await expect(page.getByTestId('document-version-menu').first()).toBeHidden();
  await page.getByTestId('native-save').click();
  await expect(editor).toHaveAttribute('data-native-mode', 'read');
  await expect(edit).toHaveCount(1);
  await app.close();
});
