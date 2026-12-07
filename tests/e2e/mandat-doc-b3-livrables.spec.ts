/**
 * Doc-B3 (mandat D-288, L2.3-a, L2.3-l) — parcours du chef de projet sur l'application construite, un par modèle, sur les
 * méthodes fournies : onglet Documents → « Créer un livrable… » → « Créer ce livrable » → « Générer » ; l'éditeur natif de la
 * page du document est **ouvert d'office** (aucun clic sur « Modifier dans Project OS » de la page) ; la personne rédige une
 * section « à rédiger » ou saisit une valeur, modifie un tableau, enregistre la version 2, exporte en DOCX et en PDF (sans
 * programme tiers) et commente la page du document.
 *
 * 1. Note de cadrage, « Services et changements » 2.2.0 : sections libres « à rédiger », ligne ajoutée au tableau des risques.
 * 2. Relevé de décisions, « Agile » 1.0.0 (sans champ « chef de projet ») : responsable « à compléter », décideur saisi.
 * 3. PV de mise en production, « Agile » 1.0.0 (aucun type « mise en production ») : tableaux à remplir, décision saisie.
 * 4. Espace d'équipe : Lou lit tout sans écrire ; ouvrir l'onglet Documents, revenir dans la fenêtre et tenter « Créer ce
 *    livrable » n'inscrivent **aucun** refus au Journal (relevé automatique selon le droit, droits des modèles lus sans trace).
 * Aucune ouverture par l'éditeur du poste ; aucune requête hors du poste. Données fictives.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { agile_1_0_0 } from '../../src/core/methods/library/agile-1.0.0';
import { services_2_2_0 } from '../../src/core/methods/library/services-2.2.0';
import { launch, sandbox, sansCodeSurCePoste, shot, type Sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';

/** Marqueur d'une section « à rédiger » : il nomme la section (relecture R2). */
const MARK = (slot: string) => `[Valeur absente : À rédiger — ${slot}]`;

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

async function stubSaveDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}
const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

async function documentsDuProjet(page: Page, nom: string) {
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-grid:not(.mark-grid) .project-card', { hasText: nom }).click();
  // Onglet du module (une méthode peut avoir une vue « Documents » homonyme).
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
}

async function espace(page: Page, s: Sandbox, nom: string, dossier: string) {
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, dossier));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
}

