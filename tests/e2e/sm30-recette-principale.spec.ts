/**
 * SM-30 — la recette principale du Studio (STUDIO_PARCOURS §3, « §39 »), rejouée dans l'application assemblée (Electron réel, Linux,
 * personne devant l'écran) sur la Méthode Atelier : de « Créer une méthode » à « Aucune donnée perdue », vingt étapes, dans l'ordre,
 * sur une seule application, puis le Test F (nouvelle version, projets intacts). Le Test A (compte des actions principales, ARB-R-13) et
 * les Tests B à E (§48) sont dans `sm30-tests-a-e.spec.ts` ; la chaîne sans écran dans `tests/integration/sm30-chaine-studio-projet.test.ts`.
 *
 * Chaque étape du §39 est un `test` : un échec dit laquelle. Les étapes se suivent (mode série) : une étape rouge arrête les suivantes.
 * Sélecteurs par rôle et nom accessible. Un défaut du produit est une Demande de la fiche (`docs/chantiers/SM-30-STUDIO-RECETTE.md`),
 * jamais un correctif ici.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import { IPC_INVOKE_CHANNEL, type ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';
import { ouvrirReglagesSiEditeur, ouvrirVueSimple } from './helpers/studio-reglages';
import { escapeRegExp } from '../helpers/texte-html';

type Json = Record<string, any>;

async function api<T = Json>(page: Page, method: string, params?: unknown): Promise<T> {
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

const frise = (page: Page) => page.getByRole('region', { name: 'Frise des étapes' });
const sansDefilementHorizontal = async (page: Page) => expect(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')).toBe(true);

async function ouvrirMethodes(page: Page) {
  await rubrique(page, 'Méthodes');
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
}
async function ouvrirProjets(page: Page) {
  await rubrique(page, 'Projets');
}

/** Le projet par son nom (lecture seule). */
async function projetNomme(page: Page, nom: string): Promise<Json> {
  const p = (await api<Json[]>(page, 'projects.list')).find((x) => x.name === nom);
  if (!p) throw new Error(`projet introuvable : ${nom}`);
  return p;
}

/** « Nouveau projet » : méthode (par son nom et sa version), nom, réponses aux questions de la méthode (par leur libellé, suivi de « * » si la réponse est obligatoire). */
async function creerProjet(page: Page, version: string, nom: string, reponses: Record<string, string>) {
  await ouvrirProjets(page);
  await nouveauProjet(page);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: /Méthode Atelier/ }).check();
  await dialog.getByRole('button', { name: 'Continuer' }).click();
  await dialog.getByLabel('Nom du projet').fill(nom);
  await dialog.getByRole('button', { name: 'Paramètres avancés' }).click();
  await dialog.getByLabel('Version de la méthode').selectOption(version);
  for (const [question, valeur] of Object.entries(reponses)) await dialog.getByLabel(new RegExp(`^${question}( \\*)?$`)).selectOption({ label: valeur });
  await dialog.getByRole('button', { name: 'Créer le projet' }).click();
}


/** Espion sur le canal du pont, côté processus principal (comme `sm23-essai-scenarios.spec.ts`) : chaque appel du moteur de rendu y passe. */
async function installerEspion(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ ipcMain }, channel) => {
    const g = globalThis as unknown as { __appels: string[] };
    g.__appels = [];
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers;
    const original = handlers.get(channel);
    if (!original) throw new Error('canal du pont introuvable');
    ipcMain.removeHandler(channel);
    ipcMain.handle(channel, (event, payload: { method?: string }) => {
      g.__appels.push(String(payload?.method));
      return original(event, payload);
    });
  }, IPC_INVOKE_CHANNEL);
}
const appels = (app: ElectronApplication): Promise<string[]> => app.evaluate(() => (globalThis as unknown as { __appels: string[] }).__appels.slice());

/** Rouvre le brouillon dans l'éditeur (après une écriture par l'API, l'écran est rechargé). */
async function rouvrirBrouillon(page: Page, cle: string, version: string, nom: string) {
  await page.reload();
  await ouvrirMethodes(page);
  await page.locator(`tr[data-method="${cle}@${version}"]`).getByRole('button', { name: /Modifier/ }).click();
  await expect(page.getByRole('heading', { name: new RegExp(`${nom} v${escapeRegExp(version)}`) })).toBeVisible();
}

/** Ce que l'on garde d'un projet : décisions, éléments, événements du Journal, réponses (étape 20 : rien de cela ne se perd). */
async function instantane(page: Page, projetId: string): Promise<{ decisions: Json[]; items: Json[]; evenements: Json[]; fields: Json; version: string; courant: string }> {
  const vue = await api<Json>(page, 'phases.overview', { projectId: projetId });
  const projet = (await api<Json>(page, 'projects.get', { id: projetId })).project as Json;
  const items = (await api<Json[]>(page, 'items.list', { projectId: projetId })).map((i) => ({ id: i.id, ref: i.ref, title: i.title, state: i.state, methodElement: i.methodElement ?? null }));
  const evenements = (await api<Json[]>(page, 'history.list', { projectId: projetId, limit: 500 })).map((e) => ({ seq: e.seq, at: e.at, entityKind: e.entityKind, entityId: e.entityId, action: e.action }));
  return { decisions: (vue.decisions as Json[]).map((d) => ({ phaseKey: d.phaseKey, pointKey: d.pointKey ?? null, kind: d.kind, comment: d.comment ?? null, decidedAt: d.decidedAt ?? d.at ?? null })), items, evenements, fields: projet.fields, version: projet.methodVersion, courant: vue.current };
}

const etat: { app?: ElectronApplication; page?: Page; sandbox?: ReturnType<typeof sandbox>; cle?: string; empreinte10?: string; avantA?: Awaited<ReturnType<typeof instantane>>; erreurs: string[] } = { erreurs: [] };
let page: Page;

