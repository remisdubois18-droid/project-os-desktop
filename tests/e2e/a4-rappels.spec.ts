/**
 * A4 — rappels (UC-15, UC-20, UC-29, UC-42), application assemblée avec le double de notification de développement :
 * l'appel au système est prouvé (une ligne par notification), pas l'affichage par un vrai système. Notification de
 * bureau (nombres seulement), centre « Rappels » à l'écran, interrupteur et fréquence écrits par l'application dans
 * `settings.json`, passage de minuit application ouverte, corbeille × rappels, compte limité en équipe.
 */
import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays } from '../../src/core/domain/dates';
import { frenchHolidays } from '../../src/core/domain/public-holidays';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin';
import { isoToday, launch, sandbox, shot, type Sandbox, reglerRappels } from './app';
import { nouveauProjet } from './helpers/espaces';

// D228-PORT-7 : l'application installée ignore PROJECT_OS_FAKE_NOTIFICATION (src/main/main.ts, `app.isPackaged`) ; les parcours qui lisent
// le fichier du double de notification n'y ont rien à lire. Ils ne sont donc joués que sur l'application construite depuis les sources.
const SANS_DOUBLE_NOTIFICATION = !!process.env.PROJECT_OS_E2E_EXECUTABLE;
/** Dossier des réglages du poste : `userData` de l'essai sur les sources ; en empaqueté, `PROJECT_OS_USER_DATA` est ignoré et c'est le profil simulé (CH-88). */
const dossierReglages = (s: Sandbox): string => (process.env.PROJECT_OS_E2E_EXECUTABLE ? join(s.profile, 'AppData', 'Roaming', 'Project OS') : s.userData);
const MOTIF_SANS_DOUBLE = 'PROJECT_OS_FAKE_NOTIFICATION ignorée par l’application installée : aucun fichier de notifications à lire';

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

/** Clés des fériés de métropole (le serveur refuse de retirer un férié d'Alsace-Moselle quand la case n'est pas cochée). */
const METROPOLE_KEYS = frenchHolidays(2000).map((h) => h.key);

/**
 * Calendrier posé par l'essai (CAL-e) : sept jours sur sept, aucune fermeture, aucun férié retenu pour l'année précédente, courante et suivante. Les
 * essais partent du jour réel de l'application : ni le jour de la semaine ni un férié ne changent donc les nombres, et l'attendu est écrit d'après ce
 * calendrier (jours de travail = jours du calendrier, bornes comprises), jamais recalculé par la fonction essayée.
 */
async function sevenDays(page: Page): Promise<void> {
  const year = Number(isoToday().slice(0, 4));
  await api(page, 'workcal.setTeam', {
    rhythm: { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' }))], anchor: null },
    closed: [],
    worked: [],
    alsaceMoselle: false,
    holidaysOff: [year - 1, year, year + 1].flatMap((y) => METROPOLE_KEYS.map((key) => ({ year: y, key }))),
  });
}

/** Espace créé par le formulaire de l'accueil, projet « Méthode simple » : une action en retard (−3 jours) et une échéance dans 2 jours (sept jours sur sept posés : 3 jours de travail, aujourd'hui et l'échéance compris). */
async function prepare(s: Sandbox): Promise<void> {
  const { app, page } = await launch(s);
  await reglerRappels(page, { frequency: 'launch' }); // ce parcours éprouve le mode « au lancement » (défaut : chaque jour à 9 h, EP-14)
  await page.getByLabel('Nom de l’Espace de travail').fill('Rappels');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Rappels'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet rappels');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Projet rappels/ })).toBeVisible();
  await sevenDays(page);
  const projects = await api<{ id: string }[]>(page, 'projects.list', {});
  await api(page, 'items.create', { projectId: projects[0]!.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { echeance: addDays(isoToday(), -3) } });
  await api(page, 'items.create', { projectId: projects[0]!.id, typeKey: 'action', title: 'Écrire la note', fields: { echeance: addDays(isoToday(), 2) } });
  await app.close();
}

/** Lance l'application avec le double de notification : ligne JSON par notification émise dans `file`. */
async function launchWithFake(s: Sandbox, file: string, suffix = '') {
  process.env.PROJECT_OS_FAKE_NOTIFICATION = `${file}${suffix}`;
  try {
    return await launch(s);
  } finally {
    delete process.env.PROJECT_OS_FAKE_NOTIFICATION;
  }
}

