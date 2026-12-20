/**
 * PLAN-PDF (UC-16) — exporter la frise du projet en PDF depuis la vue Planning, à la souris réelle : PDF A4 paysage réel produit par le port d'impression de
 * l'application construite et relu ici par `pdfjs-dist` (texte des éléments, dates, échelle, pages numérotées, titre du projet). Ce que l'écran montre : l'échelle choisie, un filtre actif retire des éléments, les éléments sans date sont listés sous « Non planifiés ». Dates fixes lointaines : aucun
 * essai ne dépend du jour. Postes simulés, jamais Windows.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}
async function stubSave(app: ElectronApplication, target: string) {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, target);
}
/** Texte de toutes les pages d'un PDF, lu par pdfjs-dist (le seul essai qui prouve le PDF réel). */
async function pdfText(file: string): Promise<{ pages: number; text: string; width: number; height: number }> {
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as any;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)), useSystemFonts: true, isEvalSupported: false }).promise;
  let text = '';
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    text += `${content.items.map((i: any) => i.str).join(' ')}\n`;
  }
  const [, , width, height] = (await doc.getPage(1)).view as number[];
  return { pages: doc.numPages as number, text: text.replace(/[ \t]+/g, ' '), width: width!, height: height! };
}

test('exporter la frise en PDF : PDF réel A4 paysage, échelle, filtre, non planifiés, pages numérotées', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Frise');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Frise'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Refonte intranet')!.id;
  const mk = (title: string, fields: Record<string, string>) => api(page, 'items.create', { projectId, typeKey: 'carte', title, fields });
  await mk('Cadrer le projet', { debut: '2031-10-13', echeance: '2031-10-17' });
  await mk('Rédiger le cahier', { debut: '2031-10-20', echeance: '2031-11-28' });
  await mk('Recetter', { debut: '2031-12-01', echeance: '2031-12-05' });
  await mk('Idée sans date', {});
  const history = (await api<unknown[]>(page, 'history.list', { projectId, limit: 1000 })).length;

  await ongletProjet(page, 'Planning', { exact: true });
  await expect(page.locator('.timeline-row')).toHaveCount(3);
  // C1 (PIL-07) : un seul bouton « Exporter… » ; la frise dessinée y est le premier format, choisi d'avance.
  await expect(page.getByRole('button', { name: 'Exporter…' })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /frise en PDF/ })).toHaveCount(0);
  const open = {
    click: async () => {
      await page.getByRole('button', { name: 'Exporter…' }).click();
      const exp = page.getByRole('dialog', { name: /^Exporter la vue/ });
      await expect(exp.getByLabel('Format')).toHaveValue('drawing');
      await expect(exp.getByLabel('Format').locator('option').first()).toHaveText('La frise dessinée, telle que vous la voyez (.pdf)');
      await exp.getByRole('button', { name: 'Continuer' }).click();
      await expect(exp).toBeHidden();
    },
  };
  // Réglages repliés sous « Affichage » (PIL-07).
  await expect(page.getByRole('radiogroup', { name: 'Échelle du temps' })).toHaveCount(0);
  await page.getByTestId('timeline-display-toggle').click();
  await page.getByRole('radiogroup', { name: 'Échelle du temps' }).getByRole('radio', { name: 'Par semaine' }).click();
  await expect(page.getByTestId('timeline-display-toggle')).toContainText('par semaine, sans regroupement');

  const out = join(s.root, 'sorties');
  await import('node:fs').then((fs) => fs.mkdirSync(out));
  const first = join(out, 'frise.pdf');
  await stubSave(app, first);
  await open.click();
  const dialog = page.getByRole('dialog', { name: 'Exporter la frise en PDF' });
  await expect(dialog.getByTestId('timeline-print-headline')).toHaveText('Seront imprimés : 3 éléments datés et 1 élément non planifié — frise par semaine.');
  await expect(dialog.getByTestId('timeline-print-submit')).toBeFocused();
  await shot(page, 'plan-pdf-fenetre');
  await dialog.getByTestId('timeline-print-submit').click();
  await expect(dialog.getByTestId('timeline-print-done')).toContainText(`Le PDF est écrit : ${first}`);
  expect(existsSync(first)).toBe(true);
  expect(readFileSync(first).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  const all = await pdfText(first);
  // A4 paysage : 842 × 595 points.
  expect(Math.round(all.width)).toBeGreaterThan(Math.round(all.height));
  expect(Math.round(all.width)).toBe(842);
  for (const word of ['Refonte intranet', 'frise par semaine', 'Cadrer le projet', 'Rédiger le cahier', 'Recetter', '13/10/2031', '28/11/2031', 'Non planifiés', 'Idée sans date', 'Produit par Project OS']) expect(all.text, word).toContain(word);
  expect(all.text).toMatch(/Page 1 \/ \d+/);
  expect(all.text).not.toMatch(/aujourd|demain|en retard/i);
  await dialog.getByTestId('timeline-print-close').click();
  await expect(dialog).toBeHidden();

  // Filtre actif : les éléments masqués ne sont pas imprimés, la fenêtre le dit.
  await page.getByTestId('kanban-filter-open').click();
  const filterDlg = page.getByRole('dialog', { name: /^Filtrer les / });
  await filterDlg.locator('#kanban-filter-text').fill('Recetter');
  await filterDlg.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(page.locator('.timeline-row')).toHaveCount(1);
  const filtered = join(out, 'filtre.pdf');
  await stubSave(app, filtered);
  await open.click();
  await expect(dialog.getByTestId('timeline-print-headline')).toContainText('Seront imprimés : 1 élément daté');
  await dialog.getByTestId('timeline-print-submit').click();
  await expect(dialog.getByTestId('timeline-print-done')).toBeVisible();
  const f = await pdfText(filtered);
  expect(f.text).toContain('Recetter');
  for (const hidden of ['Cadrer le projet', 'Rédiger le cahier', 'Idée sans date']) expect(f.text).not.toContain(hidden);
  await dialog.getByTestId('timeline-print-close').click();

  // Lecture seule : aucun événement ajouté au projet.
  expect((await api<unknown[]>(page, 'history.list', { projectId, limit: 1000 })).length).toBe(history);
  // Fichier existant choisi dans la fenêtre d'enregistrement (remplacement confirmé par le système) : remplacé, la fenêtre le dit. Le refus sans accord est essayé par l'intégration.
  await stubSave(app, first);
  await open.click();
  await dialog.getByTestId('timeline-print-submit').click();
  await expect(dialog.getByTestId('timeline-print-done')).toContainText('fichier existant remplacé');
  await app.close();
});
