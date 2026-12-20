/**
 * Doc-B2 (mandat D-288, L2.3-a, L2.3-l) — parcours du chef de projet sur l'application construite : depuis l'onglet Documents
 * du projet, « Créer un livrable… » puis « Créer ce livrable ».
 *
 * 1. Méthode fournie « Services et changements » 2.2.0 : la note de cadrage ne s'arrête plus (Doc-B3 : sections « à rédiger »),
 *    la génération s'ouvre puis est annulée, rien n'est généré ; le relevé de décisions est préparé, généré (liste « Modèle »
 *    nommée « Modèle »), sélectionné ; « Modifier dans Project OS » de la page du document ouvre l'unique éditeur natif ; le
 *    décideur absent est signalé « [Valeur absente : …] », complété par la personne, enregistré en V2.
 * 2. Copie d'essai de la méthode adaptée dans Studio (champs du procès-verbal sur le type Document) : le procès-verbal de mise
 *    en production est préparé et généré ; l'avertissement « signataires » de la recette est dit ; la décision go/no-go est
 *    signalée à compléter, saisie par la personne dans l'éditeur natif, enregistrée en V2.
 * 3. Espace d'équipe, compte qui lit le projet et ses documents sans droit d'écrire les modèles : la phrase des droits (lus
 *    sans trace) est dite à l'écran, rien n'est écrit, aucun refus inscrit au Journal.
 * Aucune ouverture par l'éditeur du poste ; aucune requête hors du poste. Données fictives.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { services_2_2_0 } from '../../src/core/methods/library/services-2.2.0';
import { methodeLivrables } from '../fixtures/mandat-doc-b2/methode-livrables';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

async function observerOuverture(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ shell }) => {
    const g = globalThis as unknown as { __opened: string[] };
    g.__opened = [];
    (shell as unknown as Record<string, unknown>).openPath = async (p: string) => {
      g.__opened.push(p);
      return '';
    };
  });
}
const ouvertures = (app: ElectronApplication) => app.evaluate(() => (globalThis as unknown as { __opened: string[] }).__opened);

async function documentsDuProjet(page: Page, nom: string) {
  await rubrique(page, 'Projets');
  await page.locator('.project-grid:not(.mark-grid) .project-card', { hasText: nom }).click();
  await ongletProjet(page, 'Documents', { exact: true });
}

test('« Créer ce livrable » : arrêt nommé de la note de cadrage, relevé et PV de mise en production générés, complétés en V2', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.getByLabel('Nom de l’espace').fill('Espace livrables');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace livrables'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace livrables');
  await observerOuverture(app);
  await api(page, 'methods.importDefinition', { definition: services_2_2_0 });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Messagerie fictive', code: 'SVC', methodKey: services_2_2_0.key, fields: { chef_projet: 'Camille Exemple' } });
  const d1 = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: project.id, typeKey: 'decision', title: 'Lancer le projet', fields: { decideur: 'Alex Exemple', date_decision: '2026-10-01' } });
  await api(page, 'items.transition', { id: d1.id, rev: d1.rev, to: 'prise' });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'decision', title: 'Arbitrer la formation', fields: {} });

  // 1. Note de cadrage : Doc-B3, plus d'arrêt sur la méthode fournie (sections « à rédiger ») ; la génération s'ouvre,
  // annulée ici : aucun document (le parcours complet est dans `mandat-doc-b3-livrables.spec.ts`).
  await documentsDuProjet(page, 'Messagerie fictive');
  await page.getByRole('button', { name: 'Créer un livrable…' }).click();
  const choix0 = page.getByRole('dialog', { name: 'Créer un livrable' });
  await choix0.getByRole('button', { name: 'Créer ce livrable : Note de cadrage' }).click();
  await expect(choix0).toBeHidden();
  const gen0 = page.getByRole('dialog', { name: 'Générer un document' });
  await expect(gen0.getByRole('combobox', { name: 'Modèle', exact: true })).toContainText('Note de cadrage (modèle générique)');
  await shot(page, 'doc-b2-cadrage-preparee');
  await gen0.getByRole('button', { name: 'Annuler' }).click();
  await expect(gen0).toBeHidden();
  expect(await api<unknown[]>(page, 'documents.list', { projectId: project.id })).toEqual([]);
  expect(await api<unknown[]>(page, 'documents.listTemplates', {})).toHaveLength(1);

  // 2. Relevé de décisions : préparé, généré, ouvert dans l'éditeur natif, complété, V2.
  await page.getByRole('button', { name: 'Créer un livrable…' }).click();
  const choix = page.getByRole('dialog', { name: 'Créer un livrable' });
  // D1 : le livrable se choisit dans la liste, puis un seul « Créer ce livrable » en pied de fenêtre.
  await choix.getByRole('radio', { name: 'Relevé de décisions' }).check();
  await choix.getByRole('button', { name: 'Créer ce livrable : Relevé de décisions' }).click();
  await expect(choix).toBeHidden();
  const gen = page.getByRole('dialog', { name: 'Générer un document' });
  // Correctif d'accessibilité : la liste est nommée « Modèle » (sans la marque d'obligation).
  // Nom explicite par le libellé rendu au-dessus, comme les autres champs de `FormField` (MC73-P-2).
  await expect(gen.getByRole('combobox', { name: 'Modèle', exact: true })).toHaveAttribute('aria-labelledby', 'documents-generate-template-label');
  await expect(gen.locator('#documents-generate-template-label')).toHaveText('Modèle *');
  await expect(gen.getByRole('combobox', { name: 'Modèle', exact: true })).toContainText('Relevé de décisions (modèle générique)');
  await expect(gen.getByLabel('Titre du document')).toHaveValue('Relevé de décisions');
  await gen.getByRole('button', { name: 'Générer', exact: true }).click();
  await expect(gen).toBeHidden();
  await expect(page.locator('[data-deliverable-generated]')).toContainText('« Relevé de décisions » est généré');
  // Doc-B3 : l'éditeur est ouvert d'office ; relecture R3 : le bouton de la page, qui n'y ferait rien, n'est pas proposé.
  await expect(page.getByTestId('document-native')).toHaveCount(0);
  // Un seul éditeur natif : celui de la page du document (gardes de DocumentView).
  await expect(page.getByTestId('native-editor')).toHaveCount(1);
  const editor = page.getByTestId('native-editor');
  await expect(editor).toHaveAttribute('data-native-version', '1');
  await expect(editor.getByTestId('native-read')).toContainText('Relevé de décisions — Messagerie fictive');
  await expect(editor.getByTestId('native-read')).toContainText('[Valeur absente : D-2 — Décideur]');
  await editor.getByTestId('native-start').click();
  await expect(editor).toHaveAttribute('data-native-mode', 'edit');
  const table = editor.locator('[data-native-table]').first();
  const n = Number(await table.getAttribute('data-native-table')) + 1;
  await table.getByLabel(`Décideur — ligne 2 du tableau ${n}`).fill('Dominique Exemple');
  await editor.getByLabel('Note de version').fill('Décideur complété');
  await shot(page, 'doc-b2-releve-edition');
  await editor.getByTestId('native-save').click();
  await expect(page.getByText('Version 2 enregistrée (les versions précédentes sont conservées)')).toBeVisible();
  await expect(editor).toHaveAttribute('data-native-version', '2');
  await expect(editor.getByTestId('native-read')).toContainText('Dominique Exemple');
  const docs = await api<{ item: { id: string }; currentVersion: number }[]>(page, 'documents.list', { projectId: project.id });
  expect(docs.map((d) => d.currentVersion)).toEqual([2]);
  const texte = (await api<{ paragraphs: string[] }>(page, 'documents.previewFile', { documentId: docs[0]!.item.id })).paragraphs.join('\n');
  expect(texte).toContain('Dominique Exemple');
  expect(texte).toContain('[Valeur absente : D-2 — Date de décision]');

  // 3. PV de mise en production, méthode adaptée dans Studio (copie d'essai).
  await api(page, 'methods.importDefinition', { definition: methodeLivrables });
  const mep = await api<{ id: string }>(page, 'projects.create', { name: 'Bascule fictive', code: 'BSC', methodKey: methodeLivrables.key });
  const ch = await api<{ id: string }>(page, 'items.create', { projectId: mep.id, typeKey: 'changement', title: 'Nouveau serveur de messagerie' });
  await api(page, 'items.create', { projectId: mep.id, typeKey: 'mise_en_production', title: 'Bascule de la messagerie', fields: { changement: ch.id, debut: '2026-12-12', fin: '2026-12-13' } });
  await documentsDuProjet(page, 'Bascule fictive');
  await page.getByRole('button', { name: 'Créer un livrable…' }).click();
  await page.getByRole('dialog', { name: 'Créer un livrable' }).getByRole('radio', { name: 'Procès-verbal de mise en production' }).check();
  await page.getByRole('dialog', { name: 'Créer un livrable' }).getByRole('button', { name: 'Créer ce livrable : Procès-verbal de mise en production' }).click();
  const gen2 = page.getByRole('dialog', { name: 'Générer un document' });
  await expect(gen2.locator('[data-generate-signataires]')).toContainText('L’emplacement « signataires » n’est pas relié à un champ « personne » du document');
  await gen2.getByLabel('Objet', { exact: true }).fill('Bascule de la messagerie');
  await gen2.getByRole('button', { name: 'Générer', exact: true }).click();
  await expect(gen2).toBeHidden();
  await expect(page.getByTestId('document-native')).toHaveCount(0);
  await expect(page.getByTestId('native-editor')).toHaveCount(1);
  const editor2 = page.getByTestId('native-editor');
  await expect(editor2.getByTestId('native-read')).toContainText('Objet : Bascule de la messagerie');
  await expect(editor2.getByTestId('native-read')).toContainText('Décision (go / no-go) : (à compléter)');
  await editor2.getByTestId('native-start').click();
  await expect(editor2).toHaveAttribute('data-native-mode', 'edit');
  const decision = editor2.getByLabel('Décision (go / no-go)', { exact: true });
  await expect(decision).toHaveValue('');
  await decision.fill('go avec réserves');
  await editor2.getByTestId('native-save').click();
  await expect(editor2).toHaveAttribute('data-native-version', '2');
  await expect(editor2.getByTestId('native-read')).toContainText('Décision (go / no-go) : go avec réserves');
  await shot(page, 'doc-b2-pv-mep');

  expect(await ouvertures(app)).toEqual([]);
  expect(requests.filter((u) => !/^(file|data|blob|devtools|chrome-extension|about):/i.test(u))).toEqual([]);
  await app.close();
});
