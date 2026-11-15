/**
 * SM-12 — Galerie des méthodes dans l'application assemblée (Electron réel, lancée avec `depliages: false` : l'écran est celui
 * d'une personne, « Plus d’options » replié). Parcours de la fiche : (i) espace neuf, (ii) quatre chemins, (iii) actions d'une
 * carte, (iv) liste « Versions », (v) droits de quatre comptes d'une équipe et aucun refus au Journal, (vi) noms accessibles
 * distincts, (vii) clavier seul, (viii) petites fenêtres.
 *
 * (i) prouve que les cartes des méthodes de référence sont visibles sans geste ; il ne prouve pas l'usage d'office (critère (6)
 * du plan tenu pour l'affichage seulement : l'usage passe par « Ajouter … à l’espace », prouvé en (iii)).
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checksumOf } from '../../src/backend/util/hash';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { phasesMethod_1_3_0 } from '../../src/core/methods/builtin';
import { buildPack, serializePack } from '../../src/core/studio/pack';
import { launch, sandbox, sansCodeSurCePoste, type Sandbox } from './app';
import { tabUntilFocused } from './helpers/keyboard';
import { carte, cartesCompletes, ouvrirToutesLesVersions, rubrique } from './helpers/studio-galerie';

const RESTORE_NOTE = 'La version redevient proposée pour les nouveaux projets ; son contenu ne change pas.';
const ADD_NOTE = 'L’ajout est définitif (une version ajoutée peut ensuite être archivée) ; en équipe, il est partagé avec les autres postes.';
const REFERENCES = ['Étapes contrôlées (inspirée de PRINCE2®)', 'Management de projet (inspirée du PMBOK® Guide)', 'Scrum : itérations courtes', 'Kanban : flux continu', 'Cycle en V', 'Services et changements (inspirée d’ITIL®)'];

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

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const bouton = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true });

async function espace(s: Sandbox, nom: string, equipe = false): Promise<{ app: ElectronApplication; page: Page }> {
  const { app, page } = await launch(s, { depliages: false });
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, nom));
  if (equipe) await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
  return { app, page };
}

async function ouvrirMethodes(page: Page) {
  await nav(page).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
  await cartesCompletes(page);
}

type Record_ = { key: string; version: string; checksum: string; name: string };
type Summary = { key: string; version: string; status: string; name: string; origin: string };

/** Méthode de l'espace publiée par l'API (copie de « Méthode par phases »). */
async function publier(page: Page, key: string, name: string): Promise<void> {
  const d = await api<Record_>(page, 'methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, key, version: '1.0.0', name });
  await api(page, 'methods.publish', { key: d.key, version: d.version, checksum: d.checksum });
}
/** Nouvelle version publiée de la même méthode. */
async function publierVersion(page: Page, key: string, from: string, version: string): Promise<void> {
  const d = await api<Record_>(page, 'methods.createDraft', { from: { key, version: from }, version });
  await api(page, 'methods.publish', { key: d.key, version: d.version, checksum: d.checksum });
}
function fichierDeMethode(s: Sandbox, key: string, name: string): string {
  const file = join(s.root, `${key}.json`);
  const def = { ...structuredClone(phasesMethod_1_3_0), key, version: '1.0.0', name };
  writeFileSync(file, serializePack(buildPack(def, { author: '', exportedAt: '2026-10-25T00:00:00.000Z', software: { name: 'Project OS', version: '0' } }, checksumOf)));
  return file;
}
const listeMethodes = (page: Page) => api<Summary[]>(page, 'methods.list', { includeDrafts: true });
const nomsDesCartes = (section: Locator) => section.locator('[data-gallery-card] h3').allTextContents();

/** Crée le projet depuis la fenêtre « Nouveau projet » déjà ouverte à l'étape des informations ; rend son identifiant. */
async function creerLeProjet(page: Page, nom: string, elementsDeDepart = false): Promise<void> {
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom du projet').fill(nom);
  await dialog.getByRole('button', { name: 'Créer le projet' }).click();
  if (elementsDeDepart) await page.getByRole('dialog').getByRole('button', { name: 'Passer cette étape' }).click();
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(nom) })).toBeVisible();
}

test('(i) espace neuf : rubriques, six méthodes de référence visibles sans geste, « Plus d’options » replié', async () => {
  const s = sandbox();
  const { app, page } = await espace(s, 'Galerie');
  await ouvrirMethodes(page);

  // Texte d'E01, bandeau, rubriques dans l'ordre.
  await expect(page.getByText('Une méthode décrit les étapes, les points de validation, les documents et les réunions de vos projets. Une version publiée ne change plus : chaque projet garde la sienne.')).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Créer une méthode', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Fournies avec Project OS (10)', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Méthodes de l’espace (0)', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: /^Importées/ })).toHaveCount(0);
  await expect(rubrique(page, 'archived').locator('summary')).toHaveText('Archivées (0)');
  await expect(rubrique(page, 'archived')).not.toHaveAttribute('open', '');
  await expect(page.getByRole('heading', { level: 2, name: 'Méthodes prêtes à l’emploi : à ajouter si vous le souhaitez', exact: true })).toBeVisible();
  await expect(page.getByText('Les méthodes de référence sont montrées d’office, dans leur ordre de priorité. Aucune n’est imposée : la « Méthode simple » reste proposée par défaut à chaque nouveau projet.')).toBeVisible();

  // Dix cartes : les quatre fournies, puis les six méthodes de référence dans l'ordre de D-139, visibles sans aucun geste.
  expect(await nomsDesCartes(rubrique(page, 'provided'))).toEqual(['Méthode simple', 'Méthode par phases', 'Méthode vierge', 'Tableau libre', ...REFERENCES]);
  for (const nom of REFERENCES) {
    await expect(carte(page, nom)).toBeVisible();
    await expect(carte(page, nom)).toContainText('Pas encore dans l’espace');
    await expect(carte(page, nom)).toContainText('version 1.0.0');
    await expect(bouton(carte(page, nom), `Utiliser la version 1.0.0 de « ${nom} »`)).toHaveCount(0);
  }
  await expect(carte(page, 'Cycle en V')).toContainText('7 étapes : Exigences → Conception générale');
  await expect(carte(page, 'Méthode par phases')).toContainText('3 étapes : Cadrage → Réalisation → Clôture');
  await expect(carte(page, 'Méthode par phases')).toContainText('3 points de validation');
  await expect(carte(page, 'Méthode simple')).toContainText('Utilisée par aucun projet');
  // Aucune carte ni mention pour une méthode qui n'existe pas ; aucune clé en vue simple.
  const vueSimple = await page.locator('[data-gallery-root]').evaluate((el) => {
    const copie = (el as unknown as { cloneNode(deep: boolean): { querySelectorAll(s: string): { remove(): void }[]; textContent: string | null } }).cloneNode(true);
    for (const d of copie.querySelectorAll('details.studio-more')) d.remove();
    return copie.textContent ?? '';
  });
  expect(vueSimple).not.toMatch(/AgilePM|SAFe|MSP|MoP/);
  expect(vueSimple).not.toMatch(/builtin\.|user\.|pret\./);

  // « Plus d’options » : fermé (le tableau n'est pas visible), puis ouvert ; aucune ligne de méthode prête à l'emploi.
  const tableau = page.locator('table.studio-catalog');
  await expect(tableau).toBeHidden();
  await ouvrirToutesLesVersions(page);
  await expect(page.getByRole('heading', { level: 2, name: 'Toutes les versions', exact: true })).toBeVisible();
  await expect(tableau).toBeVisible();
  await expect(page.locator('tr[data-method="builtin.simple@1.6.0"]')).toBeVisible();
  await expect(page.locator('[data-method^="pret."]')).toHaveCount(0);

  // Témoin : « Nouveau projet » ne propose aucune méthode de référence non ajoutée ; « Méthode simple » d'abord.
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await expect(page.getByRole('radio', { name: /Méthode simple/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: /Scrum : itérations courtes|Kanban : flux continu|Cycle en V|Étapes contrôlées|Management de projet|Services et changements/ })).toHaveCount(0);
  await app.close();
});