const lines = (file: string) => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { title: string; body: string }) : []);
const settingsOf = (s: Sandbox) => JSON.parse(readFileSync(join(dossierReglages(s), 'settings.json'), 'utf8')) as { desktopReminders?: boolean; reminderFrequency?: string; reminderDays?: Record<string, string>; profile?: unknown };
const waitReady = (page: Page) => expect(page.getByTestId('reminders-button')).toBeVisible({ timeout: 20_000 });

test('notification au lancement (nombres seulement), centre « Rappels », une ligne ouvre la fiche', async () => {
  test.skip(SANS_DOUBLE_NOTIFICATION, MOTIF_SANS_DOUBLE);
  const s = sandbox();
  await prepare(s);
  const file = join(s.root, 'notifications.jsonl');
  const { app, page } = await launchWithFake(s, file);
  await expect.poll(() => lines(file), { timeout: 20_000 }).toHaveLength(1);
  expect(lines(file)[0]).toEqual({ title: 'Project OS', body: '1 élément en retard, 1 échéance proche' });
  expect(JSON.stringify(lines(file))).not.toContain('fournisseur');

  const button = page.getByTestId('reminders-button');
  await waitReady(page);
  await expect(button).toHaveAccessibleName('Rappels du jour : 2');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  const panel = page.getByTestId('reminders-panel');
  await expect(panel.getByRole('heading', { name: 'Rappels du jour' })).toBeVisible();
  await expect(panel.locator('[data-group="overdue"]')).toContainText('Relancer le fournisseur');
  await expect(panel.locator('[data-group="overdue"]')).toContainText('Projet rappels');
  await expect(panel.locator('[data-group="overdue"]')).toContainText('en retard de 3 jours de travail');
  await expect(panel.locator('[data-group="soon"]')).toContainText('Écrire la note');
  await expect(panel.locator('[data-group="soon"]')).toContainText('dans 3 jours de travail');
  await shot(page, 'a4-rappels-01-centre', { hideNotifications: true });

  // Échap ferme et rend le focus au bouton.
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(button).toBeFocused();

  // Un clic sur une ligne ouvre la fiche de l'élément.
  await button.click();
  await panel.getByRole('button', { name: /Écrire la note/ }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: /Écrire la note/ })).toBeVisible();
  await app.close();

  // Rechargement de l'interface : la garde du processus principal empêche une seconde notification.
  const again = await launchWithFake(s, file);
  await expect(again.page.getByTestId('reminders-button')).toBeVisible({ timeout: 20_000 });
  await again.page.reload();
  await expect(again.page.getByTestId('reminders-button')).toBeVisible({ timeout: 20_000 });
  await again.page.waitForTimeout(4_000); // attente voulue : vérification négative : pas deux notifications dans un lancement
  expect(lines(file)).toHaveLength(2); // un lancement de plus (« au lancement »), jamais deux dans le même lancement
  await again.app.close();
});

