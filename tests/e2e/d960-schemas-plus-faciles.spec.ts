/**
 * D-960 à D-963 — dessiner plus facilement, sur le produit construit : procédure depuis un tableau collé, choix au cadre, alignement, copie et
 * collage, « + », palette glissée, texte écrit sur la flèche, contrôle. Enregistrer, rouvrir ; aucune erreur dans la fenêtre.
 */
import { expect, test, type Page } from '@playwright/test';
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

test('procédure collée, plusieurs formes, palette, flèche et contrôle', async () => {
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
  const shape = (text: string) => canvas.locator('[data-diagram-node]', { hasText: text }).first();
  const chosen = canvas.locator('[data-diagram-node][data-selected="true"]');
  const atRest = async () => {
    const place = () => canvas.locator('.react-flow__viewport').getAttribute('style');
    let before: string | null = '';
    await expect.poll(async () => { const now = await place(); const same = now === before; before = now; return same; }, { intervals: [150] }).toBe(true);
  };

  // D-963 : tableau collé, avec couloirs et réponses.
  await page.getByTestId('diagram-new').click();
  await dialog.getByLabel('Titre du schéma').fill('Traitement d’une demande');
  await dialog.getByRole('radio', { name: /Procédure/ }).check();
  const start = dialog.getByTestId('diagram-procedure-start');
  await start.getByText('Partir d’un tableau d’étapes').click();
  await start.getByLabel('Tableau copié d’Excel').fill('N°\tÉtape\tActeur\tSuite\n1\tRecevoir la demande\tAccueil\t\n2\tDossier complet ?\tInstruction\tOui : 4 ; Non : 3\n3\tDemander les pièces\tAccueil\t2\n4\tRépondre\tInstruction\tFin');
  await start.getByTestId('diagram-steps-take').click();
  await expect(start.getByRole('status')).toContainText('4 étapes reprises, 4 flèches, 2 couloirs.');
  await shot(page, 'd963-tableau-colle');
  await dialog.getByRole('button', { name: 'Créer le schéma' }).click();
  await expect(options).toHaveCount(4);
  await expect(canvas.locator('.react-flow__edge')).toHaveCount(4);
  await atRest();

  // D-962 : rien à signaler, puis une étape glissée de la palette se signale.
  const check = page.getByTestId('diagram-check');
  await page.getByTestId('diagram-check-toggle').click();
  await expect(check).toContainText('Rien à signaler');
  const area = (await canvas.boundingBox())!;
  await page.getByTestId('diagram-palette').getByRole('button', { name: 'Étape', exact: true }).dragTo(canvas, { targetPosition: { x: area.width - 120, y: 40 } });
  await expect(options).toHaveCount(5);
  await page.locator('#diagrams-node-label').fill('Archiver');
  await page.keyboard.press('Enter');
  await expect(check).toContainText('Archiver : isolée');
  await expect(canvas.locator('[data-issue]')).toHaveCount(1);
  await atRest();
  await shot(page, 'd962-controle');

  // D-961 : « + » crée la suite reliée ; le texte s'écrit sur la flèche.
  await shape('Archiver').hover();
  await shape('Archiver').locator('[data-next="bottom"]').click();
  await expect(options).toHaveCount(6);
  await page.locator('#diagrams-node-label').fill('Prévenir');
  await page.keyboard.press('Enter');
  await expect(canvas.locator('.react-flow__edge')).toHaveCount(5);
  await atRest();
  const [a, b] = [(await shape('Archiver').boundingBox())!, (await shape('Prévenir').boundingBox())!];
  await page.mouse.dblclick(a.x + a.width / 2, (a.y + a.height + b.y) / 2);
  const link = page.locator('#diagrams-link-label');
  await expect(link).toBeFocused();
  await link.fill('Sous 8 jours');
  await page.keyboard.press('Enter');
  await expect(canvas.locator('.react-flow__edge', { hasText: 'Sous 8 jours' })).toHaveCount(1);
  await expect(page.getByTestId('diagram-link-panel')).toBeVisible();
  await shot(page, 'd961-fleche');

  // D-960 : Ctrl + clic, aligner, copier, coller, supprimer, annuler.
  await shape('Archiver').click();
  await shape('Prévenir').click({ modifiers: ['Control'] });
  const several = page.getByTestId('diagram-several');
  await expect(several).toContainText('2 formes choisies');
  await expect(chosen).toHaveCount(2);
  await several.getByRole('button', { name: 'Aligner' }).click();
  await shot(page, 'd960-aligner');
  await page.getByRole('menuitem', { name: 'En haut', exact: true }).click();
  await expect.poll(async () => Math.round((await shape('Archiver').boundingBox())!.y - (await shape('Prévenir').boundingBox())!.y)).toBe(0);
  await page.keyboard.press('Control+z');
  await canvas.focus();
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await expect(options).toHaveCount(8);
  await expect(canvas.locator('.react-flow__edge', { hasText: 'Sous 8 jours' })).toHaveCount(2);
  await expect(chosen).toHaveCount(2);
  await page.keyboard.press('Delete');
  await expect(options).toHaveCount(6);

  // Cadre tiré avec Maj sur tout le dessin, puis plan au clavier.
  await atRest();
  await canvas.scrollIntoViewIfNeeded();
  const seen = (await canvas.boundingBox())!;
  await page.keyboard.down('Shift');
  await page.mouse.move(seen.x + 8, seen.y + 8);
  await page.mouse.down();
  await page.mouse.move(seen.x + seen.width / 2, seen.y + seen.height / 2, { steps: 4 });
  await page.mouse.move(seen.x + seen.width - 8, seen.y + seen.height - 8, { steps: 4 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(several).toContainText('6 formes choisies');
  await shot(page, 'd960-cadre');
  await options.first().click();
  await page.keyboard.press('Shift+ArrowDown');
  await expect(several).toContainText('2 formes choisies');
  await page.keyboard.press('Control+ArrowDown');
  await page.keyboard.press('Control+ArrowDown');
  await page.keyboard.press('Control+Space');
  await expect(several).toContainText('3 formes choisies');

  // Enregistrer, fermer, rouvrir : tout est là.
  await page.getByTestId('diagram-save').click();
  await expect(page.getByTestId('diagram-version')).not.toContainText('non enregistré');
  await page.getByTestId('diagram-close').click();
  const documentId = (await api<{ item: { id: string } }[]>(page, 'documents.listDiagrams', { projectId }))[0]!.item.id;
  const { content } = await api<{ content: { nodes: unknown[]; edges: { label?: string }[] } }>(page, 'documents.readDiagram', { documentId });
  expect(content.nodes).toHaveLength(6);
  expect(content.edges.map((e) => e.label ?? '').filter(Boolean).sort()).toEqual(['Non', 'Oui', 'Sous 8 jours']);

  // Longue procédure sans acteur : elle descend.
  await page.getByTestId('diagram-new').click();
  await dialog.getByLabel('Titre du schéma').fill('Longue procédure');
  await dialog.getByRole('radio', { name: /Procédure/ }).check();
  await start.getByText('Partir d’un tableau d’étapes').click();
  await start.getByLabel('Tableau copié d’Excel').fill(Array.from({ length: 9 }, (_, k) => `Étape ${k + 1}`).join('\n'));
  await start.getByTestId('diagram-steps-take').click();
  await dialog.getByRole('button', { name: 'Créer le schéma' }).click();
  await expect(options).toHaveCount(9);
  await atRest();
  const [first, last] = [(await shape('Étape 1').boundingBox())!, (await shape('Étape 9').boundingBox())!];
  expect(last.y).toBeGreaterThan(first.y + first.height);
  await page.locator('html').evaluate((html) => html.setAttribute('data-theme', 'dark'));
  await shot(page, 'd961-haut-en-bas-sombre');
  expect(errors).toEqual([]);
  await app.close();
});
