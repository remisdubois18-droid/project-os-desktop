/**
 * D-940 à D-944 (UC-16, UC-21), dans l'application construite, à la souris et au clavier réels : déplacer plusieurs barres d'un coup, annuler et rétablir plusieurs
 * gestes, choisir ses colonnes et les retrouver, imprimer le Gantt (PDF réel relu par `pdfjs-dist`), vérifier le planning. Dates fixes lointaines.
 */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { nouveauProjet } from './helpers/espaces';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}
async function pdfText(file: string): Promise<{ pages: number; text: string; width: number; height: number }> {
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as any;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)), useSystemFonts: true, isEvalSupported: false }).promise;
  let text = '';
  for (let n = 1; n <= doc.numPages; n++) text += `${(await (await doc.getPage(n)).getTextContent()).items.map((i: any) => i.str).join(' ')}\n`;
  const [, , width, height] = (await doc.getPage(1)).view as number[];
  return { pages: doc.numPages as number, text: text.replace(/[ \t]+/g, ' '), width: width!, height: height! };
}

test('plusieurs barres, annuler et rétablir, colonnes, impression, vérification', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Gestes');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Gestes'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Refonte intranet')!.id;
  const mk = async (title: string, debut: string, echeance: string) => (await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'carte', title, fields: { debut, echeance } })).id;
  const a = await mk('Recenser les besoins', '2031-10-13', '2031-10-17');
  const b = await mk('Rédiger le cahier', '2031-10-20', '2031-10-31');
  const c = await mk('Consulter les fournisseurs', '2031-11-03', '2031-11-14');
  const d = await mk('Préparer la salle', '2031-10-27', '2031-10-31');
  await api(page, 'links.create', { projectId, fromId: b, toId: a, kind: 'depends_on' });
  await api(page, 'links.create', { projectId, fromId: c, toId: b, kind: 'depends_on' });
  await api(page, 'baselines.capture', { projectId, label: 'Lancement' });
  const datesOf = async () => {
    const items = await api<{ id: string; fields: Record<string, string> }[]>(page, 'items.list', { projectId });
    return [a, b, c, d].map((id) => items.find((i) => i.id === id)!.fields).map((f) => `${f.debut!.slice(5)} ${f.echeance!.slice(5)}`);
  };
  const start = ['10-13 10-17', '10-20 10-31', '11-03 11-14', '10-27 10-31'];

  await ongletProjet(page, 'Planning', { exact: true });
  await page.getByRole('radio', { name: 'Gantt' }).check();
  const bar = (id: string) => page.locator(`.wx-bar[data-task-id=":${id}"]`);
  await expect(bar(d)).toBeVisible();

  // Ctrl + clic sur deux barres, puis glisser l'une : l'autre suit.
  await bar(c).click({ modifiers: ['Control'] });
  await bar(d).click({ modifiers: ['Control'] });
  await expect(page.getByTestId('plan-picked')).toContainText('2 tâches choisies');
  await shot(page, 'd942-barres-choisies');
  const left = async (id: string) => (await bar(id).boundingBox())!.x;
  const drawn = await left(c);
  await page.getByTestId('plan-picked').getByRole('textbox').fill('5');
  await page.getByTestId('plan-picked').getByRole('textbox').press('Enter');
  await expect.poll(datesOf).toEqual([start[0], start[1], '11-10 11-21', '11-03 11-07']);

  // À la souris : la barre choisie que l'on ne tient pas suit l'autre pendant le geste.
  // Dates enregistrées ne veut pas dire barres redessinées, ni geste fini : prise trop tôt, la barre est manquée ou le glisser refusé.
  await expect(page.getByTestId('gantt-announce')).toContainText('2 tâches déplacées');
  await expect.poll(async () => (await left(c)) - drawn).toBeGreaterThan(100);
  const box = (await bar(d).boundingBox())!;
  const before = await left(c);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2, { steps: 5 });
  await page.mouse.move(box.x + box.width / 2 + 7 * 32, box.y + box.height / 2, { steps: 8 });
  await expect.poll(async () => Math.round((await left(c)) - before)).toBeGreaterThan(150);
  await shot(page, 'd942-glisser');
  await page.mouse.up();
  // Cinq jours de travail plus tard ; le 11 novembre est férié : les durées sont gardées.
  await expect.poll(datesOf).toEqual([start[0], start[1], '11-18 11-28', '11-10 11-17']);
  await page.getByTestId('gantt-undo').click();
  await expect.poll(datesOf).toEqual([start[0], start[1], '11-10 11-21', '11-03 11-07']);

  // Annuler et rétablir au clavier, plusieurs fois de suite.
  await page.getByTestId('plan-picked').getByRole('button', { name: /décocher/i }).click();
  await page.locator('[data-row-id] [data-testid="gantt-row"]').first().focus();
  await page.keyboard.press('Alt+ArrowLeft');
  await expect.poll(async () => (await datesOf())[0]).toBe('10-10 10-16');
  await expect(page.getByTestId('gantt-announce')).toContainText('déplacé');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await expect.poll(datesOf).toEqual(start);
  await expect(page.getByTestId('gantt-redo')).toBeVisible();
  await shot(page, 'd940-retablir');
  await page.keyboard.press('Control+y');
  await expect.poll(datesOf).toEqual([start[0], start[1], '11-10 11-21', '11-03 11-07']);

  // Colonnes au choix, retrouvées après avoir quitté la rubrique.
  await page.getByTestId('plan-columns-open').click();
  const dialog = page.getByRole('dialog', { name: 'Colonnes du planning' });
  await dialog.locator('[data-column="preds"]').check();
  await dialog.locator('[data-column="totalFloat"]').check();
  await shot(page, 'd941-choisir-colonnes');
  await dialog.getByRole('button', { name: 'Fermer', exact: true }).last().click();
  const table = page.locator('.plan-table');
  await expect(table.getByRole('columnheader', { name: /Prédécesseurs|Dépend de/ })).toBeVisible();
  await shot(page, 'd941-colonnes');
  // La liste des tâches, une autre rubrique : l'écran du Gantt est démonté.
  await ongletProjet(page, 'Tableau de bord', { exact: true });
  await expect(page.locator('.plan-table')).toHaveCount(0);
  await ongletProjet(page, 'Planning', { exact: true });
  await expect(page.locator('.plan-table').getByRole('columnheader', { name: /Prédécesseurs|Dépend de/ })).toBeVisible();

  // Ranger les lignes (D-945) : à la souris entre deux lignes, puis sur une ligne ; par la barre ; « Annuler ».
  const lines = async () => (await page.locator('.plan-table tbody tr[data-plan-row]').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-plan-row')!))).filter((id) => [a, b, c, d].includes(id));
  const name = (id: string) => page.locator(`.plan-table tr[data-plan-row="${id}"] .plan-table-title`);
  const rowOf = (id: string) => page.locator(`.plan-table tr[data-plan-row="${id}"]`);
  await expect.poll(lines).toEqual([a, b, c, d]);
  await name(d).dragTo(rowOf(b), { targetPosition: { x: 60, y: 4 } });
  await expect.poll(lines).toEqual([a, d, b, c]);
  await name(c).dragTo(rowOf(b), { targetPosition: { x: 60, y: 18 } });
  await expect.poll(async () => (await api<{ id: string; parentId?: string }[]>(page, 'items.list', { projectId })).find((i) => i.id === c)!.parentId).toBe(b);
  await expect(page.getByTestId('gantt-announce')).toContainText('mise sous');
  await shot(page, 'd945-ranger');
  await page.getByTestId('gantt-undo').click();
  await expect.poll(async () => (await api<{ id: string; parentId?: string }[]>(page, 'items.list', { projectId })).find((i) => i.id === c)!.parentId ?? null).toBe(null);
  await rowOf(d).hover();
  await rowOf(d).getByRole('checkbox').check();
  await page.getByTestId('plan-row-down').click();
  await expect.poll(lines).toEqual([a, b, d, c]);
  await shot(page, 'd945-boutons');
  await page.getByTestId('plan-picked-clear').click();

  // Imprimer : un vrai PDF, relu.
  const target = join(s.root, 'gantt.pdf');
  await app.evaluate(({ dialog: d2 }, p) => {
    (d2 as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, target);
  await page.getByTestId('gantt-more').click();
  await page.getByTestId('gantt-print').click();
  await shot(page, 'd943-imprimer');
  await page.getByTestId('gantt-print-submit').click();
  await expect(page.getByTestId('gantt-print-done')).toContainText('4 lignes, 1 page');
  const pdf = await pdfText(target);
  expect(pdf.pages).toBe(1);
  expect(pdf.width).toBeGreaterThan(pdf.height);
  for (const word of ['Refonte intranet', 'Recenser les besoins', '10/11/2031', 'Chemin critique', 'Référence', 'Dépendance', 'Page 1 / 1']) expect(pdf.text).toContain(word);
  await page.getByTestId('gantt-print-close').click();

  // Vérifier : la dépendance et la tâche isolée sont nommées, la fiche s'ouvre.
  await page.getByTestId('plan-analyse').click();
  await page.getByTestId('gantt-check').click();
  const check = page.getByRole('dialog', { name: 'Vérifier le planning' });
  await expect(check.getByTestId('plan-check-headline')).toContainText('à regarder');
  await check.locator('[data-check="unlinked"] summary').click();
  await expect(check.locator('[data-check="unlinked"]')).toContainText('Préparer la salle');
  await shot(page, 'd944-verifier');
  await check.locator('[data-check="unlinked"]').getByRole('button', { name: /Préparer la salle/ }).click();
  await expect(check).toBeHidden();
  await expect(page.getByLabel('Titre').first()).toHaveValue('Préparer la salle');
  await app.close();
});