/** « Créer un livrable… » → « Créer ce livrable » → « Générer » : l'éditeur natif s'ouvre seul, une seule fois. */
async function creerEtGenerer(page: Page, label: string, modele: string) {
  await page.getByRole('button', { name: 'Créer un livrable…' }).click();
  const choix = page.getByRole('dialog', { name: 'Créer un livrable' });
  await choix.getByRole('button', { name: `Créer ce livrable : ${label}` }).click();
  // Aucun arrêt sur la méthode fournie : la génération s'ouvre sur le modèle préparé.
  await expect(choix).toBeHidden();
  const gen = page.getByRole('dialog', { name: 'Générer un document' });
  await expect(gen.getByRole('combobox', { name: 'Modèle', exact: true })).toContainText(modele);
  await expect(gen.getByLabel('Titre du document')).toHaveValue(label);
  await gen.getByRole('button', { name: 'Générer', exact: true }).click();
  await expect(gen).toBeHidden();
  await expect(page.locator('[data-deliverable-generated]')).toContainText(`« ${label} » est généré et ouvert ci-dessous dans Project OS.`);
  // Ouvert d'office, sans clic sur « Modifier dans Project OS » de la page : un seul éditeur natif, version 1.
  const editor = page.getByTestId('native-editor');
  await expect(editor).toHaveCount(1);
  await expect(editor).toHaveAttribute('data-native-version', '1');
  await expect(editor).toHaveAttribute('data-native-mode', 'read');
  // Relecture R3 : le bandeau envoie vers « Modifier dans Project OS » de l'éditeur, le seul bouton de ce nom à l'écran (celui
  // de la barre de la page, sans effet sur l'éditeur déjà ouvert, n'est pas proposé pendant l'ouverture d'office).
  await expect(page.locator('[data-deliverable-generated]')).toContainText('cliquez « Modifier dans Project OS » dans l’éditeur ci-dessous');
  await expect(page.getByTestId('document-native')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Modifier dans Project OS', exact: true })).toHaveCount(1);
  return editor;
}

/** Le bouton que nomme le bandeau : l'éditeur passe en modification (relecture R3). */
async function modifier(editor: ReturnType<Page['getByTestId']>) {
  await editor.getByTestId('native-start').click();
  await expect(editor).toHaveAttribute('data-native-mode', 'edit');
}

/** Enregistrement de la V2, exports DOCX (à l'identique) et PDF, commentaire sur la page du document. */
async function v2ExportsCommentaire(app: ElectronApplication, page: Page, s: Sandbox, projectId: string, nom: string, note: string, texteV2: string, ecarts: string[] = []) {
  const editor = page.getByTestId('native-editor');
  await editor.getByLabel('Note de version').fill(note);
  await editor.getByTestId('native-save').click();
  await expect(page.getByText('Version 2 enregistrée (les versions précédentes sont conservées)')).toBeVisible();
  await expect(editor).toHaveAttribute('data-native-version', '2');
  await expect(editor.getByTestId('native-read')).toContainText(texteV2);
  await expect(page.getByTestId('native-editor')).toHaveCount(1);
  const docs = await api<{ item: { id: string }; currentVersion: number }[]>(page, 'documents.list', { projectId });
  expect(docs.map((d) => d.currentVersion)).toEqual([2]);
  const documentId = docs[0]!.item.id;
  // Ni section rédigée, ni tableau à remplir ne se compare aux données du projet : seuls les écarts attendus (valeur reliée
  // modifiée dans le document) sont relevés.
  expect((await api<{ divergences: { key: string }[] }>(page, 'documents.divergences', { documentId })).divergences.map((d) => d.key)).toEqual(ecarts);
  const detail = await api<{ versions: { sha256: string }[] }>(page, 'documents.get', { documentId });

  const docxPath = join(s.root, `${nom} v2.docx`);
  await stubSaveDialog(app, docxPath);
  await editor.locator('[data-native-export="docx"]').click();
  await expect(page.getByText(/Version 2 exportée en DOCX par Project OS, sans programme tiers/)).toBeVisible();
  expect(sha(docxPath)).toBe(detail.versions[1]!.sha256);
  const pdfPath = join(s.root, `${nom} v2.pdf`);
  await stubSaveDialog(app, pdfPath);
  await editor.locator('[data-native-export="pdf"]').click();
  await expect(page.getByText(/Version 2 exportée en PDF par Project OS, sans programme tiers/)).toBeVisible({ timeout: 60_000 });
  expect(existsSync(pdfPath)).toBe(true);
  expect(readFileSync(pdfPath).subarray(0, 5).toString('latin1')).toBe('%PDF-');

  const fil = page.locator('.documents-document').getByTestId('comments-block');
  await fil.getByLabel('Votre commentaire').fill(`${nom} : à relire avant diffusion.`);
  await fil.getByRole('button', { name: 'Publier' }).click();
  await expect(fil.locator('.card-comment-text').first()).toContainText(`${nom} : à relire avant diffusion.`);
}

async function debut(s: Sandbox, def: MethodDefinition, projet: { name: string; code: string; fields?: Record<string, unknown> }) {
  const { app, page } = await launch(s);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await espace(page, s, 'Espace livrables', 'Espace livrables');
  await observerOuverture(app);
  await api(page, 'methods.importDefinition', { definition: def });
  const project = await api<{ id: string }>(page, 'projects.create', { ...projet, methodKey: def.key });
  return { app, page, requests, projectId: project.id };
}

async function fin(app: ElectronApplication, requests: string[]) {
  expect(await ouvertures(app)).toEqual([]);
  expect(requests.filter((u) => !/^(file|data|blob|devtools|chrome-extension|about):/i.test(u))).toEqual([]);
  await app.close();
}

test('note de cadrage (Services 2.2.0) : créée, éditeur ouvert d’office, section rédigée, risque ajouté, V2, DOCX et PDF, commentaire', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, requests, projectId } = await debut(s, services_2_2_0, { name: 'Messagerie fictive', code: 'SVC', fields: { chef_projet: 'Camille Exemple' } });
  await api(page, 'items.create', { projectId, typeKey: 'risque', title: 'Panne du relais de messagerie' });
  await documentsDuProjet(page, 'Messagerie fictive');
  const editor = await creerEtGenerer(page, 'Note de cadrage', 'Note de cadrage (modèle générique)');
  await expect(editor.getByTestId('native-read')).toContainText('Note de cadrage — Messagerie fictive');
  await expect(editor.getByTestId('native-read')).toContainText('Responsable : Camille Exemple');
  await expect(editor.getByTestId('native-read')).toContainText(MARK('contexte'));
  await expect(editor.getByTestId('native-read')).toContainText(MARK('criteres_reussite'));
  // Relecture R2 : le compte rendu nomme les sections à rédiger, à part des données vraiment manquantes.
  const toWrite = page.getByTestId('documents-to-write');
  await expect(toWrite).toContainText('13 sections à rédiger dans le document');
  await expect(toWrite).toContainText(': contexte, besoin, objectifs, perimetre, exclusions, parties_prenantes, contraintes, hypotheses, jalons, moyens, organisation, decisions_attendues, criteres_reussite.');
  await expect(page.locator('.documents-missing')).not.toContainText('À rédiger');
  await shot(page, 'doc-b3-cadrage-ouverte');

  await modifier(editor);
  // Première section « à rédiger » : le contexte (champ vide, marqueur en indication).
  await editor.locator(`textarea[placeholder="${MARK('contexte')}"]`).fill('Remplacer le relais de messagerie fictif avant la fin du contrat.');
  const table = editor.locator('[data-native-table]').first();
  const n = Number(await table.getAttribute('data-native-table')) + 1;
  await table.getByRole('button', { name: `Ajouter une ligne au tableau ${n}` }).click();
  await table.getByLabel(`Intitulé — ligne 2 du tableau ${n}`).fill('Retard de livraison du serveur');
  await table.getByLabel(`Statut — ligne 2 du tableau ${n}`).fill('Ouvert');
  await shot(page, 'doc-b3-cadrage-edition');
  await v2ExportsCommentaire(app, page, s, projectId, 'Note de cadrage', 'Contexte enregistré', 'Remplacer le relais de messagerie fictif avant la fin du contrat.');
  await expect(page.getByTestId('native-read')).toContainText('Retard de livraison du serveur');
  await shot(page, 'doc-b3-cadrage-v2');
  await fin(app, requests);
});

