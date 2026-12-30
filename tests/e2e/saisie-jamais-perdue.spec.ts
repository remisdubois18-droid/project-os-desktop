/**
 * Une saisie ne part jamais sans question (dans la vraie application) :
 * 1. fenêtre où l'on a tapé : Échap, clic à côté, croix, « Fermer » et fermeture de l'application posent la question, une seule fois ; rien
 *    ne change pour une fenêtre sans saisie, une recherche, ou le bouton « Annuler » ;
 * 2. fiche d'un élément : commentaire en cours, avancement réel, date d'une case ;
 * 3. raccourcis (Ctrl + 1 à 5, Ctrl + Maj + 1 à 8) et fermeture de l'application : le champ quitté s'enregistre, comme avec un clic ;
 * 4. « Mes temps de la semaine, tous projets » : la question avant de quitter la semaine ou l'écran ;
 * 5. réunions d'un projet : la question avant de passer à une autre réunion.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { IPC_INVOKE_CHANNEL } from '../../src/core/contracts/bridge';
import { launch, reglerRappels, sandbox, type Sandbox } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { vuePortefeuille } from './helpers/vues-portefeuille';

const question = (page: Page) => page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
const rester = async (page: Page): Promise<void> => {
  await question(page).getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(question(page)).toBeHidden();
};
const quitter = async (page: Page): Promise<void> => {
  await question(page).getByRole('button', { name: 'Quitter sans enregistrer' }).click();
  await expect(question(page)).toBeHidden();
};
const fermerApplication = (app: ElectronApplication) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());

async function preparer(s: Sandbox): Promise<{ app: ElectronApplication; page: Page }> {
  const { app, page } = await launch(s);
  page.setDefaultTimeout(10_000);
  await reglerRappels(page, { background: false });
  await page.getByLabel('Nom de l’Espace de travail').fill('Saisies');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Saisies'));
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Saisies');
  return { app, page };
}

test('fenêtre où l’on a tapé : la question, une seule fois, par tous les chemins', async () => {
  test.setTimeout(180_000);
  const { app, page } = await preparer(sandbox());
  await rubrique(page, 'Demandes');
  const demande = page.getByRole('dialog', { name: 'Nouvelle demande' });
  const besoin = demande.getByLabel('Intitulé');
  const ouvrir = async () => {
    await page.getByRole('button', { name: 'Nouvelle demande' }).first().click();
    await expect(demande).toBeVisible();
  };

  await test.step('rien de tapé : Échap ferme tout de suite', async () => {
    await ouvrir();
    await page.keyboard.press('Escape');
    await expect(demande).toBeHidden();
    await expect(question(page)).toBeHidden();
  });

  await test.step('Échap, clic à côté, croix : la question ; la saisie reste', async () => {
    await ouvrir();
    await besoin.fill('Remplacer les postes');
    await page.keyboard.press('Escape');
    await expect(question(page)).toBeVisible();
    // Échap refuse la question, et ne ferme qu'elle.
    await page.keyboard.press('Escape');
    await expect(question(page)).toBeHidden();
    await expect(besoin).toHaveValue('Remplacer les postes');
    await expect(besoin).toBeFocused();
    await page.mouse.click(5, 450);
    await expect(question(page)).toBeVisible();
    await rester(page);
    await demande.locator('.modal-close').click();
    await expect(question(page)).toBeVisible();
    await rester(page);
    await expect(besoin).toHaveValue('Remplacer les postes');
  });

  await test.step('fermeture de l’application : la question, la fenêtre reste', async () => {
    await fermerApplication(app);
    await expect(question(page)).toBeVisible();
    await expect(question(page).getByRole('button', { name: 'Enregistrer et fermer' })).toHaveCount(0);
    await rester(page);
    await expect(besoin).toHaveValue('Remplacer les postes');
  });

  await test.step('« Quitter sans enregistrer » ferme ; « Annuler » le demande aussi, une fois', async () => {
    await page.keyboard.press('Escape');
    await quitter(page);
    await expect(demande).toBeHidden();
    await ouvrir();
    await besoin.fill('Autre essai');
    await demande.getByRole('button', { name: 'Annuler' }).click();
    await quitter(page);
    await expect(demande).toBeHidden();
  });

  await test.step('texte effacé, ou remis comme au départ : rien à demander', async () => {
    await ouvrir();
    await besoin.fill('Un mot');
    await besoin.fill('');
    await page.keyboard.press('Escape');
    await expect(demande).toBeHidden();
  });

  await test.step('demande ouverte, justification tapée : Échap et « Fermer » posent la question', async () => {
    await appelPont(page, 'portfolio.createRequest', { title: 'Portail', need: 'Un point d’entrée' });
    const ligne = page.getByRole('button', { name: /Portail/ }).first();
    await ligne.click();
    const fiche = page.getByRole('dialog', { name: /^Demande .* — Portail$/ });
    await expect(fiche).toBeVisible();
    await fiche.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
    await expect(fiche).toBeHidden();
    await ligne.click();
    await fiche.locator('#dm-note').fill('Priorité de l’année');
    await page.keyboard.press('Escape');
    await expect(question(page)).toBeVisible();
    await rester(page);
    await fiche.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
    await expect(question(page)).toBeVisible();
    await quitter(page);
    await expect(fiche).toBeHidden();
    await expect(question(page)).toBeHidden();
  });

  await test.step('fenêtre qui pose déjà la question : une seule fois', async () => {
    await rubrique(page, 'Vue d’ensemble');
    await vuePortefeuille(page, 'Programmes et objectifs');
    await page.getByRole('button', { name: 'Nouveau programme' }).click();
    const programme = page.getByRole('dialog', { name: 'Nouveau programme' });
    await programme.getByLabel('Nom du programme').fill('Relation clients');
    await page.keyboard.press('Escape');
    await quitter(page);
    await expect(programme).toBeHidden();
    await expect(question(page)).toBeHidden();
  });

  await test.step('recherche : Échap ferme sans rien demander', async () => {
    await page.keyboard.press('Control+k');
    const recherche = page.getByRole('dialog').filter({ has: page.getByRole('searchbox').or(page.getByRole('combobox')) });
    await expect(recherche).toBeVisible();
    await page.keyboard.type('portail');
    await page.keyboard.press('Escape');
    await expect(recherche).toBeHidden();
    await expect(question(page)).toBeHidden();
  });
  await app.close();
});

/** Un projet, une action avec une case, et la liste des actions à l'écran. */
async function avecFiche(s: Sandbox) {
  const { app, page } = await preparer(s);
  const projectId = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', fields: {} })).id;
  const item = await appelPont<{ id: string; ref: string }>(page, 'items.create', { projectId, typeKey: 'action', title: 'Commander le matériel', fields: { debut: '2027-01-04', echeance: '2027-01-15' } });
  await appelPont(page, 'checklist.add', { itemId: item.id, text: 'Comparer les devis' });
  await ouvrirProjet(page, 'Alpha');
  await ongletProjet(page, 'Actions');
  const fiche = page.getByRole('dialog', { name: /Commander le matériel/ });
  const ouvrir = async () => {
    await page.locator('.view-list').getByRole('button', { name: 'Commander le matériel' }).first().click();
    await expect(fiche.getByTestId('comments-block')).toBeVisible();
  };
  const fermer = fiche.locator('.modal-footer').getByRole('button', { name: 'Fermer', exact: true });
  return { app, page, item, fiche, ouvrir, fermer };
}

