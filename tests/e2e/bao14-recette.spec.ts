/**
 * BAO-14 (UC-16, UC-20 et UC-11 en partie) — onglet « Recette » sur le produit construit : méthode avec bloc `modules.quality`,
 * campagne préparée puis annulée (corbeille, jamais une suppression définitive), réserve saisie puis levée PAR LA PERSONNE dans sa
 * fiche (aucun bouton « Lever » dans l'onglet), compteurs relus, thème sombre, et aucune requête hors du poste.
 * Troisième parcours (UC-25, relance 1 de l'étape 4) : campagne avec une exécution, une anomalie et une réserve →
 * « Procès-verbal » → document généré par la fenêtre de génération, listes limitées à la campagne.
 * Dates fixes lointaines (2031) : aucun essai ne dépend du jour.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { methodePV, methodeRecette, PV_BINDINGS } from '../fixtures/bao14/methode';
import { readPart } from '../fixtures/documents/docx-builder';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { versionLue } from './helpers/magasin';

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
type ItemLite = { id: string; ref: string; rev: number; deletedAt: string | null };
const setTheme = (page: Page, theme: string) =>
  page.evaluate((t) => (globalThis as unknown as { document: { documentElement: { setAttribute(n: string, v: string): void } } }).document.documentElement.setAttribute('data-theme', t), theme);

test('Recette : préparer et annuler une campagne, réserve levée dans sa fiche, compteurs, thème sombre, aucune requête hors du poste', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));

  await page.getByLabel('Nom de l’Espace de travail').fill('Recette');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Recette'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Recette');

  await api(page, 'methods.importDefinition', { definition: methodeRecette('test.recette') });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Portail usagers', methodKey: 'test.recette' })).id;
  const mk = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<ItemLite>(page, 'items.create', { projectId, typeKey, title, fields });
  const e1 = await mk('exigence', 'Connexion par compte usager');
  await mk('cas_test', 'Connexion valide', { exigence: e1.id, niveau: 'validation' });
  await mk('cas_test', 'Mot de passe erroné', { exigence: e1.id, niveau: 'validation' });
  const c1 = await mk('campagne', 'Recette fonctionnelle', { debut: '2031-10-01', fin: '2031-10-31' });
  // Réserve saisie (par la personne, ici par l'API), rendue bloquante.
  const r1 = await mk('reserve', 'Fiche serveur absente', { campagne: c1.id });
  await api(page, 'items.transition', { id: r1.id, rev: r1.rev, to: 'bloquante' });

  await ouvrirProjet(page, 'Portail usagers');
  await ongletProjet(page, 'Recette', { exact: true });
  const tabPanel = page.locator('[data-quality="onglet"]');
  await expect(tabPanel).toBeVisible();
  const row = tabPanel.locator(`tr[data-campaign="${c1.ref}"]`);
  await expect(row.locator('[data-count="todo"]')).toHaveText('0');
  await expect(tabPanel.locator('[data-reserves="blocked"]')).toContainText('1');
  // Anomalies reliées au cas de test (méthode d'essai) : la colonne dit « toutes campagnes » et la page l'explique.
  await expect(tabPanel.locator('[data-quality="campagnes"]').getByRole('columnheader', { name: 'Anomalies ouvertes sur ses cas de test (toutes campagnes)' })).toBeVisible();
  await expect(tabPanel.locator('[data-quality="portee-anomalies"]')).toContainText('compte donc dans chaque campagne');
  // Aucun bouton « Lever » dans l'onglet : aucune transition n'est lancée ici.
  await expect(tabPanel.getByRole('button', { name: /^Lever/ })).toHaveCount(0);
  await expect(tabPanel.getByRole('button', { name: 'Levée' })).toHaveCount(0);

  // Préparer une campagne : une exécution par cas de test choisi.
  const prep = tabPanel.locator('[data-quality="preparer"]');
  await prep.getByLabel('Campagne').selectOption({ label: `${c1.ref} — Recette fonctionnelle` });
  await prep.getByRole('checkbox', { name: /Connexion valide/ }).check();
  await prep.getByRole('checkbox', { name: /Mot de passe erroné/ }).check();
  await prep.getByRole('button', { name: 'Préparer 2 exécutions' }).click();
  await expect(prep.getByRole('status')).toContainText('2 exécutions créées');
  await expect(row.locator('[data-count="todo"]')).toHaveText('2');
  const created = (await api<(ItemLite & { typeKey: string; fields: Record<string, unknown> })[]>(page, 'items.list', { projectId })).filter((i) => i.typeKey === 'execution');
  expect(created).toHaveLength(2);
  expect(created.every((x) => x.fields.campagne === c1.id)).toBe(true);
  await shot(page, 'bao14-recette-preparee');

  // Annuler : les exécutions vont à la corbeille (restaurables), les compteurs reviennent.
  await prep.getByRole('button', { name: 'Annuler' }).click();
  await expect(prep.getByRole('status')).toContainText('2 exécutions mises à la corbeille');
  await expect(row.locator('[data-count="todo"]')).toHaveText('0');
  for (const x of created) expect((await api<ItemLite>(page, 'items.get', { id: x.id })).deletedAt).not.toBeNull();

  // La réserve s'ouvre dans sa fiche ; la personne la lève elle-même.
  await tabPanel.locator(`tr[data-reserve="${r1.ref}"]`).getByRole('button', { name: new RegExp(`${r1.ref} Fiche serveur absente`) }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Levée', exact: true }).click();
  await expect.poll(async () => (await api<{ state: string }>(page, 'items.get', { id: r1.id })).state).toBe('levee');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(tabPanel.locator('[data-reserves="blocked"]')).toContainText('0');
  await expect(tabPanel.locator('[data-reserves="lifted"]')).toContainText('1');
  await expect(tabPanel.locator(`tr[data-reserve="${r1.ref}"]`)).toHaveAttribute('data-status', 'lifted');

  // Le nombre d'anomalies d'une gravité ouvre leur liste, et la ligne mène à la fiche (D-1299).
  const c0 = (await api<(ItemLite & { typeKey: string; title: string })[]>(page, 'items.list', { projectId })).find((i) => i.title === 'Connexion valide')!;
  const a1 = await mk('anomalie', 'Le compte reste bloqué', { cas_test: c0.id, gravite: 'majeure' });
  const majeures = tabPanel.locator('[data-quality="anomalies"] [data-severity="majeure"]').getByRole('button');
  await expect(majeures).toHaveText('1');
  await expect(majeures).toHaveAttribute('aria-expanded', 'false');
  await majeures.click();
  const liste = tabPanel.locator('[data-quality="liste-anomalies"]');
  await expect(liste.locator('tbody tr')).toHaveCount(1);
  await liste.getByRole('button', { name: `${a1.ref} Le compte reste bloqué — ouvrir la fiche` }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(a1.ref);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await majeures.click();
  await expect(liste).toHaveCount(0);

  // Thème sombre : les tableaux suivent les jetons du produit.
  const ink = () => tabPanel.locator('.quality-block').first().evaluate((el) => (globalThis as unknown as { getComputedStyle(e: unknown): { color: string } }).getComputedStyle(el).color);
  const light = await ink();
  await setTheme(page, 'dark');
  expect(await ink()).not.toBe(light);
  await shot(page, 'bao14-recette-sombre');
  await setTheme(page, 'light');

  const outside = requests.filter((u) => !/^(app|data|blob|devtools|chrome-extension|about):/i.test(u));
  expect(outside).toEqual([]);
  await app.close();
});

test('Matrice de traçabilité : lue à l’écran, tableau accessible, exigence sans test et test sans exigence signalés', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Matrice');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Matrice'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Matrice');

  await api(page, 'methods.importDefinition', { definition: methodeRecette('test.matrice') });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Portail agents', methodKey: 'test.matrice' })).id;
  const mk = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<ItemLite>(page, 'items.create', { projectId, typeKey, title, fields });
  const e1 = await mk('exigence', 'Export des demandes');
  const e2 = await mk('exigence', 'Archivage annuel');
  const t1 = await mk('cas_test', 'Export au format tableur', { exigence: e1.id, niveau: 'validation' });
  const t2 = await mk('cas_test', 'Contrôle sans exigence', { niveau: 'integration' });
  const old = await mk('campagne', 'Recette 1', { fin: '2031-09-30' });
  const recent = await mk('campagne', 'Recette 2', { fin: '2031-10-31' });
  const x1 = await mk('execution', 'Export 1', { cas_test: t1.id, campagne: old.id });
  await api(page, 'items.transition', { id: x1.id, rev: x1.rev, to: 'en_echec' });
  const x2 = await mk('execution', 'Export 2', { cas_test: t1.id, campagne: recent.id });
  await api(page, 'items.transition', { id: x2.id, rev: x2.rev, to: 'reussie' });
  const an = await mk('anomalie', 'Colonnes inversées', { cas_test: t1.id, gravite: 'majeure' });
  const act = await mk('action', 'Corriger l’ordre des colonnes');
  await api(page, 'links.create', { projectId, fromId: act.id, toId: e1.id, kind: 'relates' });

  await ouvrirProjet(page, 'Portail agents');
  await ongletProjet(page, 'Recette', { exact: true });
  const matrix = page.locator('[data-quality="matrice"]');
  const table = matrix.getByRole('table', { name: /Matrice de traçabilité/ });
  await expect(table).toBeVisible();
  await expect(table.getByRole('columnheader')).toHaveText(['Exigence', 'Cas de test', 'Dernier résultat', 'Anomalies ouvertes', 'Actions', 'Réserves']);
  // Dernier résultat : celui de la campagne la plus récente (réussi), pas l'échec de la première.
  const row = table.locator(`tr[data-test="${t1.ref}"]`);
  await expect(row.locator('[data-outcome]')).toHaveAttribute('data-outcome', 'passed');
  await expect(row).toContainText(`Réussi (${recent.ref})`);
  await expect(row).toContainText(an.ref);
  await expect(row).toContainText(act.ref);
  await expect(table.locator(`tr[data-requirement="${e2.ref}"]`)).toContainText('Aucun cas de test');
  await expect(matrix.locator('[data-quality="sans-exigence"]')).toContainText(t2.ref);
  // La cellule ouvre la fiche de l'élément.
  await row.getByRole('button', { name: new RegExp(`^${an.ref} `) }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await shot(page, 'bao14-matrice');
  await setTheme(page, 'dark');
  await shot(page, 'bao14-matrice-sombre');
  await setTheme(page, 'light');
  await app.close();
});

test('Procès-verbal d’une campagne : bouton par campagne, fenêtre de génération, document généré, listes limitées à la campagne', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.getByLabel('Nom de l’Espace de travail').fill('Procès-verbal');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'PV'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Procès-verbal');

  await api(page, 'methods.importDefinition', { definition: methodePV('test.pv') });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Paie agents', methodKey: 'test.pv' })).id;
  // Modèle issu du procès-verbal générique de la bibliothèque, relié au type Document, correspondances posées, publié.
  const tpl = await api<{ id: string; versions: { id: string }[] }>(page, 'documents.addFromLibrary', { libraryKey: 'generique.pv_recette' });
  await api(page, 'documents.associateTemplate', { templateId: tpl.id, methodKey: 'test.pv', typeKey: 'document' });
  await api(page, 'documents.setBindings', { versionId: tpl.versions[0]!.id, bindings: PV_BINDINGS });
  await api(page, 'documents.publishTemplateVersion', { versionId: tpl.versions[0]!.id });

  const mk = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<ItemLite>(page, 'items.create', { projectId, typeKey, title, fields });
  const c1 = await mk('campagne', 'Recette paie', { debut: '2031-10-01', fin: '2031-10-31' });
  const c2 = await mk('campagne', 'Recette congés', { debut: '2031-09-01', fin: '2031-09-30' });
  const t1 = await mk('cas_test', 'Calcul du net', { niveau: 'validation' });
  const t2 = await mk('cas_test', 'Solde des congés', { niveau: 'validation' });
  // Campagne 1 : une exécution, une anomalie (sur son cas de test), une réserve. Campagne 2 : les mêmes, ailleurs.
  await mk('execution', 'Exécution du calcul du net', { cas_test: t1.id, campagne: c1.id });
  await mk('anomalie', 'Arrondi faux', { cas_test: t1.id, gravite: 'majeure' });
  await mk('reserve', 'Bulletin de décembre à revoir', { campagne: c1.id });
  await mk('execution', 'Exécution du solde des congés', { cas_test: t2.id, campagne: c2.id });
  await mk('anomalie', 'Solde négatif', { cas_test: t2.id, gravite: 'majeure' });
  await mk('reserve', 'Report non repris', { campagne: c2.id });

  await ouvrirProjet(page, 'Paie agents');
  await ongletProjet(page, 'Recette', { exact: true });
  const tabPanel = page.locator('[data-quality="onglet"]');
  await expect(tabPanel).toBeVisible();
  // Un bouton par campagne.
  await expect(tabPanel.locator('[data-quality="proces-verbal"]')).toHaveCount(2);
  const row = tabPanel.locator(`tr[data-campaign="${c1.ref}"]`);
  await row.getByRole('button', { name: `Procès-verbal de la campagne ${c1.ref} — Recette paie` }).click();

  const dialog = page.getByRole('dialog', { name: 'Générer un document' });
  await expect(dialog).toBeVisible();
  // Modèle proposé d'avance (le seul issu du procès-verbal générique) ; phrase de la restriction sous le modèle.
  await expect(dialog.getByLabel('Modèle')).toBeDisabled();
  await expect(dialog.getByLabel('Modèle')).toHaveValue(tpl.id);
  await expect(dialog.locator('[data-generate-restriction]').first()).toHaveText(`Listes limitées à la campagne « ${c1.ref} — Recette paie ».`);
  await shot(page, 'bao14-pv-fenetre');
  await dialog.getByLabel('Titre du document').fill('PV recette paie');
  await dialog.getByRole('button', { name: 'Générer', exact: true }).click();
  await expect(dialog).toBeHidden();

  // Document généré : une seule version, listes limitées à la campagne 1 (exécution de la campagne 2 absente du fichier).
  type Doc = { item: { id: string; title: string; fields: Record<string, unknown> }; versions: { absolutePath: string; report: { restricted?: { typeKey: string; rows: number }[]; missing: { slot: string }[] } }[] };
  const list = await api<{ item: { id: string; title: string } }[]>(page, 'documents.list', { projectId });
  expect(list.map((d) => d.item.title)).toEqual(['PV recette paie']);
  const doc = await api<Doc>(page, 'documents.get', { documentId: list[0]!.item.id });
  expect(doc.versions).toHaveLength(1);
  const xml = readPart(await versionLue(page, doc.versions[0]!));
  expect(xml).toContain('Exécution du calcul du net');
  expect(xml).not.toContain('Exécution du solde des congés');
  // Version 2 du modèle (BAO-14 M5) : liste « Réserves » de la campagne 1 seulement.
  expect(xml).toContain('Bulletin de décembre à revoir');
  expect(xml).not.toContain('Report non repris');
  // Version 3 (D-1312) : liste « Anomalies » de la campagne 1 seulement.
  expect(xml).toContain('Arrondi faux');
  expect(xml).not.toContain('Solde négatif');
  // Les quatre types restreints, un nombre de lignes écrites par type (le modèle v3 a trois listes : exécutions, anomalies et réserves).
  expect(doc.versions[0]!.report.restricted).toEqual([
    { typeKey: 'execution', label: 'Exécution', rows: 1 },
    { typeKey: 'cas_test', label: expect.any(String), rows: 0 },
    { typeKey: 'anomalie', label: expect.any(String), rows: 1 },
    { typeKey: 'reserve', label: 'Réserve', rows: 1 },
  ]);
  // Aucune décision écrite par le logiciel : valeurs absentes signalées.
  expect(doc.versions[0]!.report.missing.map((m) => m.slot)).toEqual(expect.arrayContaining(['decision', 'date_decision', 'signataires']));
  expect(doc.item.fields.decision ?? null).toBeNull();

  const outside = requests.filter((u) => !/^(app|data|blob|devtools|chrome-extension|about):/i.test(u));
  expect(outside).toEqual([]);
  await app.close();
});
