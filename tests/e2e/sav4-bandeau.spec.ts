/**
 * SAV-4 et D-3 (UC-03, REV-DE-1 ; fiche `docs/chantiers/SAV-sauvegarde-export.md`, [O-7]) — application de bureau assemblée :
 * le bandeau « sauvegarde ancienne » est posé **en tête de tout écran de l'espace** (emplacement `moduleBanners`), au-dessus
 * du titre de l'écran, annoncé sans prendre le focus (`role="status"`), et non plus en bas de la liste des projets.
 * Un Observateur parcourt « Mon travail », la liste des projets et « Sauvegarde et restauration » sans qu'aucun refus d'une
 * méthode `backup.*` soit inscrit au Journal (l'écran n'appelle pas ce que le compte n'a pas le droit de lire, § 4.D).
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { closeSync, mkdirSync, openSync, readFileSync, readdirSync, writeFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import type { BackupProgress } from '../../src/core/contracts/api/backup';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { ensureTestVault, launch, sandbox, sansCodeSurCePoste, type Sandbox } from './app';
import { stubSaveDialog } from './w3-6-aide';

const PW = 'mot-de-passe-programme-e2e';
/** Réglages du poste : `userData` de l'essai sur les sources ; en empaqueté, le profil simulé (CH-88). */
const reglagesDuPoste = (p: Sandbox): string => (process.env.PROJECT_OS_E2E_EXECUTABLE ? join(p.profile, 'AppData', 'Roaming', 'Project OS') : p.userData);
const menu = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const nav = (page: Page, name: string) => menu(page).getByRole('button', { name, exact: true }).click();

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

async function creerEspace(page: Page, s: Sandbox, nom: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, nom));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
}

/**
 * Lest non compressible (`mo` Mo, 300 par défaut) dans les fichiers gérés de l'espace : un passage dure le temps du geste
 * (aucune attente simulée). Mesuré sur le poste d'essai Linux : environ 4,6 s pour 300 Mo, sauvegarde à la main ou programmée.
 */
function poserLest(p: Sandbox, espace: string, mo = 300): void {
  const lest = openSync(join(p.workspaces, espace, 'files', 'lest.bin'), 'w');
  try {
    for (let i = 0; i < mo; i++) writeSync(lest, randomBytes(1024 * 1024));
  } finally {
    closeSync(lest);
  }
}

/** Le bandeau est au-dessus du titre de l'écran (h1) et du contenu, dans l'emplacement de tête. */
async function enTete(page: Page, bandeau: Locator): Promise<void> {
  await expect(bandeau).toBeVisible();
  const titre = page.locator('.content h1').first();
  await expect(titre).toBeVisible();
  const b = (await bandeau.boundingBox())!;
  const t = (await titre.boundingBox())!;
  expect(b.y + b.height).toBeLessThanOrEqual(t.y);
  await expect(page.locator('[data-module-banners]').getByTestId('backup-fresh-banner')).toHaveCount(1);
  await expect(page.locator('[data-module-panels]').getByTestId('backup-fresh-banner')).toHaveCount(0);
}