test('fiche d’un élément : un commentaire en cours d’écriture n’est jamais jeté', async () => {
  test.setTimeout(180_000);
  const { app, page, item, fiche, ouvrir, fermer } = await avecFiche(sandbox());
  const commentaire = fiche.getByLabel('Votre commentaire');

  await test.step('commentaire en cours : Échap, « Fermer » et un autre élément posent la question', async () => {
    await ouvrir();
    await commentaire.fill('Le fournisseur rappelle lundi');
    await page.keyboard.press('Escape');
    await expect(question(page)).toBeVisible();
    await rester(page);
    await expect(commentaire).toHaveValue('Le fournisseur rappelle lundi');
    await fermer.click();
    await expect(question(page)).toBeVisible();
    await rester(page);
    await fermerApplication(app);
    await expect(question(page)).toBeVisible();
    await rester(page);
    await fiche.getByRole('button', { name: 'Publier' }).click();
    await expect(fiche.getByTestId('comments-counter')).toContainText('1');
    // Publié : plus rien à demander.
    await page.keyboard.press('Escape');
    await expect(fiche).toBeHidden();
    await expect(question(page)).toBeHidden();
  });

  await test.step('commentaire repris : la question aussi ; quitter ne le change pas', async () => {
    await ouvrir();
    await fiche.locator('[data-comment-id] [data-action="edit"]').click();
    await fiche.locator('.card-comment-edit textarea').fill('Le fournisseur rappelle mardi');
    await page.keyboard.press('Escape');
    await quitter(page);
    await expect(fiche).toBeHidden();
    const fil = await appelPont<{ comments: { text: string }[] }>(page, 'comment.list', { itemId: item.id });
    expect(fil.comments.map((c) => c.text)).toEqual(['Le fournisseur rappelle lundi']);
  });
  await app.close();
});

