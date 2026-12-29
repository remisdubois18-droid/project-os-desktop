/**
 * D-1175 — flèches à angle droit, sur le produit construit : toutes d'un geste, une seule, annuler, enregistrer, exporter, rouvrir.
 */
import { expect, test, type Page } from '@playwright/test';
import { copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

const api = <T>(page: Page, method: string, params: unknown): Promise<T> =>
  page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${r.error.code} ${r.error.message}`);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;

test('toutes les flèches, puis une seule ; enregistrer, exporter, rouvrir', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.getByLabel('Nom de l’Espace de travail').fill('Schémas');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Schemas'));
  await page.getByLabel('Votre nom').fill('Camille Roy');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Guichet unique');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Guichet unique')!.id;
  await ongletProjet(page, 'Schémas', { exact: true });

  const dialog = page.getByRole('dialog', { name: 'Nouveau schéma' });
  const plan = page.getByTestId('diagram-plan');
  const canvas = page.getByTestId('diagram-canvas');
  const options = plan.getByRole('option');
  const atRest = async () => {
    const place = () => canvas.locator('.react-flow__viewport').getAttribute('style');
    let before: string | null = '';
    await expect.poll(async () => { const now = await place(); const same = now === before; before = now; return same; }, { intervals: [150] }).toBe(true);
  };

  await page.getByTestId('diagram-new').click();
  await dialog.getByLabel('Titre du schéma').fill('Traitement d’une demande');
  await dialog.getByRole('radio', { name: /Procédure/ }).check();
  const start = dialog.getByTestId('diagram-procedure-start');
  await start.getByText('Partir d’un tableau d’étapes').click();
  await start.getByLabel('Tableau copié d’Excel').fill('N°\tÉtape\tActeur\tSuite\n1\tRecevoir la demande\tAccueil\t\n2\tDossier complet ?\tInstruction\tOui : 4 ; Non : 3\n3\tDemander les pièces\tAccueil\t2\n4\tRépondre\tInstruction\tFin');
  await start.getByTestId('diagram-steps-take').click();
  await expect(start.getByRole('status')).toContainText('4 étapes reprises, 4 flèches, 2 couloirs.');
  await dialog.getByRole('button', { name: 'Créer le schéma' }).click();
  await expect(options).toHaveCount(4);
  await expect(canvas.locator('.react-flow__edge')).toHaveCount(4);
  await atRest();


  // Tracés dessinés : « M… L… » ; quatre points pour une flèche coudée, chaque trait couché ou debout.
  const paths = () => canvas.locator('.diagram-edge--link .react-flow__edge-path').evaluateAll((all) => all.map((p) => p.getAttribute('d')!));
  const square = (d: string) => {
    const points = d.slice(1).split('L').map((p) => p.split(',').map(Number) as [number, number]);
    return points.every((p, k) => k === 0 || Math.abs(p[0] - points[k - 1]![0]) < 0.02 || Math.abs(p[1] - points[k - 1]![1]) < 0.02);
  };
  expect((await paths()).every(square)).toBe(false);
  const all = page.getByTestId('diagram-elbow');
  await expect(all).toHaveAttribute('aria-pressed', 'false');
  await all.click();
  await expect(all).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('diagram-announce')).toContainText('Toutes les flèches sont à angle droit');
  await expect.poll(async () => (await paths()).every(square)).toBe(true);
  await shot(page, 'd1175-toutes');

  // Un geste, un seul « Annuler ».
  await page.getByTestId('diagram-undo').click();
  await expect(all).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('diagram-redo').click();
  await expect(all).toHaveAttribute('aria-pressed', 'true');

  // Une seule flèche, choisie sur le dessin par son texte ; un texte en cours est gardé avec le tracé.
  const link = page.getByTestId('diagram-link-panel');
  for (const [text, to] of [['Non', 'Demander les pièces'], ['Oui', 'Répondre']] as const) {
    // Clic au point du texte, même là où une autre flèche passe dessus.
    const at = (await canvas.locator('.react-flow__edge', { hasText: text }).locator('.react-flow__edge-textwrapper').boundingBox())!;
    await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
    await expect(link).toContainText(`vers « ${to} »`);
  }
  await expect(link.getByLabel('Tracé')).toHaveValue('elbow');
  await link.getByLabel('Texte de la flèche').fill('Pas encore');
  await link.getByLabel('Tracé').selectOption('straight');
  await expect(link.getByLabel('Texte de la flèche')).toHaveValue('Pas encore');
  await expect(all).toHaveAttribute('aria-pressed', 'false');
  await shot(page, 'd1175-une-seule');
  await link.getByLabel('Tracé').selectOption('elbow');
  // Au clavier : la forme se choisit dans le plan, et sa liste de liens porte le même réglage.
  await plan.focus();
  await page.keyboard.press('Home');
  await expect(plan.getByRole('option').first()).toHaveAttribute('aria-selected', 'true');
  const route = page.getByTestId('diagram-node-panel').getByRole('combobox', { name: /^Tracé du lien vers/ });
  await route.focus();
  await page.keyboard.press('Home');
  await expect(route).toHaveValue('straight');
  await expect(all).toHaveAttribute('aria-pressed', 'false');
  await shot(page, 'd1175-liens');
  await route.selectOption('elbow');
  await expect(plan.getByRole('option').first()).toHaveAttribute('aria-selected', 'true');
  await page.getByTestId('diagram-save').click();
  await expect(page.getByTestId('diagram-editor')).toHaveAttribute('data-dirty', 'false');
  const drawn = await paths();

  // Enregistré au format 3 ; rouvert à l'identique ; l'export porte les mêmes traits coudés.
  const [doc] = (await api<{ item: { id: string } }[]>(page, 'documents.list', { projectId })).slice(-1);
  const read = await api<{ content: { schemaVersion: number; edges: { route?: string }[] } }>(page, 'documents.readDiagram', { documentId: doc!.item.id });
  expect([read.content.schemaVersion, read.content.edges.every((e) => e.route === 'elbow')]).toEqual([3, true]);
  const file = join(s.workspaces, 'angle.svg');
  await api(page, 'documents.exportDiagram', { documentId: doc!.item.id, format: 'svg', targetPath: file });
  expect(readFileSync(file, 'utf8')).toMatch(/<path d="M[^"]+L[^"]+L[^"]+L[^"]+" fill="none"/);
  copyFileSync(file, test.info().outputPath('angle.svg'));
  await page.getByTestId('diagram-close').click();
  await page.getByText('Traitement d’une demande').first().click();
  await expect(canvas.locator('.react-flow__edge')).toHaveCount(4);
  await expect.poll(paths).toEqual(drawn);
  expect(errors).toEqual([]);
  await app.close();
});