test('(ii) quatre chemins : adapter, assistant, méthode vide, importer un fichier', async () => {
  const s = sandbox();
  const { app, page } = await espace(s, 'Chemins');
  await ouvrirMethodes(page);
  const band = page.locator('[data-gallery-paths]');
  await expect(band.getByRole('button')).toHaveText(['Adapter une méthode existante (recommandé)', 'Créer avec un assistant', 'Importer un fichier', 'Créer une méthode vide']);
  const dialog = page.getByRole('dialog');
  const avant = await api<Record_>(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' });

  // Adapter : « Partir de » sans valeur d'office, le bouton attend le choix ; la copie est créée, l'originale intacte.
  await bouton(band, 'Adapter une méthode existante (recommandé)').click();
  await expect(page.getByRole('dialog', { name: 'Adapter une méthode existante' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Créer le brouillon' })).toBeDisabled();
  await expect(dialog.getByText('Choisissez d’abord la méthode de départ.')).toBeVisible();
  await expect(dialog.getByLabel('Nom court de la méthode')).toBeHidden();
  await dialog.getByLabel('Partir de').selectOption({ label: 'Méthode par phases — version 1.3.0' });
  await expect(dialog.getByLabel('Nom de la méthode')).toHaveValue('Méthode par phases (copie)');
  await dialog.getByLabel('Nom de la méthode').fill('Méthode Atelier');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Méthode Atelier v1\.0\.0/ })).toBeVisible();
  const copie = (await listeMethodes(page)).find((m) => m.name === 'Méthode Atelier')!;
  expect(copie).toMatchObject({ key: 'user.methode_atelier', version: '1.0.0', status: 'draft', origin: 'user' });
  expect((await api<Record_>(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).checksum).toBe(avant.checksum);
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await cartesCompletes(page);
  await expect(carte(page, 'Méthode Atelier')).toContainText('Brouillon 1.0.0 · jamais publiée');
  expect(await nomsDesCartes(rubrique(page, 'space'))).toEqual(['Méthode Atelier']);
  // Le brouillon seul s'ouvre depuis sa carte, dans l'éditeur.
  await bouton(page, 'Ouvrir le brouillon 1.0.0 de « Méthode Atelier »').click();
  await expect(page.getByRole('heading', { name: /Méthode Atelier v1\.0\.0/ })).toBeVisible();
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();

  // Créer avec un assistant : la fenêtre « Créer ma méthode » (SM-25 : 7 pages ; l'assistant d'avant est sous « Préciser davantage »).
  await bouton(band, 'Créer avec un assistant').click();
  const assistant = page.getByRole('dialog', { name: 'Créer ma méthode' });
  await expect(assistant).toContainText('Page 1 sur 7');
  await assistant.getByRole('button', { name: 'Annuler' }).click();
  await expect(assistant).toBeHidden();

  // Créer une méthode vide : nom seul en vue simple ; la frise vide s'ouvre.
  await bouton(band, 'Créer une méthode vide').click();
  await expect(page.getByRole('dialog', { name: 'Créer une méthode vide' })).toBeVisible();
  await expect(dialog.getByLabel('Partir de')).toHaveCount(0);
  await expect(dialog.getByLabel('Numéro de version')).toBeHidden();
  await dialog.getByLabel('Nom de la méthode').fill('Méthode Neuve');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Méthode Neuve v1\.0\.0/ })).toBeVisible();
  await expect(page.getByText('Aucune étape : ajoutez la première.')).toBeVisible();
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();

  // Une erreur sur le nom court ouvre « Plus d’options » d'elle-même : le nom court calculé est déjà pris par un brouillon archivé… ici,
  // un nom court invalide saisi puis replié reste visible avec sa raison.
  await bouton(band, 'Créer une méthode vide').click();
  await dialog.getByLabel('Nom de la méthode').fill('Autre');
  await dialog.locator('summary', { hasText: 'Plus d’options' }).click();
  await dialog.getByLabel('Nom court de la méthode').fill('builtin.interdit');
  await expect(dialog.getByText(/Nom court invalide/)).toBeVisible();
  await dialog.locator('summary', { hasText: 'Plus d’options' }).click();
  await expect(dialog.getByText(/Nom court invalide/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Créer le brouillon' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' }).getByRole('button', { name: 'Quitter sans enregistrer' }).click();
  await expect(dialog).toBeHidden();

  // Importer un fichier : le fichier est lu, puis importé.
  const fichier = fichierDeMethode(s, 'user.structure', 'Méthode Structure');
  await bouton(band, 'Importer un fichier').click();
  await dialog.getByLabel('Fichier du pack').fill(fichier);
  await dialog.getByRole('button', { name: 'Lire le pack' }).click();
  await expect(dialog.getByLabel('Aperçu du pack')).toContainText('Méthode Structure');
  await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: /Méthode Structure v1\.0\.0/ })).toBeVisible();
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await cartesCompletes(page);
  await expect(page.getByRole('heading', { level: 2, name: 'Importées (1)', exact: true })).toBeVisible();
  expect(await nomsDesCartes(rubrique(page, 'imported'))).toEqual(['Méthode Structure']);
  await app.close();
});