test('fiche d’un élément : avancement réel, date d’une case et titre', async () => {
  test.setTimeout(180_000);
  const { app, page, item, fiche, ouvrir, fermer } = await avecFiche(sandbox());

  await test.step('date d’une case, puis Échap : enregistrée, comme le titre', async () => {
    await ouvrir();
    await fiche.getByLabel('Échéance de la case « Comparer les devis »').fill('2027-01-08');
    await page.keyboard.press('Escape');
    await expect(fiche).toBeHidden();
    await expect(question(page)).toBeHidden();
    await expect.poll(async () => JSON.stringify(await appelPont(page, 'checklist.list', { itemId: item.id }))).toContain('"dueOn":"2027-01-08"');
  });

  await test.step('avancement réel tapé, puis « Fermer » : la question', async () => {
    await ouvrir();
    await fiche.getByTestId('item-progress-open').click();
    await fiche.getByTestId('item-progress-percent').fill('50');
    await fiche.locator('#item-title').click();
    await fermer.click();
    await expect(question(page)).toBeVisible();
    await rester(page);
    await fiche.getByTestId('item-progress-submit').click();
    await expect(fiche.getByTestId('item-progress-value')).toContainText('50 %');
    await fermer.click();
    await expect(fiche).toBeHidden();
  });

  await test.step('titre modifié, puis Échap : enregistré sans question, comme avant', async () => {
    await ouvrir();
    await fiche.locator('#item-title').fill('Commander les postes');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect.poll(async () => (await appelPont<{ title: string }>(page, 'items.get', { id: item.id })).title).toBe('Commander les postes');
  });
  await app.close();
});

/** Tant que la liste n'est pas vidée, les appels de ces méthodes échouent dans le processus principal (panne simulée, essai seulement). */
async function pannes(app: ElectronApplication, methodes: string[]): Promise<void> {
  await app.evaluate(
    ({ ipcMain }, { channel, methodes }) => {
      const g = globalThis as unknown as { __pannes?: string[] };
      if (!g.__pannes) {
        const original = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers.get(channel)!;
        ipcMain.removeHandler(channel);
        ipcMain.handle(channel, (event, payload: { method?: string }) =>
          g.__pannes!.includes(String(payload?.method)) ? { ok: false, error: { code: 'INTERNAL', message: 'disque occupé' } } : original(event, payload),
        );
      }
      g.__pannes = methodes;
    },
    { channel: IPC_INVOKE_CHANNEL, methodes },
  );
}
const commentaires = async (page: Page, itemId: string) => (await appelPont<{ comments: { text: string }[] }>(page, 'comment.list', { itemId })).comments.map((c) => c.text);