test('bandeau « sauvegarde ancienne » en tête de chaque écran, annoncé sans prendre le focus', async () => {
  const poste = sandbox();
  const cle = join(poste.root, 'cle-usb');
  mkdirSync(cle, { recursive: true });
  const { app, page } = await launch(poste, { noKeyring: true });
  try {
    await creerEspace(page, poste, 'Espace bandeau');
    await ensureTestVault(page);
    await api(page, 'backup.scheduleSet', { destination: cle, rhythm: { kind: 'weekly', day: 5, time: '12:00' }, keep: null, password: PW });
    // Réglage « fait » il y a 7 jours et 1 heure, jamais réussi : le bandeau est dû (lu à chaque appel).
    const fichier = join(reglagesDuPoste(poste), 'backup', 'programmation.json');
    const data = JSON.parse(readFileSync(fichier, 'utf8')) as { workspaces: Record<string, { configuredAt: string }> };
    for (const e of Object.values(data.workspaces)) e.configuredAt = new Date(Date.now() - 7 * 86_400_000 - 3_600_000).toISOString();
    writeFileSync(fichier, JSON.stringify(data));
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace bandeau');

    const bandeau = page.getByTestId('backup-fresh-banner');
    for (const ecran of ['Mon travail', 'Projets', 'Sauvegarde et restauration']) {
      await nav(page, ecran);
      await enTete(page, bandeau);
      await expect(bandeau).toContainText('Sauvegarde ancienne');
      await expect(bandeau).toContainText('7 jours');
    }
    // Annonce polie, sans voler le focus : rôle « status », focus resté sur l'entrée du menu cliquée.
    await expect(page.getByRole('status').filter({ hasText: 'Sauvegarde ancienne' })).toHaveCount(1);
    expect(await bandeau.evaluate((el) => el.contains(el.ownerDocument.activeElement))).toBe(false);
    await expect(menu(page).getByRole('button', { name: 'Sauvegarde et restauration', exact: true })).toBeFocused();

    // Sauvegarde réussie : le bandeau disparaît de la tête de l'écran.
    await page.getByTestId('backup-schedule').getByRole('button', { name: 'Sauvegarder maintenant' }).click();
    await expect(page.getByTestId('backup-schedule-state').getByTestId('backup-schedule-last')).toContainText('(programmée).posbackup');
    await nav(page, 'Projets');
    await expect(bandeau).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test('Observateur : aucun refus `backup.*` au Journal en parcourant les écrans', async () => {
  test.setTimeout(180_000);
  const poste = sandbox();
  const cle = join(poste.root, 'cle-usb');
  mkdirSync(cle, { recursive: true });
  const { app, page } = await launch(poste, { noKeyring: true });
  try {
    await creerEspace(page, poste, 'Equipe observée');
    await ensureTestVault(page);
    const owner = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
    await sansCodeSurCePoste(page);
    await api(page, 'backup.scheduleSet', { destination: cle, rhythm: { kind: 'weekly', day: 5, time: '12:00' }, keep: null, password: PW });
    const eve = await api<{ id: string }>(page, 'access.createAccount', { name: 'Ève' });
    const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Observateur', fromPreset: 'observateur' });
    await api(page, 'access.assign', { accountId: eve.id, roleId: role.id, scope: { kind: 'workspace' } });
    const seq0 = (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;

    await api(page, 'access.selectAccount', { accountId: eve.id });
    await expect(page.getByTestId('current-account')).toContainText('Ève');
    for (const ecran of ['Mon travail', 'Projets', 'Sauvegarde et restauration']) {
      await nav(page, ecran);
      await expect(page.locator('.content h1').first()).toBeVisible();
    }
    await expect(page.getByRole('heading', { name: 'Sauvegarde et restauration', level: 1 })).toBeVisible();
    await expect(page.getByTestId('backup-fresh-banner')).toHaveCount(0);
    // Laisse aux lectures de l'écran le temps de partir (un refus serait inscrit au Journal dès l'appel).
    await page.waitForTimeout(1500);

    await api(page, 'access.selectAccount', { accountId: owner.id });
    const news = (await api<{ seq: number; action: string; data: { capability?: string } }[]>(page, 'history.list', { limit: 200 })).filter((e) => e.seq > seq0);
    const denied = news.filter((e) => e.action === 'access.denied').map((e) => e.data.capability ?? '');
    expect(denied.filter((c) => c.startsWith('backup.'))).toEqual([]);
  } finally {
    await app.close();
  }
});

test('droit lu méthode par méthode (§ 4.D) : un rôle « sauvegarde » sans gestion des comptes voit réglage et bandeau ; la gestion des comptes seule ne lit rien', async () => {
  test.setTimeout(240_000);
  const poste = sandbox();
  const cle = join(poste.root, 'cle-usb');
  mkdirSync(cle, { recursive: true });
  const { app, page } = await launch(poste, { noKeyring: true });
  try {
    await creerEspace(page, poste, 'Equipe des droits');
    await ensureTestVault(page);
    const owner = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
    await sansCodeSurCePoste(page);
    await api(page, 'backup.scheduleSet', { destination: cle, rhythm: { kind: 'weekly', day: 5, time: '12:00' }, keep: null, password: PW });
    const fichier = join(reglagesDuPoste(poste), 'backup', 'programmation.json');
    const data = JSON.parse(readFileSync(fichier, 'utf8')) as { workspaces: Record<string, { configuredAt: string }> };
    for (const e of Object.values(data.workspaces)) e.configuredAt = new Date(Date.now() - 7 * 86_400_000 - 3_600_000).toISOString();
    writeFileSync(fichier, JSON.stringify(data));
    const espace = { kind: 'workspace' } as const;
    const lecture = { grant: { kind: 'nature', nature: 'read' }, scope: espace };
    // Rôle « Sauvegarde » : administration du groupe backup, sans `access.assign`.
    const sauvegarde = await api<{ id: string }>(page, 'access.createRole', { name: 'Sauvegarde', permissions: [lecture, { grant: { kind: 'group', group: 'backup', nature: 'admin' }, scope: espace }] });
    // Rôle « Gestion des comptes » : `access.assign`, sans le groupe backup.
    const gestion = await api<{ id: string }>(page, 'access.createRole', { name: 'Gestion des comptes', permissions: [lecture, { grant: { kind: 'capability', method: 'access.assign' }, scope: espace }] });
    const sam = await api<{ id: string }>(page, 'access.createAccount', { name: 'Sam' });
    const gil = await api<{ id: string }>(page, 'access.createAccount', { name: 'Gil' });
    await api(page, 'access.assign', { accountId: sam.id, roleId: sauvegarde.id, scope: espace });
    await api(page, 'access.assign', { accountId: gil.id, roleId: gestion.id, scope: espace });
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Equipe des droits');
    const seq0 = (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;

    await api(page, 'access.selectAccount', { accountId: sam.id });
    await expect(page.getByTestId('current-account')).toContainText('Sam');
    const bandeau = page.getByTestId('backup-fresh-banner');
    for (const ecran of ['Projets', 'Sauvegarde et restauration']) {
      await nav(page, ecran);
      await enTete(page, bandeau);
    }
    await expect(page.getByTestId('backup-schedule')).toBeVisible();
    // La lecture du réglage a réussi sous Sam (épinglée à son compte) : l'état réglé est affiché.
    await expect(page.getByTestId('backup-schedule-state')).toBeVisible();
    await expect(page.getByTestId('backup-schedule-reserved')).toHaveCount(0);

    await api(page, 'access.selectAccount', { accountId: gil.id });
    await expect(page.getByTestId('current-account')).toContainText('Gil');
    for (const ecran of ['Projets', 'Sauvegarde et restauration']) {
      await nav(page, ecran);
      await expect(page.locator('.content h1').first()).toBeVisible();
    }
    await expect(page.getByTestId('backup-schedule-reserved')).toBeVisible();
    await expect(page.getByTestId('backup-schedule')).toHaveCount(0);
    await expect(bandeau).toHaveCount(0);
    await page.waitForTimeout(1500);

    await api(page, 'access.selectAccount', { accountId: owner.id });
    const news = (await api<{ seq: number; action: string; data: { capability?: string } }[]>(page, 'history.list', { limit: 200 })).filter((e) => e.seq > seq0);
    const denied = news.filter((e) => e.action === 'access.denied').map((e) => e.data.capability ?? '');
    expect(denied.filter((c) => c.startsWith('backup.'))).toEqual([]);
  } finally {
    await app.close();
  }
});

test('Observateur : « Annuler » pendant une sauvegarde programmée — refus affiché, bouton de nouveau actif, la sauvegarde continue', async () => {
  test.setTimeout(300_000);
  const poste = sandbox();
  const cle = join(poste.root, 'cle-usb');
  mkdirSync(cle, { recursive: true });
  const { app, page } = await launch(poste, { noKeyring: true });
  try {
    await creerEspace(page, poste, 'Equipe annulation');
    await ensureTestVault(page);
    await api(page, 'access.enableTeam', { confirm: true });
    await sansCodeSurCePoste(page);
    await api(page, 'backup.scheduleSet', { destination: cle, rhythm: { kind: 'weekly', day: 5, time: '12:00' }, keep: null, password: PW });
    poserLest(poste, 'Equipe annulation');
    const eve = await api<{ id: string }>(page, 'access.createAccount', { name: 'Ève' });
    const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Observateur', fromPreset: 'observateur' });
    await api(page, 'access.assign', { accountId: eve.id, roleId: role.id, scope: { kind: 'workspace' } });

    // Passage programmé lancé sous la propriétaire (« Lancer maintenant »), sans l'attendre ; puis Ève prend le poste.
    await page.evaluate(() => {
      void (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke('backup.scheduleRunNow' as never, undefined as never);
    });
    await api(page, 'access.selectAccount', { accountId: eve.id });
    await expect(page.getByTestId('current-account')).toContainText('Ève');
    await nav(page, 'Sauvegarde et restauration');
    const barre = page.getByRole('group', { name: 'Opération en cours' });
    await expect(barre).toBeVisible();
    // Mention « Sauvegarde programmée » quelle que soit l'étape de la copie (§ 4.A 6, D-252).
    await expect(barre.getByTestId('backup-progress-scheduled')).toHaveText('Sauvegarde programmée');
    const annuler = barre.getByRole('button', { name: 'Annuler', exact: true });
    await expect(annuler).toBeEnabled();
    await annuler.click();
    const refus = page.getByTestId('backup-cancel-refused');
    await expect(refus).toContainText('ne peut être annulée que par un compte qui a le droit de sauvegarder');
    await expect(page.getByRole('alert').filter({ hasText: 'ne peut être annulée' })).toHaveCount(1);
    // Le bouton est de nouveau actif tant que le passage dure (il n'est pas resté sur « Annulation… »).
    await expect(annuler).toBeEnabled();
    await expect(barre.getByRole('button', { name: 'Annulation…' })).toHaveCount(0);
    // Le passage n'est pas annulé : il aboutit et écrit sa sauvegarde.
    await expect(barre).toHaveCount(0, { timeout: 180_000 });
    expect(readdirSync(cle).filter((n) => n.includes('(programmée)'))).toHaveLength(1);
  } finally {
    await app.close();
  }
});

test('sauvegarde faite à la main (« Créer une sauvegarde… ») : le bandeau s’éteint sans recharger, rien de programmé n’est lancé (D-251)', async () => {
  const poste = sandbox();
  const cle = join(poste.root, 'cle-usb');
  const sorties = join(poste.root, 'sorties');
  mkdirSync(cle, { recursive: true });
  mkdirSync(sorties, { recursive: true });
  const { app, page } = await launch(poste, { noKeyring: true });
  try {
    await creerEspace(page, poste, 'Espace main');
    await ensureTestVault(page);
    await api(page, 'backup.scheduleSet', { destination: cle, rhythm: { kind: 'weekly', day: 5, time: '12:00' }, keep: null, password: PW });
    // Réglage « fait » il y a 7 jours et 1 heure, jamais réussi : bandeau dû. Une tentative sans erreur vient d'avoir lieu :
    // aucun passage programmé n'est dû avant l'échéance suivante (le minuteur ne peut pas éteindre le bandeau à notre place).
    const fichier = join(reglagesDuPoste(poste), 'backup', 'programmation.json');
    const data = JSON.parse(readFileSync(fichier, 'utf8')) as { workspaces: Record<string, { configuredAt: string; lastAttemptAt: string | null }> };
    for (const e of Object.values(data.workspaces)) {
      e.configuredAt = new Date(Date.now() - 7 * 86_400_000 - 3_600_000).toISOString();
      e.lastAttemptAt = new Date().toISOString();
    }
    writeFileSync(fichier, JSON.stringify(data));
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace main');

    const bandeau = page.getByTestId('backup-fresh-banner');
    await nav(page, 'Sauvegarde et restauration');
    await enTete(page, bandeau);
    await expect(bandeau).toContainText('Aucune sauvegarde n’a réussi');

    await stubSaveDialog(app, join(sorties, 'a-la-main.posbackup'));
    const carte = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Sauvegarder cet espace' }) });
    await carte.getByLabel('Mot de passe de la sauvegarde').fill(PW);
    await carte.getByLabel('Confirmation').fill(PW);
    await carte.getByRole('button', { name: 'Créer une sauvegarde…' }).click();
    await expect(page.getByRole('heading', { name: 'Sauvegarde créée et vérifiée' })).toBeVisible();
    // Sans recharger l'écran : la ligne « Sauvegarde » du journal relance la lecture, le bandeau s'éteint partout.
    await expect(bandeau).toHaveCount(0);
    await nav(page, 'Projets');
    await expect(bandeau).toHaveCount(0);
    expect(readdirSync(sorties)).toEqual(['a-la-main.posbackup']);
    // Aucun passage programmé : c'est bien la sauvegarde faite à la main qui compte.
    expect(readdirSync(cle)).toEqual([]);
  } finally {
    await app.close();
  }
});

test('passage programmé : barre d’avancement avec « Annuler » en tête de « Mon travail » et de « Projets », une seule sur « Sauvegarde et restauration », aucune pour une sauvegarde à la main', async () => {
  test.setTimeout(300_000);
  const poste = sandbox();
  const cle = join(poste.root, 'cle-usb');
  const sorties = join(poste.root, 'sorties');
  mkdirSync(cle, { recursive: true });
  mkdirSync(sorties, { recursive: true });
  const { app, page } = await launch(poste, { noKeyring: true });
  const lancerPassage = () =>
    page.evaluate(() => {
      void (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke('backup.scheduleRunNow' as never, undefined as never);
    });
  try {
    await creerEspace(page, poste, 'Espace barre');
    await ensureTestVault(page);
    await api(page, 'backup.scheduleSet', { destination: cle, rhythm: { kind: 'weekly', day: 5, time: '12:00' }, keep: null, password: PW });
    // 1 Go (une dizaine de secondes de passage sur le poste d'essai) : la dernière étape attend une lecture au rythme lent
    // de la détection (5 s au plus) ; 300 Mo (environ 4,6 s) n'y suffiraient pas.
    poserLest(poste, 'Espace barre', 1000);
    const contenu = page.locator('.content');
    const propre = page.getByRole('group', { name: 'Opération en cours' });
    const barre = page.locator('[data-module-banners]').getByRole('group', { name: 'Sauvegarde programmée en cours' });
    /** Sur « Sauvegarde et restauration » : sa propre barre seulement (mention comprise), jamais deux, un seul « Annuler ». */
    const seuleSurLEcranDeSauvegarde = async () => {
      await expect(propre).toHaveCount(1);
      await expect(propre.getByTestId('backup-progress-scheduled')).toHaveText('Sauvegarde programmée');
      await expect(barre).toHaveCount(0);
      await expect(contenu.locator('.backup-progress')).toHaveCount(1);
      await expect(contenu.getByRole('button', { name: 'Annuler', exact: true })).toHaveCount(1);
    };
    await nav(page, 'Mon travail');
    await expect(page.locator('.content h1').first()).toBeVisible();
    await expect(barre).toHaveCount(0);

    // Sauvegarde lancée à la main (comme « Créer une sauvegarde… », ici par l'API), sans l'attendre, l'écran de sauvegarde
    // affiché : sa barre paraît. En quittant l'écran, la détection relit l'avancement aussitôt : aucune barre en tête.
    await nav(page, 'Sauvegarde et restauration');
    await page.evaluate(
      ({ destination, password }) => {
        const g = globalThis as unknown as { projectOs: ProjectOsBridge; manuelle?: Promise<unknown> };
        g.manuelle = g.projectOs.invoke('backup.create' as never, { destination, password } as never);
      },
      { destination: join(sorties, 'a-la-main.posbackup'), password: PW },
    );
    await expect(propre).toBeVisible();
    await nav(page, 'Projets');
    const debut = Date.now();
    while (Date.now() - debut < 1_500) {
      expect(await contenu.locator('.backup-progress').count()).toBe(0);
      await page.waitForTimeout(100);
    }
    // Elle tournait encore pendant le contrôle ; puis elle est annulée (rien n'est gardé).
    expect((await api<BackupProgress | null>(page, 'backup.progress'))?.scheduled).toBe(false);
    await api(page, 'backup.cancel');
    const fin = await page.evaluate(async () => {
      const r = await (globalThis as unknown as { manuelle: Promise<{ ok: boolean; error?: { code: string } }> }).manuelle;
      return r.ok ? 'ok' : r.error!.code;
    });
    expect(fin).toBe('CANCELLED');
    expect(readdirSync(sorties)).toEqual([]);

    // Passage programmé (« Sauvegarder maintenant », ici par l'API), sans l'attendre, lancé depuis l'écran de sauvegarde.
    await nav(page, 'Sauvegarde et restauration');
    await lancerPassage();
    await seuleSurLEcranDeSauvegarde();
    for (const ecran of ['Mon travail', 'Projets']) {
      await nav(page, ecran);
      await expect(barre).toBeVisible();
      await expect(barre.getByTestId('backup-progress-scheduled')).toHaveText('Sauvegarde programmée');
      await expect(barre.getByRole('button', { name: 'Annuler', exact: true })).toBeEnabled();
      // En tête : au-dessus du titre de l'écran.
      const b = (await barre.boundingBox())!;
      const t = (await page.locator('.content h1').first().boundingBox())!;
      expect(b.y + b.height).toBeLessThanOrEqual(t.y);
      // Une seule barre et un seul « Annuler » sur l'écran ; le focus n'est pas pris.
      await expect(contenu.locator('.backup-progress')).toHaveCount(1);
      await expect(contenu.getByRole('button', { name: 'Annuler', exact: true })).toHaveCount(1);
      expect(await barre.evaluate((el) => el.contains(el.ownerDocument.activeElement))).toBe(false);
    }
    // De retour sur l'écran de sauvegarde : la barre de tête, déjà affichée, se retire.
    await nav(page, 'Sauvegarde et restauration');
    await seuleSurLEcranDeSauvegarde();

    // Sur « Projets », la barre de tête reprend ; son « Annuler » annule le passage (compte qui a le droit) et elle disparaît.
    await nav(page, 'Projets');
    await expect(barre).toBeVisible();
    await barre.getByRole('button', { name: 'Annuler', exact: true }).click();
    await expect(barre).toHaveCount(0, { timeout: 60_000 });
    expect(await api<BackupProgress | null>(page, 'backup.progress')).toBeNull();
    expect(readdirSync(cle).filter((n) => n.includes('(programmée)'))).toEqual([]);

    // Passage lancé pendant que « Projets » est affiché : vu au rythme lent, sans recharger ni changer d'écran.
    await lancerPassage();
    await expect(barre).toBeVisible({ timeout: 15_000 });
    await expect(barre.getByTestId('backup-progress-scheduled')).toHaveText('Sauvegarde programmée');
    await api(page, 'backup.cancel');
    await expect(barre).toHaveCount(0, { timeout: 60_000 });
    expect(readdirSync(cle).filter((n) => n.includes('(programmée)'))).toEqual([]);
  } finally {
    await app.close();
  }
});
