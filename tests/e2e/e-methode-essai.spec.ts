/**
 * E1-METHODE-GUIDEE, étape 3b — « Essayer ma méthode » (essai à l'écran d'UC-12), texte de publication et abandon d'un brouillon
 * (UC-13), dans l'application assemblée. Preuve **e2e** (Electron réel, Linux, personne devant l'écran) : aucun appel d'API pendant
 * l'essai (espion sur le canal du pont, côté processus principal : le pont du moteur de rendu est figé), aucun projet créé, aucun
 * événement au Journal, brouillon intact ; rappel d'essai rattaché à la définition essayée ; abandon seulement après la confirmation ;
 * tableau libre ; droits lus sans trace.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { IPC_INVOKE_CHANNEL } from '../../src/core/contracts/bridge';
import { buildGuidedDraft, emptyAnswers, type GuidedAnswers } from '../../src/core/studio/guided';
import { launch, sandbox, shot } from './app';
import { archiverBrouillon, ouvrirReglagesDetailles } from './helpers/studio-reglages';
import { rubrique, nouveauProjet } from './helpers/espaces';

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

async function createWorkspace(page: Page, dir: string, name: string) {
  await page.getByLabel('Nom de l’Espace de travail').fill(name);
  await page.getByLabel('Dossier de l’Espace de travail').fill(dir);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
}

async function openMethods(page: Page) {
  await rubrique(page, 'Méthodes');
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
}

/** Brouillon construit par l'assistant (les mêmes réponses, les mêmes fonctions que l'écran), écrit par l'API comme `createGuidedMethod`. */
async function draftFromAnswers(page: Page, a: GuidedAnswers, key: string): Promise<void> {
  const def = buildGuidedDraft(a);
  await api(page, 'methods.createDraft', { key, version: '1.0.0', name: a.name });
  await api(page, 'methods.updateDraft', { key, version: '1.0.0', definition: { ...def, key, version: '1.0.0' } });
}

const WORK: GuidedAnswers = { ...emptyAnswers(), name: 'Essai travaux', genres: ['action', 'decision'], views: ['list', 'kanban'] };

