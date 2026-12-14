/**
 * SM-30 — Test A et Tests B à E (STUDIO_PARCOURS §5, §48) dans l'application assemblée (Electron réel, Linux, personne devant l'écran).
 * Le Test F (nouvelle version, projets intacts) est joué à la fin de `sm30-recette-principale.spec.ts`, sur les deux projets de la recette.
 *
 * - **Test A** : 5 étapes, 2 validations, 3 documents, créés, essayés et publiés ; chaque action principale est COMPTÉE ici (règle de
 *   compte d'ARB-R-13 : un clic qui fait avancer le parcours ; écrire, ajouter, cocher n'en sont pas) ; seuil : moins de 10 ; visé : 7.
 * - **Test B** (comprendre la structure) : étapes, points, documents et réunions de l'Atelier lus sans ouvrir « Plus d’options ».
 * - **Test C** (règle sans syntaxe) : les 3 règles de la méthode de l'Atelier se lisent en phrases, sans clé ni syntaxe.
 * - **Test D** (essayer sans vrai projet) : l'essai n'appelle rien qui écrit, ne crée aucun projet, n'ajoute aucun événement (`total_changes` :
 *   essai d'intégration `sm30-chaine-studio-projet`).
 * - **Test E** (comprendre un refus) : l'Atelier avec son erreur donne « 6 problèmes détectés : 1 bloquant, 5 à vérifier » (mots d'E09) ;
 *   le bouton de publication est désactivé et dit pourquoi ; corrigée : « 5 problèmes détectés : 0 bloquant, 5 à vérifier ».
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import { IPC_INVOKE_CHANNEL, type ProjectOsBridge } from '../../src/core/contracts/bridge';
import { atelier } from '../helpers/sm22-atelier';
import { atelierE09 } from '../helpers/sm24-methodes';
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

async function creerEspace(page: Page, dossier: string, nom: string) {
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(dossier);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
}
async function ouvrirMethodes(page: Page) {
  await nav(page).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
}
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

/** Brouillon posé par l'API (la définition est celle de l'essai) puis ouvert dans l'éditeur. */
async function ouvrirBrouillon(page: Page, def: Json, nom: string) {
  await api(page, 'methods.createDraft', { key: def.key, version: '1.0.0', name: nom });
  await api(page, 'methods.updateDraft', { key: def.key, version: '1.0.0', definition: def });
  await page.reload();
  await ouvrirMethodes(page);
  await page.getByRole('button', { name: `Ouvrir le brouillon 1.0.0 de « ${nom} »` }).click();
  await expect(page.getByRole('heading', { name: new RegExp(`${nom} v1\\.0\\.0`) })).toBeVisible();
}