test.describe.configure({ mode: 'serial' });

test.describe('SM-30 — recette principale du Studio : les 20 étapes du §39 sur la Méthode Atelier', () => {
  test.beforeAll(async () => {
    etat.sandbox = sandbox();
    const l = await launch(etat.sandbox);
    etat.app = l.app;
    etat.page = l.page;
    page = l.page;
    l.page.on('pageerror', (e) => etat.erreurs.push(e.message));
    await l.page.setViewportSize({ width: 1366, height: 768 });
    await l.page.getByLabel('Nom de l’Espace de travail').fill('Recette');
    await l.page.getByLabel('Dossier de l’Espace de travail').fill(join(etat.sandbox.workspaces, 'Recette'));
    await l.page.locator('#ws-password').fill('essai-chiffrement');
    await l.page.locator('#ws-password2').fill('essai-chiffrement');
    await l.page.locator('#ws-remember').check();
    await l.page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(l.page.locator('.sidebar-ws-name')).toHaveText('Recette');
  });
  test.afterAll(async () => {
    expect(etat.erreurs).toEqual([]);
    await etat.app?.close();
  });

  // ---------------------------------------------------------------------------------------------------------------- 1 à 5
  test('étape 1 — créer une méthode : l’assistant « Créer ma méthode », nom puis suite', async () => {
    await ouvrirMethodes(page);
    await page.getByRole('button', { name: 'Créer avec un assistant' }).click();
    const dialog = page.getByRole('dialog', { name: 'Créer ma méthode' });
    await expect(dialog).toContainText('Page 1 sur 7');
    await dialog.getByLabel('Nom de la méthode').fill('Méthode Atelier');
    await dialog.getByLabel('À quels projets s’applique-t-elle ? (facultatif)').fill('Projets de plus de dix jours.');
    await dialog.getByRole('button', { name: 'Suivant' }).click();
    await expect(dialog).toContainText('Page 2 sur 7');
  });

  test('étape 2 — 4 étapes : Demande, Étude, Réalisation, Bilan', async () => {
    const dialog = page.getByRole('dialog', { name: 'Créer ma méthode' });
    await dialog.getByLabel('Vos étapes, une par ligne').fill('Demande\nÉtude\nRéalisation\nBilan');
    await expect(dialog).toContainText('Aperçu : Demande → Étude → Réalisation → Bilan (4 étapes)');
    await dialog.getByRole('button', { name: 'Suivant' }).click();
    await expect(dialog).toContainText('Page 3 sur 7');
  });

  test('étape 3 — 2 points de validation : « Validation de l’étude » et « Recette prononcée »', async () => {
    const dialog = page.getByRole('dialog', { name: 'Créer ma méthode' });
    await dialog.getByLabel('Valider l’étape « Étude »').check();
    await dialog.locator('#wz-point-1').fill('Validation de l’étude');
    await dialog.getByLabel('Valider l’étape « Réalisation »').check();
    await dialog.locator('#wz-point-2').fill('Recette prononcée');
    await expect(dialog.getByLabel('Valider l’étape « Demande »')).not.toBeChecked();
    await expect(dialog.getByLabel('Valider l’étape « Bilan »')).not.toBeChecked();
    await dialog.getByRole('button', { name: 'Suivant' }).click();
    await expect(dialog).toContainText('Page 4 sur 7');
  });

  test('étape 4 — 6 documents, 4 obligatoires, chacun à son étape', async () => {
    const dialog = page.getByRole('dialog', { name: 'Créer ma méthode' });
    const docs: [string, string, boolean][] = [
      ['Fiche de demande', 'Demande', true],
      ['Dossier d’étude', 'Étude', true],
      ['Planning', 'Étude', false],
      ['Analyse des données personnelles', 'Étude', false],
      ['Procès-verbal de recette', 'Réalisation', true],
      ['Bilan du projet', 'Bilan', true],
    ];
    for (const [i, [nom, etape, obligatoire]] of docs.entries()) {
      await dialog.getByRole('button', { name: 'Ajouter un document' }).click();
      await dialog.getByLabel(`Nom du document ${i + 1}`).fill(nom);
      await dialog.getByLabel(`Étape du document ${i + 1}`).selectOption({ label: etape });
      if (obligatoire) await dialog.locator('li.wizard-item').nth(i).getByLabel('Obligatoire').check();
    }
    await expect(dialog).toContainText('Demandé pour « Validation de l’étude ».');
    await expect(dialog).toContainText('Demandé pour « Recette prononcée ».');
    await dialog.getByRole('button', { name: 'Suivant' }).click();
    await expect(dialog).toContainText('Page 5 sur 7');
  });

  test('étape 5 — 2 réunions facultatives : lancement (Demande) et bilan (Bilan)', async () => {
    const dialog = page.getByRole('dialog', { name: 'Créer ma méthode' });
    const reunions: [string, string][] = [
      ['Réunion de lancement', 'Demande'],
      ['Réunion de bilan', 'Bilan'],
    ];
    for (const [i, [nom, etape]] of reunions.entries()) {
      await dialog.getByRole('button', { name: 'Ajouter une réunion' }).click();
      await dialog.getByLabel(`Nom de la réunion ${i + 1}`).fill(nom);
      await dialog.getByLabel(`Étape de la réunion ${i + 1}`).selectOption({ label: etape });
    }
    await expect(dialog.getByLabel('Obligatoire')).toHaveCount(2);
    await expect(dialog.getByLabel('Obligatoire').first()).not.toBeChecked();
    await dialog.getByRole('button', { name: 'Suivant' }).click();
    await expect(dialog).toContainText('Page 6 sur 7');
  });

  // ---------------------------------------------------------------------------------------------------------------- 6
  test('étape 6 — 2 règles de la méthode composées sans syntaxe (+ la règle « Criticité » tirée d’un modèle)', async () => {
    const dialog = page.getByRole('dialog', { name: 'Créer ma méthode' });
    // Page 6 : les niveaux ; page 7 : le modèle « Criticité » vise la réunion de bilan.
    await dialog.getByLabel('Vos niveaux, un par ligne (facultatif)').fill('Standard\nÉlevée\nCritique');
    await dialog.getByRole('button', { name: 'Suivant' }).click();
    await expect(dialog).toContainText('Page 7 sur 7');
    await dialog.getByRole('checkbox', { name: /Criticité/ }).check();
    await dialog.getByLabel('Élément visé').selectOption({ label: 'Réunion : Réunion de bilan' });
    await dialog.getByRole('button', { name: 'Créer et essayer ma méthode' }).click();
    await expect(page.getByText('Brouillon créé : rien n’est publié.')).toBeVisible();
    await expect(page.getByRole('heading', { name: /Méthode Atelier v1\.0\.0/ })).toBeVisible();
    etat.cle = (await api<Json[]>(page, 'methods.list', { includeDrafts: true })).find((m) => m.name === 'Méthode Atelier')!.key;

    // Intégration g41 (SM-25 D1, fait par SM-29) : l'essai s'ouvre à la création ; on le ferme pour compléter la méthode.
    const essaiOuvert = page.getByRole('dialog', { name: 'Essayer ma méthode' });
    await expect(essaiOuvert).toBeVisible();
    await essaiOuvert.getByRole('button', { name: 'Fermer', exact: true }).click();
    await expect(essaiOuvert).toBeHidden();
    // L'éditeur : « Champs du projet » ; deux questions Oui / Non, puis deux règles composées par listes.
    await ouvrirReglagesSiEditeur(page);
    await page.getByRole('tab', { name: 'Champs du projet', exact: true }).click();
    const champs = page.getByRole('form', { name: /Ajouter un champ/ });
    for (const question of ['Le projet contient des données personnelles', 'Fournisseur externe']) {
      await champs.getByLabel('Libellé du nouveau champ').fill(question);
      await champs.getByLabel('Type du nouveau champ').selectOption({ label: 'Liste (un choix)' });
      await champs.getByRole('button', { name: 'Ajouter le champ' }).click();
      const options = page.getByRole('group', { name: `Options du champ ${question}` });
      // Une liste neuve arrive avec une option de départ : elle devient « Oui », puis « Non » s'ajoute.
      const libelles = options.getByLabel(/^Libellé de l’option/);
      const departs = await libelles.count();
      if (departs >= 1) await libelles.first().fill('Oui');
      else {
        await page.getByLabel(`Nouvelle option du champ ${question}`).fill('Oui');
        await options.getByRole('button', { name: 'Ajouter l’option' }).click();
      }
      await page.getByLabel(`Nouvelle option du champ ${question}`).fill('Non');
      await options.getByRole('button', { name: 'Ajouter l’option' }).click();
      await expect(libelles).toHaveCount(2);
      await expect(libelles.first()).toHaveValue('Oui');
      await expect(libelles.last()).toHaveValue('Non');
    }

    // Intégration g41 (SM-22 D2, fait par SM-29) : les règles de la méthode ont leur onglet.
    await ouvrirReglagesSiEditeur(page);
    await page.getByRole('tab', { name: 'Règles de la méthode', exact: true }).click();
    const regles = page.getByRole('region', { name: 'Règles de la méthode' });
    const composer = async (nom: string, question: string, valeur: string, cible: string, effet: string) => {
      await regles.getByRole('button', { name: 'Ajouter une règle de la méthode' }).click();
      await regles.getByLabel('Nom de la règle de la méthode « Nouvelle règle de la méthode »').fill(nom);
      const de = `de la règle de la méthode « ${nom} »`;
      await regles.getByLabel(`Question de la condition 1 ${de}`).selectOption({ label: question });
      await regles.getByLabel(`Valeur de la condition 1 ${de}`).selectOption({ label: valeur });
      await regles.getByRole('button', { name: `Ajouter un effet ${de}` }).click();
      await regles.getByLabel(`Élément visé par l’effet 1 ${de}`).selectOption({ label: cible });
      await expect(regles.getByLabel(`Effet 1 ${de}`, { exact: true })).toHaveValue(effet);
    };
    await composer('Données personnelles', 'Le projet contient des données personnelles', 'Oui', 'Analyse des données personnelles', 'require');
    await composer('Lancement si fournisseur', 'Fournisseur externe', 'Oui', 'Réunion de lancement', 'require');
    await expect(regles).toContainText('En clair : Si « Le projet contient des données personnelles » est « Oui », alors « Analyse des données personnelles » devient obligatoire.');
    await expect(regles.locator('[data-rule]')).toHaveCount(3); // « Criticité élevée » (modèle de l'assistant) + les deux règles composées
    const texte = await regles.innerText();
    expect(texte).not.toMatch(/\bregle_[a-z0-9]{6}|\bdoc_[a-z0-9]{6}|\bat_least|\bdonnees_perso\b|\(s\)/);
    await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
    await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  });

  test('contrôle — le brouillon enregistré porte les étapes 1 à 6 (quatre étapes, deux points, six documents, deux réunions, trois règles)', async () => {
    const rec = await api<Json>(page, 'methods.get', { key: etat.cle, version: '1.0.0' });
    expect(rec.status).toBe('draft');
    const d = rec.definition as Json;
    expect(d.formatVersion).toBe(2);
    expect(d.phases.map((p: Json) => p.label)).toEqual(['Demande', 'Étude', 'Réalisation', 'Bilan']);
    expect(d.phases.flatMap((p: Json) => (p.points ?? []).map((pt: Json) => [p.label, pt.label, pt.level]))).toEqual([
      ['Étude', 'Validation de l’étude', 'required'],
      ['Réalisation', 'Recette prononcée', 'required'],
    ]);
    expect(d.deliverables.map((x: Json) => [x.label, d.phases.find((p: Json) => p.key === x.phase)?.label, x.obligation])).toEqual([
      ['Fiche de demande', 'Demande', 'required'],
      ['Dossier d’étude', 'Étude', 'required'],
      ['Planning', 'Étude', 'optional'],
      ['Analyse des données personnelles', 'Étude', 'optional'],
      ['Procès-verbal de recette', 'Réalisation', 'required'],
      ['Bilan du projet', 'Bilan', 'required'],
    ]);
    expect(d.expectedMeetings.map((m: Json) => [m.label, d.phases.find((p: Json) => p.key === m.phase)?.label, m.obligation])).toEqual([
      ['Réunion de lancement', 'Demande', 'optional'],
      ['Réunion de bilan', 'Bilan', 'optional'],
    ]);
    expect(d.conditionalRules.map((r: Json) => r.label).sort()).toEqual(['Criticité élevée', 'Données personnelles', 'Lancement si fournisseur'].sort());
  });

  // ---------------------------------------------------------------------------------------------------------------- 7 à 9
  test('étape 7 — tester : deux scénarios, écarts écrits, aucun projet, aucun appel d’écriture', async () => {
    const projetsAvant = await api<Json[]>(page, 'projects.list');
    const evenementsAvant = (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;
    await installerEspion(etat.app!);
    await page.getByRole('button', { name: 'Essayer ma méthode' }).click();
    const essai = page.getByRole('dialog', { name: 'Essayer ma méthode' });
    await expect(essai.getByRole('tab', { name: 'Scénarios', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(essai).toContainText('Aucun projet n’est créé.');
    const un = essai.getByRole('region', { name: 'Scénario 1' });
    await essai.getByRole('button', { name: 'Ajouter un scénario' }).click();
    const deux = essai.getByRole('region', { name: 'Scénario 2' });
    await un.getByLabel('Criticité', { exact: true }).selectOption({ label: 'Standard' });
    await un.getByLabel('Le projet contient des données personnelles').selectOption({ label: 'Oui' });
    await un.getByLabel('Fournisseur externe').selectOption({ label: 'Non' });
    await deux.getByLabel('Criticité', { exact: true }).selectOption({ label: 'Critique' });
    await deux.getByLabel('Le projet contient des données personnelles').selectOption({ label: 'Non' });
    await deux.getByLabel('Fournisseur externe').selectOption({ label: 'Oui' });
    await expect(essai).toContainText('Document « Analyse des données personnelles » : obligatoire seulement dans Scénario 1 (facultatif dans Scénario 2).');
    await expect(essai).toContainText('Réunion « Réunion de lancement » : obligatoire seulement dans Scénario 2 (facultative dans Scénario 1).');
    await expect(essai).toContainText('Réunion « Réunion de bilan » : obligatoire seulement dans Scénario 2 (facultative dans Scénario 1).');
    await sansDefilementHorizontal(page);
    await essai.getByRole('button', { name: 'Fermer', exact: true }).click();
    await expect(essai).toBeHidden();
    // Rien n'est sorti de la fenêtre : aucun appel qui écrit, aucun projet, aucun événement au Journal.
    // Intégration g41 : une lecture de fond de l'application (`workcal.get`, `projects.list`, et `backup.progress` que la barre du haut
    // lit pour repérer une sauvegarde programmée) peut tomber pendant l'essai ; comme `team.review`, le compteur d'« À vérifier » (D-537), et `followups.projects` (lecture) ; seule une écriture compte.
    const lecture = (m: string) => /\.(get|list|status|myPermissions|validate|overview|progress|review)$/.test(m) || m === 'followups.projects';
    expect((await appels(etat.app!)).filter((m) => !lecture(m))).toEqual([]);
    expect(await api(page, 'projects.list')).toEqual(projetsAvant);
    expect((await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0).toBe(evenementsAvant);
  });

  test('étape 8 — corriger une erreur (§2) : « Recette prononcée » recréé, le procès-verbal cite un point disparu', async () => {
    // État de l'erreur (fiche, limites) : le point est recréé sous un identifiant neuf, le document cite l'ancien. L'éditeur, lui, détache le
    // document au retrait d'un point (SM-24 D7) : l'état est donc posé par l'API, comme le font les essais des lots.
    const rec = await api<Json>(page, 'methods.get', { key: etat.cle, version: '1.0.0' });
    const def = structuredClone(rec.definition) as Json;
    const realisation = def.phases.find((p: Json) => p.label === 'Réalisation');
    const ancien = realisation.points[0].id as string;
    realisation.points[0].id = 'pt_recree';
    expect(def.deliverables.find((d: Json) => d.label === 'Procès-verbal de recette').point).toBe(ancien);
    await api(page, 'methods.updateDraft', { key: etat.cle, version: '1.0.0', definition: def });
    await rouvrirBrouillon(page, etat.cle!, '1.0.0', 'Méthode Atelier');

    // La liste des problèmes : un bloquant, nommé, cliquable ; la publication est refusée avec sa phrase.
    const problemes = page.getByRole('region', { name: 'Problèmes de la méthode' });
    await expect(problemes).toContainText(/\d+ problèmes détectés : 1 bloquant, \d+ à vérifier/);
    await expect(problemes).toContainText('Le document « Procès-verbal de recette » est demandé par un point de validation absent de la méthode.');
    await page.getByRole('button', { name: 'Publier…' }).click();
    const publication = page.getByRole('dialog');
    await expect(publication).toContainText('Corrigez le problème bloquant avant de publier.');
    await expect(publication.getByRole('button', { name: /^Publier définitivement/ })).toBeDisabled();
    await publication.getByRole('button', { name: 'Annuler' }).click();
    await expect(publication).toBeHidden();
  });

  test('étape 8 (suite) — le bouton du bloquant s’appelle « Aller au document » et mène à la case du document', async () => {
    // DEMANDE D1 (= SM-24 DA, confiée à SM-29 par D-209) : le chemin du problème est `deliverables[i].point`, que `targetOfPath` ne connaît pas
    // (il attend `documents`) et que `goToProblem` (DraftEditor.tsx) ne sait pas ouvrir : le bouton s'appelle « Aller à l’élément » et mène à
    // l'onglet « Général ». Attendu (PARCOURS E09) : [Aller au document] ouvre sa fiche, étape « Réalisation ». Rouge le jour du correctif.
    // Intégration g41 : la Demande D1 (SM-24 DA) est faite par SM-29 : l'essai n'est plus marqué « en échec attendu ».
    const problemes = page.getByRole('region', { name: 'Problèmes de la méthode' });
    const bouton = problemes.getByRole('button', { name: /^Aller au document — Le document « Procès-verbal de recette »/ });
    await expect(bouton).toHaveCount(1, { timeout: 2000 });
    await bouton.click();
    // D-764 : la case du document s'ouvre dans le schéma, avec son étape.
    const fiche = page.getByRole('region', { name: 'Procès-verbal de recette', exact: true });
    await expect(fiche).toBeVisible({ timeout: 2000 });
    await expect(fiche).toContainText('Réalisation');
  });

  test('étape 8 (fin) — l’erreur se corrige dans le panneau de l’étape « Réalisation » : « Demandé pour » = « Recette prononcée »', async () => {
    const problemes = page.getByRole('region', { name: 'Problèmes de la méthode' });
    await ouvrirVueSimple(page); // la frise et le panneau de l’étape sont dans la vue simple
    await frise(page).getByRole('button', { name: /^3\. Réalisation/ }).click();
    const panneau = page.getByRole('region', { name: 'Étape Réalisation' });
    await expect(panneau).toBeVisible();
    await panneau.getByLabel('Point de validation qui demande le document « Procès-verbal de recette »').selectOption({ label: 'Recette prononcée' });
    await expect(problemes).toContainText(/\d+ problèmes? détectés? : 0 bloquant, \d+ à vérifier/);
    await expect(problemes).not.toContainText('absent de la méthode');
    await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
    await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
    const corrige = (await api<Json>(page, 'methods.get', { key: etat.cle, version: '1.0.0' })).definition as Json;
    expect(corrige.deliverables.find((d: Json) => d.label === 'Procès-verbal de recette').point).toBe('pt_recree');
  });

  test('étape 9 — publier la version 1 : « malgré ‹n› points à vérifier », jamais avant', async () => {
    expect((await api<Json>(page, 'methods.get', { key: etat.cle, version: '1.0.0' })).status).toBe('draft');
    await page.getByRole('button', { name: 'Publier…' }).click();
    const publication = page.getByRole('dialog', { name: 'Publier « Méthode Atelier » version 1.0.0' });
    await expect(publication).toContainText('irréversible');
    const bouton = publication.getByRole('button', { name: /^Publier définitivement la version 1\.0\.0/ });
    await expect(bouton).toBeEnabled();
    await expect(bouton).toHaveText(/malgré \d+ points? à vérifier/);
    await bouton.click();
    await expect(publication).toBeHidden();
    const publiee = await api<Json>(page, 'methods.get', { key: etat.cle, version: '1.0.0' });
    expect(publiee.status).toBe('published');
    etat.empreinte10 = publiee.checksum as string;
  });

  // ---------------------------------------------------------------------------------------------------------------- 10, 11
  test('étape 10 — créer un projet : le projet A suit la version 1.0.0 ; la fiche de demande est à fournir, jamais créée d’office', async () => {
    await creerProjet(page, '1.0.0', 'Projet A', { Criticité: 'Élevée', 'Le projet contient des données personnelles': 'Oui', 'Fournisseur externe': 'Non' });
    const a = await projetNomme(page, 'Projet A');
    const fiche = (await api<Json>(page, 'projects.get', { id: a.id })).project as Json;
    expect(fiche.methodVersion).toBe('1.0.0');
    await expect(page.getByTitle('Méthode du projet : Méthode Atelier, version 1.0.0.')).toBeVisible();
    expect(await api<Json[]>(page, 'items.list', { projectId: a.id })).toHaveLength(0);
    await ongletProjet(page, 'Étapes et jalons');
    const documents = page.locator('[data-expected-documents]');
    await expect(documents).toContainText('Fiche de demande');
    await expect(documents.locator('[data-expected-document="missing"]')).toHaveCount(1);
  });

  test('étape 11 — utiliser le projet : fournir la fiche de demande, passer la Demande ; l’Étude est en cours et refuse le passage sans ses documents', async () => {
    const a = await projetNomme(page, 'Projet A');
    const dialog = page.getByRole('dialog');
    const documents = page.locator('[data-expected-documents]');
    await documents.getByRole('button', { name: 'Créer ce document' }).click();
    await expect.poll(async () => (await api<Json[]>(page, 'items.list', { projectId: a.id })).length).toBe(1);
    // Le document créé s'ouvre ; il n'est « fourni » que terminé (Q-FOURNI).
    await expect(documents.locator('[data-expected-document="missing"]')).toHaveCount(1);
    await dialog.locator('section[aria-label="Statut"]').getByRole('button', { name: 'Terminé', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(documents.locator('[data-expected-document="provided"]')).toHaveCount(1);

    // La Demande passe sur la décision de sa sortie.
    await page.getByRole('button', { name: 'Décider le jalon…' }).click();
    await dialog.getByRole('radio', { name: 'Validé', exact: true }).check();
    await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('list', { name: 'Étapes du projet' }).locator('[aria-current="step"]')).toContainText('Étude');

    // L'Étude : le dossier et l'analyse (rendue obligatoire par la règle « Données personnelles ») manquent ; le passage est refusé.
    await expect(documents).toContainText('Dossier d’étude');
    await expect(documents).toContainText('Analyse des données personnelles');
    const ligne = (nom: string) => documents.locator('[data-expected-document]', { hasText: nom });
    await expect(ligne('Dossier d’étude')).toHaveAttribute('data-expected-document', 'missing');
    await expect(ligne('Dossier d’étude')).toContainText('Obligatoire');
    await expect(ligne('Analyse des données personnelles')).toHaveAttribute('data-expected-document', 'missing');
    await expect(ligne('Analyse des données personnelles')).toContainText('Obligatoire');
    await expect(ligne('Planning')).toContainText('Facultatif');
    const vue = await api<Json>(page, 'phases.overview', { projectId: a.id });
    expect(vue.current).toBe('etude');
    expect(vue.expected.documents.find((d: Json) => d.label === 'Analyse des données personnelles').required).toBe(true);
    expect(vue.expected.documents.find((d: Json) => d.label === 'Planning').required).toBe(false);
    await page.getByRole('button', { name: 'Décider le jalon…' }).click();
    await expect(dialog.getByRole('radio', { name: 'Validé', exact: true })).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Annuler' }).click();
    await expect(dialog).toBeHidden();
  });

  // ---------------------------------------------------------------------------------------------------------------- 12, 13
  test('étape 12 — modifier la méthode : version 1.1.0 en brouillon (2 documents de plus, une réunion de moins, règles et validation modifiées) ; la 1.0.0 ne bouge pas', async () => {
    await ouvrirMethodes(page);
    await page.getByRole('button', { name: 'Nouvelle version de « Méthode Atelier » v1.0.0' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Version')).toHaveValue('1.1.0');
    await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
    await expect(page.getByRole('heading', { name: /Méthode Atelier v1\.1\.0/ })).toBeVisible();
    await ouvrirVueSimple(page); // la frise et le panneau de l’étape sont dans la vue simple

    // Étude : « Fiche de risques » (facultative) et exception justifiée permise à la « Validation de l’étude » ; Bilan : « Guide utilisateur ».
    await frise(page).getByRole('button', { name: /^2\. Étude/ }).click();
    const etude = page.getByRole('region', { name: 'Étape Étude' });
    await etude.getByRole('button', { name: 'Ajouter un document' }).click();
    await etude.getByLabel(/^Nom du document « Document \d+ »$/).fill('Fiche de risques');
    await expect(etude.getByLabel('Obligation du document « Fiche de risques »')).toHaveValue('optional');
    const exception = etude.getByLabel(/Exception justifiée permise \(point de validation 1\)/);
    await exception.check();
    await frise(page).getByRole('button', { name: /^4\. Bilan/ }).click();
    const bilan = page.getByRole('region', { name: 'Étape Bilan' });
    await bilan.getByRole('button', { name: 'Ajouter un document' }).first().click();
    await bilan.getByLabel(/^Nom du document « Document \d+ »$/).fill('Guide utilisateur');
    await expect(bilan.getByLabel('Obligation du document « Guide utilisateur »')).toHaveValue('optional');

    // Règles : « Criticité élevée » vise maintenant la fiche de risques (la réunion de bilan est retirée ensuite) ; deux règles gagnent une condition.
    await ouvrirReglagesSiEditeur(page);
    await page.getByRole('tab', { name: 'Règles de la méthode', exact: true }).click(); // intégration g41 : onglet des règles (SM-22 D2, SM-29)
    const regles = page.getByRole('region', { name: 'Règles de la méthode' });
    const ce = 'de la règle de la méthode « Criticité élevée »';
    await regles.getByLabel(`Élément visé par l’effet 1 ${ce}`).selectOption({ label: 'Fiche de risques' });
    const dp = 'de la règle de la méthode « Données personnelles »';
    await regles.getByRole('button', { name: `Ajouter une condition ${dp}` }).click();
    await regles.getByLabel(`Question de la condition 2 ${dp}`).selectOption({ label: 'Criticité' });
    await regles.getByLabel(`Valeur de la condition 2 ${dp}`).selectOption({ label: 'Critique' });
    await regles.getByLabel(`Lier les conditions ${dp}`).selectOption({ label: 'ou' });
    const lf = 'de la règle de la méthode « Lancement si fournisseur »';
    await regles.getByRole('button', { name: `Ajouter une condition ${lf}` }).click();
    await regles.getByLabel(`Question de la condition 2 ${lf}`).selectOption({ label: 'Criticité' });
    await regles.getByLabel(`Comparaison de la condition 2 ${lf}`).selectOption({ label: 'au moins' });
    await regles.getByLabel(`Valeur de la condition 2 ${lf}`).selectOption({ label: 'Élevée' });
    await expect(regles.getByLabel(`Lier les conditions ${lf}`)).toHaveValue('all');

    await ouvrirVueSimple(page); // la frise et le panneau de l’étape sont dans la vue simple
    await frise(page).getByRole('button', { name: /^4\. Bilan/ }).click();
    await bilan.getByRole('button', { name: 'Retirer la réunion « Réunion de bilan »' }).click();
    await expect(bilan.getByLabel('Nom de la réunion « Réunion de bilan »')).toHaveCount(0);
    await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
    await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();

    const v11 = (await api<Json>(page, 'methods.get', { key: etat.cle, version: '1.1.0' })).definition as Json;
    expect(v11.deliverables.map((d: Json) => d.label)).toEqual(expect.arrayContaining(['Fiche de risques', 'Guide utilisateur']));
    expect(v11.deliverables).toHaveLength(8);
    expect(v11.expectedMeetings.map((m: Json) => m.label)).toEqual(['Réunion de lancement']);
    expect(v11.conditionalRules).toHaveLength(3);
    // La version 1.0.0 est intacte : même empreinte que celle de la publication.
    expect((await api<Json>(page, 'methods.get', { key: etat.cle, version: '1.0.0' })).checksum).toBe(etat.empreinte10);
  });

  test('étape 13 — publier la version 2 : « Ce qui change », puis publication ; la 1.0.0 garde son empreinte', async () => {
    await page.getByRole('button', { name: 'Publier…' }).click();
    const publication = page.getByRole('dialog', { name: 'Publier « Méthode Atelier » version 1.1.0' });
    const ceQuiChange = publication.getByRole('region', { name: 'Ce qui change' });
    await expect(ceQuiChange).toContainText('Par rapport à la version 1.0.0');
    await expect(ceQuiChange).toContainText('+ 2 nouveaux documents, − 1 réunion supprimée, ~ 3 règles de la méthode modifiées, ~ 1 validation modifiée');
    await publication.getByRole('button', { name: /^Publier définitivement la version 1\.1\.0/ }).click();
    await expect(publication).toBeHidden();
    await expect(page.getByRole('heading', { level: 1, name: /Méthode Atelier v1\.1\.0/ })).toBeVisible();
    expect((await api<Json>(page, 'methods.get', { key: etat.cle, version: '1.1.0' })).status).toBe('published');
    expect((await api<Json>(page, 'methods.get', { key: etat.cle, version: '1.0.0' })).checksum).toBe(etat.empreinte10);
  });

  // ---------------------------------------------------------------------------------------------------------------- 14 à 20
  const ouvrirProjet = async (nom: string) => {
    await ouvrirProjets(page);
    await page.getByText(nom, { exact: true }).first().click();
  };

  test('étape 14 — le projet A reste en 1.0.0 : la fiche le dit, la version 1.1.0 existe', async () => {
    const a = await projetNomme(page, 'Projet A');
    expect(a.methodVersion).toBe('1.0.0');
    await ouvrirProjet('Projet A');
    await ongletProjet(page, 'Fiche projet');
    await expect(page.getByText('Ce projet suit la version 1.0.0 de « Méthode Atelier ». La version 1.1.0 existe : rien ne change pour ce projet tant que vous ne changez pas de version.')).toBeVisible();
    await expect(page.getByTitle('Méthode du projet : Méthode Atelier, version 1.0.0.')).toBeVisible();
    // Avant toute migration : l'état historique de A (étape 20).
    const vue = await api<Json>(page, 'phases.overview', { projectId: a.id });
    expect(vue.current).toBe('etude');
    etat.avantA = await instantane(page, a.id);
    expect(etat.avantA.decisions.length).toBeGreaterThan(0);
    expect(etat.avantA.items.map((i: Json) => [i.title, i.state])).toEqual([['Fiche de demande', 'termine']]);
  });

  test('étape 15 — projet B en 1.1.0 : créé sur la version 2, avec ses propres réponses', async () => {
    await creerProjet(page, '1.1.0', 'Projet B', { Criticité: 'Standard', 'Le projet contient des données personnelles': 'Non', 'Fournisseur externe': 'Oui' });
    const b = await projetNomme(page, 'Projet B');
    expect(b.methodVersion).toBe('1.1.0');
    await expect(page.getByTitle('Méthode du projet : Méthode Atelier, version 1.1.0.')).toBeVisible();
    expect(await api<Json[]>(page, 'items.list', { projectId: b.id })).toHaveLength(0);
    // Le projet A n'a pas bougé.
    expect((await projetNomme(page, 'Projet A')).methodVersion).toBe('1.0.0');
  });

  test('étape 16 — comparer les deux projets (ARB-R-14) : lecture seule, ce qui change entre 1.0.0 et 1.1.0', async () => {
    const a = await projetNomme(page, 'Projet A');
    const avant = await instantane(page, a.id);
    await ouvrirProjet('Projet A');
    await ongletProjet(page, 'Fiche projet');
    await page.getByRole('button', { name: 'Comparer avec un autre projet…' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel(/Comparer « Projet A » avec/).selectOption({ label: 'Projet B' });
    await expect(dialog.locator('[data-compare-row="documents"]')).toBeVisible();
    await expect(dialog.locator('[data-compare-note]')).toContainText('Ce qui change de la version 1.0.0 à la version 1.1.0.');
    const tableau = dialog.getByRole('table');
    await expect(tableau).toContainText('Méthode Atelier 1.0.0');
    await expect(tableau).toContainText('Méthode Atelier 1.1.0');
    await expect(tableau).toContainText('Demande → Étude → Réalisation → Bilan');
    await expect(tableau).toContainText('2 (exception justifiée permise : « Étude »)');
    await expect(dialog.locator('[data-compare-row="documents"]')).toContainText('5, dont Analyse des données personnelles');
    await expect(dialog.locator('[data-compare-row="documents"]')).toContainText('4');
    await expect(dialog.locator('[data-compare-changes]')).toContainText('+ 2 nouveaux documents, − 1 réunion supprimée, ~ 3 règles de la méthode modifiées, ~ 1 validation modifiée');
    await sansDefilementHorizontal(page);
    await dialog.getByRole('button', { name: 'Fermer', exact: true }).first().click();
    await expect(dialog).toBeHidden();
    expect(await instantane(page, a.id)).toEqual(avant); // rien n'est écrit
  });

  test('étape 17 — proposer une migration : « Examiner le passage à la version 1.1.0 » n’écrit rien', async () => {
    const a = await projetNomme(page, 'Projet A');
    const avant = await instantane(page, a.id);
    await ouvrirProjet('Projet A');
    await ongletProjet(page, 'Fiche projet');
    await page.getByRole('button', { name: 'Examiner le passage à la version 1.1.0' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Ce qui change pour ce projet');
    expect(await instantane(page, a.id)).toEqual(avant);
    expect((await projetNomme(page, 'Projet A')).methodVersion).toBe('1.0.0');
  });

  test('étape 18 — afficher les impacts : ce qui change pour ce projet, l’état d’avant gardé, rien n’est écrit', async () => {
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Le document « Fiche de risques » devient obligatoire pour ce projet.');
    await expect(dialog).toContainText('La réunion « Réunion de bilan » n’est plus demandée pour ce projet.');
    await expect(dialog).toContainText('L’état d’avant est gardé : tant que rien d’autre n’est fait dans le projet, vous pourrez revenir à la version 1.0.0.');
    await expect(dialog).toContainText('Aucun changement de type ni de champ.');
    // 1.1.0 n'ajoute aucune étape, et rien n'est nouveau dans une étape déjà passée : aucun élément « resté derrière » à trancher (le cas où il y en
    // a est prouvé par l'essai d'intégration de la chaîne, et par sm26-changement-version.spec.ts).
    await expect(dialog).not.toContainText('Éléments nouveaux restés derrière le projet');
    await expect(dialog.getByRole('button', { name: 'Passer à la version 1.1.0' })).toBeEnabled();
    await sansDefilementHorizontal(page);
    await page.setViewportSize({ width: 1024, height: 640 });
    await sansDefilementHorizontal(page);
    await page.setViewportSize({ width: 1366, height: 768 });
    expect((await projetNomme(page, 'Projet A')).methodVersion).toBe('1.0.0');
  });

  test('étape 19 — migrer volontairement : A passe en 1.1.0, B ne bouge pas', async () => {
    const dialog = page.getByRole('dialog');
    const b = await projetNomme(page, 'Projet B');
    const avantB = await instantane(page, b.id);
    await dialog.getByRole('button', { name: 'Passer à la version 1.1.0' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTitle('Méthode du projet : Méthode Atelier, version 1.1.0.')).toBeVisible();
    expect((await projetNomme(page, 'Projet A')).methodVersion).toBe('1.1.0');
    expect(await instantane(page, b.id)).toEqual(avantB);
  });

  test('étape 20 — aucune donnée perdue : décisions, documents fournis, réponses, Journal ; puis « Annuler le changement de version » rend la 1.0.0', async () => {
    const a = await projetNomme(page, 'Projet A');
    const avant = etat.avantA!;
    const apres = await instantane(page, a.id);
    expect(apres.version).toBe('1.1.0');
    expect(apres.courant).toBe(avant.courant);
    expect(apres.fields).toEqual(avant.fields);
    expect(apres.items).toEqual(avant.items);
    for (const d of avant.decisions) expect(apres.decisions, 'décision gardée').toContainEqual(d);
    expect(avant.evenements.length).toBeGreaterThan(0);
    for (const e of avant.evenements) expect(apres.evenements, 'événement du Journal gardé').toContainEqual(e);
    expect(apres.evenements.length).toBeGreaterThan(avant.evenements.length); // la migration elle-même est au Journal
    await ongletProjet(page, 'Historique');
    await expect(page.locator('.project-history')).toContainText('changement de version de la méthode');

    // Retour : le projet revient en 1.0.0, avec la même histoire.
    await ongletProjet(page, 'Fiche projet');
    await page.getByRole('button', { name: 'Annuler le changement de version' }).click();
    await page.getByRole('dialog', { name: 'Annuler le changement de version ?' }).getByRole('button', { name: 'Annuler le changement de version' }).click();
    await expect(page.getByTitle('Méthode du projet : Méthode Atelier, version 1.0.0.')).toBeVisible();
    await expect(page.locator('.migration-history')).toContainText('annulée le');
    const retour = await instantane(page, a.id);
    expect(retour.version).toBe('1.0.0');
    expect(retour.fields).toEqual(avant.fields);
    expect(retour.items).toEqual(avant.items);
    expect(retour.courant).toBe(avant.courant);
    for (const d of avant.decisions) expect(retour.decisions).toContainEqual(d);
    for (const e of avant.evenements) expect(retour.evenements).toContainEqual(e);
  });

  test('Test F — nouvelle version, projets intacts : A en 1.0.0, B en 1.1.0, les deux versions publiées, chacune avec son projet', async () => {
    expect((await projetNomme(page, 'Projet A')).methodVersion).toBe('1.0.0');
    expect((await projetNomme(page, 'Projet B')).methodVersion).toBe('1.1.0');
    await ouvrirMethodes(page);
    const v10 = page.locator(`tr[data-method="${etat.cle}@1.0.0"]`);
    const v11 = page.locator(`tr[data-method="${etat.cle}@1.1.0"]`);
    await expect(v10).toContainText('Publiée');
    await expect(v11).toContainText('Publiée');
    await expect(v10.locator('td').nth(4)).toHaveText('1'); // A
    await expect(v11.locator('td').nth(4)).toHaveText('1'); // B
    expect((await api<Json>(page, 'methods.get', { key: etat.cle, version: '1.0.0' })).checksum).toBe(etat.empreinte10);
  });
});

export { creerProjet, projetNomme, frise, sansDefilementHorizontal, type Locator };
