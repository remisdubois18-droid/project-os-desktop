/**
 * Mandat D-288, tranche s05 — situation 05 « sans coder » : un jalon budgétaire et une consultation ajoutés au Studio, essayés, publiés,
 * un seul projet migré. Application assemblée (Electron réel, Linux ; poste seul, D-289), données fictives.
 *
 * Claire crée à l'écran la méthode « Aménagement de quartier » 1.0.0 (assistant « Créer ma méthode », quatre étapes, la fiche du projet
 * porte « Montant estimé »), puis deux projets : « Square des Tilleuls » (60 000) et « Rue des Écoles » (20 000). En 1.1.0, entièrement
 * à l'écran : le type « Contribution » et ses champs, la vue « Contributions », l'étape « Consultation » et sa « Réunion publique », les
 * rôles « Responsable du budget » et « Suppléant », le point « Arbitrage budgétaire » à approbation réservée (délégataire « Suppléant »),
 * la « Délibération budgétaire » demandée pour ce point avec la preuve « Visas nominatifs », la règle « Petit montant » et l'encart
 * « Contributions » du tableau de bord. Elle essaie 20 000 contre 60 000 (rien n'est écrit), publie, migre le seul « Square des
 * Tilleuls ». Dans ce projet : rôles nommés, contribution créée et lue dans l'encart, délibération déposée, passage du point refusé tant
 * qu'elle n'est pas visée, visa reçu de Marie Martin inscrit, point validé par la personne du poste. Fermeture puis relance : tout est
 * gardé, « Rue des Écoles » reste en 1.0.0.
 *
 * Reprise studio-suites (Demandes D1 à D3 de s05) : la règle « Petit montant » lit « Montant estimé » « est inférieur à » 40 000 (saisi
 * « 40 000 »), relue par `methods.get` ; le pluriel « Contributions » est proposé par le Studio (lu, non saisi) ; le type « Réunion »
 * s'ajoute d'un clic à côté de l'alerte de l'étape (plus de détour par « Types d’éléments »).
 *
 * Pannes : un réglage bloquant (visas exigés sans rôle) interdit la publication jusqu'à sa correction à l'écran ; l'approbation
 * réservée ne se règle pas sans décideur ; le passage du point est refusé tant que la délibération n'est pas visée, et la fenêtre de
 * décision du point et du jalon dit pourquoi « Validé » n'est pas proposé (decision-motif, Demande D4 de s05, étape 6c).
 * Accès limité : la tranche n'ajoute aucun geste ; il n'est pas rejoué ici (couvert par `mandat-l3-2-migration.spec.ts`).
 *
 * Les étapes se suivent (mode série) : une étape rouge arrête les suivantes. Sélecteurs par rôle et nom accessible ; l'API ne sert qu'à
 * lire, et à déposer le fichier de la délibération (modèle importé puis document produit), comme `mandat-l2-preuve-jalon.spec.ts`.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import { IPC_INVOKE_CHANNEL, type ProjectOsBridge } from '../../src/core/contracts/bridge';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { launch, sandbox } from './app';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { rubrique, nouveauProjet } from './helpers/espaces';
import { ouvrirReglagesDetailles, ouvrirReglagesSiEditeur, ouvrirVueSimple } from './helpers/studio-reglages';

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

/** Espion sur le canal du pont, côté processus principal (comme `mandat-l3-2-migration.spec.ts`) : chaque appel du moteur de rendu y passe. */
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

const frise = (page: Page) => page.getByRole('region', { name: 'Frise des étapes' });
const sansDefilementHorizontal = async (page: Page) => expect(await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')).toBe(true);
const NOM = 'Aménagement de quartier';

async function ouvrirMethodes(page: Page) {
  await rubrique(page, 'Méthodes');
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
}
async function ouvrirProjets(page: Page) {
  await rubrique(page, 'Projets');
}
async function ouvrirProjet(page: Page, nom: string) {
  await ouvrirProjets(page);
  await page.getByText(nom, { exact: true }).first().click();
}
async function projetNomme(page: Page, nom: string): Promise<Json> {
  const x = (await api<Json[]>(page, 'projects.list')).find((y) => y.name === nom);
  if (!x) throw new Error(`projet introuvable : ${nom}`);
  return x;
}
/** « Nouveau projet » sur la méthode : nom, montant estimé. */
async function creerProjet(page: Page, nom: string, montant: string) {
  await ouvrirProjets(page);
  await nouveauProjet(page);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: new RegExp(NOM) }).check();
  await dialog.getByRole('button', { name: 'Continuer' }).click();
  await dialog.getByLabel('Nom du projet').fill(nom);
  await dialog.getByLabel('Montant estimé', { exact: true }).fill(montant);
  await dialog.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle(`Méthode du projet : ${NOM}, version 1.0.0.`)).toBeVisible();
}
/** Ce que l'on garde d'un projet : version, réponses, éléments, décisions, Journal, attendus (lecture seule). */
async function instantane(page: Page, id: string): Promise<Json> {
  const vue = await api<Json>(page, 'phases.overview', { projectId: id });
  const projet = (await api<Json>(page, 'projects.get', { id })).project as Json;
  const items = (await api<Json[]>(page, 'items.list', { projectId: id })).map((i) => ({ id: i.id, ref: i.ref, typeKey: i.typeKey, title: i.title, state: i.state }));
  const evenements = (await api<Json[]>(page, 'history.list', { projectId: id, limit: 500 })).map((e) => ({ seq: e.seq, entityKind: e.entityKind, entityId: e.entityId, action: e.action }));
  return { version: projet.methodVersion, rev: projet.rev, fields: projet.fields, courant: vue.current, etapes: (vue.phases as Json[]).map((x) => x.label), points: vue.points, items, decisions: vue.decisions, evenements, attendus: vue.expected };
}
/** Une liste neuve arrive avec une option de départ : elle prend le premier libellé, les suivants s'ajoutent (comme `sm30`). */
async function remplirOptions(page: Page, champ: string, libelles: string[]) {
  const options = page.getByRole('group', { name: `Options du champ ${champ}` });
  const champs = options.getByLabel(/^Libellé de l’option/);
  const restants = [...libelles];
  if ((await champs.count()) >= 1) await champs.first().fill(restants.shift()!);
  for (const l of restants) {
    await page.getByLabel(`Nouvelle option du champ ${champ}`).fill(l);
    await options.getByRole('button', { name: 'Ajouter l’option' }).click();
  }
  await expect(champs).toHaveCount(libelles.length);
}