test('Test A — 5 étapes, 2 validations, 3 documents : créés, essayés, publiés, actions principales comptées (moins de 10 ; visé 7)', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await creerEspace(page, join(s.workspaces, 'Test A'), 'Test A');
  await ouvrirMethodes(page);

  const actions: string[] = [];
  const agir = async (nom: string, geste: () => Promise<void>) => {
    actions.push(nom);
    await geste();
  };

  await agir('Créer avec un assistant', () => page.getByRole('button', { name: 'Créer avec un assistant' }).click());
  const dialog = page.getByRole('dialog', { name: 'Créer ma méthode' });
  const suivant = dialog.getByRole('button', { name: 'Suivant' });
  await dialog.getByLabel('Nom de la méthode').fill('Méthode Atelier');
  await agir('Suivant (nom)', () => suivant.click());
  await dialog.getByLabel('Vos étapes, une par ligne').fill('Demande\nÉtude\nRéalisation\nRecette\nBilan');
  await expect(dialog).toContainText('(5 étapes)');
  await agir('Suivant (étapes)', () => suivant.click());
  await dialog.getByLabel('Valider l’étape « Étude »').check();
  await dialog.locator('#wz-point-1').fill('Validation de l’étude');
  await dialog.getByLabel('Valider l’étape « Recette »').check();
  await dialog.locator('#wz-point-3').fill('Recette prononcée');
  await agir('Suivant (validations)', () => suivant.click());
  for (const [i, [nom, etape]] of (
    [
      ['Dossier d’étude', 'Étude'],
      ['Procès-verbal de recette', 'Recette'],
      ['Bilan du projet', 'Bilan'],
    ] as const
  ).entries()) {
    await dialog.getByRole('button', { name: 'Ajouter un document' }).click();
    await dialog.getByLabel(`Nom du document ${i + 1}`).fill(nom);
    await dialog.getByLabel(`Étape du document ${i + 1}`).selectOption({ label: etape });
    await dialog.locator('li.wizard-item').nth(i).getByLabel('Obligatoire').check();
  }
  expect(await api<Json[]>(page, 'methods.list', { includeDrafts: true }).then((l) => l.filter((m) => m.key.startsWith('user.')))).toEqual([]); // rien n'est écrit avant
  await agir('Créer et essayer ma méthode', () => dialog.getByRole('button', { name: 'Créer et essayer ma méthode' }).click());
  await expect(page.getByText('Brouillon créé : rien n’est publié.')).toBeVisible();
  // Intégration g41 (SM-25 D1, fait par SM-29) : « Créer et essayer ma méthode » ouvre l'essai à la création : plus d'action « Essayer ma méthode ».
  const essai = page.getByRole('dialog', { name: 'Essayer ma méthode' });
  await expect(essai).toBeVisible();
  await agir('Publier…', () => essai.getByRole('button', { name: 'Publier…' }).click());
  const publication = page.getByRole('dialog', { name: /Publier « Méthode Atelier » version 1\.0\.0/ });
  await expect(publication).toBeVisible();
  // Les « à vérifier » sont nommés dans le bouton lui-même (ARB-I-11) : une seule action, sans case à cocher.
  const definitif = publication.getByRole('button', { name: /^Publier définitivement la version 1\.0\.0 malgré 4 points à vérifier$/ });
  await expect(definitif).toBeEnabled();
  await agir('Publier définitivement la version 1.0.0 malgré 4 points à vérifier', () => definitif.click());
  await expect(publication).toBeHidden();

  const methode = (await api<Json[]>(page, 'methods.list', { includeDrafts: true })).find((m) => m.key.startsWith('user.'))!;
  expect(methode).toMatchObject({ version: '1.0.0', status: 'published' });
  const def = (await api<Json>(page, 'methods.get', { key: methode.key, version: '1.0.0' })).definition as Json;
  expect(def.phases.map((p: Json) => p.label)).toEqual(['Demande', 'Étude', 'Réalisation', 'Recette', 'Bilan']);
  expect(def.phases.flatMap((p: Json) => (p.points ?? []).map((pt: Json) => pt.label))).toEqual(['Validation de l’étude', 'Recette prononcée']);
  expect(def.deliverables.map((d: Json) => d.label)).toEqual(['Dossier d’étude', 'Procès-verbal de recette', 'Bilan du projet']);

  console.log(`Test A — actions principales (${actions.length}) : ${actions.join(' · ')}`);
  expect(actions.length, `actions principales : ${actions.join(' · ')}`).toBeLessThan(10);
  // Le visé de PARCOURS §5 est 7 : atteint depuis que l'essai s'ouvre à la création (SM-25 D1, SM-29 ; intégration g41).
  expect(actions.length).toBe(7);
  await app.close();
});