test('relevé de décisions (Agile 1.0.0, sans « chef de projet ») : créé, éditeur ouvert d’office, décideur saisi, V2, DOCX et PDF, commentaire', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, requests, projectId } = await debut(s, agile_1_0_0, { name: 'Portail fictif', code: 'AGI' });
  await api(page, 'items.create', { projectId, typeKey: 'decision', title: 'Choisir le gestionnaire de contenu', fields: {} });
  await documentsDuProjet(page, 'Portail fictif');
  const editor = await creerEtGenerer(page, 'Relevé de décisions', 'Relevé de décisions (modèle générique)');
  await expect(editor.getByTestId('native-read')).toContainText('Relevé de décisions — Portail fictif');
  // Responsable sans donnée de même nom dans la méthode : à compléter, jamais deviné.
  await expect(editor.getByTestId('native-read')).toContainText('Responsable : (à compléter)');
  await modifier(editor);
  await editor.getByLabel('Responsable', { exact: true }).fill('Alex Exemple');
  const table = editor.locator('[data-native-table]').first();
  const n = Number(await table.getAttribute('data-native-table')) + 1;
  await table.getByLabel(`Décideur — ligne 1 du tableau ${n}`).fill('Comité fictif');
  // Le décideur est une valeur reliée (champ de la décision) : sa saisie dans le document est un écart, proposé au report.
  await v2ExportsCommentaire(app, page, s, projectId, 'Relevé de décisions', 'Décideur complété', 'Comité fictif', ['decisions[D-1].decideur']);
  await expect(page.getByTestId('native-read')).toContainText('Responsable : Alex Exemple');
  await shot(page, 'doc-b3-releve-v2');
  // Éditeur fermé : le bouton de la page revient et rouvre l'éditeur (comportement d'avant Doc-B3).
  await editor.getByRole('button', { name: 'Fermer', exact: true }).click();
  await expect(page.getByTestId('native-editor')).toHaveCount(0);
  await page.getByTestId('document-native').click();
  await expect(page.getByTestId('native-editor')).toHaveCount(1);
  await expect(page.getByTestId('native-editor')).toHaveAttribute('data-native-version', '2');
  await fin(app, requests);
});