test('fiche d’un élément : archiver ou supprimer ne jette pas un commentaire commencé sans le dire', async () => {
  test.setTimeout(180_000);
  const { app, page, item, fiche, ouvrir } = await avecFiche(sandbox());
  const commentaire = fiche.getByLabel('Votre commentaire');
  const supprimer = page.getByRole('dialog', { name: 'Supprimer cet élément ?' });
  const perte = 'Un texte commencé dans cette fiche n’est pas enregistré : il sera perdu.';

  await test.step('supprimer : la confirmation dit ce qui sera perdu, et seulement s’il y a quelque chose', async () => {
    await ouvrir();
    await fiche.getByRole('button', { name: 'Supprimer', exact: true }).click();
    await expect(supprimer).toBeVisible();
    await expect(supprimer).not.toContainText(perte);
    await supprimer.getByRole('button', { name: 'Garder l’élément' }).click();
    await commentaire.fill('Le fournisseur rappelle lundi');
    await fiche.getByRole('button', { name: 'Supprimer', exact: true }).click();
    await expect(supprimer).toContainText(perte);
    await supprimer.getByRole('button', { name: 'Garder l’élément' }).click();
    await expect(commentaire).toHaveValue('Le fournisseur rappelle lundi');
  });

  await test.step('archiver : la question d’abord ; rien n’est archivé si la personne reste', async () => {
    await fiche.getByTestId('item-archive-button').click();
    await expect(question(page)).toBeVisible();
    await rester(page);
    await expect(commentaire).toHaveValue('Le fournisseur rappelle lundi');
    await expect(fiche.getByTestId('item-archive-button')).toBeVisible();
    await fiche.getByTestId('item-archive-button').click();
    await quitter(page);
    await expect(fiche).toBeHidden();
    await expect(question(page)).toBeHidden();
    expect(await commentaires(page, item.id)).toEqual([]);
  });
  await app.close();
});

