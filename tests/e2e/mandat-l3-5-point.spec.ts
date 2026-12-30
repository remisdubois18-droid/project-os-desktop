/**
 * MANDAT-AUTONOMIE, tranche l3-5 (D-288 ; D-291 Q26, D-290 Q13) — application construite, geste du chef de projet :
 *
 * 1. Claire diffuse le point de mai en PDF (« Diffuser… ») ; la fenêtre dit que l'édition n'est pas un document prévu par la méthode ;
 *    l'encart « Avancement » du tableau de bord est inchangé et la phrase « 1 édition diffusée d'un point n'est pas comptée » est lue.
 * 2. Elle crée le point de juin (« Nouveau point ») et exporte son diaporama : le tableau « Retards » dit « Marie Martin » (colonne
 *    « Responsable »), personne de l'équipe sans compte.
 * 3. « Préparer le rapport » sur ce point : « Communications » propose la relance de Marie Martin.
 * 4. L'action est réaffectée ; l'application est fermée puis rouverte : le point garde « Marie Martin », l'avancement et la phrase sont
 *    retrouvés.
 * Panne : la lecture des points échoue (`report.list` refusée par le pont) — rien n'est retiré de l'avancement, et l'encart le dit.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pptxAdapter } from '../../src/backend/modules/documents/pptx';
import { IPC_INVOKE_CHANNEL, type ProjectOsBridge } from '../../src/core/contracts/bridge';
import { withRecommendedDocuments } from '../../src/core/documents/recommended';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

async function stubSave(app: ElectronApplication, target: string) {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, target);
}

/** Espace, méthode avec documents, projet « Tablettes » : plan validé, cahier en rédaction, action en retard de Marie Martin, point de mai. */
async function start(page: Page, s: ReturnType<typeof sandbox>) {
  await page.getByLabel('Nom de l’Espace de travail').fill('Comité');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Comite'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: { ...withRecommendedDocuments(pilotageSimpleMethod()), key: 'essai.l35', name: 'Méthode du comité' } });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Tablettes', methodKey: 'essai.l35', fields: {} });
  await api(page, 'people.add', { name: 'Marie Martin' });
  const late = await api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { responsable: 'Marie Martin', echeance: '2027-06-01' } });
  const pdf = (name: string) => {
    const f = join(s.root, name);
    writeFileSync(f, makePdf(1));
    return f;
  };
  const plan = await api<{ item: { id: string } }>(page, 'documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: pdf('plan.pdf'), title: 'Plan de déploiement' });
  const planItem = await api<{ id: string; rev: number }>(page, 'items.get', { id: plan.item.id });
  await api(page, 'items.transition', { id: planItem.id, rev: planItem.rev, to: 'valide' });
  await api(page, 'documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: pdf('recette.pdf'), title: 'Cahier de recette' });
  await api(page, 'report.create', { projectId: project.id, reportDate: '2027-05-14', weather: 'watch', weatherNote: 'Comité de mai' });
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Tablettes');
  return { project, late };
}

const documentsLine = (page: Page) => page.locator('[data-cockpit="avancement"] .cockpit-progress-head', { has: page.locator('strong', { hasText: /^Documents$/ }) }).locator('.small.muted');

test('Q26 et Q13 : point diffusé hors de l’avancement ; point de juin avec « Marie Martin » au diaporama et en relance ; réouverture', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  const { late } = await start(page, s);

  // Avant la diffusion : « Documents » 1 terminé sur 2.
  await ongletProjet(page, 'Tableau de bord');
  await expect(documentsLine(page)).toHaveText('1 terminé sur 2');
  await expect(page.getByTestId('avancement-editions')).toHaveCount(0);

  // 1. Diffuser le point de mai en PDF.
  await ongletProjet(page, 'Points d’avancement');
  const tab = page.getByTestId('reports-tab');
  await stubSave(app, join(s.root, 'edition-mai.pdf'));
  await tab.getByRole('button', { name: 'Diffuser le rapport du point du 14/05/2027' }).click();
  const dialog = page.getByRole('dialog', { name: 'Diffuser le rapport du point du 14/05/2027' });
  await expect(dialog.locator('[data-diffuse-progress]')).toContainText('Ce n’est pas un document prévu par la méthode');
  await dialog.getByRole('button', { name: 'Diffuser', exact: true }).click();
  await expect(dialog.locator('[data-diffuse-done]')).toContainText('Édition rattachée au point');
  await dialog.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(dialog).toBeHidden();

  // L'encart « Avancement » est inchangé, et la phrase est lue.
  await ongletProjet(page, 'Tableau de bord');
  await expect(page.getByTestId('avancement-editions')).toHaveText('1 édition diffusée d’un point n’est pas comptée : ce n’est pas un document prévu par la méthode.');
  await expect(documentsLine(page)).toHaveText('1 terminé sur 2');
  await shot(page, 'mandat-l3-5-01-avancement-inchange', { hideNotifications: true });

  // 2. Point de juin, puis son diaporama : « Retards » nomme Marie Martin.
  await ongletProjet(page, 'Points d’avancement');
  await page.getByRole('button', { name: '+ Point d’avancement' }).click();
  const form = page.getByRole('form', { name: 'Enregistrer le point' });
  await form.getByLabel('Date du point').fill('2027-06-15');
  await form.getByRole('radio', { name: 'À surveiller' }).check();
  await form.getByLabel('Commentaire').fill('Comité de juin');
  await form.getByRole('button', { name: 'Enregistrer le point' }).click();
  await expect(form).toBeHidden();
  const deckPath = join(s.root, 'comite-juin.pptx');
  await stubSave(app, deckPath);
  await tab.getByRole('button', { name: 'Exporter le diaporama de comité du point du 15/06/2027' }).click();
  await expect.poll(() => { try { return pptxAdapter.read(deckPath).text; } catch { return ''; } }, { timeout: 30_000 }).toContain('Marie Martin');
  const deck = pptxAdapter.read(deckPath).text;
  expect(deck).toContain('Responsable');
  expect(deck).toContain('Relancer le fournisseur');

  // 3. « Préparer le rapport » sur ce point : relance de Marie Martin proposée.
  await tab.getByRole('button', { name: 'Préparer le rapport du point du 15/06/2027' }).click();
  await expect(page.locator('[data-comm="point-choisi"]')).toContainText('Rapport du point du 15/06/2027');
  await page.getByLabel('Partir d’un modèle').selectOption('relance');
  await page.getByRole('button', { name: 'Ajouter ce standard' }).click();
  const relance = page.getByLabel('Responsable à relancer');
  await expect(relance.locator('option', { hasText: 'Marie Martin' })).toHaveCount(1);
  await relance.selectOption('Marie Martin');
  await expect(page.locator('[data-comm="apercu"]')).toContainText('Relancer le fournisseur');
  await shot(page, 'mandat-l3-5-02-relance-proposee', { hideNotifications: true });

  // 4. Réaffectation après le point, fermeture puis réouverture.
  const cur = await api<{ id: string; rev: number; fields: Record<string, unknown> }>(page, 'items.get', { id: late.id });
  await api(page, 'items.update', { id: cur.id, rev: cur.rev, fields: { ...cur.fields, responsable: 'Claire' } });
  expect(erreurs).toEqual([]);
  await app.close();

  ({ app, page } = await launch(s));
  await page.setViewportSize({ width: 1440, height: 900 });
  page.on('pageerror', (e) => erreurs.push(e.message));
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Tablettes');
  await ongletProjet(page, 'Tableau de bord');
  await expect(documentsLine(page)).toHaveText('1 terminé sur 2');
  await expect(page.getByTestId('avancement-editions')).toBeVisible();
  await ongletProjet(page, 'Points d’avancement');
  const deck2 = join(s.root, 'comite-juin-2.pptx');
  await stubSave(app, deck2);
  await page.getByTestId('reports-tab').getByRole('button', { name: 'Exporter le diaporama de comité du point du 15/06/2027' }).click();
  await expect.poll(() => { try { return pptxAdapter.read(deck2).text; } catch { return ''; } }, { timeout: 30_000 }).toContain('Marie Martin');
  expect(pptxAdapter.read(deck2).text).toBe(deck);
  await page.getByTestId('reports-tab').getByRole('button', { name: 'Préparer le rapport du point du 15/06/2027' }).click();
  await expect(page.locator('[data-comm="point-choisi"]')).toContainText('Rapport du point du 15/06/2027');
  // La copie « Relance » ajoutée avant la fermeture est retrouvée dans la liste ; la relance de Marie Martin y est toujours proposée.
  await page.locator('[data-comm="liste"]').getByRole('button', { name: /Relance d’éléments en retard/ }).click();
  await expect(page.getByLabel('Responsable à relancer').locator('option', { hasText: 'Marie Martin' })).toHaveCount(1);
  await page.getByLabel('Responsable à relancer').selectOption('Marie Martin');
  await expect(page.locator('[data-comm="apercu"]')).toContainText('Relancer le fournisseur');
  expect(erreurs).toEqual([]);
  await app.close();
});

