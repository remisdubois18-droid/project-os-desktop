/** D-592 — atelier sur un tableau blanc, dans l'application assemblée : point de départ, notes en lot, choix, sections, votes, tâches. */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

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
type Model = { schemaVersion: number; nodes: { id: string; label: string; x: number; y: number; votes?: number; itemId?: string; group?: string }[]; sections?: { id: string; label: string; x: number }[] };

test('atelier : sections, plusieurs notes, choix, votes, tâches', async () => {
  test.setTimeout(150_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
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
  const projectId = (await api<{ id: string }[]>(page, 'projects.list', {}))[0]!.id;
  await ongletProjet(page, 'Schémas', { exact: true });
  await page.getByTestId('diagram-new').click();
  const dialog = page.getByRole('dialog', { name: 'Nouveau schéma' });
  await dialog.getByLabel('Titre du schéma').fill('Atelier');
  await dialog.getByRole('radio', { name: /Tableau blanc/ }).check();
  await dialog.getByLabel('Point de départ').selectOption('ideas');
  await dialog.getByRole('button', { name: 'Créer le schéma' }).click();
  const editor = page.getByTestId('whiteboard-editor');
  const plan = page.getByTestId('diagram-plan');
  await expect(plan).toContainText('Section : Idées');

  // Plusieurs notes d'un coup : toutes choisies ensuite.
  await page.getByTestId('whiteboard-add-many').click();
  // Collé d'un document mis en forme : une liste reste une liste.
  await page.getByLabel('Une idée par ligne').evaluate((el) => {
    const w = globalThis as unknown as { DataTransfer: new () => { setData(type: string, value: string): void }; ClipboardEvent: new (type: string, init: object) => Event };
    const data = new w.DataTransfer();
    data.setData('text/html', '<ul><li>Accès simple</li></ul>');
    data.setData('text/plain', 'Accès simple\r\nRecherche rapide\r\nAide en ligne');
    (el as unknown as { focus(): void }).focus();
    el.dispatchEvent(new w.ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await page.getByRole('button', { name: 'Poser 3 notes' }).click();
  const many = page.getByTestId('whiteboard-many');
  await expect(many).toContainText('3 éléments choisis');

  // Une section se prend par son titre et emporte ce qu'elle contient.
  const canvas = page.getByTestId('whiteboard-canvas');
  const node = (label: string) => canvas.locator('[data-whiteboard-node]', { hasText: label });
  const section = (label: string) => canvas.locator('[data-whiteboard-section]', { hasText: label });
  const drag = async (from: { x: number; y: number }, to: { x: number; y: number }, key?: 'Shift') => {
    if (key) await page.keyboard.down(key);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 5 });
    await page.mouse.move(to.x, to.y, { steps: 5 });
    await page.mouse.up();
    if (key) await page.keyboard.up(key);
  };
  const center = async (label: string) => { const b = (await node(label).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  await canvas.getByRole('button', { name: 'Tout afficher' }).click();
  const ideas = (await section('Idées').boundingBox())!;
  const a = await center('Accès simple');
  // Les trois notes choisies bougent ensemble dans la section.
  await drag(a, { x: ideas.x + ideas.width * 0.3, y: ideas.y + ideas.height * 0.5 });
  const before = await center('Accès simple');
  const title = section('Idées').locator('.whiteboard-section__title');
  const t = (await title.boundingBox())!;
  await drag({ x: t.x + 20, y: t.y + t.height / 2 }, { x: t.x + 20, y: t.y + t.height / 2 + 40 });
  await expect.poll(async () => Math.round((await center('Accès simple')).y - before.y)).toBeGreaterThan(30);
  await expect(page.getByTestId('whiteboard-section-panel')).toBeVisible();
  await shot(page, 'd592-section');

  // Cadre de choix (Maj et glisser), même parti d'une section ; puis grouper, aligner.
  const box = (await canvas.boundingBox())!;
  await drag({ x: box.x + 4, y: box.y + 4 }, { x: box.x + box.width - 60, y: box.y + box.height - 4 }, 'Shift');
  await expect(many).toContainText('éléments choisis');
  // Cadre tiré dans une section : ses notes, pas la section ; un texte en cours de saisie est validé, pas perdu.
  await node('Accès simple').click();
  await page.locator('#whiteboard-element-text').fill('Accès facile');
  const z = (await section('Idées').boundingBox())!;
  await drag({ x: z.x + 4, y: z.y + z.height - 4 }, { x: z.x + z.width - 4, y: z.y + 30 }, 'Shift');
  await expect(plan.getByRole('option', { selected: true })).toHaveText([/Note\s: Accès facile/, /Note\s: Recherche rapide/]);
  await page.getByTestId('diagram-undo').click();
  await expect(plan).toContainText('Note : Accès simple');
  await node('Recherche rapide').click();
  await node('Aide en ligne').click({ modifiers: ['Control'] });
  await expect(many).toContainText('2 éléments choisis');
  await many.getByRole('button', { name: 'Grouper' }).click();
  await expect(many.getByRole('button', { name: 'Défaire le groupe' })).toBeVisible();
  await many.getByRole('button', { name: 'Aligner' }).click();
  await shot(page, 'd592-aligner');
  await page.keyboard.press('Escape');

  // Voter en cliquant ; le résultat est classé.
  await page.getByTestId('whiteboard-tool-vote').click();
  await node('Recherche rapide').click();
  await node('Recherche rapide').click();
  await node('Accès simple').click();
  await expect(page.getByTestId('whiteboard-votes').getByRole('listitem')).toHaveText([/Recherche rapide.*2 votes/, /Accès simple.*1 vote/]);
  await page.getByTestId('whiteboard-tool-select').click();
  await page.getByTestId('diagram-undo').click();
  await expect(page.getByTestId('whiteboard-votes').getByRole('listitem')).toHaveCount(1);
  await page.getByTestId('whiteboard-redo').click();
  await expect(page.getByTestId('whiteboard-votes').getByRole('listitem')).toHaveCount(2);

  // Minuteur.
  await page.getByRole('button', { name: 'Minuteur' }).click();
  await page.getByRole('menuitem', { name: '5 minutes', exact: true }).click();
  await expect(page.getByRole('timer')).toHaveText(/^(5:00|4:5\d)$/);
  await shot(page, 'd592-votes');
  await page.getByTestId('whiteboard-timer').getByRole('button', { name: 'Arrêter' }).click();

  // Deux notes deviennent des éléments du projet, reliés, dans une nouvelle version.
  await node('Accès simple').click();
  await node('Recherche rapide').click({ modifiers: ['Control'] });
  const tasks = page.getByTestId('whiteboard-tasks');
  await tasks.locator('summary').click();
  await tasks.getByRole('button', { name: 'Créer et relier' }).click();
  await expect(editor).toHaveAttribute('data-version', '2');
  await expect(editor).toHaveAttribute('data-dirty', 'false');
  const items = await api<{ id: string; title: string }[]>(page, 'items.list', { projectId });
  expect(items.map((i) => i.title)).toEqual(expect.arrayContaining(['Accès simple', 'Recherche rapide']));
  const documentId = (await api<{ item: { id: string } }[]>(page, 'documents.listDiagrams', { projectId }))[0]!.item.id;
  const { content } = await api<{ content: Model }>(page, 'documents.readDiagram', { documentId });
  expect(content.schemaVersion).toBe(4);
  expect(content.nodes.find((n) => n.label === 'Accès simple')!.itemId).toBe(items.find((i) => i.title === 'Accès simple')!.id);
  expect(errors).toEqual([]);
  await app.close();
});