test.describe('Tests B à E — sur l’Atelier, sans ouvrir « Plus d’options » tant qu’on ne le demande pas', () => {
  let app: ElectronApplication;
  let page: Page;
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    const s = sandbox();
    const l = await launch(s, { depliages: false });
    app = l.app;
    page = l.page;
    await page.setViewportSize({ width: 1366, height: 768 });
    await creerEspace(page, join(s.workspaces, 'Tests'), 'Tests');
    await ouvrirBrouillon(page, atelier('user.atelier_sm30') as unknown as Json, 'Méthode Atelier');
  });
  test.afterAll(async () => {
    await app?.close();
  });

  test('Test B — comprendre la structure : la frise, puis chaque étape avec ses points, documents et réunions, sans ouvrir « Plus d’options »', async () => {
    await expect(frise(page).locator('button.studio-frise-button')).toHaveText([/^1\. Demande/, /^2\. Étude/, /^3\. Réalisation/, /^4\. Bilan/]);
    const attendu: [RegExp, string, string[]][] = [
      [/^1\. Demande/, 'Demande', ['Fiche de demande', 'Réunion de lancement']],
      [/^2\. Étude/, 'Étude', ['Dossier d’étude', 'Planning', 'Analyse des données personnelles', 'Fiche de risques']],
      [/^3\. Réalisation/, 'Réalisation', ['Procès-verbal de recette']],
      [/^4\. Bilan/, 'Bilan', ['Bilan du projet', 'Réunion de bilan']],
    ];
    for (const [bouton, etape, elements] of attendu) {
      await frise(page).getByRole('button', { name: bouton }).click();
      const panneau = page.getByRole('region', { name: `Étape ${etape}` });
      await expect(panneau).toBeVisible();
      for (const element of elements) await expect(panneau).toContainText(element);
    }
    await frise(page).getByRole('button', { name: /^2\. Étude/ }).click();
    await expect(page.getByRole('region', { name: 'Étape Étude' })).toContainText('Revue intermédiaire');
    // Aucun réglage détaillé ouvert : tout ce qui précède est lu sans « Plus d’options ».
    await expect(page.locator('details.studio-more[open]')).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Champs du projet', exact: true })).toBeHidden();
  });

  test('Test C — règle sans syntaxe : les 3 règles de la méthode se lisent en phrases', async () => {
    await page.locator('details.studio-more > summary', { hasText: /^Plus d’options$/ }).click();
    await page.locator('details.studio-reglages > summary', { hasText: /^Réglages détaillés$/ }).click();
    // Intégration g41 (SM-22 D2, fait par SM-29) : les règles de la méthode ont leur onglet.
    await page.getByRole('tab', { name: 'Règles de la méthode', exact: true }).click();
    const regles = page.getByRole('region', { name: 'Règles de la méthode' });
    await expect(regles.locator('[data-rule]')).toHaveCount(3);
    await expect(regles).toContainText('En clair : Si « Le projet contient des données personnelles » est « Oui », alors « Analyse des données personnelles » devient obligatoire.');
    await expect(regles).toContainText('En clair : Si « Criticité du projet » est au moins « Élevée », alors « Réunion de bilan » devient obligatoire.');
    await expect(regles).toContainText('En clair : Si « Fournisseur externe » est « Oui », alors « Réunion de lancement » devient obligatoire.');
    const texte = await regles.innerText();
    expect(texte).not.toMatch(/\bregle_[a-z0-9]{2,}|\bdoc_[a-z0-9]+|\breu_[a-z0-9]+|\bat_least|\bdonnees_perso\b|\(s\)|[{}]|=>|&&|\|\|/);
    expect(texte).not.toMatch(/(?<![A-Za-zé])[rR]ègles?(?! de la méthode)(?![a-zé])/);
  });

  test('Test D — essayer sans vrai projet : aucun appel qui écrit, aucun projet, aucun événement', async () => {
    const projets = await api<Json[]>(page, 'projects.list');
    const evenements = (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;
    await installerEspion(app);
    await page.getByRole('button', { name: 'Essayer ma méthode' }).click();
    const essai = page.getByRole('dialog', { name: 'Essayer ma méthode' });
    await expect(essai).toContainText('Aucun projet n’est créé.');
    await essai.getByRole('region', { name: 'Scénario 1' }).getByLabel('Criticité du projet').selectOption({ label: 'Critique' });
    await essai.getByRole('button', { name: 'Ajouter un scénario' }).click();
    await essai.getByRole('region', { name: 'Scénario 2' }).getByLabel('Fournisseur externe').selectOption({ label: 'Oui' });
    await essai.getByRole('tab', { name: 'Cartes', exact: true }).click();
    await essai.getByLabel('Titre', { exact: true }).fill('Carte d’essai');
    await essai.getByRole('button', { name: 'Ajouter la carte' }).click();
    await expect(essai.locator('[data-card]').filter({ hasText: 'Carte d’essai' })).toHaveCount(1);
    await essai.locator('button.btn', { hasText: /^Fermer$/ }).click();
    const lectures = new Set(['methods.validate']);
    expect((await appels(app)).filter((m) => !lectures.has(m))).toEqual([]);
    expect(await api(page, 'projects.list')).toEqual(projets);
    expect((await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0).toBe(evenements);
  });
});

test('Test E — comprendre un refus : l’Atelier avec son erreur (6 problèmes, 1 bloquant), bouton désactivé avec sa phrase, puis corrigé (5 à vérifier)', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1366, height: 768 });
  await creerEspace(page, join(s.workspaces, 'Test E'), 'Test E');
  await ouvrirBrouillon(page, atelierE09() as Json, 'Méthode Atelier');

  const problemes = page.getByRole('region', { name: 'Problèmes de la méthode' });
  await expect(problemes).toContainText('6 problèmes détectés : 1 bloquant, 5 à vérifier');
  await expect(problemes).toContainText('Le document « Procès-verbal de recette » est demandé par un point de validation absent de la méthode.');
  await expect(problemes.getByRole('button', { name: /Procès-verbal de recette/ })).toHaveCount(1); // bloquant cliquable : un bouton par problème
  await expect(problemes.locator('li')).toHaveCount(6);

  await page.getByRole('button', { name: 'Publier…' }).click();
  const publication = page.getByRole('dialog');
  await expect(publication).toContainText('Corrigez le problème bloquant avant de publier.');
  await expect(publication.getByRole('button', { name: /^Publier définitivement/ })).toBeDisabled();
  await expect(publication.getByRole('button', { name: /^Voir le problème/ })).toBeVisible();
  await publication.getByRole('button', { name: 'Annuler' }).click();

  // Corrigé (le document cite « Recette prononcée »).
  await api(page, 'methods.updateDraft', { key: 'user.atelier_e09', version: '1.0.0', definition: atelierE09(true) });
  await page.reload();
  await ouvrirMethodes(page);
  await page.getByRole('button', { name: 'Ouvrir le brouillon 1.0.0 de « Méthode Atelier »' }).click();
  await expect(page.getByRole('region', { name: 'Problèmes de la méthode' })).toContainText('5 problèmes détectés : 0 bloquant, 5 à vérifier');
  await page.getByRole('button', { name: 'Publier…' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Publier définitivement la version 1.0.0 malgré 5 points à vérifier' })).toBeEnabled();
  await app.close();
});