test('(iii) carte : utiliser, ouvrir, copier, plus (nouvelle version, exporter, archiver), restaurer, ajouter une méthode de référence', async () => {
  const s = sandbox();
  const { app, page } = await espace(s, 'Cartes');
  await publier(page, 'user.atelier', 'Méthode Atelier');
  await ouvrirMethodes(page);
  const c = carte(page, 'Méthode Atelier');
  const dialog = page.getByRole('dialog');
  await expect(c).toContainText('Publiée · version 1.0.0');
  await expect(c.getByRole('button')).toHaveText(['Utiliser', 'Ouvrir', 'Copier', 'Plus ▾']);

  // Utiliser : la création s'ouvre à l'étape des informations, méthode et version déjà choisies ; « Retour » montre le choix coché.
  await bouton(page, 'Utiliser la version 1.0.0 de « Méthode Atelier »').click();
  await expect(page.getByRole('dialog', { name: 'Nouveau projet — informations' })).toBeVisible();
  await expect(dialog).toContainText('Méthode : Méthode Atelier v1.0.0');
  await dialog.getByRole('button', { name: 'Retour' }).click();
  await expect(dialog.getByRole('radio', { name: /Méthode Atelier/ })).toBeChecked();
  await dialog.getByRole('button', { name: 'Continuer' }).click();
  await dialog.getByRole('button', { name: /Paramètres avancés/ }).click();
  await expect(dialog.getByLabel('Version de la méthode')).toHaveValue('1.0.0');
  await creerLeProjet(page, 'Projet Atelier');
  const projets = await api<{ name: string; methodKey: string; methodVersion: string }[]>(page, 'projects.list', {});
  expect(projets.map((p) => [p.name, p.methodKey, p.methodVersion])).toEqual([['Projet Atelier', 'user.atelier', '1.0.0']]);

  // Ouvrir → page de la version → « Retour aux méthodes » : le focus revient au bouton d'où l'on est parti.
  await ouvrirMethodes(page);
  await expect(c).toContainText('Utilisée par 1 projet');
  await bouton(page, 'Ouvrir la version 1.0.0 de « Méthode Atelier »').click();
  await expect(page.getByRole('heading', { level: 1, name: /Méthode Atelier v1\.0\.0/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retour au catalogue' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await expect(bouton(page, 'Ouvrir la version 1.0.0 de « Méthode Atelier »')).toBeFocused();

  // Copier : la fenêtre « Adapter une méthode existante », méthode de départ déjà choisie.
  await bouton(page, 'Copier la version 1.0.0 de « Méthode Atelier »').click();
  await expect(page.getByRole('dialog', { name: 'Adapter une méthode existante' })).toBeVisible();
  await expect(dialog.getByLabel('Partir de').locator('option:checked')).toHaveText('Méthode Atelier — version 1.0.0');
  await expect(dialog.getByLabel('Nom de la méthode')).toHaveValue('Méthode Atelier (copie)');
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(dialog).toBeHidden();

  // Plus ▾ : trois entrées ; Exporter la version… écrit le fichier.
  const plus = bouton(page, 'Plus d’actions pour « Méthode Atelier »');
  await expect(plus).toHaveAttribute('aria-expanded', 'false');
  await plus.click();
  await expect(plus).toHaveAttribute('aria-expanded', 'true');
  const menu = c.getByRole('group', { name: 'Plus d’actions pour « Méthode Atelier »' });
  await expect(menu.getByRole('button')).toHaveText(['Nouvelle version', 'Exporter la version…', 'Archiver…']);
  await bouton(menu, 'Exporter la version 1.0.0 de « Méthode Atelier »').click();
  const cible = join(s.root, 'atelier-export.json');
  await dialog.getByLabel('Fichier de destination').fill(cible);
  await dialog.getByRole('button', { name: 'Exporter', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(existsSync(cible)).toBe(true);
  expect(JSON.parse(readFileSync(cible, 'utf8')).method.name).toBe('Méthode Atelier');

  // Archiver… : motif obligatoire ; une méthode de l'espace sans version publiée ni brouillon passe dans « Archivées ».
  await plus.click();
  await bouton(menu, 'Archiver la version 1.0.0 de « Méthode Atelier »').click();
  await expect(dialog.getByRole('button', { name: 'Archiver la version', exact: true })).toBeDisabled();
  await dialog.getByLabel('Motif de l’archivage').fill('Remplacée');
  await dialog.getByRole('button', { name: 'Archiver la version', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(rubrique(page, 'archived').locator('summary')).toHaveText('Archivées (1)');
  await expect(page.getByRole('heading', { level: 2, name: 'Méthodes de l’espace (0)', exact: true })).toBeVisible();
  await expect(rubrique(page, 'archived').locator('[data-gallery-card]')).toBeHidden();
  await rubrique(page, 'archived').locator('summary').click();
  await expect(c).toContainText('Archivée · version 1.0.0');
  await expect(c.getByRole('button')).toHaveText(['Ouvrir', 'Restaurer']);
  await expect(page.getByText(RESTORE_NOTE)).toHaveCount(1);
  await bouton(page, 'Restaurer la version 1.0.0 de « Méthode Atelier »').click();
  await expect(rubrique(page, 'archived').locator('summary')).toHaveText('Archivées (0)');
  expect(await nomsDesCartes(rubrique(page, 'space'))).toEqual(['Méthode Atelier']);
  await expect(page.getByText(RESTORE_NOTE)).toHaveCount(0);

  // Nouvelle version : le brouillon est créé, la carte le dit.
  await plus.click();
  await bouton(menu, 'Nouvelle version depuis la version 1.0.0 de « Méthode Atelier »').click();
  await expect(page.getByRole('dialog', { name: 'Nouvelle version de « Méthode Atelier »' })).toBeVisible();
  await expect(dialog.getByLabel('Numéro de version')).toHaveValue('1.1.0');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Méthode Atelier v1\.1\.0/ })).toBeVisible();
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await cartesCompletes(page);
  await expect(c).toContainText('Publiée · version 1.0.0 · Brouillon 1.1.0 en cours');

  // Méthode de référence : l'avertissement se lit avant le clic ; après l'ajout, carte ordinaire, « Utiliser » offert, projet créé.
  await expect(rubrique(page, 'provided').getByText(ADD_NOTE)).toBeVisible();
  await expect(bouton(page, 'Ajouter « Cycle en V » à l’espace')).toHaveAccessibleDescription(ADD_NOTE);
  await bouton(page, 'Ajouter « Cycle en V » à l’espace').click();
  await expect(bouton(page, 'Utiliser la version 1.0.0 de « Cycle en V »')).toBeVisible();
  await expect(carte(page, 'Cycle en V')).toContainText('Publiée · version 1.0.0');
  await expect(carte(page, 'Cycle en V')).not.toContainText('Pas encore dans l’espace');
  expect(await nomsDesCartes(rubrique(page, 'provided'))).toEqual(['Méthode simple', 'Méthode par phases', 'Méthode vierge', 'Tableau libre', ...REFERENCES]);
  await expect(bouton(page, 'Ajouter « Cycle en V » à l’espace')).toHaveCount(0);
  await bouton(page, 'Utiliser la version 1.0.0 de « Cycle en V »').click();
  await expect(dialog).toContainText('Méthode : Cycle en V v1.0.0');
  await creerLeProjet(page, 'Projet en V', true);
  expect((await api<{ name: string; methodKey: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Projet en V')!.methodKey).toBe('pret.cycle_v');

  // Les deux versions de « Méthode vierge » archivées : une seule carte, dans « Fournies ».
  for (const version of ['1.0.0', '1.1.0']) await api(page, 'methods.deprecate', { key: 'builtin.blank', version, reason: 'Non retenue' });
  await ouvrirMethodes(page);
  await expect(carte(page, 'Méthode vierge')).toHaveCount(1);
  await expect(rubrique(page, 'provided').locator('[data-gallery-card]').filter({ hasText: 'Méthode vierge' })).toHaveCount(1);
  await expect(carte(page, 'Méthode vierge')).toContainText('Archivée · version 1.1.0');
  await expect(carte(page, 'Méthode vierge').getByRole('button')).toHaveText(['Ouvrir', 'Restaurer']);
  await expect(rubrique(page, 'archived').locator('summary')).toHaveText('Archivées (0)');
  await app.close();
});

test('(iv) liste « Versions » : autre version, brouillon en cours, restaurer ; une seule phrase d’ARB-R-08 par page', async () => {
  const s = sandbox();
  const { app, page } = await espace(s, 'Versions');
  await publier(page, 'user.chantiers', 'Méthode Chantiers');
  await publierVersion(page, 'user.chantiers', '1.0.0', '1.1.0');
  await publierVersion(page, 'user.chantiers', '1.1.0', '2.0.0');
  await api(page, 'methods.deprecate', { key: 'user.chantiers', version: '1.0.0', reason: 'Remplacée par 1.1.0' });
  await api(page, 'methods.deprecate', { key: 'user.chantiers', version: '1.1.0', reason: 'Remplacée par 2.0.0' });
  await ouvrirMethodes(page);

  // Le brouillon en cours d'une méthode publiée s'ouvre depuis la liste « Versions » (deux gestes depuis la carte).
  await carte(page, 'Méthode Chantiers').getByRole('button', { name: 'Plus d’actions pour « Méthode Chantiers »', exact: true }).click();
  await bouton(page, 'Nouvelle version depuis la version 2.0.0 de « Méthode Chantiers »').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Méthode Chantiers v2\.1\.0/ })).toBeVisible();
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await cartesCompletes(page);
  await expect(carte(page, 'Méthode Chantiers')).toContainText('Publiée · version 2.0.0 · Brouillon 2.1.0 en cours');
  await bouton(page, 'Ouvrir la version 2.0.0 de « Méthode Chantiers »').click();
  const versions = page.locator('[data-gallery-versions]');
  await expect(versions.getByRole('heading', { level: 2, name: 'Versions', exact: true })).toBeVisible();
  const lignes = versions.getByRole('listitem');
  await expect(lignes).toHaveCount(4);
  await expect(lignes.nth(0)).toContainText('2.1.0 · Brouillon');
  await expect(lignes.nth(1)).toContainText('2.0.0 · Publiée');
  await expect(lignes.nth(1).getByRole('button')).toHaveCount(0);
  await expect(lignes.nth(2)).toContainText(/1\.1\.0 · Archivée le .+ par .+ : Remplacée par 2\.0\.0/);
  await expect(lignes.nth(3)).toContainText(/1\.0\.0 · Archivée le .+ par .+ : Remplacée par 1\.1\.0/);
  await bouton(versions, 'Ouvrir le brouillon 2.1.0 de « Méthode Chantiers »').click();
  await expect(page.getByRole('heading', { name: /Méthode Chantiers v2\.1\.0/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Essayer ma méthode' })).toBeVisible();
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();

  // Page d'une version publiée : la liste porte la phrase, une seule fois ; restaurer une version archivée.
  await bouton(page, 'Ouvrir la version 2.0.0 de « Méthode Chantiers »').click();
  await expect(page.getByText(RESTORE_NOTE)).toHaveCount(1);
  await expect(bouton(versions, 'Restaurer la version 1.0.0 de « Méthode Chantiers »')).toHaveAccessibleDescription(RESTORE_NOTE);
  await bouton(versions, 'Restaurer la version 1.0.0 de « Méthode Chantiers »').click();
  await expect(lignes.nth(3)).toContainText('1.0.0 · Publiée');
  await expect(page.getByText(RESTORE_NOTE)).toHaveCount(1);

  // Ouvrir une autre version depuis la liste : page de la version archivée 1.1.0, dont l'en-tête porte la phrase.
  await bouton(versions, 'Ouvrir la version 1.1.0 de « Méthode Chantiers »').click();
  await expect(page.getByRole('heading', { level: 1, name: /Méthode Chantiers v1\.1\.0/ })).toBeVisible();
  await expect(page.locator('[data-deprecation]')).toHaveCount(1);
  await expect(page.getByText(RESTORE_NOTE)).toHaveCount(1);
  // Une autre version archivée dans la liste : toujours une seule phrase, que son « Restaurer » cite.
  await api(page, 'methods.deprecate', { key: 'user.chantiers', version: '1.0.0', reason: 'De nouveau remplacée' });
  await expect(bouton(versions, 'Restaurer la version 1.0.0 de « Méthode Chantiers »')).toBeVisible();
  await expect(page.getByText(RESTORE_NOTE)).toHaveCount(1);
  await expect(bouton(versions, 'Restaurer la version 1.0.0 de « Méthode Chantiers »')).toHaveAccessibleDescription(RESTORE_NOTE);
  await bouton(versions, 'Restaurer la version 1.0.0 de « Méthode Chantiers »').click();
  await expect(bouton(versions, 'Restaurer la version 1.0.0 de « Méthode Chantiers »')).toHaveCount(0);
  await expect(page.getByText(RESTORE_NOTE)).toHaveCount(1);
  expect((await listeMethodes(page)).filter((m) => m.key === 'user.chantiers').map((m) => [m.version, m.status]).sort()).toEqual([['1.0.0', 'published'], ['1.1.0', 'deprecated'], ['2.0.0', 'published'], ['2.1.0', 'draft']]);
  // Restaurer la version affichée : son bouton d'en-tête ; plus aucun bandeau d'archivage, même avec la liste.
  await bouton(page, 'Restaurer la version 1.1.0 de « Méthode Chantiers »').click();
  await expect(page.locator('[data-deprecation]')).toHaveCount(0);
  await expect(page.getByText(RESTORE_NOTE)).toHaveCount(0);
  await app.close();
});

type Compte = { id: string };
type Evenement = { seq: number; entityKind: string; entityId: string; action: string };

test('(v) droits de quatre comptes d’une équipe ; aucun refus inscrit au Journal par les écrans du lot', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await espace(s, 'Équipe', true);
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await publier(page, 'user.atelier', 'Méthode Atelier');
  await api(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.6.0' }, key: 'user.essai', version: '1.0.0', name: 'Essai en cours' });
  const localFile = fichierDeMethode(s, 'user.locale', 'Méthode Locale');
  const sharedFile = fichierDeMethode(s, 'user.partagee', 'Méthode Partagée');

  const owner = await api<{ currentAccount: Compte }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const compte = async (name: string, grants: unknown[] | null): Promise<Compte> => {
    const account = await api<Compte>(page, 'access.createAccount', { name });
    if (grants) {
      const role = await api<Compte>(page, 'access.createRole', { name: `Rôle de ${name}`, permissions: grants.map((grant) => ({ grant, scope: { kind: 'workspace' } })) });
      await api(page, 'access.assign', { accountId: account.id, roleId: role.id, scope: { kind: 'workspace' } });
    }
    return account;
  };
  const LECTURES = { kind: 'nature', nature: 'read' };
  const lou = await compte('Lou', [LECTURES]); // lecture seule
  const sacha = await compte('Sacha', null); // sans attribution
  const noe = await compte('Noé', [LECTURES, { kind: 'capability', method: 'studio.importPack' }]); // import local seul
  const ines = await compte('Inès', [LECTURES, { kind: 'capability', method: 'methods.importDefinition' }]); // import partagé seul
  const fromSeq = (await api<Evenement[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;
  const prendre = async (c: Compte, nom: string) => {
    await api(page, 'access.selectAccount', { accountId: c.id });
    await expect(page.getByTestId('current-account')).toContainText(nom);
  };
  const dialog = page.getByRole('dialog');
  const band = page.locator('[data-gallery-paths]');
  const aucunControleDesactive = async () => expect(await page.locator('main button:disabled, main input:disabled, main select:disabled, main [aria-disabled="true"]').count()).toBe(0);

  // --- Lou, lecture seule : ni bandeau ni écriture ; Ouvrir, Utiliser, Exporter la version… ; export réussi, projet créé.
  await prendre(lou, 'Lou');
  await ouvrirMethodes(page);
  await expect(band).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2, name: 'Créer une méthode', exact: true })).toHaveCount(0);
  const c = carte(page, 'Méthode Atelier');
  await expect(c.getByRole('button')).toHaveText(['Utiliser', 'Ouvrir', 'Plus ▾']);
  await bouton(page, 'Plus d’actions pour « Méthode Atelier »').click();
  await expect(c.getByRole('group').getByRole('button')).toHaveText(['Exporter la version…']);
  await expect(carte(page, 'Cycle en V').getByRole('button')).toHaveCount(0);
  await expect(page.getByText(ADD_NOTE)).toHaveCount(0);
  await expect(carte(page, 'Essai en cours').getByRole('button')).toHaveText(['Ouvrir']);
  await aucunControleDesactive();
  await bouton(page, 'Exporter la version 1.0.0 de « Méthode Atelier »').click();
  const exportLou = join(s.root, 'export-lou.json');
  await dialog.getByLabel('Fichier de destination').fill(exportLou);
  await dialog.getByRole('button', { name: 'Exporter', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(existsSync(exportLou)).toBe(true);
  // Tableau et page d'une version : ni « Copier », ni « Nouvelle version », ni « Modifier » ; « Ouvrir » à la place de « Modifier ».
  await ouvrirToutesLesVersions(page);
  const ligne = page.locator('tr[data-method="user.atelier@1.0.0"]');
  await expect(ligne.getByRole('button')).toHaveText(['Consulter', 'Exporter']);
  await expect(page.getByRole('button', { name: /^Copier «/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Nouvelle version de «/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Modifier «/ })).toHaveCount(0);
  await expect(page.locator('tr[data-method="user.essai@1.0.0"]').getByRole('button')).toHaveText(['Ouvrir']);
  await aucunControleDesactive();
  await bouton(page, 'Ouvrir « Essai en cours » v1.0.0').click();
  await expect(page.getByRole('heading', { name: /Essai en cours v1\.0\.0/ })).toBeVisible();
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await bouton(page, 'Ouvrir la version 1.0.0 de « Méthode Atelier »').click();
  await expect(page.getByRole('heading', { level: 1, name: /Méthode Atelier v1\.0\.0/ })).toBeVisible();
  await expect(page.locator('header.page-header').getByRole('button')).toHaveText(['Retour aux méthodes', 'Exporter…']);
  await aucunControleDesactive();
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await bouton(page, 'Utiliser la version 1.0.0 de « Méthode Atelier »').click();
  await expect(dialog).toContainText('Méthode : Méthode Atelier v1.0.0');
  await creerLeProjet(page, 'Projet de Lou');

  // --- Sacha, sans attribution : « Ouvrir » et « Utiliser » seulement ; projet créé.
  await prendre(sacha, 'Sacha');
  await ouvrirMethodes(page);
  await expect(band).toHaveCount(0);
  await expect(carte(page, 'Méthode Atelier').getByRole('button')).toHaveText(['Utiliser', 'Ouvrir']);
  await expect(carte(page, 'Méthode simple').getByRole('button')).toHaveText(['Utiliser', 'Ouvrir']);
  await expect(carte(page, 'Cycle en V').getByRole('button')).toHaveCount(0);
  await aucunControleDesactive();
  await bouton(page, 'Ouvrir la version 1.0.0 de « Méthode Atelier »').click();
  await expect(page.getByRole('heading', { level: 1, name: /Méthode Atelier v1\.0\.0/ })).toBeVisible();
  await expect(page.locator('header.page-header').getByRole('button')).toHaveText(['Retour aux méthodes']);
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await bouton(page, 'Utiliser la version 1.0.0 de « Méthode Atelier »').click();
  await expect(dialog).toContainText('Méthode : Méthode Atelier v1.0.0');
  await creerLeProjet(page, 'Projet de Sacha');

  // --- Noé, import local seul : « Importer un fichier » seul ; bandeau « sur ce poste seulement » ; méthode importée.
  await prendre(noe, 'Noé');
  await ouvrirMethodes(page);
  await expect(band.getByRole('button')).toHaveText(['Importer un fichier']);
  await bouton(band, 'Importer un fichier').click();
  await dialog.getByLabel('Fichier du pack').fill(localFile);
  await dialog.getByRole('button', { name: 'Lire le pack' }).click();
  await expect(dialog.getByLabel('Aperçu du pack')).toContainText('Méthode Locale');
  await expect(dialog.getByRole('note').filter({ hasText: 'sur ce poste seulement' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: /Méthode Locale v1\.0\.0/ })).toBeVisible();
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await cartesCompletes(page);
  await expect(carte(page, 'Cycle en V').getByRole('button')).toHaveCount(0);

  // --- Inès, import partagé seul : « Importer un fichier » seul, aucun bandeau « sur ce poste seulement », « Ajouter » offert.
  await prendre(ines, 'Inès');
  await ouvrirMethodes(page);
  await expect(band.getByRole('button')).toHaveText(['Importer un fichier']);
  await bouton(band, 'Importer un fichier').click();
  await dialog.getByLabel('Fichier du pack').fill(sharedFile);
  await dialog.getByRole('button', { name: 'Lire le pack' }).click();
  await expect(dialog.getByLabel('Aperçu du pack')).toContainText('Méthode Partagée');
  await expect(dialog.getByText('sur ce poste seulement')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: /Méthode Partagée v1\.0\.0/ })).toBeVisible();
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await cartesCompletes(page);
  await expect(bouton(page, 'Ajouter « Cycle en V » à l’espace')).toBeVisible();
  await expect(page.getByText(ADD_NOTE)).toHaveCount(1);
  await expect(carte(page, 'Méthode Atelier').getByRole('button')).toHaveText(['Utiliser', 'Ouvrir', 'Plus ▾']);

  // --- Journal, relu sous le compte propriétaire : aucun refus entre l'ouverture de « Méthodes » et la création des projets.
  await prendre(owner.currentAccount, 'Camille');
  const events = (await api<Evenement[]>(page, 'history.list', { limit: 1000 })).filter((e) => e.seq > fromSeq).sort((a, b) => a.seq - b.seq);
  const refus = events.filter((e) => e.entityKind === 'access_denial');
  // Borne de l'assertion (fiche, essai (v)) : les écrans du lot, jusqu'à la création du projet. Un refus inscrit ensuite par
  // l'écran du projet ouvert (hors lot) est relevé à part, jamais masqué.
  const creations = events.filter((e) => e.entityKind === 'project' && e.action === 'created').map((e) => e.seq);
  expect(creations, 'deux projets créés par « Utiliser » (Lou, Sacha)').toHaveLength(2);
  const changements = events.filter((e) => e.action === 'access.account_selected').map((e) => e.seq);
  /** Entre la création d'un projet par « Utiliser » et le changement de compte suivant : l'écran du projet ouvert, hors lot. */
  const apresOuvertureDUnProjet = (seq: number) => creations.some((c0) => seq > c0 && seq < (changements.find((x) => x > c0) ?? Infinity));
  const horsLot = refus.filter((e) => apresOuvertureDUnProjet(e.seq));
  if (horsLot.length > 0) console.log(`RELEVE | refus inscrits après l'ouverture d'un projet créé (écran hors lot) : ${horsLot.map((e) => e.entityId).join(', ')}`);
  expect(refus.filter((e) => !apresOuvertureDUnProjet(e.seq)).map((e) => e.entityId)).toEqual([]);
  expect((await api<{ name: string }[]>(page, 'projects.list', {})).map((p) => p.name).sort()).toEqual(['Projet de Lou', 'Projet de Sacha']);
  await app.close();
});

test('(vi) noms accessibles de la vue simple : tous distincts, deux méthodes de même nom comprises', async () => {
  const s = sandbox();
  const { app, page } = await espace(s, 'Noms');
  await publier(page, 'user.atelier', 'Méthode Atelier');
  await publier(page, 'user.atelier_bis', 'Méthode Atelier');
  await publier(page, 'user.simple', 'Méthode simple');
  await api(page, 'methods.deprecate', { key: 'builtin.blank', version: '1.1.0', reason: 'Essai' });
  await api(page, 'methods.deprecate', { key: 'builtin.blank', version: '1.0.0', reason: 'Essai' });
  await ouvrirMethodes(page);
  await expect(page.locator('[data-gallery-card]').filter({ has: page.getByRole('heading', { level: 3, name: 'Méthode Atelier', exact: true }) })).toHaveCount(2);
  // Tous les menus « Plus ▾ » ouverts tour à tour : chaque nom est relevé.
  const noms: string[] = [];
  const releve = async () =>
    page.locator('[data-gallery-root]').evaluate((root) => {
      type El = { closest(s: string): unknown; getAttribute(n: string): string | null; textContent: string | null };
      const all = Array.from((root as unknown as { querySelectorAll(s: string): Iterable<El> }).querySelectorAll('button, summary'));
      return all.filter((b) => !b.closest('details.studio-more')).map((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').trim());
    });
  noms.push(...(await releve()));
  for (const plus of await page.getByRole('button', { name: /^Plus d’actions pour / }).all()) {
    await plus.click();
    const ouverts = (await releve()).filter((n) => !noms.includes(n));
    noms.push(...ouverts);
    await plus.press('Escape');
  }
  expect(noms.length).toBeGreaterThan(40);
  const doublons = noms.filter((n, i) => noms.indexOf(n) !== i);
  expect(doublons, `noms en double : ${doublons.join(' | ')}`).toEqual([]);
  expect(noms).toContain('Ouvrir la version 1.0.0 de « Méthode Atelier », méthode de l’espace');
  expect(noms).toContain('Ouvrir la version 1.0.0 de « Méthode Atelier », méthode de l’espace, n° 2');
  expect(noms).toContain('Utiliser la version 1.6.0 de « Méthode simple », méthode fournie');
  expect(noms).toContain('Utiliser la version 1.0.0 de « Méthode simple », méthode de l’espace');
  expect(noms.join(' | ')).not.toMatch(/user\.|builtin\.|pret\./);
  // Chaque nom désigne un seul bouton pour `getByRole` exact.
  for (const nom of ['Ouvrir la version 1.0.0 de « Méthode Atelier », méthode de l’espace', 'Créer une méthode vide', 'Importer un fichier', 'Méthodes prêtes à l’emploi…']) await expect(bouton(page.locator('[data-gallery-root]'), nom)).toHaveCount(1);
  await app.close();
});

/** Au clavier seul : Tab jusqu'au contrôle (jamais de focus d'autorité), puis la touche. */
async function activer(page: Page, cible: Locator, touche: 'Enter' | 'Space' = 'Enter') {
  await tabUntilFocused(page, cible, 400);
  await page.keyboard.press(touche);
}
const focusDansLaFenetre = (page: Page) =>
  page.getByRole('dialog').last().evaluate((el) => (el as unknown as { contains(n: unknown): boolean }).contains((globalThis as unknown as { document: { activeElement: unknown } }).document.activeElement));

test('(vii) clavier seul : chaque sorte d’action de la vue simple, focus rendu', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await espace(s, 'Clavier');
  await publier(page, 'user.clavier', 'Méthode Clavier');
  await ouvrirMethodes(page);
  const dialog = page.getByRole('dialog');
  const band = page.locator('[data-gallery-paths]');

  // Les quatre chemins : la fenêtre s'ouvre, le focus y est, Échap la ferme et rend le focus au bouton.
  for (const [titre, fenetre, touche] of [
    ['Adapter une méthode existante (recommandé)', 'Adapter une méthode existante', 'Enter'],
    ['Créer avec un assistant', 'Créer ma méthode', 'Space'],
    ['Importer un fichier', 'Importer un pack de méthode', 'Enter'],
    ['Créer une méthode vide', 'Créer une méthode vide', 'Space'],
  ] as const) {
    await activer(page, bouton(band, titre), touche);
    await expect(page.getByRole('dialog', { name: fenetre })).toBeVisible();
    expect(await focusDansLaFenetre(page), `focus dans « ${fenetre} »`).toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(bouton(band, titre)).toBeFocused();
  }

  // « Utiliser » : la fenêtre de création s'ouvre, le focus y est.
  const utiliser = bouton(page, 'Utiliser la version 1.0.0 de « Méthode Clavier »');
  await activer(page, utiliser, 'Space');
  await expect(page.getByRole('dialog', { name: 'Nouveau projet — informations' })).toBeVisible();
  expect(await focusDansLaFenetre(page)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(utiliser).toBeFocused();

  // « Ouvrir », puis « Retour aux méthodes » : le focus revient à « Ouvrir ».
  const ouvrir = bouton(page, 'Ouvrir la version 1.0.0 de « Méthode Clavier »');
  await activer(page, ouvrir);
  await expect(page.getByRole('heading', { level: 1, name: /Méthode Clavier v1\.0\.0/ })).toBeVisible();
  await activer(page, page.getByRole('button', { name: 'Retour aux méthodes' }));
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
  await expect(ouvrir).toBeFocused();

  // « Copier ».
  const copier = bouton(page, 'Copier la version 1.0.0 de « Méthode Clavier »');
  await activer(page, copier);
  await expect(page.getByRole('dialog', { name: 'Adapter une méthode existante' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(copier).toBeFocused();

  // « Plus ▾ » : ouvert, le focus va à sa première entrée ; Échap le ferme et rend le focus à « Plus ▾ ».
  const plus = bouton(page, 'Plus d’actions pour « Méthode Clavier »');
  const nouvelle = bouton(page, 'Nouvelle version depuis la version 1.0.0 de « Méthode Clavier »');
  const exporter = bouton(page, 'Exporter la version 1.0.0 de « Méthode Clavier »');
  const archiver = bouton(page, 'Archiver la version 1.0.0 de « Méthode Clavier »');
  await activer(page, plus);
  await expect(plus).toHaveAttribute('aria-expanded', 'true');
  await expect(nouvelle).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(plus).toHaveAttribute('aria-expanded', 'false');
  await expect(plus).toBeFocused();
  await expect(nouvelle).toHaveCount(0);
  // Chacune de ses entrées est atteinte par Tab et activée.
  await page.keyboard.press('Enter');
  await expect(nouvelle).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Nouvelle version de « Méthode Clavier »' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(plus).toBeFocused();
  await page.keyboard.press('Space');
  await expect(nouvelle).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(exporter).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.getByRole('dialog', { name: 'Exporter « Méthode Clavier » v1.0.0' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(plus).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(archiver).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Archiver « Méthode Clavier » v1.0.0' })).toBeVisible();
  await tabUntilFocused(page, dialog.getByLabel('Motif de l’archivage'));
  await page.keyboard.type('Au clavier');
  await activer(page, dialog.getByRole('button', { name: 'Archiver la version', exact: true }));
  await expect(dialog).toBeHidden();

  // « Archivées » dépliée au clavier, puis « Restaurer ».
  const archivees = page.locator('[data-gallery-section="archived"] > summary');
  await expect(archivees).toHaveText('Archivées (1)');
  await activer(page, archivees);
  await expect(page.locator('[data-gallery-section="archived"]')).toHaveAttribute('open', '');
  await activer(page, bouton(page, 'Restaurer la version 1.0.0 de « Méthode Clavier »'), 'Space');
  await expect(archivees).toHaveText('Archivées (0)');
  await expect(carte(page, 'Méthode Clavier')).toContainText('Publiée · version 1.0.0');

  // « Ajouter … à l’espace ».
  await activer(page, bouton(page, 'Ajouter « Kanban : flux continu » à l’espace'));
  await expect(bouton(page, 'Utiliser la version 1.0.0 de « Kanban : flux continu »')).toBeVisible();

  // Liste « Versions » : « Restaurer », « Ouvrir la version », « Ouvrir le brouillon ».
  await publierVersion(page, 'user.clavier', '1.0.0', '1.1.0');
  await api(page, 'methods.deprecate', { key: 'user.clavier', version: '1.0.0', reason: 'Remplacée' });
  await api(page, 'methods.createDraft', { from: { key: 'user.clavier', version: '1.1.0' }, version: '1.2.0' });
  await expect(carte(page, 'Méthode Clavier')).toContainText('Publiée · version 1.1.0 · Brouillon 1.2.0 en cours');
  await activer(page, bouton(page, 'Ouvrir la version 1.1.0 de « Méthode Clavier »'));
  await expect(page.getByRole('heading', { level: 1, name: /Méthode Clavier v1\.1\.0/ })).toBeVisible();
  const versions = page.locator('[data-gallery-versions]');
  await activer(page, bouton(versions, 'Restaurer la version 1.0.0 de « Méthode Clavier »'));
  await expect(versions.getByRole('listitem').nth(2)).toContainText('1.0.0 · Publiée');
  await activer(page, bouton(versions, 'Ouvrir la version 1.0.0 de « Méthode Clavier »'), 'Space');
  await expect(page.getByRole('heading', { level: 1, name: /Méthode Clavier v1\.0\.0/ })).toBeVisible();
  await activer(page, bouton(versions, 'Ouvrir le brouillon 1.2.0 de « Méthode Clavier »'));
  await expect(page.getByRole('heading', { name: /Méthode Clavier v1\.2\.0/ })).toBeVisible();
  await activer(page, page.getByRole('button', { name: 'Retour aux méthodes' }).first());
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();

  // « Plus d’options » déplié au clavier : le tableau apparaît.
  const plusDOptions = page.locator('details.studio-more > summary', { hasText: /^Plus d’options$/ });
  await expect(page.locator('table.studio-catalog')).toBeHidden();
  await activer(page, plusDOptions, 'Space');
  await expect(page.locator('table.studio-catalog')).toBeVisible();
  await app.close();
});

test('(viii) 1024×640 et 1366×768 : aucune barre de défilement horizontale', async () => {
  const s = sandbox();
  const { app, page } = await espace(s, 'Fenêtres');
  for (let i = 0; i < 4; i++) await publier(page, `user.m${i}`, `Méthode au nom assez long pour remplir une carte, numéro ${i}`);
  for (const [largeur, hauteur] of [[1024, 640], [1366, 768]] as const) {
    await app.evaluate(({ BrowserWindow }, [l, h]) => {
      const w = BrowserWindow.getAllWindows()[0]!;
      if (w.isMaximized()) w.unmaximize();
      w.setContentSize(l!, h!);
    }, [largeur, hauteur] as const);
    await expect.poll(() => page.evaluate('window.innerWidth')).toBe(largeur);
    await ouvrirMethodes(page);
    const mesure = await page.evaluate<{ page: number; fenetre: number; zone: number; zoneVisible: number; hors: string[] }>(`(() => {
      const main = document.querySelector('main') || document.body;
      const hors = [];
      for (const el of Array.from(document.querySelectorAll('[data-gallery-root] button, [data-gallery-root] h2, [data-gallery-root] h3'))) {
        const r = el.getBoundingClientRect();
        if (r.width === 0) continue;
        if (r.right > window.innerWidth + 1 || r.left < -1) hors.push((el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40));
      }
      return { page: document.documentElement.scrollWidth, fenetre: window.innerWidth, zone: main.scrollWidth, zoneVisible: main.clientWidth, hors };
    })()`);
    expect(mesure.page, `${largeur}×${hauteur} : page`).toBeLessThanOrEqual(mesure.fenetre + 1);
    expect(mesure.zone, `${largeur}×${hauteur} : zone principale`).toBeLessThanOrEqual(mesure.zoneVisible + 1);
    expect(mesure.hors, `${largeur}×${hauteur} : contrôles hors de la fenêtre`).toEqual([]);
    await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  }
  await app.close();
});
