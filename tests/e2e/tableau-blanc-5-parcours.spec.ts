/**
 * TABLEAU-BLANC TB-5 (UC-27, UC-16) — parcours du tableau blanc sur le produit construit : onglet « Schémas » (par
 * `ongletProjet`), création d'un « Tableau blanc » (rangé en version 1, format 2), note posée **au clavier** sur deux lignes,
 * tracé **à la souris** avec le crayon, enregistrement en nouvelle version, réouverture (même contenu, par le plan et par la
 * lecture du service), version suivante après une modification ; boutons de zoom en français, thème sombre ; exports sans
 * `.vsdx` ; collage d'une image et dépôt d'un fichier refusés ; **aucune requête hors du poste**, **aucune violation de la
 * politique de contenu**, **aucune erreur dans la console**.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, type Sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';
import { menuExporter } from './helpers/schemas';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${r.error.code} ${r.error.message}`);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}
type Model = { schemaVersion: number; kind: string; nodes: { id: string; label: string; shape: string; x: number; y: number }[]; edges: unknown[]; strokes: { id: string; color: string; width: string; points: number[] }[] };
type Reading = { version: number; latestVersion: number; content: Model; outline: string };

/** Relève toute requête de la fenêtre, toute violation de la politique de contenu et toute erreur de console. */
async function watch(page: Page): Promise<{ requests: string[]; errors: string[]; violations(): Promise<string[]> }> {
  const requests: string[] = [];
  const errors: string[] = [];
  page.context().on('request', (r) => requests.push(r.url()));
  page.on('request', (r) => requests.push(r.url()));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.evaluate(() => {
    const g = globalThis as unknown as { __csp: string[]; document: { addEventListener(t: string, f: (e: { blockedURI: string; violatedDirective: string }) => void): void } };
    g.__csp = [];
    g.document.addEventListener('securitypolicyviolation', (e) => g.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  return { requests, errors, violations: () => page.evaluate(() => (globalThis as unknown as { __csp: string[] }).__csp) };
}

async function openProject(page: Page, s: Sandbox, name: string): Promise<string> {
  await page.getByLabel('Nom de l’Espace de travail').fill('Tableau blanc');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'TableauBlanc'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  return (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === name)!.id;
}

test('tableau blanc : créer, poser une note au clavier, dessiner à la souris, enregistrer, rouvrir, nouvelle version ; collage refusé ; aucun réseau', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const seen = await watch(page);
  const projectId = await openProject(page, s, 'Atelier de quartier');

  // Onglet « Schémas » ; création d'un tableau blanc (troisième sorte, la carte d'idées reste cochée par défaut).
  await ongletProjet(page, 'Schémas', { exact: true });
  await page.getByTestId('diagram-new').click();
  const dialog = page.getByRole('dialog', { name: 'Nouveau schéma' });
  await dialog.getByLabel('Titre du schéma').fill('Atelier du lundi');
  await expect(dialog.getByRole('radio', { name: /Carte d’idées/ })).toBeChecked();
  await dialog.getByRole('radio', { name: /Tableau blanc/ }).check();
  await dialog.getByRole('button', { name: 'Créer le schéma' }).click();
  const editor = page.getByTestId('whiteboard-editor');
  await expect(editor).toBeVisible();
  await expect(editor).toHaveAttribute('data-diagram-kind', 'whiteboard');
  await expect(page.getByTestId('diagram-version')).toContainText('Tableau blanc · version 1');
  const documentId = (await api<{ item: { id: string } }[]>(page, 'documents.listDiagrams', { projectId }))[0]!.item.id;
  const first = await api<Reading>(page, 'documents.readDiagram', { documentId });
  expect(first.content).toEqual({ schemaVersion: 2, kind: 'whiteboard', nodes: [], edges: [], strokes: [] });
  expect(first.version).toBe(1);

  // Le canevas est là, avec ses boutons de zoom en français et la mention de la bibliothèque ; le crayon est dit sans clavier.
  const canvas = page.getByTestId('whiteboard-canvas');
  await expect(canvas).toHaveAttribute('aria-label', 'Dessin du tableau blanc « Atelier du lundi »');
  await expect(canvas.getByRole('button', { name: 'Agrandir' })).toBeVisible();
  await expect(canvas.getByRole('button', { name: 'Tout afficher' })).toBeVisible();
  await expect(canvas.locator('.react-flow__attribution a')).toHaveAttribute('aria-label', 'Tableau blanc dessiné avec la bibliothèque React Flow');
  await expect((await menuExporter(page)).getByTestId('diagram-export-svg')).toBeVisible();
  await expect(page.getByTestId('diagram-export-vsdx')).toHaveCount(0);
  await page.keyboard.press('Escape');
  const announce = page.getByTestId('diagram-announce');
  await expect(announce).toHaveAttribute('aria-live', 'polite');

  // --- Note au clavier : Alt + N, « Note », Entrée ; le texte est aussitôt en saisie, Entrée fait un retour à la ligne,
  // Ctrl + Entrée valide.
  await page.getByTestId('whiteboard-tool-select').focus();
  await page.keyboard.press('Alt+KeyN');
  await expect(page.getByTestId('whiteboard-tool-note')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(announce).toHaveText('« Nouvelle note » ajouté.');
  const text = page.locator('#whiteboard-element-text');
  await expect(text).toBeFocused();
  await page.keyboard.type('Appeler la banque');
  await page.keyboard.press('Enter');
  await page.keyboard.type('avant jeudi');
  await page.keyboard.press('Control+Enter');
  await expect(announce).toHaveText('« Nouvelle note » renommé en « Appeler la banque ».');
  const plan = page.getByTestId('diagram-plan');
  await expect(plan).toBeFocused();
  await expect(plan.getByRole('option')).toHaveCount(1);
  await expect(plan.getByRole('option').first()).toContainText('Note : Appeler la banque');
  await expect(plan.getByRole('option').first()).toContainText('avant jeudi');
  // À l'écran, la note est jaune (règle du noyau, comme l'export) et ses deux lignes sont là.
  const note = canvas.locator('[data-whiteboard-node="n1"]');
  await expect(note).toHaveClass(/diagram-color--yellow/);
  await expect(note.locator('.whiteboard-node__line')).toHaveText(['Appeler la banque', 'avant jeudi']);

  // --- À la souris, le même bouton prend l'outil sans rien poser ; la place se choisit dans le dessin.
  await page.getByTestId('whiteboard-tool-note').click();
  await expect(page.getByTestId('whiteboard-tool-note')).toHaveAttribute('aria-pressed', 'true');
  await expect(plan.getByRole('option')).toHaveCount(1);

  // --- Tracé à la souris avec le crayon.
  await page.getByTestId('whiteboard-tool-pen').click();
  await expect(page.getByTestId('whiteboard-tool-pen')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('whiteboard-pen-note')).toContainText('Le crayon n’a pas d’équivalent au clavier');
  const capture = page.getByTestId('whiteboard-ink-capture');
  await capture.scrollIntoViewIfNeeded(); // la zone de dessin peut commencer sous le bas de la fenêtre
  const box = (await capture.boundingBox())!;
  const x0 = box.x + box.width * 0.2;
  const y0 = box.y + box.height * 0.75;
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (let k = 1; k <= 20; k++) await page.mouse.move(x0 + k * 12, y0 - Math.round(Math.sin(k / 3) * 30));
  await page.mouse.up();
  await expect(announce).toHaveText('Tracé ajouté.');
  await expect(canvas.locator('[data-whiteboard-stroke]')).toHaveCount(1);
  await expect(page.getByTestId('diagram-plan-links')).toContainText('1 tracé à main levée, sans équivalent textuel');

  // --- Collage et dépôt d'un fichier qui n'est pas une image entière (octets PNG tronqués) : refusés, rien ne change.
  // TB-7 : un seul fichier passe maintenant à l'éditeur du tableau blanc, qui juge ses octets. Attente ancienne du dépôt :
  // « Dépôt refusé : un schéma ne reçoit ni image, ni fichier, ni contenu mis en forme. » (refus de l'éditeur des schémas).
  await page.getByTestId('whiteboard-tool-select').click();
  await plan.locator('[data-plan-node="n1"]').click();
  await text.focus();
  const pasted = await page.evaluate(`(() => {
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array([137, 80, 78, 71])], 'capture.png', { type: 'image/png' }));
    const event = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
    document.activeElement.dispatchEvent(event);
    return event.defaultPrevented;
  })()`);
  expect(pasted).toBe(true);
  await expect(announce).toHaveText('Collage refusé : seules les images PNG et JPEG sont reçues (type jugé par les octets du fichier).');
  await expect(text).toHaveValue('Appeler la banque\navant jeudi');
  const dropped = await page.evaluate(`(() => {
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array([137, 80, 78, 71])], 'capture.png', { type: 'image/png' }));
    const target = document.querySelector('[data-testid="whiteboard-canvas"]');
    const drop = new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true });
    target.dispatchEvent(drop);
    return drop.defaultPrevented;
  })()`);
  expect(dropped).toBe(true);
  await expect(announce).toHaveText('Dépôt refusé : seules les images PNG et JPEG sont reçues (type jugé par les octets du fichier).');
  await expect(canvas.locator('[data-whiteboard-node]')).toHaveCount(1);
  await expect(canvas.locator('[data-whiteboard-image]')).toHaveCount(0);

  // --- Enregistrer (Ctrl + S) : version 2, rangée par le service avec la note et le tracé.
  await plan.focus();
  await page.keyboard.press('Control+KeyS');
  await expect(announce).toHaveText('Version 2 du tableau blanc enregistrée.');
  await expect(editor).toHaveAttribute('data-dirty', 'false');
  const second = await api<Reading>(page, 'documents.readDiagram', { documentId });
  expect(second.version).toBe(2);
  expect(second.content.schemaVersion).toBe(2);
  expect(second.content.kind).toBe('whiteboard');
  expect(second.content.nodes).toEqual([expect.objectContaining({ id: 'n1', shape: 'note', label: 'Appeler la banque\navant jeudi' })]);
  expect(second.content.strokes).toHaveLength(1);
  expect(second.content.strokes[0]).toMatchObject({ id: 's1', color: 'neutral', width: 'medium' });
  expect(second.content.strokes[0]!.points.length).toBeGreaterThanOrEqual(4);
  expect(second.outline).toContain('Note : Appeler la banque');

  // --- Fermer, rouvrir : même contenu (plan, dessin), version 2.
  await page.getByTestId('diagram-close').click();
  await expect(page.getByTestId('diagrams-tab')).toBeVisible();
  await page.locator(`[data-diagram-row="${documentId}"]`).click();
  await expect(editor).toBeVisible();
  await expect(page.getByTestId('diagram-version')).toContainText('Tableau blanc · version 2');
  await expect(plan.getByRole('option')).toHaveCount(1);
  await expect(plan.getByRole('option').first()).toContainText('Note : Appeler la banque');
  await expect(canvas.locator('[data-whiteboard-stroke]')).toHaveCount(1);
  await expect(canvas.locator('[data-whiteboard-node="n1"] .whiteboard-node__line')).toHaveText(['Appeler la banque', 'avant jeudi']);

  // --- Une modification au clavier (Alt + flèche droite sur la note choisie dans le plan), puis la version suivante.
  await plan.focus();
  await page.keyboard.press('ArrowDown');
  await expect(announce).toHaveText('Note : Appeler la banque : élément 1 sur 1.');
  await page.keyboard.press('Alt+ArrowRight');
  await expect(announce).toHaveText('« Appeler la banque » déplacé vers la droite.');
  await page.keyboard.press('Control+KeyS');
  await expect(announce).toHaveText('Version 3 du tableau blanc enregistrée.');
  const third = await api<Reading>(page, 'documents.readDiagram', { documentId });
  expect(third.version).toBe(3);
  expect(third.content.nodes[0]!.x).toBe(second.content.nodes[0]!.x + 20);
  expect(third.content.strokes).toEqual(second.content.strokes);

  // Thème sombre : le canevas suit `data-theme`.
  await page.evaluate(() => ((globalThis as unknown as { document: { documentElement: { dataset: Record<string, string> } } }).document.documentElement.dataset.theme = 'dark'));
  await expect(canvas).toHaveAttribute('data-color-mode', 'dark');
  await expect(canvas.locator('.react-flow')).toHaveClass(/dark/);
  await page.evaluate(() => ((globalThis as unknown as { document: { documentElement: { dataset: Record<string, string> } } }).document.documentElement.dataset.theme = 'light'));

  // Aucune requête hors du poste, aucune violation de la politique de contenu, aucune erreur de console.
  const outside = seen.requests.filter((u) => !/^(app|data|blob|devtools|chrome-extension|about):/i.test(u));
  expect(outside).toEqual([]);
  expect(await seen.violations()).toEqual([]);
  expect(seen.errors).toEqual([]);
  await app.close();
});