test('PV de mise en production (Agile 1.0.0) : créé, éditeur ouvert d’office, tableaux remplis, décision saisie, V2, DOCX et PDF, commentaire', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, requests, projectId } = await debut(s, agile_1_0_0, { name: 'Portail fictif', code: 'AGI' });
  await documentsDuProjet(page, 'Portail fictif');
  const editor = await creerEtGenerer(page, 'Procès-verbal de mise en production', 'Procès-verbal de mise en production (modèle générique)');
  await expect(editor.getByTestId('native-read')).toContainText('Procès-verbal de mise en production — Portail fictif');
  await expect(editor.getByTestId('native-read')).toContainText('Décision (go / no-go) : (à compléter)');
  await expect(editor.getByTestId('native-read').locator('table')).toHaveCount(2);
  await expect(editor.getByTestId('native-read').locator('table').first()).toContainText('Aucun élément');
  await modifier(editor);
  const decision = editor.getByLabel('Décision (go / no-go)', { exact: true });
  await expect(decision).toHaveValue('');
  await decision.fill('go avec réserves');
  const table = editor.locator('[data-native-table]').first();
  const n = Number(await table.getAttribute('data-native-table')) + 1;
  await table.getByLabel(`Réf. — ligne 1 du tableau ${n}`).fill('MEP-1');
  await table.getByLabel(`Intitulé — ligne 1 du tableau ${n}`).fill('Bascule du portail');
  await table.getByLabel(`Début — ligne 1 du tableau ${n}`).fill('12/12/2026');
  await table.getByRole('button', { name: `Ajouter une ligne au tableau ${n}` }).click();
  await table.getByLabel(`Intitulé — ligne 2 du tableau ${n}`).fill('Retour arrière répété');
  await shot(page, 'doc-b3-pv-mep-edition');
  await v2ExportsCommentaire(app, page, s, projectId, 'PV de mise en production', 'Tableau des mises en production rempli', 'Bascule du portail');
  await expect(page.getByTestId('native-read')).toContainText('Décision (go / no-go) : go avec réserves');
  await expect(page.getByTestId('native-read')).toContainText('Retour arrière répété');
  await shot(page, 'doc-b3-pv-mep-v2');
  await fin(app, requests);
});

test('équipe : Lou lit tout sans écrire ; onglet Documents, retour dans la fenêtre, « Créer ce livrable » : aucun refus au Journal', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s, 'Équipe livrables', 'Equipe livrables');
  await api(page, 'methods.importDefinition', { definition: services_2_2_0 });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Messagerie fictive', code: 'SVC', methodKey: services_2_2_0.key, fields: { chef_projet: 'Camille Exemple' } });
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  // Le propriétaire prépare et génère la note de cadrage par l'écran : elle existe quand Lou ouvre l'onglet.
  await documentsDuProjet(page, 'Messagerie fictive');
  await creerEtGenerer(page, 'Note de cadrage', 'Note de cadrage (modèle générique)');
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const lecture = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Tout lire, sans écrire',
    permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }],
  });
  await api(page, 'access.assign', { accountId: lou.id, roleId: lecture.id, scope: { kind: 'workspace' } });
  const before = await api<{ seq: number }[]>(page, 'history.list', { limit: 1 });
  const fromSeq = before[0]?.seq ?? 0;

  await api(page, 'access.selectAccount', { accountId: lou.id });
  await expect(page.getByTestId('current-account')).toContainText('Lou');
  await documentsDuProjet(page, 'Messagerie fictive');
  await page.locator('.documents-row', { hasText: 'Note de cadrage' }).click();
  await expect(page.locator('.documents-document')).toContainText('Note de cadrage');
  // Retour dans la fenêtre : relevé automatique, que le droit « non » retient.
  await page.evaluate(() => (globalThis as unknown as { dispatchEvent(e: Event): boolean }).dispatchEvent(new Event('focus')));
  await page.getByRole('button', { name: 'Créer un livrable…' }).click();
  const choix = page.getByRole('dialog', { name: 'Créer un livrable' });
  await choix.getByRole('button', { name: 'Créer ce livrable : Procès-verbal de mise en production' }).click();
  await expect(choix.locator('[data-deliverable="generique.pv_mep"] [data-deliverable-stop]')).toHaveText('Vous n’avez pas le droit d’ajouter, relier et publier un modèle : demandez-le à un administrateur.');
  await choix.getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await shot(page, 'doc-b3-equipe-lecture', { hideNotifications: true });

  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  await expect(page.getByTestId('current-account')).not.toContainText('Lou');
  const events = await api<{ seq: number; entityKind: string; entityId: string }[]>(page, 'history.list', { limit: 1000 });
  // Aucune exception : ni `documents.syncExternal`, ni écriture de modèle.
  expect(events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial').map((e) => e.entityId)).toEqual([]);
  expect((await api<unknown[]>(page, 'documents.listTemplates', {})).length).toBe(1);
  await app.close();
});