test('interrupteur et fréquence réglés à l’écran, écrits par l’application dans settings.json', async () => {
  test.skip(SANS_DOUBLE_NOTIFICATION, MOTIF_SANS_DOUBLE);
  const s = sandbox();
  await prepare(s);
  const file = join(s.root, 'notifications.jsonl');

  // Interrupteur coupé à l'écran : settings.json écrit par l'application ; relance sans notification, centre toujours rempli.
  let { app, page } = await launchWithFake(s, file);
  await expect.poll(() => lines(file), { timeout: 20_000 }).toHaveLength(1);
  await waitReady(page);
  await page.getByTestId('reminders-button').click();
  const settings = page.getByTestId('reminders-settings');
  await expect(settings.getByLabel('Notification de bureau')).toBeChecked();
  // Arrière-plan actif par défaut (EP-14) : la phrase dit que les rappels arrivent fenêtre fermée.
  await expect(settings).toContainText('Fermer la fenêtre la range dans la zone de notification : les rappels arrivent même fenêtre fermée. Rien n’est envoyé hors de ce poste.');
  await expect(settings).toContainText('Ce réglage vaut pour ce poste.');
  await shot(page, 'a4-rappels-02-reglages', { hideNotifications: true });
  await settings.getByLabel('Notification de bureau').uncheck();
  await expect.poll(() => settingsOf(s).desktopReminders).toBe(false);
  expect(settingsOf(s).profile).not.toBeNull();
  await app.close();

  ({ app, page } = await launchWithFake(s, file));
  await waitReady(page);
  await page.waitForTimeout(4_000); // attente voulue : vérification négative : réglage coupé, aucune notification
  expect(lines(file)).toHaveLength(1);
  await expect(page.getByTestId('reminders-button')).toHaveAccessibleName('Rappels du jour : 2');
  // Rallumé à l'écran.
  await page.getByTestId('reminders-button').click();
  await page.getByTestId('reminders-settings').getByLabel('Notification de bureau').check();
  await expect.poll(() => settingsOf(s).desktopReminders).toBe(true);
  // « Une fois par jour ».
  await page.getByTestId('reminders-settings').getByLabel('Une fois par jour').check();
  await expect.poll(() => settingsOf(s).reminderFrequency).toBe('daily');
  // Heure du rappel quotidien (EP-14) : minuit, pour que le parcours ne dépende pas de l'heure à laquelle il tourne.
  await page.getByTestId('reminders-settings').getByLabel('Heure du rappel quotidien').selectOption('0');
  await expect.poll(() => (settingsOf(s) as { reminderHour?: number }).reminderHour).toBe(0);
  await app.close();

  // Même jour : le jour est déjà inscrit (notification du premier lancement) : aucune seconde notification.
  ({ app, page } = await launchWithFake(s, file));
  await waitReady(page);
  await page.waitForTimeout(4_000); // attente voulue : vérification négative : même jour, aucune seconde notification
  expect(lines(file)).toHaveLength(1);
  await app.close();

  // Veille inscrite à la main (précédent : `rappels.spec.ts`) : une notification.
  const saved = settingsOf(s);
  const days = saved.reminderDays ?? {};
  expect(Object.keys(days)).toHaveLength(1);
  const workspace = Object.keys(days)[0]!;
  writeFileSync(join(dossierReglages(s), 'settings.json'), JSON.stringify({ ...saved, reminderDays: { [workspace]: addDays(isoToday(), -1) } }));
  ({ app, page } = await launchWithFake(s, file));
  await expect.poll(() => lines(file), { timeout: 20_000 }).toHaveLength(2);
  expect(lines(file)[1]!.body).toBe('1 élément en retard, 1 échéance proche');
  expect(settingsOf(s).reminderDays?.[workspace]).toBe(isoToday());
  await app.close();
});

test('minuit application ouverte : le centre se recalcule', async () => {
  const s = sandbox();
  await prepare(s);
  const { app, page } = await launchWithFake(s, join(s.root, 'notifications.jsonl'));
  await waitReady(page);
  await expect(page.getByTestId('reminders-button')).toHaveAccessibleName('Rappels du jour : 2');
  // Horloge simulée installée avant le montage du centre (le minuteur de la date doit être simulé) : rechargement de l'interface.
  await page.clock.install();
  await page.reload();
  await waitReady(page);
  await expect(page.getByTestId('reminders-button')).toHaveAccessibleName('Rappels du jour : 2');
  await page.getByTestId('reminders-button').click();
  await expect(page.getByTestId('reminders-panel').locator('[data-group="overdue"]')).toContainText('en retard de 3 jours de travail');
  await page.clock.fastForward(24 * 60 * 60 * 1000 + 60_000);
  await expect(page.getByTestId('reminders-panel').locator('[data-group="overdue"]')).toContainText('en retard de 4 jours de travail', { timeout: 15_000 });
  await expect(page.getByTestId('reminders-panel').locator('[data-group="soon"]')).toContainText('demain');
  await app.close();
});

