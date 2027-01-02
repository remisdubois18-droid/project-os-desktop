/**
 * FDP-04 (audit du 2026-12-21, D-465) sur l'application construite : l'espace se verrouille tout seul, sans perdre la saisie.
 * - session de l'ordinateur verrouillée pendant une saisie : espace fermé, mot de passe demandé, texte retrouvé à la réouverture,
 *   en clair nulle part sur le disque, application ouverte puis fermée ;
 * - inactivité réglée : même verrouillage, réglage gardé d'un lancement à l'autre ;
 * - espace dont le poste se souvient du mot de passe : aucun verrouillage, le réglage le dit ;
 * - saisie qu'on ne sait pas mettre à l'abri : l'espace reste ouvert et l'écran le dit ;
 * - espace ouvert ensuite par une autre personne sur son poste : elle sait qu'un texte attend, et confirme pour le lire ou l'effacer (V-08) ;
 * - saisie retrouvée : elle nomme sa fiche et « Ouvrir la page » y mène ; supprimée depuis, elle est dite supprimée (V-13) ;
 * - page retrouvée après le mot de passe, et bouton « Verrouiller » (D-888) ;
 * - cas trouvés à la relecture : question ouverte par-dessus l'écran, deux notes de la feuille de temps, listes d'une analyse.
 * Le verrouillage de l'ordinateur, la veille et l'inactivité sont simulés par `powerMonitor` : aucun poste réel n'est verrouillé.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, reglagesDuPoste, sandbox, shot, type Sandbox } from './app';
import { chercherEnClair } from './helpers/en-clair';
import { nouveauProjet, ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

const WS_PW = 'essai-chiffrement';
const TITRE = 'Titre jamais enregistré 7Q2X';
const DESCRIPTION = 'Première ligne écrite avant de partir 9K4Z';

async function createWorkspace(page: Page, s: Sandbox, name: string, remember = false): Promise<string> {
  const dir = join(s.workspaces, name);
  await page.getByLabel('Nom de l’Espace de travail').fill(name);
  await page.getByLabel('Dossier de l’Espace de travail').fill(dir);
  await page.locator('#ws-password').fill(WS_PW);
  await page.locator('#ws-password2').fill(WS_PW);
  if (remember) await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
  return dir;
}

async function createProject(page: Page, name: string): Promise<void> {
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('button', { name: '+ Action' })).toBeVisible();
}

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

const power = (app: ElectronApplication, event: 'lock-screen' | 'unlock-screen' | 'suspend' | 'resume') =>
  app.evaluate(({ powerMonitor }, name) => void (powerMonitor as unknown as { emit(n: string): boolean }).emit(name), event);

const waitingText = (page: Page) => page.locator('[data-unsaved-waiting="other"]');

async function reopen(page: Page, name: string): Promise<void> {
  await page.locator('[data-workspace-key-prompt] input[type="password"]').first().fill(WS_PW);
  await page.locator('[data-workspace-key-prompt]').getByRole('button', { name: /Ouvrir/ }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
}

test('ordinateur verrouillé pendant une saisie : espace fermé, texte retrouvé après le mot de passe, rien en clair sur le disque', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  try {
    const dir = await createWorkspace(page, s, 'Verrou');
    await createProject(page, 'Salle des fêtes');
    await page.getByRole('button', { name: '+ Action' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Titre').fill(TITRE);
    await dialog.getByRole('textbox', { name: 'Description' }).fill(DESCRIPTION);

    await power(app, 'lock-screen');
    await expect(page.locator('[data-workspace-locked]')).toContainText('en même temps que votre session de l’ordinateur');
    await expect(page.getByRole('heading', { name: '« Verrou » est verrouillé' })).toBeVisible();
    // Rien ne reste à l'écran, ni en clair sur le disque.
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await page.content()).not.toContain(TITRE);
    const pendant = chercherEnClair([reglagesDuPoste(s), dir], [TITRE, DESCRIPTION]);
    expect(pendant.trouves).toEqual([]);
    await shot(page, 'fdp04-01-espace-verrouille');

    // Sous Windows, Chromium tient des fichiers du profil : illisibles tant que l'application tourne. Elle est fermée, espace encore
    // verrouillé et saisie encore gardée, puis tout est relu : à ce moment, plus aucun fichier ne doit rester illisible.
    if (pendant.tenus.length > 0) console.log(`Fichiers relus après la fermeture : ${pendant.tenus.join(', ')}`);
    await app.close();
    expect(chercherEnClair([reglagesDuPoste(s), dir], [TITRE, DESCRIPTION])).toEqual({ trouves: [], tenus: [] });

    ({ app, page } = await launch(s));
    await reopen(page, 'Verrou');
    const copy = page.locator('[data-unsaved-copy]');
    await expect(copy).toHaveCount(1);
    await expect(copy).toContainText(TITRE);
    await expect(copy).toContainText(DESCRIPTION);
    await shot(page, 'fdp04-02-saisie-retrouvee');
    // Rien n'a été créé à la place de la personne ; la saisie part quand elle le demande.
    await ouvrirProjet(page, 'Salle des fêtes');
    await expect(page.getByRole('button', { name: TITRE })).toHaveCount(0);
    await copy.getByRole('button', { name: 'Supprimer cette saisie…' }).click();
    await page.getByRole('dialog', { name: 'Supprimer cette saisie ?' }).getByRole('button', { name: 'Supprimer' }).click();
    await expect(copy).toHaveCount(0);

    // Sans saisie en cours : la veille verrouille aussi, et rien n'est proposé au retour.
    await power(app, 'suspend');
    await expect(page.locator('[data-workspace-locked]')).toContainText('à la mise en veille');
    await reopen(page, 'Verrou');
    await expect(copy).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test('bouton « Verrouiller » : saisie gardée, page retrouvée après le mot de passe ; fermeture voulue, écran habituel (D-888)', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createWorkspace(page, s, 'Retour');
    await createProject(page, 'Salle des fêtes');
    await ongletProjet(page, 'RAID');
    const lock = page.getByRole('button', { name: /^Verrouiller/ });
    await shot(page, 'd888-01-verrouiller');
    await lock.click();
    await expect(page.locator('[data-workspace-locked]')).toContainText('à votre demande');
    await reopen(page, 'Retour');
    await expect(page.getByRole('heading', { level: 1, name: 'Salle des fêtes' })).toBeVisible();
    await expect(page.getByTestId('project-tab-title')).toHaveText('RAID');

    // Même retour après un verrouillage de l'ordinateur, sur une rubrique de l'application ; la saisie en cours est proposée.
    await rubrique(page, 'Réunions');
    await power(app, 'lock-screen');
    await expect(page.locator('[data-workspace-locked]')).toBeVisible();
    await reopen(page, 'Retour');
    await expect(page.getByRole('heading', { level: 1, name: 'Réunions' })).toBeVisible();

    // Travail en cours : l'espace reste ouvert, l'écran dit pourquoi, et rien ne se verrouille plus tard dans le dos de la personne.
    await app.evaluate(({ BrowserWindow }) => void BrowserWindow.getAllWindows()[0]!.webContents.send('pos:workspace-lock-refused', 'later'));
    await expect(page.locator('[data-lock-failed]')).toContainText('cliquez de nouveau sur le cadenas');
    await page.getByRole('button', { name: 'J’ai compris' }).click();

    // Espace quitté par la personne : l'ouverture suivante reprend l'écran habituel.
    await page.getByRole('button', { name: /^Changer d’Espace/ }).click();
    await page.getByRole('button', { name: /Retour/ }).first().click();
    await reopen(page, 'Retour');
    await expect(page.getByRole('heading', { level: 1, name: 'Mon travail' })).toBeVisible();
  } finally {
    await app.close();
  }
});

test('inactivité : réglage de la durée, verrouillage, réglage gardé au lancement suivant', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  try {
    await createWorkspace(page, s, 'Pause');
    await rubrique(page, 'Protection et mots de passe');
    const after = page.locator('#lock-after');
    await expect(after).toHaveValue('15');
    await after.selectOption('5');
    await expect(after).toHaveValue('5');
    await shot(page, 'fdp04-03-reglage');
    // Six minutes passent pour le poste et pour l'application.
    await app.evaluate(({ powerMonitor }) => {
      const real = Date.now;
      Date.now = () => real() + 6 * 60_000;
      (powerMonitor as unknown as { getSystemIdleTime: () => number }).getSystemIdleTime = () => 6 * 60;
    });
    await expect(page.locator('[data-workspace-locked]')).toContainText('après un moment sans activité', { timeout: 40_000 });
    await app.close();
    ({ app, page } = await launch(s));
    await reopen(page, 'Pause');
    await rubrique(page, 'Protection et mots de passe');
    await expect(page.locator('#lock-after')).toHaveValue('5');
  } finally {
    await app.close();
  }
});

test('mot de passe retenu sur ce poste : aucun verrouillage, le réglage l’explique', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createWorkspace(page, s, 'Retenu', true);
    await rubrique(page, 'Protection et mots de passe');
    await expect(page.locator('[data-lock-after]')).toContainText('Sans effet pour cet Espace de travail');
    await power(app, 'lock-screen');
    // Le travail continue sans rien redemander : un verrouillage lancé à tort couperait la création du projet.
    await rubrique(page, 'Projets');
    await createProject(page, 'Suite du travail');
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Retenu');
    await expect(page.locator('[data-workspace-locked]')).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test('saisie impossible à mettre à l’abri : l’espace reste ouvert, la saisie aussi, et l’écran le dit', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createWorkspace(page, s, 'Refus');
    await rubrique(page, 'Mes jours de travail');
    const off = page.getByTestId('workdays-off');
    await off.getByRole('button', { name: 'Ajouter une ligne' }).click();
    await off.getByLabel('Jours non travaillés : début 1').fill('2027-03-01');
    await power(app, 'lock-screen');
    await expect(page.locator('[data-lock-failed]')).toContainText('L’Espace de travail ne s’est pas verrouillé.');
    await expect(off.getByLabel('Jours non travaillés : début 1')).toHaveValue('2027-03-01');
    await shot(page, 'fdp04-04-reste-ouvert');
    // La personne revient, enregistre : le verrouillage suivant se fait.
    await power(app, 'unlock-screen');
    await page.locator('[data-lock-failed]').getByRole('button', { name: 'J’ai compris' }).click();
    await off.getByLabel('Jours non travaillés : fin 1').fill('2027-03-02');
    await page.getByRole('button', { name: 'Enregistrer les jours' }).click();
    await expect(page.getByTestId('workdays-saved')).toBeVisible();
    await power(app, 'lock-screen');
    await expect(page.locator('[data-workspace-locked]')).toBeVisible();
  } finally {
    await app.close();
  }
});

test('question ouverte par-dessus l’écran : elle part avec l’espace, le mot de passe se tape aussitôt', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createWorkspace(page, s, 'Question');
    await createProject(page, 'Salle des fêtes');
    await ongletProjet(page, 'Fiche projet', { exact: true });
    // Un nom vide arrête l'enregistrement (D-1513) : la description tapée reste à enregistrer, et la question se pose.
    await page.getByLabel('Nom du projet').fill('');
    await page.getByLabel('Description', { exact: true }).fill(TITRE);
    await page.getByRole('button', { name: 'Portefeuille', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' })).toBeVisible();
    await power(app, 'lock-screen');
    await expect(page.locator('[data-workspace-locked]')).toBeVisible();
    await expect(page.locator('[data-confirm-host]')).toHaveCount(0);
    await reopen(page, 'Question');
    await expect(page.locator('[data-unsaved-copy]')).toContainText(TITRE);
  } finally {
    await app.close();
  }
});

test('feuille de temps : les notes de deux cases sont gardées ; analyse réglée par des listes : elle se reprend (D-1401)', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createWorkspace(page, s, 'Cases');
    const definition = pilotageSimpleMethod();
    await api(page, 'methods.importDefinition', { definition: { ...definition, modules: { ...definition.modules, analyses: {} } } });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'exemple.simple_pilotage', fields: {} });
    await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Migration' });
    await api(page, 'people.add', { name: 'Claire' });
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Chantier');
    await ongletProjet(page, 'Temps', { exact: true });
    await page.getByLabel('Aller à la semaine du').fill('2026-11-18');
    await page.getByLabel('Personne', { exact: true }).selectOption({ label: 'Claire' });
    for (const [day, text] of [['lundi 16 novembre', 'Note de lundi'], ['mardi 17 novembre', 'Note de mardi']] as const) {
      await page.getByLabel(new RegExp(`Migration, ${day}, temps en`)).fill('1');
      await page.getByLabel(new RegExp(`^Note de la case .*${day}`)).fill(text);
    }
    await power(app, 'lock-screen');
    await expect(page.locator('[data-workspace-locked]')).toBeVisible();
    await reopen(page, 'Cases');
    const copy = page.locator('[data-unsaved-copy]');
    await expect(copy).toContainText('Note de lundi');
    await expect(copy).toContainText('Note de mardi');
    await power(app, 'unlock-screen');

    await ouvrirProjet(page, 'Chantier');
    await ongletProjet(page, 'Analyses', { exact: true });
    await page.getByLabel('Nouvelle analyse').selectOption('decision_matrix');
    await page.locator('[data-analyses="nouvelle"]').getByRole('button', { name: 'Créer' }).click();
    const matrix = page.locator('[data-analyses="editeur"]');
    await matrix.getByRole('button', { name: 'Ajouter un critère' }).click();
    await power(app, 'lock-screen');
    await expect(page.locator('[data-workspace-locked]')).toBeVisible();
    await reopen(page, 'Cases');
    await expect(copy).not.toContainText('critère');
    await page.locator('[data-interrupted-draft]').getByRole('button', { name: 'Ouvrir l’analyse' }).click();
    await matrix.getByRole('button', { name: 'Reprendre ce texte' }).click();
    await expect(matrix.getByLabel('Nom du critère 1')).toBeVisible();
  } finally {
    await app.close();
  }
});

test('V-08 : une autre personne ouvre l’espace sur son poste : elle ne lit ni n’efface le texte qui attend sans confirmer ; l’auteur le retrouve', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  // Second poste, avec ses propres réglages : il ouvre le dossier d'espace du premier.
  const other = sandbox();
  let { app, page } = await launch(s);
  try {
    // Tapé dans la fenêtre : changé derrière elle, le nom serait parfois remplacé par celui du compte Windows, déjà proposé.
    await page.getByLabel('Votre nom').fill('Alice Durand');
    const dir = await createWorkspace(page, s, 'Partagé');
    await createProject(page, 'Salle des fêtes');
    await page.getByRole('button', { name: '+ Action' }).click();
    await page.getByRole('dialog').getByLabel('Titre').fill(TITRE);
    await power(app, 'lock-screen');
    await expect(page.locator('[data-workspace-locked]')).toBeVisible();
    await app.close();

    ({ app, page } = await launch(other));
    await page.getByPlaceholder('Chemin d’un Espace de travail existant').fill(dir);
    await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
    await reopen(page, 'Partagé');
    const waiting = waitingText(page);
    await expect(waiting).toContainText('Un texte non enregistré de « Alice Durand » attend dans cet Espace de travail');
    await expect(page.locator('[data-unsaved-copy]')).toHaveCount(0);
    expect(await page.content()).not.toContain(TITRE);
    await shot(page, 'v08-01-texte-d-une-autre-personne');
    // Refus : rien n'est montré. Accord : le texte s'affiche ; il attend toujours son auteur, et l'effacer se confirme aussi.
    await waiting.getByRole('button', { name: 'Lire ce texte…' }).click();
    await page.getByRole('button', { name: 'Ne pas lire' }).click();
    expect(await page.content()).not.toContain(TITRE);
    await waiting.getByRole('button', { name: 'Lire ce texte…' }).click();
    await shot(page, 'v08-02-confirmer-la-lecture');
    await page.getByRole('button', { name: 'Lire', exact: true }).click();
    const read = page.locator('[data-unsaved-copy="other"]');
    await expect(read).toContainText(TITRE);
    await expect(waiting).toHaveCount(0);
    await shot(page, 'v08-03-texte-lu');
    await read.getByRole('button', { name: 'Supprimer ce texte…' }).click();
    await expect(page.getByText('cette personne ne le retrouvera pas')).toBeVisible();
    await page.getByRole('button', { name: 'Garder' }).click();
    await app.close();

    ({ app, page } = await launch(s));
    await reopen(page, 'Partagé');
    await expect(page.locator('[data-unsaved-copy="own"]')).toContainText(TITRE);
    await power(app, 'lock-screen');
    await expect(page.locator('[data-workspace-locked]')).toBeVisible();
    await app.close();

    // Effacement confirmé : l'auteur ne le retrouve plus, et le Journal dit pourquoi.
    ({ app, page } = await launch(other));
    await reopen(page, 'Partagé');
    await waitingText(page).getByRole('button', { name: 'Lire ce texte…' }).click();
    await page.getByRole('button', { name: 'Lire', exact: true }).click();
    await page.locator('[data-unsaved-copy="other"]').getByRole('button', { name: 'Supprimer ce texte…' }).click();
    await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
    await expect(page.locator('[data-unsaved-copy], [data-unsaved-waiting]')).toHaveCount(0);
    const journal = await api<{ action: string }[]>(page, 'history.list', { limit: 50 });
    expect(journal.map((x) => x.action)).toContain('ui.unsaved_discarded');
  } finally {
    await app.close();
  }
});

test('V-13 : la saisie retrouvée nomme l’élément ou la réunion, et « Ouvrir la page » mène à la fiche ; supprimé, il est dit supprimé', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createWorkspace(page, s, 'Fiches');
    await createProject(page, 'Salle des fêtes');
    const projectId = (await api<{ id: string }[]>(page, 'projects.list', {}))[0]!.id;
    const item = await api<{ id: string; ref: string; rev: number }>(page, 'items.create', { projectId, typeKey: 'action', title: 'Commander les chaises' });
    const { meeting } = await api<{ meeting: { id: string; ref: string } }>(page, 'meetings.schedule', { projectId, title: 'Comité de suivi', date: '2027-01-12' });
    await api(page, 'meetings.schedule', { projectId, title: 'Autre réunion', date: '2027-01-05' });

    // Commentaire commencé dans la fiche d'une action.
    await ongletProjet(page, 'Actions', { exact: true });
    await page.getByRole('button', { name: 'Commander les chaises' }).first().click();
    const comment = page.getByRole('dialog').locator('textarea[id^="comment-new-"]');
    await comment.fill('Vu avec le fournisseur 4T2B');
    await power(app, 'lock-screen');
    await expect(page.locator('[data-workspace-locked]')).toBeVisible();
    await reopen(page, 'Fiches');
    // Un commentaire se reprend dans sa fiche (D-1030) : une seule annonce, la sienne (D-1401).
    const copy = page.locator('[data-unsaved-copy]');
    const begun = page.locator('[data-interrupted-draft]');
    await expect(begun).toContainText(`Vous étiez en train d’écrire un commentaire sur « ${item.ref} Commander les chaises ».`);
    await expect(copy).toHaveCount(0);
    await shot(page, 'v13-01-saisie-nommee');
    await begun.getByRole('button', { name: 'Ouvrir la fiche' }).click();
    const fiche = page.getByRole('dialog');
    await expect(fiche.getByRole('textbox', { name: 'Titre' })).toHaveValue('Commander les chaises');
    await fiche.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
    await expect(fiche).toHaveCount(0);

    // Élément supprimé entre-temps : dit, et le texte reste à copier.
    await api(page, 'items.delete', { id: item.id, rev: (await api<{ rev: number }>(page, 'items.get', { id: item.id })).rev });
    await power(app, 'lock-screen');
    await reopen(page, 'Fiches');
    await expect(begun).toContainText('Cet élément a été supprimé depuis. Vous pouvez encore copier votre texte.');
    await expect(begun).toContainText('Vu avec le fournisseur 4T2B');
    await expect(begun.getByRole('button', { name: 'Copier : ', exact: false })).toBeVisible();
    await expect(begun.getByRole('button', { name: 'Ouvrir la fiche' })).toHaveCount(0);
    await shot(page, 'v13-02-element-supprime');
    await begun.getByRole('button', { name: 'Supprimer…' }).click();
    await page.getByRole('dialog', { name: 'Supprimer ce brouillon ?' }).getByRole('button', { name: 'Supprimer' }).click();
    await expect(begun).toHaveCount(0);

    // Point commencé dans une réunion : elle se rouvre, même si l'onglet en montre déjà une autre.
    await ouvrirProjet(page, 'Salle des fêtes');
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.locator('.meetings-list').getByRole('button', { name: /Comité de suivi/ }).click();
    await page.getByLabel('Nouveau point', { exact: true }).fill('Choix du traiteur');
    await power(app, 'lock-screen');
    await reopen(page, 'Fiches');
    await expect(copy).toContainText(`« ${meeting.ref} Comité de suivi »`);
    await ouvrirProjet(page, 'Salle des fêtes');
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.locator('.meetings-list').getByRole('button', { name: /Autre réunion/ }).click();
    await expect(page.locator('.meetings-meeting h2')).toContainText('Autre réunion');
    await copy.getByRole('button', { name: 'Ouvrir la page' }).click();
    await expect(page.locator('.meetings-meeting h2')).toContainText('Comité de suivi');
  } finally {
    await app.close();
  }
});

test('V-13 : une saisie retrouvée dans un document ou un brouillon de méthode y ramène', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createWorkspace(page, s, 'Pages');
    await createProject(page, 'Salle des fêtes');
    const projectId = (await api<{ id: string }[]>(page, 'projects.list', {}))[0]!.id;
    const doc = await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'document', title: 'Note de cadrage' });
    await api(page, 'projects.create', { name: 'Autre projet', methodKey: 'builtin.simple' });
    const draft = await api<{ key: string; version: string }>(page, 'methods.createDraft', { from: { key: 'builtin.blank', version: '1.1.0' }, key: 'maison.essai', version: '1.0.0', name: 'Méthode essai' });
    const keep = (kind: string, id: string) => api(page, 'ui.keepUnsaved', { place: 'Essai', route: { kind: 'projects' }, projectId: null, about: { kind, id }, fields: [{ label: 'Note', value: `Texte ${kind}` }] });
    await keep('document', doc.id);
    await keep('method', `${draft.key}@${draft.version}`);
    await power(app, 'lock-screen');
    await reopen(page, 'Pages');
    await page.locator('[data-unsaved-copy]', { hasText: 'Texte method' }).getByRole('button', { name: 'Ouvrir la page' }).click();
    await expect(page.locator('.studio-editor h1')).toContainText('Méthode essai');

    // « Continuer la saisie » sur un autre écran : le document demandé ne s'ouvre pas plus tard tout seul.
    await ouvrirProjet(page, 'Autre projet');
    await ongletProjet(page, 'Fiche projet');
    await page.getByLabel('Nom du projet').fill(''); // une saisie à corriger reste à enregistrer (D-1513)
    const openDocument = page.locator('[data-unsaved-copy]', { hasText: 'Texte document' }).getByRole('button', { name: 'Ouvrir la page' });
    const leaving = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
    await openDocument.click();
    await leaving.getByRole('button', { name: 'Continuer la saisie' }).click();
    await expect(leaving).toHaveCount(0);
    await expect(page.getByLabel('Nom du projet')).toHaveValue('');
    await page.getByLabel('Nom du projet').fill('Autre projet');
    await ouvrirProjet(page, 'Salle des fêtes');
    await ongletProjet(page, 'Documents', { exact: true });
    await expect(page.getByText('Note de cadrage').first()).toBeVisible();
    await expect(page.locator('.documents-document')).toHaveCount(0);
    await page.locator('[data-unsaved-copy]', { hasText: 'Texte document' }).getByRole('button', { name: 'Ouvrir la page' }).click();
    await expect(page.locator('.documents-document h2')).toContainText('Note de cadrage');
  } finally {
    await app.close();
  }
});