/** Espion sur le canal du pont, côté processus principal : chaque appel du moteur de rendu y passe. */
async function installSpy(app: ElectronApplication): Promise<void> {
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
const calls = (app: ElectronApplication): Promise<string[]> => app.evaluate(() => (globalThis as unknown as { __appels: string[] }).__appels.slice());
const resetCalls = (app: ElectronApplication): Promise<void> => app.evaluate(() => void ((globalThis as unknown as { __appels: string[] }).__appels.length = 0));

test('essai : deux cartes, un passage, un refus expliqué, les compteurs ; aucun appel, aucun projet, brouillon intact ; rappel ; publication', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await createWorkspace(page, join(s.workspaces, 'Essai'), 'Essai');
  await openMethods(page);
  await draftFromAnswers(page, WORK, 'user.essai_travaux');
  await page.reload();
  await openMethods(page);
  await page.getByRole('button', { name: 'Modifier « Essai travaux » v1.0.0' }).click();
  await expect(page.getByRole('heading', { name: /Essai travaux v1\.0\.0/ })).toBeVisible();
  await expect(page.getByText('Validation : aucune erreur bloquante. Simulation : aucune alerte')).toBeVisible();
  const before = await api<{ checksum: string }>(page, 'methods.get', { key: 'user.essai_travaux', version: '1.0.0' });
  const projectsBefore = await api<unknown[]>(page, 'projects.list', {});
  const eventsBefore = (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;
  await installSpy(app);
  await resetCalls(app);

  await page.getByRole('button', { name: 'Essayer ma méthode' }).click();
  const dialog = page.getByRole('dialog', { name: 'Essayer ma méthode' });
  await expect(dialog).toContainText('Ceci est un projet d’essai : il n’existe qu’à l’écran. Rien n’est enregistré et aucun projet n’est créé.');
  await expect(dialog).toContainText('Le tableau de l’essai n’est pas le vrai tableau : pas de glisser, pas d’ordre manuel.');
  await expect(dialog).toContainText('Pour les alertes de la méthode, voyez « Simulation », dans les réglages avancés.');
  await expect(dialog).toContainText('Ce que cet essai ne montre pas');
  await shot(page, 'e-methode-13-essai-vide');

  // Deux cartes d'action.
  await dialog.getByLabel('Titre', { exact: true }).fill('Poser les panneaux');
  await dialog.getByRole('button', { name: 'Ajouter la carte' }).click();
  await dialog.getByLabel('Titre', { exact: true }).fill('Faire valider le plan');
  await dialog.getByRole('button', { name: 'Ajouter la carte' }).click();
  await expect(dialog.locator('[data-column="a_faire"] [data-card="A-1"]')).toContainText('Poser les panneaux');
  await expect(dialog.locator('[data-column="a_faire"] [data-card="A-2"]')).toContainText('Faire valider le plan');
  // Un passage permis : la carte change de colonne.
  await dialog.getByRole('button', { name: 'A-1 : En cours' }).click();
  await expect(dialog.locator('[data-column="en_cours"] [data-card="A-1"]')).toBeVisible();
  // Une décision : passage refusé, la raison est celle du moteur (l'essai ne fige aucun de ses mots).
  await dialog.getByLabel('Type d’élément').selectOption({ label: 'Décision' });
  await dialog.getByLabel('Titre', { exact: true }).fill('Choisir l’entreprise');
  await dialog.getByRole('button', { name: 'Ajouter la carte' }).click();
  await expect(dialog.locator('[data-card="D-1"]')).toContainText('À instruire');
  await dialog.getByRole('button', { name: 'D-1 : Enregistrer la décision' }).click();
  const refusal = dialog.locator('[data-refusal="D-1"]');
  const reasons = await refusal.locator('[data-reason="true"]').allTextContents();
  expect(reasons.length).toBeGreaterThan(0);
  expect(reasons[0]).toContain('doit être renseigné');
  // Commentaire obligatoire : refusé sans commentaire, permis avec.
  await dialog.getByRole('button', { name: 'D-1 : Abandonner' }).click();
  await expect(refusal.locator('[data-reason="true"]')).toHaveText(['Un commentaire justifiant ce changement de statut est obligatoire.']);
  await dialog.locator('[data-card="D-1"]').getByLabel('Commentaire (pour les passages qui en demandent un)').fill('Plus nécessaire');
  await dialog.getByRole('button', { name: 'D-1 : Abandonner' }).click();
  await expect(dialog.locator('[data-card="D-1"]')).toContainText('Abandonnée');
  await expect(dialog.locator('[data-refusal="D-1"]')).toHaveCount(0);
  // Les compteurs.
  const counters = dialog.getByRole('region', { name: 'Compteurs' });
  await expect(counters).toContainText('Actions : 0 carte terminée, 0 carte abandonnée, 2 cartes ouvertes');
  await expect(counters).toContainText('Kanban — À faire : 1 carte');
  await expect(counters).toContainText('Kanban — En cours : 1 carte');
  await shot(page, 'e-methode-14-essai-cartes');
  await dialog.getByRole('button', { name: 'Continuer à modifier' }).click();
  await expect(dialog).toBeHidden();

  // Rien n'est sorti de la fenêtre : aucun appel hors lectures de l'éditeur, aucun projet, aucun événement, brouillon intact.
  const made = await calls(app);
  // Le raccourci d'ajout, l'état de la sauvegarde et l'équipe se lisent au démarrage, parfois un peu tard.
  const reads = new Set(['methods.validate', 'followups.projects', 'shell.getQuickAddShortcut', 'backup.progress', 'team.overview', 'team.review', 'team.notices']);
  expect(made.filter((m) => !reads.has(m)), `appels pendant l’essai : ${made.join(', ')}`).toEqual([]);
  expect(await api(page, 'projects.list', {})).toEqual(projectsBefore);
  expect(((await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0)).toBe(eventsBefore);
  // L'espion voit bien les appels : ceux que le test fait lui-même par le pont apparaissent.
  expect(await calls(app)).toEqual(expect.arrayContaining(['projects.list', 'history.list']));
  expect((await api<{ checksum: string }>(page, 'methods.get', { key: 'user.essai_travaux', version: '1.0.0' })).checksum).toBe(before.checksum);

  // Publication : texte en clair ; aucun rappel (la définition essayée est celle à publier), puis rappel après une modification.
  await page.getByRole('button', { name: 'Publier…' }).click();
  const publish = page.getByRole('dialog', { name: /Publier « Essai travaux » version 1\.0\.0/ });
  await expect(publish).toContainText('La publication est irréversible. Une fois publiée, cette version ne peut plus être modifiée ; pour la faire évoluer, vous créerez une nouvelle version. Vos projets actuels ne changent pas.');
  await expect(publish.getByTestId('trial-reminder')).toHaveCount(0);
  await publish.getByRole('button', { name: 'Annuler' }).click();
  await ouvrirReglagesDetailles(page);
  await page.getByLabel('Description', { exact: true }).fill('Pour le chantier de la place.');
  await page.getByRole('button', { name: 'Publier…' }).click();
  await expect(publish.getByTestId('trial-reminder')).toContainText('Vous n’avez pas encore essayé cette méthode telle qu’elle est maintenant.');
  await shot(page, 'e-methode-15-publication-rappel');
  // « Essayer d'abord » ferme le dialogue de publication puis ouvre l'essai : jamais une fenêtre sur une fenêtre.
  await publish.getByRole('button', { name: 'Essayer d’abord' }).click();
  await expect(publish).toBeHidden();
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  // « Publier… » depuis l'essai ferme l'essai puis ouvre le dialogue, sans rappel (la définition vient d'être essayée).
  await dialog.getByRole('button', { name: 'Publier…' }).click();
  await expect(dialog).toBeHidden();
  await expect(publish).toBeVisible();
  await expect(publish.getByTestId('trial-reminder')).toHaveCount(0);
  await publish.getByRole('button', { name: 'Publier définitivement la version 1.0.0' }).click();
  await expect(publish).toBeHidden();
  await expect(page.getByRole('heading', { name: /Essai travaux v1\.0\.0/ })).toBeVisible();
  // La version publiée est proposée à « Nouveau projet ».
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await expect(page.getByRole('radio', { name: /Essai travaux/ })).toBeVisible();
  await app.close();
});

test('archivage : seulement après la confirmation (le catalogue, l’essai) ou la fenêtre d’archivage (l’éditeur) ; rien n’est effacé', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  // W4-4 : la confirmation est la fenêtre de l'application ; une boîte du système serait un défaut (refusée, l'essai échoue).
  const natives: string[] = [];
  page.on('dialog', (d) => {
    natives.push(d.message());
    void d.dismiss();
  });
  const confirmation = page.getByRole('dialog', { name: 'Archiver ce brouillon ?' });
  await createWorkspace(page, join(s.workspaces, 'Abandon'), 'Abandon');
  for (const [name, key] of [['À jeter 1', 'user.a_jeter_1'], ['À jeter 2', 'user.a_jeter_2'], ['À jeter 3', 'user.a_jeter_3']] as const) {
    await draftFromAnswers(page, { ...WORK, name }, key);
  }
  await page.reload();
  await openMethods(page);
  const drafts = async () => (await api<{ key: string }[]>(page, 'methods.list', { includeDrafts: true })).filter((m) => m.key.startsWith('user.')).map((m) => m.key);
  expect(await drafts()).toHaveLength(3);
  const confirmText = (name: string) => `Archiver le brouillon « ${name} » v1.0.0 ? Il quitte la liste des méthodes ; rien n’est effacé : vous pourrez le restaurer depuis « Brouillons archivés ». Les versions publiées ne sont pas touchées.`;
  const archived = async () => (await api<{ key: string }[]>(page, 'methods.archivedDrafts', {})).map((d) => d.key);

  // Catalogue : refus de la confirmation → le brouillon reste ; acceptation → il est archivé (jamais supprimé).
  const catalogButton = page.getByRole('button', { name: 'Archiver le brouillon « À jeter 1 » v1.0.0' });
  await catalogButton.click();
  await expect(confirmation).toContainText(confirmText('À jeter 1'));
  await confirmation.getByRole('button', { name: 'Garder le brouillon' }).click();
  await expect(confirmation).toBeHidden();
  expect(await drafts()).toHaveLength(3);
  await catalogButton.click();
  await confirmation.getByRole('button', { name: 'Archiver le brouillon', exact: true }).click();
  await expect.poll(async () => (await drafts()).length).toBe(2);
  expect(await archived()).toEqual(['user.a_jeter_1']);

  // Éditeur : la fenêtre d'archivage (motif facultatif) ; « Annuler » n'archive rien.
  await page.getByRole('button', { name: 'Modifier « À jeter 2 » v1.0.0' }).click();
  await archiverBrouillon(page);
  const archive = page.getByRole('dialog', { name: /Archiver le brouillon « À jeter 2 » v1\.0\.0/ });
  await expect(archive).toContainText('rien n’est effacé');
  await archive.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('heading', { name: /À jeter 2 v1\.0\.0/ })).toBeVisible();
  expect(await drafts()).toHaveLength(2);
  await archiverBrouillon(page);
  await archive.getByLabel('Motif (facultatif)').fill('Essai abandonné');
  await archive.getByRole('button', { name: 'Archiver le brouillon', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
  await expect.poll(async () => (await drafts()).length).toBe(1);
  expect((await api<{ key: string; reason: string | null }[]>(page, 'methods.archivedDrafts', {})).find((d) => d.key === 'user.a_jeter_2')?.reason).toBe('Essai abandonné');

  // Essai : le même geste, la même confirmation.
  await page.getByRole('button', { name: 'Modifier « À jeter 3 » v1.0.0' }).click();
  await page.getByRole('button', { name: 'Essayer ma méthode' }).click();
  const dialog = page.getByRole('dialog', { name: 'Essayer ma méthode' });
  await dialog.getByRole('button', { name: 'Archiver ce brouillon…' }).click();
  await expect(confirmation).toContainText(confirmText('À jeter 3'));
  await page.keyboard.press('Escape'); // Échap : rien n'est fait
  await expect(confirmation).toBeHidden();
  expect(await drafts()).toHaveLength(1);
  await dialog.getByRole('button', { name: 'Archiver ce brouillon…' }).click();
  await confirmation.getByRole('button', { name: 'Archiver le brouillon', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
  await expect.poll(async () => (await drafts()).length).toBe(0);
  // Rien n'a été effacé : les trois brouillons sont archivés, et restaurables.
  expect((await archived()).sort()).toEqual(['user.a_jeter_1', 'user.a_jeter_2', 'user.a_jeter_3']);
  expect(natives).toEqual([]);
  await app.close();
});

test('tableau libre : colonnes créées, carte placée, aucune étape changée, aucun avancement ni retard', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await createWorkspace(page, join(s.workspaces, 'Libre'), 'Libre');
  await draftFromAnswers(page, { ...emptyAnswers(), name: 'Mon tableau', genres: ['action'], views: ['kanban'], kinds: { action: { stages: { kind: 'free' } } } }, 'user.mon_tableau');
  await page.reload();
  await openMethods(page);
  await page.getByRole('button', { name: 'Modifier « Mon tableau » v1.0.0' }).click();
  await page.getByRole('button', { name: 'Essayer ma méthode' }).click();
  const dialog = page.getByRole('dialog', { name: 'Essayer ma méthode' });
  await dialog.getByLabel('Titre', { exact: true }).fill('Idée 1');
  await dialog.getByRole('button', { name: 'Ajouter la carte' }).click();
  await expect(dialog).toContainText('Ce tableau n’a pas encore de colonne');
  await expect(dialog.locator('[data-column="provisoire"] [data-card="A-1"]')).toBeVisible();
  await dialog.getByLabel('Noms des colonnes à ajouter (un par ligne)').fill('À voir\nEn cours');
  await dialog.getByRole('button', { name: 'Ajouter les colonnes' }).click();
  await expect(dialog.getByRole('heading', { name: 'À voir' })).toBeVisible();
  await dialog.getByLabel('Titre', { exact: true }).fill('Idée 2');
  await dialog.getByRole('button', { name: 'Ajouter la carte' }).click();
  // Une carte placée dans « En cours » : sa colonne change, jamais son étape (le type n'en a pas).
  await dialog.locator('[data-card="A-2"]').getByLabel('Placer dans la colonne').selectOption({ label: 'En cours' });
  await expect(dialog.locator('[data-column]').filter({ has: page.locator('h5', { hasText: 'En cours' }) }).locator('[data-card="A-2"]')).toBeVisible();
  await expect(dialog.locator('[data-card="A-2"]')).not.toContainText('—');
  await expect(dialog.locator('[data-passage]')).toHaveCount(0);
  const counters = dialog.getByRole('region', { name: 'Compteurs' });
  await expect(counters).toContainText('Kanban — À voir : 1 carte');
  await expect(counters).toContainText('Kanban — En cours : 1 carte');
  await expect(counters).not.toContainText('en retard');
  await expect(counters).not.toContainText('terminée');
  // Un nom vide : le refus du moteur partagé, dit tel quel.
  await dialog.getByLabel('Noms des colonnes à ajouter (un par ligne)').fill('Bon\n ');
  await dialog.getByRole('button', { name: 'Ajouter les colonnes' }).click();
  await expect(dialog.locator('[data-notice="true"]')).toHaveText('Le nom de la colonne est obligatoire.');
  await shot(page, 'e-methode-16-essai-tableau-libre');
  await dialog.getByRole('button', { name: 'Continuer à modifier' }).click();
  expect(await api(page, 'projects.list', {})).toEqual([]);
  await app.close();
});