test('panne : la lecture des points échoue — rien n’est retiré de l’avancement, et l’encart le dit', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await start(page, s);
  await ongletProjet(page, 'Points d’avancement');
  await stubSave(app, join(s.root, 'edition.pdf'));
  await page.getByTestId('reports-tab').getByRole('button', { name: 'Diffuser le rapport du point du 14/05/2027' }).click();
  const dialog = page.getByRole('dialog', { name: 'Diffuser le rapport du point du 14/05/2027' });
  await dialog.getByRole('button', { name: 'Diffuser', exact: true }).click();
  await expect(dialog.locator('[data-diffuse-done]')).toContainText('Édition rattachée au point');
  await dialog.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  // Coupure simulée sur le canal du pont, côté processus principal : `report.list` échoue désormais ; le tableau de bord est rouvert.
  await app.evaluate(({ ipcMain }, channel) => {
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers;
    const original = handlers.get(channel);
    if (!original) throw new Error('canal du pont introuvable');
    ipcMain.removeHandler(channel);
    ipcMain.handle(channel, (event, payload: { method?: string }) =>
      payload?.method === 'report.list' ? { ok: false, error: { code: 'INTERNAL', message: 'Lecture des points en échec (essai).' } } : original(event, payload),
    );
  }, IPC_INVOKE_CHANNEL);
  await ongletProjet(page, 'Tableau de bord');
  await expect(page.getByTestId('avancement-editions-non-lues')).toContainText('n’ont pas pu être lues');
  await expect(documentsLine(page)).toHaveText('1 terminé sur 3');
  await shot(page, 'mandat-l3-5-03-panne-lecture-points', { hideNotifications: true });
  expect(erreurs).toEqual([]);
  await app.close();
});