const etat: { app?: ElectronApplication; s?: ReturnType<typeof sandbox>; cle?: string; empreinte10?: string; avantB?: Json; erreurs: string[] } = { erreurs: [] };
let page: Page;

test.describe.configure({ mode: 'serial' });

test.describe('Mandat D-288, s05 — un jalon budgétaire et une consultation ajoutés au Studio, essayés, publiés, un seul projet migré', () => {
  test.beforeAll(async () => {
    etat.s = sandbox();
    const l = await launch(etat.s);
    etat.app = l.app;
    page = l.page;
    page.on('pageerror', (e) => etat.erreurs.push(e.message));
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.getByLabel('Nom de l’Espace de travail').fill('Quartiers');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(etat.s.workspaces, 'Quartiers'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Quartiers');
  });
  test.afterAll(async () => {
    expect(etat.erreurs).toEqual([]);
    await etat.app?.close();
  });

  // ------------------------------------------------------------------------------------------------------------ 1. Version 1.0.0
  test('1 — version 1.0.0 à l’écran : l’assistant, quatre étapes, la fiche porte « Montant estimé » ; publication', async () => {
    await ouvrirMethodes(page);
    await page.getByRole('button', { name: 'Créer avec un assistant' }).click();
    const dialog = page.getByRole('dialog', { name: 'Créer ma méthode' });
    await dialog.getByLabel('Nom de la méthode').fill(NOM);
    // Sans réunions au départ (cochées par défaut depuis la 0.10.1) : la 1.1.0 ajoute ce type elle-même.
    await dialog.getByRole('checkbox', { name: 'Les réunions' }).uncheck();
    await dialog.getByRole('button', { name: 'Suivant' }).click();
    await dialog.getByLabel('Vos étapes, une par ligne').fill('Cadrage\nÉtudes\nTravaux\nRéception');
    await expect(dialog).toContainText('Aperçu : Cadrage → Études → Travaux → Réception (4 étapes)');
    await dialog.getByRole('button', { name: 'Suivant' }).click(); // page 3 : aucune validation
    await dialog.getByRole('button', { name: 'Suivant' }).click();
    await expect(dialog).toContainText('Page 4 sur 7');
    // Un document facultatif : la méthode a ainsi une sorte « Document » qui porte des fichiers (utile à la délibération de la 1.1.0).
    await dialog.getByRole('button', { name: 'Ajouter un document' }).click();
    await dialog.getByLabel('Nom du document 1').fill('Plan du quartier');
    await dialog.getByLabel('Étape du document 1').selectOption({ label: 'Études' });
    for (const page6 of ['Page 5 sur 7', 'Page 6 sur 7', 'Page 7 sur 7']) {
      await dialog.getByRole('button', { name: 'Suivant' }).click();
      await expect(dialog).toContainText(page6);
    }
    await dialog.getByRole('button', { name: 'Créer et essayer ma méthode' }).click();
    await expect(page.getByText('Brouillon créé : rien n’est publié.')).toBeVisible();
    const essai = page.getByRole('dialog', { name: 'Essayer ma méthode' });
    await essai.getByRole('button', { name: 'Fermer', exact: true }).click();
    await expect(essai).toBeHidden();
    etat.cle = (await api<Json[]>(page, 'methods.list', { includeDrafts: true })).find((m) => m.name === NOM)!.key;

    // La fiche du projet : « Montant estimé » (nombre), que lira la règle de la 1.1.0.
    await ouvrirReglagesSiEditeur(page);
    await page.getByRole('tab', { name: 'Champs du projet', exact: true }).click();
    const champs = page.getByRole('form', { name: /Ajouter un champ/ });
    await champs.getByLabel('Libellé du nouveau champ').fill('Montant estimé');
    await champs.getByLabel('Type du nouveau champ').selectOption({ label: 'Nombre' });
    await champs.getByRole('button', { name: 'Ajouter le champ' }).click();
    await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
    await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();

    await page.getByRole('button', { name: 'Publier…' }).click();
    const publication = page.getByRole('dialog', { name: `Publier « ${NOM} » version 1.0.0` });
    await publication.getByRole('button', { name: /^Publier définitivement la version 1\.0\.0/ }).click();
    await expect(publication).toBeHidden();
    const v10 = await api<Json>(page, 'methods.get', { key: etat.cle, version: '1.0.0' });
    expect(v10.status).toBe('published');
    etat.empreinte10 = v10.checksum as string;
    const d = v10.definition as Json;
    expect(d.phases.map((x: Json) => x.label)).toEqual(['Cadrage', 'Études', 'Travaux', 'Réception']);
    expect(d.projectFields.find((f: Json) => f.label === 'Montant estimé').type).toBe('number');
    expect(d.objectTypes.some((t: Json) => t.label === 'Contribution')).toBe(false);
  });

  test('2 — deux projets en 1.0.0, créés à l’écran : « Square des Tilleuls » (60 000) et « Rue des Écoles » (20 000)', async () => {
    await creerProjet(page, 'Square des Tilleuls', '60000');
    await creerProjet(page, 'Rue des Écoles', '20000');
    for (const [nom, montant] of [['Square des Tilleuls', 60000], ['Rue des Écoles', 20000]] as const) {
      const x = await projetNomme(page, nom);
      expect(x.methodVersion).toBe('1.0.0');
      const fiche = (await api<Json>(page, 'projects.get', { id: x.id })).project as Json;
      const def = (await api<Json>(page, 'methods.get', { key: etat.cle, version: '1.0.0' })).definition as Json;
      const cle = def.projectFields.find((f: Json) => f.label === 'Montant estimé').key as string;
      expect(fiche.fields[cle]).toBe(montant);
      expect((await api<Json>(page, 'phases.overview', { projectId: x.id })).current).toBe('cadrage');
    }
  });
  // ------------------------------------------------------------------------------------------------------------ 3. Version 1.1.0
  test('3a — 1.1.0 en brouillon ; le type « Contribution » (Canal, Date, Avis) et la vue « Contributions »', async () => {
    await ouvrirMethodes(page);
    await page.getByRole('button', { name: `Nouvelle version de « ${NOM} » v1.0.0` }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Version')).toHaveValue('1.1.0');
    await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
    await expect(page.getByRole('heading', { name: /Aménagement de quartier v1\.1\.0/ })).toBeVisible();

    await ouvrirReglagesSiEditeur(page);
    await page.getByRole('tab', { name: 'Types d’éléments', exact: true }).click();
    await page.getByLabel('Nouveau type d’élément').fill('Contribution');
    await page.getByRole('button', { name: 'Ajouter le type' }).click();
    const type = page.getByRole('region', { name: 'Type Contribution' });
    await expect(type).toBeVisible();
    // Le pluriel est proposé par le Studio (Demande D3 de s05) : il se lit, il resterait modifiable.
    await expect(type.getByLabel('Libellé au pluriel')).toHaveValue('Contributions');
    await expect(type.getByLabel('Libellé au pluriel')).toBeEditable();
    // Un type neuf s'ouvre sur « Identité et usages » : les champs sont dans le volet « Champs ».
    await type.getByRole('tab', { name: /^Champs/ }).click();
    const champs = page.getByRole('form', { name: /Ajouter un champ/ });
    for (const [libelle, genre] of [['Canal', 'Liste (un choix)'], ['Date', 'Date'], ['Avis', 'Texte long']] as const) {
      await champs.getByLabel('Libellé du nouveau champ').fill(libelle);
      await champs.getByLabel('Type du nouveau champ').selectOption({ label: genre });
      await champs.getByRole('button', { name: 'Ajouter le champ' }).click();
      await expect(page.getByRole('group', { name: `Champ ${libelle}`, exact: true })).toBeVisible();
    }
    // Un seul champ est déplié à la fois (le dernier ajouté) : « Canal » se déplie pour recevoir ses options.
    await page.getByRole('button', { name: 'Modifier le champ Canal' }).click();
    await remplirOptions(page, 'Canal', ['Réunion publique', 'Courrier', 'Registre papier']);

    await ouvrirReglagesSiEditeur(page);
    await page.getByRole('tab', { name: 'Vues', exact: true }).click();
    await page.getByLabel('Libellé de la nouvelle vue').fill('Contributions');
    await page.getByRole('button', { name: 'Ajouter la vue' }).click();
    const types = page.getByRole('group', { name: 'Types affichés dans la vue Contributions' });
    await types.getByRole('checkbox', { name: 'Contributions' }).check();
    // Une vue neuve affiche d'abord le premier type de la méthode (« Actions ») : il est décoché.
    await types.getByRole('checkbox', { name: 'Actions' }).uncheck();
    await expect(types.getByRole('checkbox', { checked: true })).toHaveCount(1);
    await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
    await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
    const d = (await api<Json>(page, 'methods.get', { key: etat.cle, version: '1.1.0' })).definition as Json;
    const contribution = d.objectTypes.find((t: Json) => t.label === 'Contribution');
    expect(contribution.fields.map((f: Json) => [f.label, f.type])).toEqual([['Canal', 'enum'], ['Date', 'date'], ['Avis', 'longtext']]);
    expect(d.views.find((v: Json) => v.label === 'Contributions')).toMatchObject({ kind: 'list', typeKeys: [contribution.key] });
    expect((await api<Json>(page, 'methods.get', { key: etat.cle, version: '1.0.0' })).checksum).toBe(etat.empreinte10);
  });

  test('3b — l’étape « Consultation » après le Cadrage, sa « Réunion publique » facultative ; les rôles « Responsable du budget » et « Suppléant »', async () => {
    await ouvrirVueSimple(page);
    await frise(page).getByRole('button', { name: 'Ajouter une étape' }).click();
    await page.getByLabel('Nom de l’étape').fill('Consultation');
    for (let i = 0; i < 3; i++) await frise(page).getByRole('button', { name: 'Déplacer l’étape plus tôt' }).click();
    await expect(frise(page).getByRole('button', { name: /^2\. Consultation/ })).toBeVisible();
    const consultation = page.getByRole('region', { name: 'Étape Consultation' });
    // La méthode n'a pas encore de sorte « réunion » : le Studio le dit et n'ajoute rien. À côté de l'alerte, Claire ajoute le type
    // « Réunion » d'un clic (Demande D2 de s05) : le type, puis la réunion demandée.
    await consultation.getByRole('button', { name: 'Ajouter une réunion' }).first().click();
    await expect(consultation.getByRole('alert')).toHaveText('Ajoutez d’abord une sorte d’élément « réunion » pour porter les réunions attendues.');
    await consultation.getByRole('button', { name: 'Ajouter le type « Réunion »', exact: true }).click();
    await expect(consultation.getByRole('status')).toHaveText('Type « Réunion » ajouté au brouillon (usage « Réunion »).');
    await expect(consultation.getByRole('alert')).toHaveCount(0);
    await expect(consultation.getByRole('button', { name: 'Ajouter le type « Réunion »', exact: true })).toHaveCount(0);
    await consultation.getByLabel(/^Nom de la réunion « Réunion \d+ »$/).fill('Réunion publique');
    await expect(consultation.getByLabel('Obligation de la réunion « Réunion publique »')).toHaveValue('optional');

    // Les rôles de projet sont une fiche de la partie « Étapes » des réglages avancés.
    await ouvrirReglagesDetailles(page);
    await page.getByRole('tab', { name: 'Étapes', exact: true }).click();
    await page.getByRole('navigation', { name: 'Étapes et réglages communs' }).getByRole('button', { name: 'Rôles de projet' }).click();
    for (const role of ['Responsable du budget', 'Suppléant']) {
      await page.getByLabel('Libellé du nouveau rôle de projet').fill(role);
      await page.getByRole('button', { name: 'Ajouter le rôle' }).click();
    }
    await expect(page.getByLabel('Libellé du rôle 2')).toHaveValue('Suppléant');
    await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
    await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
    const d = (await api<Json>(page, 'methods.get', { key: etat.cle, version: '1.1.0' })).definition as Json;
    expect(d.phases.map((x: Json) => x.label)).toEqual(['Cadrage', 'Consultation', 'Études', 'Travaux', 'Réception']);
    expect(d.expectedMeetings.map((m: Json) => [m.label, d.phases.find((x: Json) => x.key === m.phase)?.label, m.obligation])).toEqual([['Réunion publique', 'Consultation', 'optional']]);
    expect(d.projectRoles.map((r: Json) => r.label)).toEqual(['Responsable du budget', 'Suppléant']);
    const reunions = d.objectTypes.filter((t: Json) => t.traits.includes('meeting'));
    expect(reunions.map((t: Json) => [t.label, t.pluralLabel])).toEqual([['Réunion', 'Réunions']]);
    const suivi = d.workflows.find((w: Json) => w.key === reunions[0].workflow);
    expect(suivi.states.map((x: Json) => [x.label, x.category])).toEqual([['À faire', 'todo'], ['En cours', 'active'], ['Terminé', 'done']]);
  });
  test('3c — Cadrage : le point « Arbitrage budgétaire », approbation réservée au « Responsable du budget », délégataire « Suppléant » ; panne : sans décideur, pas de réservation', async () => {
    await ouvrirVueSimple(page);
    await frise(page).getByRole('button', { name: /^1\. Cadrage/ }).click();
    const cadrage = page.getByRole('region', { name: 'Étape Cadrage' });
    await cadrage.getByRole('button', { name: 'Ajouter un point de validation' }).click();
    await cadrage.getByLabel('Libellé (point de validation 1)').fill('Arbitrage budgétaire');
    await expect(cadrage.getByLabel('Niveau du point « Arbitrage budgétaire »')).toHaveValue('required');
    const approbation = cadrage.getByRole('group', { name: 'Approbation du point « Arbitrage budgétaire »' });
    const decideur = cadrage.getByLabel('Rôle décideur du point « Arbitrage budgétaire »');
    // Sans décideur, l'approbation réservée n'est pas proposée.
    await expect(approbation).toHaveCount(0);
    await decideur.selectOption({ label: 'Responsable du budget' });
    await expect(approbation.getByRole('radio', { name: 'Rôle indicatif (information seulement)' })).toBeChecked();
    await approbation.getByRole('radio', { name: 'Approbation réservée au rôle' }).check();
    // Panne : le décideur est retiré après coup. L'écran ne garde pas une approbation réservée sans décideur : elle part avec lui.
    await decideur.selectOption({ label: '— Aucun —' });
    await expect(approbation).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Validation de la méthode' })).toContainText(/(^|\D)0 bloquant|aucune erreur bloquante/);
    // Correction : le décideur, puis la réservation, puis le délégataire prévu.
    await decideur.selectOption({ label: 'Responsable du budget' });
    await expect(approbation.getByRole('radio', { name: 'Rôle indicatif (information seulement)' })).toBeChecked();
    await approbation.getByRole('radio', { name: 'Approbation réservée au rôle' }).check();
    const delegataires = cadrage.getByRole('group', { name: 'Délégataires prévus du point « Arbitrage budgétaire »' });
    await expect(delegataires.getByRole('checkbox', { name: 'Responsable du budget' })).toHaveCount(0);
    await delegataires.getByRole('checkbox', { name: 'Suppléant' }).check();
  });

  test('3d — la « Délibération budgétaire » demandée pour ce point, preuve « Visas nominatifs » ; panne : visas sans rôle, bloquant, publication impossible, correction', async () => {
    const cadrage = page.getByRole('region', { name: 'Étape Cadrage' });
    await cadrage.getByRole('button', { name: 'Ajouter un document' }).first().click();
    await cadrage.getByLabel(/^Nom du document « Document \d+ »$/).fill('Délibération budgétaire');
    const de = 'pour le document « Délibération budgétaire »';
    await cadrage.getByLabel('Obligation du document « Délibération budgétaire »').selectOption('required');
    await cadrage.getByLabel('Point de validation qui demande le document « Délibération budgétaire »').selectOption({ label: 'Arbitrage budgétaire' });
    await cadrage.getByLabel(`Preuve exigée au jalon ${de}`).selectOption({ label: 'Visas nominatifs' });
    // Panne : des visas exigés sans rôle. Le bloquant est dit ; la publication est refusée tant qu'il reste.
    const validation = page.getByRole('region', { name: 'Validation de la méthode' });
    await expect(validation).toContainText(/[1-9]\d* bloquant/);
    await page.getByRole('button', { name: 'Publier…' }).click();
    const publication = page.getByRole('dialog');
    await expect(publication).toContainText('Corrigez le problème bloquant avant de publier.');
    await expect(publication.getByRole('button', { name: /^Publier définitivement/ })).toBeDisabled();
    await publication.getByRole('button', { name: 'Annuler' }).click();
    await expect(publication).toBeHidden();
    // Correction à l'écran : le visa du « Responsable du budget », sur la version courante.
    await cadrage.getByLabel(`Visa du rôle « Responsable du budget » ${de}`).check();
    await expect(cadrage.getByLabel(`Version visée ${de}`)).toHaveValue('current');
    await expect(validation).toContainText(/(^|\D)0 bloquant|aucune erreur bloquante/);
  });

  test('3e — la règle « Petit montant » (le point et le document sont retirés) et l’encart « Contributions » du tableau de bord ; brouillon enregistré', async () => {
    await ouvrirReglagesSiEditeur(page);
    await page.getByRole('tab', { name: 'Règles de la méthode', exact: true }).click();
    const regles = page.getByRole('region', { name: 'Règles de la méthode' });
    await regles.getByRole('button', { name: 'Ajouter une règle de la méthode' }).click();
    await regles.getByLabel('Nom de la règle de la méthode « Nouvelle règle de la méthode »').fill('Petit montant');
    const de = 'de la règle de la méthode « Petit montant »';
    await regles.getByLabel(`Question de la condition 1 ${de}`).selectOption({ label: 'Montant estimé' });
    await regles.getByLabel(`Comparaison de la condition 1 ${de}`).selectOption({ label: 'est inférieur à' });
    await regles.getByLabel(`Valeur de la condition 1 ${de}`).fill('40 000');
    for (const [j, cible] of [[1, 'Arbitrage budgétaire'], [2, 'Délibération budgétaire']] as const) {
      await regles.getByRole('button', { name: `Ajouter un effet ${de}` }).click();
      await regles.getByLabel(`Élément visé par l’effet ${j} ${de}`).selectOption({ label: cible });
      await regles.getByLabel(`Effet ${j} ${de}`, { exact: true }).selectOption({ label: 'est retiré' });
    }
    await expect(regles).toContainText('En clair : Si « Montant estimé » est inférieur à « 40 000 », alors « Arbitrage budgétaire » est retiré et « Délibération budgétaire » est retiré.');
    await expect(regles).toContainText('Sans réponse à « Montant estimé », la comparaison « est inférieur à » est fausse.');

    // Onglet « Tableau de bord » du Studio, au clavier depuis « Vues ».
    await ouvrirReglagesSiEditeur(page);
    await page.getByRole('tab', { name: 'Vues', exact: true }).click();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('tab', { name: 'Tableau de bord', selected: true })).toBeVisible();
    await page.getByRole('button', { name: 'Composer le tableau de bord' }).click();
    await page.getByLabel('Encart à ajouter au tableau de bord').selectOption({ label: 'Liste de la vue « Contributions »' });
    await page.getByRole('button', { name: 'Ajouter l’encart' }).click();
    const encarts = page.getByRole('list', { name: 'Encarts du tableau de bord' });
    await expect(encarts.locator('li[data-dashboard-card^="view:"]')).toHaveCount(1);
    await expect(page.getByRole('region', { name: 'Validation de la méthode' })).toContainText(/(^|\D)0 bloquant|aucune erreur bloquante/);
    await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
    await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();

    const d = (await api<Json>(page, 'methods.get', { key: etat.cle, version: '1.1.0' })).definition as Json;
    const cadrage = d.phases.find((x: Json) => x.label === 'Cadrage');
    const point = cadrage.points.find((x: Json) => x.label === 'Arbitrage budgétaire');
    const roles = Object.fromEntries(d.projectRoles.map((r: Json) => [r.label, r.key]));
    expect(point).toMatchObject({ level: 'required', deciderRole: roles['Responsable du budget'], approval: 'reserved', delegateRoles: [roles['Suppléant']] });
    const delib = d.deliverables.find((x: Json) => x.label === 'Délibération budgétaire');
    expect(delib).toMatchObject({ phase: cadrage.key, point: point.id, obligation: 'required', evidence: { level: 'visa', visaRoles: [roles['Responsable du budget']] } });
    const regle = d.conditionalRules.find((r: Json) => r.label === 'Petit montant');
    const montant = d.projectFields.find((f: Json) => f.label === 'Montant estimé');
    expect(regle.when).toEqual({ op: 'lt', field: montant.key, value: 40000 });
    expect(regle.then).toEqual([
      { do: 'exclude', target: { kind: 'point', id: point.id } },
      { do: 'exclude', target: { kind: 'deliverable', id: delib.id } },
    ]);
    const vue = d.views.find((v: Json) => v.label === 'Contributions');
    expect(d.dashboard.cards).toContainEqual({ kind: 'view', view: vue.key });
    expect((await api<Json>(page, 'methods.get', { key: etat.cle, version: '1.0.0' })).checksum).toBe(etat.empreinte10);
  });
  // ------------------------------------------------------------------------------------------------------------ 4. Essayer
  test('4 — essayer : 20 000 contre 60 000 ; le point et la délibération n’existent que dans le second, le rôle qui décide est dit ; rien n’est écrit', async () => {
    const projetsAvant = await api<Json[]>(page, 'projects.list');
    const evenementsAvant = (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;
    await installerEspion(etat.app!);
    await api(page, 'projects.list'); // lecture témoin, vue par l'espion
    await page.getByRole('button', { name: 'Essayer ma méthode' }).click();
    const essai = page.getByRole('dialog', { name: 'Essayer ma méthode' });
    await expect(essai.getByRole('tab', { name: 'Scénarios', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(essai).toContainText('Aucun projet n’est créé.');
    const un = essai.getByRole('region', { name: 'Scénario 1' });
    if ((await essai.getByRole('region', { name: 'Scénario 2' }).count()) === 0) await essai.getByRole('button', { name: 'Ajouter un scénario' }).click();
    const deux = essai.getByRole('region', { name: 'Scénario 2' });
    await un.getByLabel('Montant estimé', { exact: true }).fill('20000');
    await deux.getByLabel('Montant estimé', { exact: true }).fill('60000');

    for (const col of [un, deux]) {
      await expect(col.locator('[data-step]')).toHaveCount(5);
      await expect(col.locator('[data-step]').nth(1)).toContainText('Consultation');
      await expect(col.locator('[data-step]').nth(1)).toContainText('Réunion publique');
    }
    const cadrage1 = un.locator('[data-step]').first();
    const cadrage2 = deux.locator('[data-step]').first();
    await expect(cadrage1).not.toContainText('Arbitrage budgétaire');
    await expect(cadrage1).not.toContainText('Délibération budgétaire');
    await expect(cadrage2).toContainText('Arbitrage budgétaire');
    await expect(cadrage2).toContainText('Rôle qui décide : Responsable du budget');
    await expect(cadrage2).toContainText('Délibération budgétaire');
    const ecarts = essai.getByRole('region', { name: 'Différences entre les scénarios' });
    await expect(ecarts).toContainText('Point « Arbitrage budgétaire » : obligatoire seulement dans Scénario 2 (absent dans Scénario 1). Rôle qui décide : Responsable du budget.');
    await expect(ecarts).toContainText('Document « Délibération budgétaire » : obligatoire seulement dans Scénario 2 (absent dans Scénario 1).');
    await sansDefilementHorizontal(page);
    await essai.getByRole('button', { name: 'Fermer', exact: true }).click();
    await expect(essai).toBeHidden();
    // Lectures de fond de l'application (dont `checklist.counts`, `team.review` et `team.notices`) : seule une écriture compterait (comme `mandat-l3-2-migration.spec.ts`).
    const lecture = (m: string) => /\.(get|list|status|progress|myPermissions|validate|overview|counts|review|notices)$/.test(m);
    const vus = await appels(etat.app!);
    expect(vus).toContain('projects.list'); // la lecture témoin : l'espion est bien branché sur le canal
    expect(vus.filter((m) => !lecture(m))).toEqual([]);
    expect(await api(page, 'projects.list')).toEqual(projetsAvant);
    expect((await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0).toBe(evenementsAvant);
  });
  // ------------------------------------------------------------------------------------------------------------ 5. Publier, migrer
  test('5a — publier la 1.1.0 : « Ce qui change » ; la 1.0.0 garde son empreinte', async () => {
    await page.getByRole('button', { name: 'Publier…' }).click();
    const publication = page.getByRole('dialog', { name: `Publier « ${NOM} » version 1.1.0` });
    await expect(publication.getByRole('region', { name: 'Ce qui change' })).toContainText('Par rapport à la version 1.0.0');
    await publication.getByRole('button', { name: /^Publier définitivement la version 1\.1\.0/ }).click();
    await expect(publication).toBeHidden();
    expect((await api<Json>(page, 'methods.get', { key: etat.cle, version: '1.1.0' })).status).toBe('published');
    expect((await api<Json>(page, 'methods.get', { key: etat.cle, version: '1.0.0' })).checksum).toBe(etat.empreinte10);
  });

  test('5b — migrer le seul « Square des Tilleuls » : 1.1.0, le point et la délibération apparaissent ; « Rue des Écoles » ne bouge pas', async () => {
    const a = await projetNomme(page, 'Square des Tilleuls');
    const b = await projetNomme(page, 'Rue des Écoles');
    const avantA = await instantane(page, a.id);
    etat.avantB = await instantane(page, b.id);
    await ouvrirProjet(page, 'Square des Tilleuls');
    await ongletProjet(page, 'Fiche projet');
    await page.getByRole('button', { name: 'Examiner le passage à la version 1.1.0' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Ce qui change pour ce projet');
    // « Consultation » vient après l'étape courante (Cadrage) : aucun élément nouveau ne reste derrière le projet.
    await expect(dialog).not.toContainText('Éléments nouveaux restés derrière le projet');
    expect(await instantane(page, a.id)).toEqual(avantA); // examiner n'écrit rien
    await dialog.getByRole('button', { name: 'Passer à la version 1.1.0' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTitle(`Méthode du projet : ${NOM}, version 1.1.0.`)).toBeVisible();

    const apresA = await instantane(page, a.id);
    expect(apresA.version).toBe('1.1.0');
    expect(apresA.fields).toEqual(avantA.fields);
    expect(apresA.items).toEqual(avantA.items);
    expect(apresA.courant).toBe(avantA.courant);
    for (const e of avantA.evenements) expect(apresA.evenements).toContainEqual(e);
    expect(apresA.etapes).toEqual(['Cadrage', 'Consultation', 'Études', 'Travaux', 'Réception']);
    expect((apresA.points as Json[]).map((x) => x.label)).toEqual(['Arbitrage budgétaire']);
    expect((apresA.attendus.documents as Json[]).find((x) => x.label === 'Délibération budgétaire')).toMatchObject({ required: true });
    // « Rue des Écoles » : identique en tout (version, réponses, éléments, décisions, Journal, attendus), sans le point.
    const apresB = await instantane(page, b.id);
    expect(apresB).toEqual(etat.avantB);
    expect(apresB.version).toBe('1.0.0');
    expect(apresB.etapes).toEqual(['Cadrage', 'Études', 'Travaux', 'Réception']);
    expect(apresB.points).toEqual([]);
  });

  test('5c — « Rue des Écoles » le dit à l’écran, et n’a ni le type « Contribution » ni le point ; la galerie compte un projet par version', async () => {
    await ouvrirProjet(page, 'Rue des Écoles');
    await ongletProjet(page, 'Fiche projet');
    await expect(page.getByText(`Ce projet suit la version 1.0.0 de « ${NOM} ». La version 1.1.0 existe : rien ne change pour ce projet tant que vous ne changez pas de version.`)).toBeVisible();
    await ongletProjet(page, 'Étapes et jalons');
    // Écran rendu (la Réunion publique, l'étape Cadrage) avant de constater l'absence du point.
    await expect(page.getByRole('list', { name: 'Étapes du projet' }).locator('[aria-current="step"]')).toContainText('Cadrage');
    await expect(page.locator('li[data-point]')).toHaveCount(0);
    await expect(page.getByText('Arbitrage budgétaire')).toHaveCount(0);
    await ouvrirMethodes(page);
    await expect(page.locator(`tr[data-method="${etat.cle}@1.0.0"] td`).nth(4)).toHaveText('1');
    await expect(page.locator(`tr[data-method="${etat.cle}@1.1.0"] td`).nth(4)).toHaveText('1');
  });
  // ------------------------------------------------------------------------------------------------------------ 6. Le projet migré
  test('6a — « Square des Tilleuls » : Marie Martin « Responsable du budget », Luc Petit « Suppléant » (nom, puis « Enregistrer »)', async () => {
    await ouvrirProjet(page, 'Square des Tilleuls');
    await ongletProjet(page, 'Étapes et jalons');
    const roles = page.locator('[data-phases="roles"]');
    for (const [role, personne] of [['Responsable du budget', 'Marie Martin'], ['Suppléant', 'Luc Petit']] as const) {
      const ligne = roles.locator('tr[data-role]', { hasText: role });
      await pickPerson(ligne.getByLabel(`Personne du rôle « ${role} »`), personne);
      await ligne.getByRole('button', { name: 'Enregistrer' }).click();
      await expect(ligne.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    }
    const a = await projetNomme(page, 'Square des Tilleuls');
    const lus = (await api<Json>(page, 'phases.overview', { projectId: a.id })).roles as Json[];
    expect(lus.map((r) => [r.label, r.person])).toEqual([['Responsable du budget', 'Marie Martin'], ['Suppléant', 'Luc Petit']]);
    // Le point le dit : approbation réservée au rôle, avec la personne nommée.
    await expect(page.locator('li[data-point] [data-approval="reserved"]')).toContainText('Approbation de ce point réservée au rôle Responsable du budget (Marie Martin)');
  });

  test('6b — une contribution créée dans la vue « Contributions », retrouvée dans l’encart du tableau de bord ; « Rue des Écoles » n’a pas cette vue', async () => {
    await ongletProjet(page, 'Contributions');
    await page.getByRole('button', { name: '+ Contribution' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Titre').fill('Avis du conseil de quartier');
    await dialog.getByLabel('Canal', { exact: true }).selectOption({ label: 'Réunion publique' });
    await dialog.getByLabel('Date', { exact: true }).fill('2026-11-18');
    await dialog.getByLabel('Avis', { exact: true }).fill('Plus d’ombre sur le square, des bancs près de l’aire de jeux.');
    await dialog.getByRole('button', { name: 'Créer', exact: true }).click();
    await expect(dialog).toBeHidden();
    await ongletProjet(page, 'Tableau de bord');
    const encart = page.locator('[data-dashboard="composed"] .cockpit-card', { has: page.getByRole('button', { name: 'Ouvrir la vue « Contributions »' }) });
    await expect(encart.locator('.cockpit-entry')).toHaveCount(1);
    await expect(encart.locator('.cockpit-entry')).toContainText('Avis du conseil de quartier');
    const a = await projetNomme(page, 'Square des Tilleuls');
    const contributions = (await api<Json[]>(page, 'items.list', { projectId: a.id })).filter((i) => i.title === 'Avis du conseil de quartier');
    expect(contributions).toHaveLength(1);
    expect(Object.values(contributions[0]!.fields)).toContain('Plus d’ombre sur le square, des bancs près de l’aire de jeux.');

    await ouvrirProjet(page, 'Rue des Écoles');
    await ongletProjet(page, 'Tableau de bord');
    await expect(page.getByTitle(`Méthode du projet : ${NOM}, version 1.0.0.`)).toBeVisible();
    const onglets = (await ongletsProjet(page)).flatMap((f) => f.onglets);
    expect(onglets).not.toContain('Contributions');
    expect(onglets).toContain('Tableau de bord');
  });

  test('6c — la délibération créée depuis « Étapes et jalons », sa version 1 déposée, « Terminé » : le passage du point est refusé, la raison dit le visa manquant', async () => {
    const a = await projetNomme(page, 'Square des Tilleuls');
    await ouvrirProjet(page, 'Square des Tilleuls');
    await ongletProjet(page, 'Étapes et jalons');
    const documents = page.locator('[data-expected-documents]');
    const ligne = documents.locator('[data-expected-document]', { hasText: 'Délibération budgétaire' });
    await expect(ligne).toHaveAttribute('data-expected-document', 'missing');
    await ligne.getByRole('button', { name: 'Créer ce document' }).click();
    const fiche = page.getByRole('dialog');
    await expect(fiche).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(fiche).toBeHidden();
    const delib = (await api<Json[]>(page, 'items.list', { projectId: a.id })).find((i) => i.title === 'Délibération budgétaire')!;
    expect(delib.methodElement).toBeTruthy();

    // Dépôt du fichier de la version 1 (seule écriture par l'API, comme `mandat-l2-preuve-jalon.spec.ts`) : modèle importé et publié,
    // document produit sur l'élément qui porte la délibération.
    const modele = await api<Json>(page, 'documents.importTemplate', { sourcePath: writeDocx(join(etat.s!.workspaces, 'Modele-deliberation.docx'), p('Délibération budgétaire du conseil'), 'Délibération'), name: 'Délibération', methodKey: etat.cle, typeKey: delib.typeKey });
    await api(page, 'documents.publishTemplateVersion', { versionId: modele.versions[0].id });
    await api(page, 'documents.generate', { projectId: a.id, templateId: modele.id, documentId: delib.id });

    // « Terminé », à l'écran, dans la fiche ouverte depuis la ligne.
    await ligne.getByRole('button', { name: /Délibération budgétaire/ }).first().click();
    await fiche.locator('section[aria-label="Statut"]').getByRole('button', { name: 'Terminé', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(fiche).toBeHidden();

    await expect(ligne).toHaveAttribute('data-expected-document', 'missing');
    await expect(ligne).toContainText('preuve exigée : Visas nominatifs (Responsable du budget) sur la version courante');
    await expect(ligne.locator('[data-evidence-gaps]')).toContainText('visa de Marie Martin (« Responsable du budget ») manquant sur la version 1');
    const point = page.locator('li[data-point]', { hasText: 'Arbitrage budgétaire' });
    await expect(point).toContainText('Non décidé');
    await expect(point).toContainText('Manquant : « Délibération budgétaire » (visa de Marie Martin (« Responsable du budget ») manquant sur la version 1)');
    await expect(page.locator('[data-phases="missing-points"]')).toContainText('« Arbitrage budgétaire »');
    const avant = await instantane(page, a.id);
    await page.getByRole('button', { name: 'Décider le point « Arbitrage budgétaire »…' }).click();
    const decision = page.getByRole('dialog');
    // La fenêtre ne propose que « Refusé » ; la raison est écrite sous le point, dans « Étapes et jalons » (ci-dessus), et reprise dans
    // la fenêtre, sous « Décision » (decision-motif, Demande D4 de s05) : même texte, relié au groupe par `aria-describedby`.
    await expect(decision.getByRole('radio')).toHaveCount(1);
    await expect(decision.getByRole('radio', { name: 'Refusé' })).toBeChecked();
    await expect(decision.getByRole('radio', { name: 'Validé', exact: true })).toHaveCount(0);
    const motif = decision.locator('#decision-why');
    await expect(motif).toContainText('Pourquoi « Validé » n’est pas proposé');
    await expect(motif).toContainText('Documents obligatoires fournis');
    await expect(motif).toContainText('Manquant : « Délibération budgétaire » (visa de Marie Martin (« Responsable du budget ») manquant sur la version 1)');
    await expect(decision.getByRole('group', { name: 'Décision' })).toHaveAttribute('aria-describedby', 'decision-why');
    await expect(decision.getByRole('group', { name: 'Décision' })).toHaveAccessibleDescription(/Pourquoi « Validé » n’est pas proposé/);
    await decision.getByRole('button', { name: 'Annuler' }).click();
    await expect(decision).toBeHidden();
    // Même bloc pour le jalon : le point obligatoire non décidé, dit comme sous « Jalon ».
    await page.getByRole('button', { name: 'Décider le jalon…' }).click();
    await expect(decision.getByRole('radio', { name: 'Validé', exact: true })).toHaveCount(0);
    await expect(decision.locator('#decision-why')).toContainText('Points obligatoires à décider avant le passage : « Arbitrage budgétaire ».');
    await decision.getByRole('button', { name: 'Annuler' }).click();
    await expect(decision).toBeHidden();
    // Lire le motif n'écrit rien.
    expect(await instantane(page, a.id)).toEqual(avant);
  });

  test('6d — le visa reçu de Marie Martin inscrit avec sa source ; le point validé par la personne du poste, l’historique garde la décision', async () => {
    const a = await projetNomme(page, 'Square des Tilleuls');
    const ligne = page.locator('[data-expected-documents] [data-expected-document]', { hasText: 'Délibération budgétaire' });
    await ligne.getByRole('button', { name: /Délibération budgétaire/ }).first().click();
    const fiche = page.getByRole('dialog');
    const visas = fiche.getByTestId('visa-panel');
    await visas.getByTestId('visa-open').click();
    const ouvrir = visas.getByTestId('visa-open-form');
    await ouvrir.getByLabel('Relecteur', { exact: true }).fill('Marie Martin'); // poste seul : relecteur sans compte
    await ouvrir.getByTestId('visa-open-add').click();
    await ouvrir.getByTestId('visa-open-submit').click();
    await expect(visas.getByTestId('visa-notice')).toHaveText('Circuit de visa ouvert.');
    await visas.getByRole('button', { name: 'Inscrire le visa reçu : Marie Martin' }).click();
    const form = visas.getByTestId('visa-form');
    await form.getByTestId('visa-verdict-favorable').check();
    await form.getByLabel('Source du visa reçu').fill('courriel du 2 décembre');
    await form.getByTestId('visa-submit').click();
    await expect(visas.getByTestId('visa-notice')).toHaveText('Le visa reçu est inscrit.');
    await page.keyboard.press('Escape');
    await expect(fiche).toBeHidden();
    await expect(ligne).toHaveAttribute('data-expected-document', 'provided');
    await expect(ligne).toContainText('Fourni (version 1)');

    await page.getByRole('button', { name: 'Décider le point « Arbitrage budgétaire »…' }).click();
    const decision = page.getByRole('dialog');
    await decision.getByRole('radio', { name: 'Validé', exact: true }).check();
    await decision.getByRole('button', { name: 'Enregistrer la décision' }).click();
    await expect(decision).toBeHidden();
    await expect(page.locator('li[data-point]', { hasText: 'Arbitrage budgétaire' }).locator('.point-state')).toHaveText('Validé');
    await ongletProjet(page, 'Historique');
    await expect(page.locator('.project-history')).toContainText('Point « Arbitrage budgétaire » : validé');
    const decisions = (await api<Json[]>(page, 'history.list', { projectId: a.id, limit: 500 })).filter((e) => e.action === 'milestone_decided');
    expect(decisions).toHaveLength(1);
    const evenement = decisions[0];
    expect(evenement!.data.reservedApproval).toMatchObject({ label: 'Responsable du budget', as: 'station', holder: 'Marie Martin' });
    const circuits = await api<Json>(page, 'docReview.list', { documentId: (await api<Json[]>(page, 'items.list', { projectId: a.id })).find((i) => i.title === 'Délibération budgétaire')!.id });
    expect(circuits.circuits.map((c: Json) => [c.version, c.reviewers.map((r: Json) => [r.name, r.verdict])])).toEqual([[1, [['Marie Martin', 'favorable']]]]);
  });
  // ------------------------------------------------------------------------------------------------------------ 7. Réouverture
  test('7 — fermer puis relancer l’application : « Square des Tilleuls » en 1.1.0, point validé, visa et contribution gardés ; « Rue des Écoles » en 1.0.0', async () => {
    await etat.app!.close();
    const l = await launch(etat.s!);
    etat.app = l.app;
    page = l.page;
    page.on('pageerror', (e) => etat.erreurs.push(e.message));
    await page.setViewportSize({ width: 1366, height: 768 });
    const a = await projetNomme(page, 'Square des Tilleuls');
    const b = await projetNomme(page, 'Rue des Écoles');
    expect(a.methodVersion).toBe('1.1.0');
    expect(b.methodVersion).toBe('1.0.0');
    expect(await instantane(page, b.id)).toEqual(etat.avantB);

    await ouvrirProjet(page, 'Square des Tilleuls');
    await expect(page.getByTitle(`Méthode du projet : ${NOM}, version 1.1.0.`)).toBeVisible();
    await ongletProjet(page, 'Étapes et jalons');
    await expect(page.locator('li[data-point]', { hasText: 'Arbitrage budgétaire' }).locator('.point-state')).toHaveText('Validé');
    const ligne = page.locator('[data-expected-documents] [data-expected-document]', { hasText: 'Délibération budgétaire' });
    await expect(ligne).toHaveAttribute('data-expected-document', 'provided');
    await expect(ligne).toContainText('Fourni (version 1)');
    await ongletProjet(page, 'Tableau de bord');
    const encart = page.locator('[data-dashboard="composed"] .cockpit-card', { has: page.getByRole('button', { name: 'Ouvrir la vue « Contributions »' }) });
    await expect(encart.locator('.cockpit-entry')).toContainText('Avis du conseil de quartier');
    const delib = (await api<Json[]>(page, 'items.list', { projectId: a.id })).find((i) => i.title === 'Délibération budgétaire')!;
    const circuits = await api<Json>(page, 'docReview.list', { documentId: delib.id });
    expect(circuits.circuits[0].reviewers.map((r: Json) => [r.name, r.verdict])).toEqual([['Marie Martin', 'favorable']]);

    await ouvrirProjet(page, 'Rue des Écoles');
    await ongletProjet(page, 'Fiche projet');
    await expect(page.getByTitle(`Méthode du projet : ${NOM}, version 1.0.0.`)).toBeVisible();
    await sansDefilementHorizontal(page);
  });
});