test('fiche d’un élément : la même valeur enregistrée ailleurs ne fait pas passer une saisie pour enregistrée', async () => {
  test.setTimeout(180_000);
  const { app, page, item, fiche, ouvrir } = await avecFiche(sandbox());
  const lu = () => appelPont<{ projectId: string; rev: number; title: string; fields: Record<string, unknown> }>(page, 'items.get', { id: item.id });
  const { projectId } = await lu();
  const suite = await appelPont<{ id: string }>(page, 'items.create', { projectId, typeKey: 'action', title: 'Recevoir le matériel', fields: {} });
  await appelPont(page, 'links.create', { projectId, fromId: suite.id, toId: item.id, kind: 'depends_on' });

  await test.step('date limite tapée, puis la même date en échéance', async () => {
    await ouvrir();
    await fiche.getByTestId('item-scheduling-open').click();
    await fiche.getByLabel('Date limite').fill('2027-01-20');
    await fiche.locator('#item-f-echeance').fill('2027-01-20');
    // Tout de suite, l'échéance encore en route ; puis une fois enregistrée.
    await page.keyboard.press('Escape');
    await expect(question(page)).toBeVisible();
    await rester(page);
    await expect.poll(async () => (await lu()).fields.echeance).toBe('2027-01-20');
    await page.keyboard.press('Escape');
    await expect(question(page)).toBeVisible();
    await rester(page);
    // Un autre élément remplacerait la fiche : la question aussi.
    await fiche.getByRole('button', { name: /Recevoir le matériel/ }).first().click();
    await expect(question(page)).toBeVisible();
    await rester(page);
    await expect(fiche.getByLabel('Date limite')).toHaveValue('2027-01-20');
    // Application qui se ferme : la question, sans « Enregistrer et fermer ».
    await fermerApplication(app);
    await expect(question(page)).toBeVisible();
    await expect(question(page).getByRole('button', { name: 'Enregistrer et fermer' })).toHaveCount(0);
    await rester(page);
    // Enregistrée par son propre bouton : plus rien à demander.
    await fiche.getByTestId('item-scheduling-save').click();
    await expect(fiche.getByTestId('item-scheduling-save')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(fiche).toBeHidden();
    await expect(question(page)).toBeHidden();
  });

  await test.step('nombre de la répétition égal au numéro de révision envoyé avec le titre', async () => {
    const { rev } = await lu();
    expect(rev).toBeGreaterThan(1);
    await ouvrir();
    await fiche.getByTestId('status-repeat-every').fill(String(rev));
    await fiche.locator('#item-title').fill('Commander les postes');
    await fiche.getByLabel('Votre commentaire').click();
    await expect.poll(async () => (await lu()).title).toBe('Commander les postes');
    await page.keyboard.press('Escape');
    await expect(question(page)).toBeVisible();
    await quitter(page);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
  await app.close();
});

test('étiquette refusée au milieu d’un geste en plusieurs appels : son nom n’est pas tenu pour enregistré', async () => {
  test.setTimeout(180_000);
  const { app, page, fiche, ouvrir } = await avecFiche(sandbox());
  await ouvrir();
  await fiche.getByRole('button', { name: /^Ajouter les étiquettes/ }).click();
  const etiquettes = page.getByRole('dialog', { name: /Étiquettes/ }).last();
  const nom = etiquettes.locator('#kanban-label-new-name');
  await nom.fill('Fournisseur urgent');
  await pannes(app, ['label.attach']);
  await page.keyboard.press('Enter');
  await expect(etiquettes.getByTestId('labels-error')).toContainText('L’étiquette n’a pas été créée.');
  await page.keyboard.press('Escape');
  await expect(question(page)).toBeVisible();
  await rester(page);
  await expect(nom).toHaveValue('Fournisseur urgent');
  // Réussie : la fenêtre se ferme sans question, même si le nom est resté.
  await pannes(app, []);
  await etiquettes.getByTestId('label-create').click();
  await expect(etiquettes.locator('[data-label-row="Fournisseur urgent"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(etiquettes.locator('#kanban-label-new-name')).toBeHidden();
  await expect(question(page)).toBeHidden();
  await app.close();
});

test('titre qui ne s’enregistre pas et commentaire commencé : l’un n’efface pas l’autre', async () => {
  test.setTimeout(180_000);
  const { app, page, item, ouvrir } = await avecFiche(sandbox());
  // Le titre change en route : la fiche est reconnue à sa référence.
  const fiche = page.getByRole('dialog', { name: new RegExp(`^${item.ref} — `) });
  const commentaire = fiche.getByLabel('Votre commentaire');
  const sortie = question(page);
  const titre = async () => (await appelPont<{ title: string }>(page, 'items.get', { id: item.id })).title;
  const enPanne = async (texte: string) => {
    await pannes(app, ['items.update']);
    await fiche.locator('#item-title').fill(texte);
    await commentaire.click();
    await expect(fiche.getByRole('button', { name: 'Réessayer' })).toBeVisible();
  };
  await ouvrir();
  await commentaire.fill('Le fournisseur rappelle lundi');

  await test.step('« Enregistrer et fermer » : le titre part, le commentaire est demandé', async () => {
    await enPanne('Commander les postes');
    await page.keyboard.press('Escape');
    await expect(sortie).toContainText('disque occupé');
    await expect(sortie).toContainText('Un autre texte commencé dans cette fiche');
    await pannes(app, []);
    await sortie.getByRole('button', { name: 'Enregistrer et fermer' }).click();
    await expect(sortie.getByRole('button', { name: 'Quitter sans enregistrer' })).toBeVisible();
    await rester(page);
    await expect(commentaire).toHaveValue('Le fournisseur rappelle lundi');
    expect(await titre()).toBe('Commander les postes');
  });

  await test.step('panne finie avant Échap : le titre part, le commentaire est demandé', async () => {
    await enPanne('Commander les écrans');
    await pannes(app, []);
    await page.keyboard.press('Escape');
    await expect(sortie.getByRole('button', { name: 'Quitter sans enregistrer' })).toBeVisible();
    await quitter(page);
    await expect(fiche).toBeHidden();
    await expect(sortie).toBeHidden();
    expect(await titre()).toBe('Commander les écrans');
    expect(await commentaires(page, item.id)).toEqual([]);
  });
  await app.close();
});

/** Un projet daté, un programme ; de quoi relire ce qui est enregistré. */
async function avecPortefeuille(s: Sandbox) {
  const { app, page } = await preparer(s);
  const projectId = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple', fields: {} })).id;
  await appelPont(page, 'portfolio.saveProgram', { name: 'Relation clients' });
  const tache = await appelPont<{ id: string; ref: string }>(page, 'items.create', { projectId, typeKey: 'action', title: 'Dessiner', fields: { debut: '2029-03-05', echeance: '2029-03-09' } });
  return { app, page, projectId, tache };
}
interface LignePortefeuille { projectId: string; direction: string | null; program: { name: string } | null }
const ligneDuPortefeuille = async (page: Page, projectId: string) =>
  (await appelPont<{ rows: LignePortefeuille[] }>(page, 'portfolio.overview', { today: '2029-03-01', includeClosed: true })).rows.find((r) => r.projectId === projectId)!;
const echeance = async (page: Page, id: string) => (await appelPont<{ fields: Record<string, unknown> }>(page, 'items.get', { id })).fields.echeance;
const ouvrirClassement = async (page: Page): Promise<void> => {
  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Programmes et objectifs');
  await page.getByTestId('programmes-classement').getByRole('button', { name: 'Classer les projets' }).click();
  await expect(page.getByLabel('Direction de Alpha')).toBeVisible();
};
const taperLaFin = async (page: Page, ref: string, jour: string): Promise<void> => {
  await ouvrirProjet(page, 'Alpha');
  await ongletProjet(page, 'Planning', { exact: true });
  await page.getByTestId('planning-switch').getByText('Gantt', { exact: true }).click();
  const tableau = page.getByTestId('plan-table');
  await tableau.getByRole('button', { name: new RegExp(`^Fin de ${ref}\\s:`) }).click();
  await tableau.getByLabel(`Fin de ${ref}`, { exact: true }).fill(jour);
};

test('raccourcis de navigation : le champ quitté s’enregistre, comme avec un clic', async () => {
  test.setTimeout(180_000);
  const { app, page, projectId, tache } = await avecPortefeuille(sandbox());

  await test.step('direction tapée, puis Ctrl + 1', async () => {
    await ouvrirClassement(page);
    await page.getByLabel('Direction de Alpha').fill('Technique');
    await page.keyboard.press('Control+1');
    await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
    await expect.poll(async () => (await ligneDuPortefeuille(page, projectId)).direction).toBe('Technique');
  });

  await test.step('nom d’un rapport tapé, puis Ctrl + 1', async () => {
    await rubrique(page, 'Rapports');
    await page.getByRole('button', { name: /^Santé des projets/ }).click();
    await page.getByRole('button', { name: 'Modifier', exact: true }).click();
    await page.getByLabel('Nom du rapport').fill('Santé du trimestre');
    await page.keyboard.press('Control+1');
    await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
    await expect.poll(async () => JSON.stringify(await appelPont(page, 'portfolio.reports'))).toContain('Santé du trimestre');
  });

  await test.step('fin tapée dans le tableau du planning, puis Ctrl + Maj + 1', async () => {
    await taperLaFin(page, tache.ref, '2029-03-13');
    await page.keyboard.press('Control+Shift+Digit1');
    await expect(page.getByTestId('plan-table')).toBeHidden();
    await expect.poll(() => echeance(page, tache.id)).toBe('2029-03-13');
  });
  await app.close();
});

test('fermeture de l’application, curseur dans un champ : la valeur est enregistrée', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const premiere = await avecPortefeuille(s);
  await taperLaFin(premiere.page, premiere.tache.ref, '2029-03-14');
  const fermee = premiere.page.waitForEvent('close', { timeout: 15_000 });
  await fermerApplication(premiere.app).catch(() => undefined);
  await fermee;
  await premiere.app.close().catch(() => undefined);
  const { app, page } = await launch(s);
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Saisies');
  await expect.poll(() => echeance(page, premiere.tache.id)).toBe('2029-03-14');
  await app.close();
});

test('« Classer les projets » : le curseur suit après une direction tapée, et rien ne se perd', async () => {
  test.setTimeout(180_000);
  const { app, page, projectId } = await avecPortefeuille(sandbox());
  const lu = async () => {
    const l = await ligneDuPortefeuille(page, projectId);
    return [l.direction, l.program?.name ?? null];
  };
  await ouvrirClassement(page);
  const direction = page.getByLabel('Direction de Alpha');
  const programme = page.getByLabel('Programme de Alpha');
  await direction.fill('Informatique');
  await page.keyboard.press('Shift+Tab');
  await expect.poll(lu).toEqual(['Informatique', null]);
  await expect(programme).toBeFocused();
  // Choix fait aussitôt après la frappe : les deux sont gardés.
  await direction.fill('Système');
  await programme.focus();
  await programme.selectOption({ label: 'Relation clients' });
  await expect.poll(lu).toEqual(['Système', 'Relation clients']);
  // Lu une seule fois, sans attendre : l'écran ne remontre jamais l'ancien classement.
  expect([await direction.inputValue(), await programme.locator('option:checked').innerText()]).toEqual(['Système', 'Relation clients']);
  await direction.fill('');
  await programme.focus();
  await programme.selectOption({ label: 'Aucun' });
  await expect.poll(lu).toEqual([null, null]);
  await app.close();
});

test('« Mes temps de la semaine, tous projets » : la question avant de perdre les cases tapées', async () => {
  test.setTimeout(180_000);
  const { app, page } = await preparer(sandbox());
  await appelPont(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Beta', methodKey: 'exemple.simple_pilotage', fields: {} });
  await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Cadrage', fields: { responsable: 'Camille Martin', charge: 5 } });
  await appelPont(page, 'people.add', { name: 'Camille Martin' });
  await rubrique(page, 'Projets');
  await rubrique(page, 'Mon travail');
  const cadre = page.locator('[data-timesheets="semaine-tous-projets"]');
  await cadre.getByRole('button', { name: 'Saisir mes temps de la semaine' }).click();
  const semaine = cadre.locator('[data-timesheets="tous-semaine"]');
  const avant = await semaine.textContent();
  const case1 = cadre.locator('input[data-row="0"][data-day="0"]');

  await case1.fill('0,5');
  await cadre.getByRole('button', { name: 'Semaine précédente, tous projets' }).click();
  await expect(question(page)).toBeVisible();
  await rester(page);
  await expect(semaine).toHaveText(avant!);
  await expect(case1).toHaveValue('0,5');
  await page.keyboard.press('Control+2');
  await expect(question(page)).toBeVisible();
  await rester(page);
  await expect(case1).toHaveValue('0,5');

  // Remise comme au départ : plus rien à perdre.
  await case1.fill('');
  await cadre.getByRole('button', { name: 'Semaine précédente, tous projets' }).click();
  await expect(semaine).not.toHaveText(avant!);
  await expect(question(page)).toBeHidden();
  await case1.fill('1');
  await cadre.getByRole('button', { name: 'Semaine suivante, tous projets' }).click();
  await quitter(page);
  await expect(semaine).toHaveText(avant!);
  await app.close();
});

test('réunions d’un projet : choisir une autre réunion ne jette pas un point commencé', async () => {
  test.setTimeout(180_000);
  const { app, page } = await preparer(sandbox());
  const projectId = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Gamma', methodKey: 'builtin.simple', fields: {} })).id;
  for (const [title, date] of [['Point du lundi', '2027-02-01'], ['Point du mardi', '2027-02-02']]) await appelPont(page, 'meetings.schedule', { projectId, title, date });
  await ouvrirProjet(page, 'Gamma');
  await ongletProjet(page, 'Réunions');
  const ligne = (nom: string) => page.locator('.meetings-row', { hasText: nom });
  const point = page.getByLabel('Nouveau point');
  await ligne('Point du lundi').click();
  await point.fill('Budget de l’année');
  await ligne('Point du mardi').click();
  await expect(question(page)).toBeVisible();
  await rester(page);
  await expect(point).toHaveValue('Budget de l’année');
  await page.getByRole('button', { name: 'Suites des réunions' }).click();
  await expect(question(page)).toBeVisible();
  await rester(page);
  // La réunion déjà ouverte : rien ne change, rien n'est demandé.
  await ligne('Point du lundi').click();
  await expect(question(page)).toBeHidden();
  await ligne('Point du mardi').click();
  await quitter(page);
  await expect(ligne('Point du mardi')).toHaveAttribute('aria-current', 'true');
  await expect(point).toHaveValue('');
  await app.close();
});
