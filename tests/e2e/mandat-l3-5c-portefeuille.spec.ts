/**
 * MANDAT-AUTONOMIE, tranche l3-5c (D-288 ; D-291 Q26 : une édition diffusée « n'entre pas dans l'avancement ni dans les indicateurs »)
 * — application construite, geste du chef de projet :
 *
 * 1. Claire diffuse le point de mai en PDF (« Diffuser… »).
 * 2. Dans le Portefeuille, l'« Avancement global » et la ligne du projet sont inchangés (avant la tranche : 40 % et 2/5).
 * 3. Elle génère un bilan (« Générer un document ») : « Éléments terminés » et « Éléments ouverts » donnent le même nombre que l'encart
 *    « Avancement » du tableau de bord.
 * 4. Elle ferme puis rouvre l'application : le Portefeuille est retrouvé.
 * Panne (donnée manquante) : le point est supprimé — l'édition n'est plus reconnue et compte de nouveau, au Portefeuille comme au
 * tableau de bord (choix de l3-5, repris).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { withRecommendedDocuments } from '../../src/core/documents/recommended';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { creerDepuisModele } from './helpers/documents-gestes';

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

type Slot = { slot: string; kind: string; columns?: string[] };

/** Espace, méthode avec documents, projet « Tablettes » (une action terminée, une à faire ; plan validé, cahier en rédaction), point de mai, bilan publié. */
async function start(page: Page, s: ReturnType<typeof sandbox>) {
  await page.getByLabel('Nom de l’espace').fill('Comité');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Comite'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: { ...withRecommendedDocuments(pilotageSimpleMethod()), key: 'essai.l35c', name: 'Méthode du comité' } });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Tablettes', methodKey: 'essai.l35c', fields: {} });
  const a1 = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Cadrer', fields: { responsable: 'Claire' } });
  await api(page, 'items.transition', { id: a1.id, rev: a1.rev, to: 'terminee' });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Réaliser', fields: { responsable: 'Marie Martin' } });
  const pdf = (name: string) => {
    const f = join(s.root, name);
    writeFileSync(f, makePdf(1));
    return f;
  };
  const plan = await api<{ item: { id: string } }>(page, 'documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: pdf('plan.pdf'), title: 'Plan de déploiement' });
  const planItem = await api<{ id: string; rev: number }>(page, 'items.get', { id: plan.item.id });
  await api(page, 'items.transition', { id: planItem.id, rev: planItem.rev, to: 'valide' });
  await api(page, 'documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: pdf('recette.pdf'), title: 'Cahier de recette' });
  const point = await api<{ id: string }>(page, 'report.create', { projectId: project.id, reportDate: '2027-05-14', weather: 'watch', weatherNote: 'Comité de mai' });
  // Bilan de la bibliothèque, relié aux nombres d'éléments, publié pour la méthode du projet.
  const t = await api<{ id: string; versions: { id: string; slots: Slot[] }[] }>(page, 'documents.addFromLibrary', { libraryKey: 'generique.bilan_projet' });
  await api(page, 'documents.associateTemplate', { templateId: t.id, methodKey: 'essai.l35c', typeKey: 'document' });
  const DERIVED: Record<string, string> = { en_retard: 'stats.overdue', termines: 'stats.done', ouverts: 'stats.open' };
  const bindings = t.versions[0]!.slots.map((x) =>
    x.kind === 'list'
      ? { slot: x.slot, kind: 'list', typeKey: 'action', label: 'Actions', filter: 'all', columns: x.columns!.map((c) => ({ column: c, source: c === 'ref' ? 'ref' : c === 'statut' ? 'state' : 'title', label: c })) }
      : x.slot in DERIVED
        ? { slot: x.slot, kind: 'scalar', source: DERIVED[x.slot], label: x.slot }
        : { slot: x.slot, kind: 'scalar', source: 'generation.date', label: 'Date de génération' },
  );
  await api(page, 'documents.setBindings', { versionId: t.versions[0]!.id, bindings });
  await api(page, 'documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  return { project, point };
}

const nav = (page: Page, name: string) => rubrique(page, name);
const globalValue = (page: Page) => page.locator('[data-total="progress"] .portfolio-total-value');
const rowProgress = (page: Page) => page.locator('tr[data-synthese="Tablettes"] [data-portfolio-link="progress"]');

async function openProject(page: Page) {
  await nav(page, 'Projets');
  await ouvrirProjet(page, 'Tablettes');
}

async function portfolio(page: Page) {
  await nav(page, 'Portefeuille');
  await expect(page.getByRole('heading', { level: 1, name: 'Portefeuille' })).toBeVisible();
}

/** Encart « Avancement » du tableau de bord : terminés et ouverts, sommés sur les types (aucun annulé dans ce projet). */
async function dashboardCounts(page: Page): Promise<{ done: number; open: number }> {
  await ongletProjet(page, 'Tableau de bord');
  const lines = page.locator('[data-cockpit="avancement"] .cockpit-progress-head .small.muted');
  // D2 (audit du 18/12/2026) : le détail par type est replié sous la barre et la phrase.
  const detail = page.locator('[data-cockpit="avancement"] [data-testid="avancement-detail"]');
  if ((await detail.getAttribute('open')) === null) await detail.locator('summary').first().click();
  await expect(lines.first()).toBeVisible();
  let done = 0;
  let total = 0;
  for (const t of await lines.allTextContents()) {
    const m = /^(\d+) terminés? sur (\d+)/.exec(t.trim());
    if (!m) throw new Error(`Ligne d’avancement illisible : ${t}`);
    done += Number(m[1]);
    total += Number(m[2]);
  }
  return { done, open: total - done };
}

test('Q26 : après une diffusion, le Portefeuille et un document généré comptent comme le tableau de bord ; réouverture ; point supprimé', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  const { project, point } = await start(page, s);

  // Avant la diffusion : 2 terminés sur 4.
  await portfolio(page);
  await expect(globalValue(page)).toHaveText('50 %');
  await expect(rowProgress(page)).toHaveText('50 % (2/4)');

  // 1. Diffuser le point de mai en PDF.
  await openProject(page);
  await ongletProjet(page, 'Points d’avancement');
  await stubSave(app, join(s.root, 'edition-mai.pdf'));
  await page.getByTestId('reports-tab').getByRole('button', { name: 'Diffuser le rapport du point du 14/05/2027' }).click();
  const dialog = page.getByRole('dialog', { name: 'Diffuser le rapport du point du 14/05/2027' });
  await dialog.getByRole('button', { name: 'Diffuser', exact: true }).click();
  await expect(dialog.locator('[data-diffuse-done]')).toContainText('Édition rattachée au point');
  await dialog.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(dialog).toBeHidden();

  // 2. Portefeuille : « Avancement global » et ligne du projet inchangés ; la règle le dit.
  await portfolio(page);
  await expect(globalValue(page)).toHaveText('50 %');
  await expect(rowProgress(page)).toHaveText('50 % (2/4)');
  await expect(page.locator('[data-total="progress"] .portfolio-rule')).toContainText('Les éditions diffusées des points ne sont pas comptées');
  await page.locator('[data-total="progress"] .portfolio-rule summary').click();
  await page.locator('[data-total="progress"]').scrollIntoViewIfNeeded();
  await shot(page, 'mandat-l3-5c-01-portefeuille-inchange', { hideNotifications: true });

  // 3. Générer un bilan : mêmes nombres que le tableau de bord (le bilan lui-même est un document ouvert, compté des deux côtés).
  await openProject(page);
  await ongletProjet(page, 'Documents', { exact: true });
  await creerDepuisModele(page, 'Générer un document…');
  const gen = page.getByRole('dialog', { name: 'Générer un document' });
  // Titre proposé par le modèle attendu avant la saisie : sur un poste lent, il arrivait pendant la saisie et s'y ajoutait
  // (« Bilan de projet (modèle générique)Bilan de mai », recette Windows du 18/12).
  await expect(gen.getByLabel('Titre du document')).not.toHaveValue('', { timeout: 30_000 });
  await gen.getByLabel('Titre du document').fill('Bilan de mai');
  await gen.getByRole('button', { name: 'Générer', exact: true }).click();
  await expect(gen).toBeHidden();
  // Attente de l'élément créé (poste lent, recette Windows du 2026-12-13 : relu avant d'être là).
  const trouverBilan = async () => (await api<{ id: string; title: string }[]>(page, 'items.list', { projectId: project.id })).find((d) => d.title === 'Bilan de mai');
  await expect
    .poll(async () => (await trouverBilan())?.id ?? null, { timeout: 30_000 })
    .not.toBeNull()
    .catch(async (e: unknown) => {
      // Relevé pour le poste qui échoue (GitHub seulement, QA-R02) : éléments du projet, fenêtres et messages à l'écran.
      const titres = (await api<{ title: string; typeKey: string }[]>(page, 'items.list', { projectId: project.id })).map((d) => `${d.typeKey}:${d.title}`);
      const ecran = await page.evaluate(`[...document.querySelectorAll('[role="dialog"], [role="alert"], [role="status"], .toast, .banner')].map((el) => (el.textContent || '').trim().slice(0, 300)).filter(Boolean)`);
      console.log(`[l3-5c] éléments : ${JSON.stringify(titres)}\n[l3-5c] à l'écran : ${JSON.stringify(ecran)}`);
      throw e;
    });
  const bilan = (await trouverBilan())!;
  const body = (await api<{ paragraphs: string[] }>(page, 'documents.previewFile', { documentId: bilan.id })).paragraphs.join('\n');
  const board = await dashboardCounts(page);
  // Plan et action terminés ; action à faire, cahier et bilan ouverts (avant la tranche : 4 ouverts dans le bilan, l'édition comptée).
  expect(board).toEqual({ done: 2, open: 3 });
  expect(body).toContain(`Éléments terminés : ${board.done}`);
  expect(body).toContain(`Éléments ouverts : ${board.open}`);
  await shot(page, 'mandat-l3-5c-02-tableau-de-bord', { hideNotifications: true });
  expect(erreurs).toEqual([]);

  // 4. Fermer, puis rouvrir l'application.
  await app.close();
  ({ app, page } = await launch(s));
  await page.setViewportSize({ width: 1440, height: 900 });
  page.on('pageerror', (e) => erreurs.push(e.message));
  await portfolio(page);
  // Le bilan, document ouvert, compte : 2 terminés sur 5 ; l'édition, non.
  await expect(globalValue(page)).toHaveText('40 %');
  await expect(rowProgress(page)).toHaveText('40 % (2/5)');

  // Panne (donnée manquante) : le point est supprimé — ses éditions ne sont plus reconnues, et l'édition compte de nouveau, partout.
  await api(page, 'report.remove', { id: point.id });
  await nav(page, 'Projets');
  await portfolio(page);
  await expect(globalValue(page)).toHaveText('33 %');
  await expect(rowProgress(page)).toHaveText('33 % (2/6)');
  await openProject(page);
  expect(await dashboardCounts(page)).toEqual({ done: 2, open: 4 });
  expect(erreurs).toEqual([]);
  await app.close();
});
