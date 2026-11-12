/**
 * SM-30 — la recette principale du Studio (STUDIO_PARCOURS §3, « §39 »), rejouée dans l'application assemblée (Electron réel, Linux,
 * personne devant l'écran) sur la Méthode Atelier : de « Créer une méthode » à « Aucune donnée perdue », vingt étapes, dans l'ordre,
 * sur une seule application ; puis le Test A (compte des actions principales, ARB-R-13) et les Tests B à F (§48).
 *
 * Chaque étape du §39 est un `test` : un échec dit laquelle. Les étapes se suivent (mode série) : une étape rouge arrête les suivantes.
 * Sélecteurs par rôle et nom accessible. Un défaut du produit est une Demande de la fiche (`docs/chantiers/SM-30-STUDIO-RECETTE.md`),
 * jamais un correctif ici.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import { IPC_INVOKE_CHANNEL, type ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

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

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const frise = (page: Page) => page.getByRole('region', { name: 'Frise des étapes' });
const sansDefilementHorizontal = async (page: Page) => expect(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')).toBe(true);

async function ouvrirMethodes(page: Page) {
  await nav(page).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
}
async function ouvrirProjets(page: Page) {
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
}

/** Le projet par son nom (lecture seule). */
async function projetNomme(page: Page, nom: string): Promise<Json> {
  const p = (await api<Json[]>(page, 'projects.list')).find((x) => x.name === nom);
  if (!p) throw new Error(`projet introuvable : ${nom}`);
  return p;
}

/** « Nouveau projet » : méthode (par son nom et sa version), nom, réponses aux questions de la méthode (par leur libellé). */
async function creerProjet(page: Page, version: string, nom: string, reponses: Record<string, string>) {
  await ouvrirProjets(page);
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: /Méthode Atelier/ }).check();
  await dialog.getByRole('button', { name: 'Continuer' }).click();
  await dialog.getByLabel('Nom du projet').fill(nom);
  await dialog.getByRole('button', { name: 'Paramètres avancés' }).click();
  await dialog.getByLabel('Version de la méthode').selectOption(version);
  for (const [question, valeur] of Object.entries(reponses)) await dialog.getByLabel(question, { exact: true }).selectOption({ label: valeur });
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
  await expect(page.getByRole('heading', { name: new RegExp(`${nom} v${version.replace(/\./g, '\\.')}`) })).toBeVisible();
}

const etat: { app?: ElectronApplication; page?: Page; sandbox?: ReturnType<typeof sandbox>; cle?: string; empreinte10?: string; erreurs: string[] } = { erreurs: [] };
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
    await l.page.getByLabel('Nom de l’espace').fill('Recette');
    await l.page.getByLabel('Dossier de l’espace').fill(join(etat.sandbox.workspaces, 'Recette'));
    await l.page.getByRole('button', { name: 'Créer l’espace' }).click();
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

    // L'éditeur : « Champs du projet » ; deux questions Oui / Non, puis deux règles composées par listes.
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
    await expect(essai).toContainText('Réunion « Réunion de lancement » : obligatoire seulement dans Scénario 2 (facultatif dans Scénario 1).');
    await expect(essai).toContainText('Réunion « Réunion de bilan » : obligatoire seulement dans Scénario 2 (facultatif dans Scénario 1).');
    await sansDefilementHorizontal(page);
    await essai.locator('button.btn', { hasText: /^Fermer$/ }).click();
    await expect(essai).toBeHidden();
    // Rien n'est sorti de la fenêtre : aucun appel qui écrit, aucun projet, aucun événement au Journal.
    const lectures = new Set(['methods.validate', 'access.status', 'access.myPermissions']);
    expect((await appels(etat.app!)).filter((m) => !lectures.has(m))).toEqual([]);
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

  test('étape 8 (suite) — le bouton du bloquant s’appelle « Aller au document » et mène à l’étape du document', async () => {
    // DEMANDE D1 (= SM-24 DA, confiée à SM-29 par D-209) : le chemin du problème est `deliverables[i].point`, que `targetOfPath` ne connaît pas
    // (il attend `documents`) et que `goToProblem` (DraftEditor.tsx) ne sait pas ouvrir : le bouton s'appelle « Aller à l’élément » et mène à
    // l'onglet « Général ». Attendu (PARCOURS E09) : [Aller au document] ouvre sa fiche, étape « Réalisation ». Rouge le jour du correctif.
    test.fail();
    const problemes = page.getByRole('region', { name: 'Problèmes de la méthode' });
    const bouton = problemes.getByRole('button', { name: /^Aller au document — Le document « Procès-verbal de recette »/ });
    await expect(bouton).toHaveCount(1, { timeout: 2000 });
    await bouton.click();
    await expect(page.getByRole('region', { name: 'Étape Réalisation' })).toBeVisible({ timeout: 2000 });
  });

  test('étape 8 (fin) — l’erreur se corrige dans le panneau de l’étape « Réalisation » : « Demandé pour » = « Recette prononcée »', async () => {
    const problemes = page.getByRole('region', { name: 'Problèmes de la méthode' });
    await page.getByRole('tab', { name: 'Étapes', exact: true }).click();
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
});

export { creerProjet, projetNomme, frise, sansDefilementHorizontal, type Locator };