test('corbeille × rappels, jalon et réunion par l’API, système sans notification', async () => {
  test.skip(SANS_DOUBLE_NOTIFICATION, MOTIF_SANS_DOUBLE);
  const s = sandbox();
  await prepare(s);
  const file = join(s.root, 'notifications.jsonl');
  let { app, page } = await launchWithFake(s, file);
  await waitReady(page);
  await expect.poll(() => lines(file), { timeout: 20_000 }).toHaveLength(1);

  // Jalon et réunion : créés par le pont d'API dans un projet dont la méthode a un type « jalon ».
  const method: MethodDefinition = structuredClone(simpleMethod_1_3_0) as MethodDefinition;
  method.key = 'essai.jalons';
  method.version = '1.0.0';
  method.name = 'Méthode avec jalons';
  method.objectTypes.push({ key: 'jalon', label: 'Jalon', pluralLabel: 'Jalons', refPrefix: 'J', traits: ['milestone'], workflow: 'action', fields: [{ key: 'date_jalon', label: 'Date', type: 'date' }], roles: { date: 'date_jalon' } } as never);
  await api(page, 'methods.importDefinition', { definition: method });
  const jp = await api<{ id: string }>(page, 'projects.create', { name: 'Projet jalons', methodKey: 'essai.jalons', methodVersion: '1.0.0', fields: {} });
  await api(page, 'items.create', { projectId: jp.id, typeKey: 'jalon', title: 'Livraison du lot 1', fields: { date_jalon: addDays(isoToday(), 1) } });
  await api(page, 'meetings.schedule', { projectId: jp.id, typeKey: 'reunion', title: 'Comité de suivi', date: isoToday() });
  const button = page.getByTestId('reminders-button');
  await expect(button).toHaveAccessibleName('Rappels du jour : 4', { timeout: 15_000 });
  await button.click();
  const panel = page.getByTestId('reminders-panel');
  await expect(panel.locator('[data-group="milestones"]')).toContainText('Livraison du lot 1');
  await expect(panel.locator('[data-group="milestones"]')).toContainText('demain');
  await expect(panel.locator('[data-group="meetings"]')).toContainText('Comité de suivi');
  await expect(panel.locator('[data-group="meetings"]')).toContainText('aujourd’hui');
  await page.keyboard.press('Escape');

  // Corbeille × rappels : supprimer l'action en retard la retire du centre ; la restaurer la ramène.
  const first = await api<{ id: string; rev: number; title: string }[]>(page, 'projects.list', {}).then(async (ps) => {
    const p = ps.find((x) => (x as unknown as { name: string }).name === 'Projet rappels')!;
    return (await api<{ id: string; rev: number; title: string }[]>(page, 'items.list', { projectId: p.id })).filter((i) => i.title === 'Relancer le fournisseur');
  });
  const del = await api<{ id: string; rev: number }>(page, 'items.delete', { id: first[0]!.id, rev: first[0]!.rev });
  await expect(button).toHaveAccessibleName('Rappels du jour : 3', { timeout: 15_000 });
  await button.click();
  await expect(panel.locator('[data-group="overdue"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await app.close();
  // Le prochain rappel ne compte plus l'action supprimée (le jour n'étant pas inscrit, la notification est refaite).
  const saved = settingsOf(s);
  writeFileSync(join(dossierReglages(s), 'settings.json'), JSON.stringify({ ...saved, reminderDays: {} }));
  const file2 = join(s.root, 'notifications2.jsonl');
  ({ app, page } = await launchWithFake(s, file2));
  await expect.poll(() => lines(file2), { timeout: 20_000 }).toHaveLength(1);
  expect(lines(file2)[0]!.body).not.toContain('en retard');
  await api(page, 'items.restore', { id: del.id, rev: del.rev });
  await expect(page.getByTestId('reminders-button')).toHaveAccessibleName('Rappels du jour : 4', { timeout: 15_000 });
  await page.getByTestId('reminders-button').click();
  await expect(page.getByTestId('reminders-panel').locator('[data-group="overdue"]')).toContainText('Relancer le fournisseur');
  await app.close();

  // Système sans notification : message déjà exigé par `rappels.spec.ts`, conservé.
  mkdirSync(s.root, { recursive: true });
  const file3 = join(s.root, 'notifications3.jsonl');
  writeFileSync(join(dossierReglages(s), 'settings.json'), JSON.stringify({ ...settingsOf(s), reminderDays: {} }));
  ({ app, page } = await launchWithFake(s, file3, ':unsupported'));
  await expect(page.getByText(/rappels de bureau ne sont pas pris en charge/)).toBeVisible({ timeout: 20_000 });
  expect(lines(file3)).toEqual([]);
  await app.close();
});

test('rien à signaler : le centre le dit', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Vide');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Vide'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await waitReady(page);
  await expect(page.getByTestId('reminders-button')).toHaveAccessibleName('Rappels du jour : aucun');
  await page.getByTestId('reminders-button').click();
  await expect(page.getByTestId('reminders-panel')).toContainText('Rien à signaler aujourd’hui.');
  await shot(page, 'a4-rappels-04-vide', { hideNotifications: true });
  await app.close();
});
