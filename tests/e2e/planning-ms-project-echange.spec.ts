/**
 * Échange de l'avancement avec Microsoft Project (D-337 ; UC-06, UC-16, UC-19, UC-21) sur le produit construit :
 * - avancement saisi depuis la fiche de la tâche (et non plus seulement dans la liste du Gantt), relu dans la colonne « % achevé » du Gantt ;
 * - recalcul avec « Reporter après aujourd'hui le travail en retard » : la tâche commencée en retard voit sa fin reportée, et c'est dit ;
 * - « Exporter vers MS Project… » : fichier XML de projet écrit à l'emplacement choisi (fenêtre simulée), avec avancement, lien et référence ;
 * - import de ce fichier, mis à jour comme dans Microsoft Project (60 %), dans un nouveau projet : case « Reprendre l'avancement et la référence »
 *   (D-424 : et case « Recréer les liens entre les tâches », bilan des liens dans l'aperçu et après l'import)
 *   cochée d'office, avancement montré dans l'aperçu, avancement écrit et référence enregistrée.
 * Dates passées fixes (octobre 2025, lundi à vendredi ; lundi 13 et 20).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { plusDOptions } from './helpers/fiche';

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
type ItemLite = { id: string; ref: string; title: string; percentComplete?: number; actualStart?: string };

async function stubSave(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}
async function stubOpen(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

test('Planning : avancement depuis la fiche, travail en retard reporté, export puis import MS Project avec l’avancement et la référence', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Échange');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Echange'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Échange');
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Migration', methodKey: 'builtin.simple' })).id;
  const mk = (title: string, debut: string, echeance: string) => api<ItemLite>(page, 'items.create', { projectId, typeKey: 'action', title, fields: { debut, echeance } });
  const A = await mk('Inventorier', '2025-10-13', '2025-10-17');
  const B = await mk('Migrer', '2025-10-20', '2025-10-21');
  await api(page, 'links.create', { projectId, fromId: B.id, toId: A.id, kind: 'depends_on' });
  await api(page, 'baselines.capture', { projectId, label: 'Planning validé' });

  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Migration');
  await ongletProjet(page, 'Planning');
  await page.getByRole('radiogroup', { name: 'Affichage du planning' }).getByRole('radio', { name: 'Gantt' }).check();
  // D6 (PIL-01, D-479) : Méthode simple 1.15.0 — chemin critique, colonnes et « Autres commandes » sous « Planification avancée ».
  await page.getByTestId('gantt-advanced-toggle').click();
  const view = page.getByTestId('gantt-view');
  const row = (it: ItemLite) => view.locator(`tr[data-row-id="${it.id}"]`);
  await expect(row(A).getByTestId('gantt-percent')).toContainText('0 %');

  // 1. Saisie depuis la fiche : 40 % → début réel proposé au début prévu (lundi 13).
  await row(A).getByRole('button', { name: A.title }).click();
  const editor = page.getByRole('dialog');
  await plusDOptions(editor); // D5 : sections secondaires sous « Plus d’options »
  const section = editor.getByTestId('item-progress');
  await expect(section.getByTestId('item-progress-value')).toHaveText('Rien de saisi : 0 %, ni début ni fin réels.');
  await section.getByTestId('item-progress-open').click();
  await section.getByTestId('item-progress-percent').fill('40');
  await expect(section.getByTestId('item-progress-start')).toHaveValue('2025-10-13');
  await section.getByTestId('item-progress-submit').click();
  await expect(section.getByTestId('item-progress-message')).toContainText(`Avancement de ${A.ref} : 40 %`);
  await expect(section.getByTestId('item-progress-value')).toHaveText('40 %, commencée le 13/10/2025.');
  await shot(page, 'd337-01-fiche-avancement');
  await editor.getByRole('button', { name: 'Fermer' }).first().click();
  await expect(row(A).getByTestId('gantt-percent')).toContainText('40 %');
  expect((await api<ItemLite>(page, 'items.get', { id: A.id })).percentComplete).toBe(40);

  // 2. Recalcul avec le report du travail en retard : le reste d'Inventorier (3 jours sur 5) reprend après aujourd'hui.
  await view.getByTestId('gantt-more').click(); // D1 : rangé dans « Autres commandes »
  await view.getByTestId('gantt-recalc-open').click();
  const panel = view.getByTestId('gantt-recalc-panel');
  await expect(panel.getByTestId('gantt-recalc-late')).not.toBeChecked();
  await panel.getByTestId('gantt-recalc-late').check();
  const table = panel.getByTestId('gantt-recalc-table');
  await expect(table.getByRole('row', { name: new RegExp(A.ref) })).toContainText('travail en retard reporté');
  await expect(table.getByRole('row', { name: new RegExp(B.ref) })).toBeVisible();
  await shot(page, 'd337-02-recalcul-retard');
  await panel.getByTestId('gantt-recalc-close').click();

  // 3. Export vers Microsoft Project : la référence montrée (n° 1) est écrite en référence n° 0.
  const target = join(s.root, 'migration.xml');
  await stubSave(app, target);
  await view.getByTestId('gantt-more').click(); // D1 : rangé dans « Autres commandes »
  await view.getByTestId('gantt-export-msp').click();
  await expect(page.getByText(/2 tâches exportées vers Microsoft Project, 1 lien, référence n° 1 pour 2 tâches/)).toBeVisible();
  const xml = readFileSync(target, 'utf8');
  expect(xml).toContain('<Name>Inventorier</Name>');
  expect(xml).toContain('<PercentComplete>40</PercentComplete><ActualStart>2025-10-13T08:00:00</ActualStart>');
  expect(xml).toContain('<Baseline><Number>0</Number><Start>2025-10-13T08:00:00</Start><Finish>2025-10-17T17:00:00</Finish><Duration>PT40H0M0S</Duration><DurationFormat>7</DurationFormat></Baseline>');
  expect(xml).toMatch(/<PredecessorLink><PredecessorUID>\d+<\/PredecessorUID><Type>1<\/Type><\/PredecessorLink>/);

  // 4. Le fichier revient de Microsoft Project avec 60 % : import dans un nouveau projet, avancement et référence repris.
  const back = join(s.root, 'migration-suivi.xml');
  writeFileSync(back, xml.replace('<PercentComplete>40</PercentComplete>', '<PercentComplete>60</PercentComplete>'));
  await rubrique(nav, 'Import');
  await page.getByRole('radio', { name: /Nouveau projet/ }).check();
  await page.getByLabel('Nom du nouveau projet').fill('Migration (suivi)');
  await page.getByLabel('Méthode').selectOption('builtin.simple');
  await stubOpen(app, back);
  await page.getByRole('button', { name: 'Parcourir…' }).click();
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();
  await expect(page.getByRole('heading', { name: '2. Correspondances' })).toBeVisible();
  await expect(page.getByTestId('imports-keep-progress')).toBeChecked();
  await expect(page.getByTestId('imports-keep-hierarchy')).toBeChecked();
  // D-424 (DATA-N08) : les liens du fichier sont recréés par défaut.
  await expect(page.getByTestId('imports-keep-links')).toBeChecked();
  await page.getByLabel('Destination de la colonne « Nom »').selectOption('title');
  await page.getByLabel('Destination de la colonne « Début »').selectOption('field:debut');
  await page.getByLabel('Destination de la colonne « Fin »').selectOption('field:echeance');
  await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
  await expect(page.getByRole('heading', { name: '3. Aperçu (rien n’est encore enregistré)' })).toBeVisible();
  await expect(page.locator('tr[data-line="1"] [data-imports="avancement"]')).toHaveText('avancement : 60 %, début réel 2025-10-13');
  await expect(page.getByTestId('imports-reference-rows')).toContainText('Les dates de référence de 2 tâches seront enregistrées comme nouvelle référence du projet');
  await expect(page.getByTestId('imports-links-summary')).toHaveText('1 lien sera créé, 0 ignoré.');
  await shot(page, 'd337-03-import-apercu');
  await page.getByRole('button', { name: 'Importer 2 lignes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toContainText('2 créés');
  await expect(page.getByTestId('imports-links-summary')).toHaveText('1 lien créé, 0 ignoré.');

  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const suivi = projects.find((p) => p.name === 'Migration (suivi)')!;
  const items = await api<ItemLite[]>(page, 'items.list', { projectId: suivi.id });
  expect(items.find((i) => i.title === 'Inventorier')).toMatchObject({ percentComplete: 60, actualStart: '2025-10-13' });
  // D-424 : le lien « Migrer dépend d'Inventorier » est revenu avec l'import.
  const links = await api<{ fromId: string; toId: string; dependencyType?: string }[]>(page, 'links.list', { projectId: suivi.id, kind: 'depends_on' });
  expect(links).toHaveLength(1);
  expect(links[0]).toMatchObject({ fromId: items.find((i) => i.title === 'Migrer')!.id, toId: items.find((i) => i.title === 'Inventorier')!.id });
  expect(links[0]!.dependencyType).toBeUndefined();
  const refs = await api<{ label: string }[]>(page, 'baselines.list', { projectId: suivi.id });
  expect(refs.map((r) => r.label)).toEqual(['Référence reprise de migration-suivi.xml']);
  await app.close();
});
