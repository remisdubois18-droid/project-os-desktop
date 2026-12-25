/**
 * CAL-l sur l'application assemblée (D-183 (1), D-184 QL-1 à QL-4, D-136 Q1, Q3, Q4 (a)) — la cadence « tous les N jours de travail » des cartes qui se répètent et de
 * l'échéance qui se répète, et le geste « Changer la façon de compter… » (à partir d'aujourd'hui), un poste, un espace individuel, écran de 1280×813, clavier seul pour le geste.
 *
 * L'essai part du **jour réel** J et pose lui-même son calendrier par `cadenceCalendars(J)` (sept jours sur sept, fériés retirés pour y−1, y et y+1, équipe fermée à J−2 et
 * à J+2) : ni le jour de la semaine ni un férié n'y changent rien, et l'attendu est écrit d'après ce calendrier (jamais recalculé par la fonction essayée). « Tous les 2 jours
 * de travail » à partir de J−3 donne J−3, J (J−1 est le premier jour travaillé, J le second ; J−2 fermé) : à l'ouverture, la carte de J est créée et J−3 est une date passée sans
 * carte. Échéance J+1 cochée « Terminé » : J+2 est fermé, J+3 est le premier jour travaillé, J+4 le second → J+4 (J+3 en jours du calendrier).
 *
 * **Garde de minuit** : si l'heure locale est à 10 minutes ou moins de minuit, l'essai attend minuit plus 5 secondes avant de calculer J ; avant chaque assertion qui dépend d'aujourd'hui,
 * il vérifie que `isoToday()` vaut toujours J, sinon échec « minuit franchi pendant l'essai : rejouer ». Limite écrite. Ne s'observent qu'en intégration (horloge du processus principal
 * non injectable, D-142) : les manquées après une correction du passé, le compte limité, les courses entre deux postes et le poste ancien.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { IPC_INVOKE_CHANNEL } from '../../src/core/contracts/bridge';
import { RULE_EVERY_MESSAGE } from '../../src/core/domain/automation-dates';
import { addDays, formatDateFr } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox, type Sandbox } from './app';
import { cadenceCalendars } from './helpers/cal-l-calendriers';
import { tabUntilFocused } from './helpers/keyboard';
import { api, setupFree } from './helpers/t6-colonnes';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { deplierPlusOptions } from './helpers/blocs-replies';
import { echapSansEnregistrer } from './helpers/quitter';

interface Item {
  id: string;
  title: string;
  rev: number;
  fields: Record<string, unknown>;
}

/** Garde de minuit : attente maximale de `stableToday()` (10 minutes de marge + 5 secondes). Chaque `test.setTimeout` l'ajoute à son délai propre (relance 1 de CAL-l, R12, ecrans-4). */
const MIDNIGHT_WAIT = 10 * 60_000 + 5_000;
/** J, calculé après la garde de minuit. */
async function stableToday(): Promise<string> {
  const now = new Date();
  const untilMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
  if (untilMidnight <= MIDNIGHT_WAIT - 5_000) await new Promise((r) => setTimeout(r, untilMidnight + 5_000));
  return isoToday();
}
const sameDay = (j: string): void => {
  if (isoToday() !== j) throw new Error('minuit franchi pendant l’essai : rejouer');
};

const fr = formatDateFr;
const items = (page: Page, projectId: string) => api<Item[]>(page, 'items.list', { projectId });
const banner = (page: Page) => page.getByTestId('automation-open-banner');
// Les fenêtres s'empilent dans le DOM (la fenêtre du geste est dans « Boutons et cartes qui se répètent » ou dans la fiche de la carte) : on la désigne par son nom, jamais par ce qu'elle contient.
const dialogOf = (page: Page, _testid: string): Locator => page.getByRole('dialog', { name: 'Changer la façon de compter', exact: true });
/** Une seule date écrite comme le bandeau la dit : « 6 novembre » (le mois en toutes lettres, sans année). */
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const enLettres = (iso: string): string => `${Number(iso.slice(8, 10))} ${MOIS[Number(iso.slice(5, 7)) - 1]}`;

/** Relance l'application : nouvelle session d'écran, donc nouvelle ouverture du tableau. */
async function reopen(s: Sandbox, name: string, old: { close: () => Promise<void> }) {
  await old.close();
  const next = await launch(s);
  await next.page.setViewportSize({ width: 1280, height: 813 });
  await ouvrirProjet(next.page, name);
  await ongletProjet(next.page, 'Kanban', { exact: true });
  return next;
}

/** Espion sur le canal du pont, côté processus principal : chaque appel du moteur de rendu y passe (les écritures d'une fenêtre « Annuler » doivent y manquer). */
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
const callsOf = (app: ElectronApplication): Promise<string[]> => app.evaluate(() => (globalThis as unknown as { __appels: string[] }).__appels.slice());
/** Appels qui écrivent une répétition (carte ou échéance) parmi ceux relevés. */
const repeatWrites = (calls: string[]): string[] => calls.filter((m) => m === 'automation.saveRepeat' || m === 'automation.setDueRepeat');
const historySeq = async (page: Page): Promise<number> => (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;

async function openAutomations(page: Page): Promise<Locator> {
  await page.getByTestId('kanban-board-menu').click();
  await page.getByRole('menuitem', { name: 'Boutons et cartes qui se répètent…' }).click();
  const dialog = page.getByTestId('automations-dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

async function openFiche(page: Page, title: string): Promise<Locator> {
  await page.locator('.kanban-card', { hasText: title }).locator('.kanban-card-open').click();
  await deplierPlusOptions(page.getByRole('dialog')); // NOV-17 (audit du 21/12) : répétition sous « Plus d’options »
  const section = page.getByTestId('due-repeat');
  await expect(section).toBeVisible();
  return section;
}

test('carte qui se répète « tous les 2 jours de travail » : quatre unités, ligne, ouverture, première date ; puis « Changer la façon de compter… » en jours du calendrier, bandeau, Journal sans date', async () => {
  test.setTimeout(480_000 + MIDNIGHT_WAIT);
  const j = await stableToday();
  const [jm3, jm2, jp2, jp3] = [-3, -2, 2, 3].map((n) => addDays(j, n)) as [string, string, string, string];
  void jm2;
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Cadence cartes', 1);
  await page.setViewportSize({ width: 1280, height: 813 });
  await api(page, 'workcal.setTeam', cadenceCalendars(j).team);
  await api(page, 'board.saveTemplate', { projectId, typeKey: 'carte', title: 'Point', fields: {}, labelNames: [], entries: [] });

  /* ---------------------------------------------------------------- création : quatre unités, jours de travail */
  let dialog = await openAutomations(page);
  const panel = dialog.getByTestId('repeats-panel');
  await panel.getByTestId('repeat-new').click();
  await expect(page.getByTestId('repeat-editor')).toBeVisible();
  await expect(page.getByTestId('repeat-editor-unit').locator('option')).toHaveText(['jours', 'jours de travail', 'semaines', 'mois', 'ans']);
  await page.getByTestId('repeat-editor-unit').selectOption('workday');
  await page.getByTestId('repeat-editor-every').fill('2');
  await page.getByTestId('repeat-editor-first').fill(jm3);
  await page.getByTestId('repeat-editor-due').selectOption('same');
  await page.getByTestId('repeat-editor-save').click();
  await expect(page.getByTestId('repeat-editor')).toHaveCount(0);
  const row = panel.getByTestId('repeat-row');
  await expect(row).toContainText(`Tous les 2 jours de travail, à partir du ${fr(jm3)}`);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  /* ---------------------------------------------------------------- ouverture du tableau, au jour réel */
  let run = await reopen(s, 'Cadence cartes', app);
  sameDay(j);
  await expect(banner(run.page)).toContainText('1 carte a été créée à l’ouverture : Point.');
  await expect(banner(run.page)).toContainText(`La date de « Point » (${fr(j)}) est comptée en jours de travail (jours de l’équipe).`);
  await expect(banner(run.page)).toContainText(`1 date passée n’a pas donné de carte : ${enLettres(jm3)}.`);
  const made = (await items(run.page, projectId)).filter((i) => i.title === 'Point');
  expect(made).toHaveLength(1);
  expect(made[0]!.fields.echeance).toBe(j); // « tous les 2 jours » aurait donné J−1

  /* ---------------------------------------------------------------- rouvrir la répétition : une seule unité et la phrase du mode */
  dialog = await openAutomations(run.page);
  const rowAgain = dialog.getByTestId('repeats-panel').getByTestId('repeat-row');
  await rowAgain.getByTestId('repeat-edit').click();
  await expect(run.page.getByTestId('repeat-editor-unit').locator('option')).toHaveText(['jours de travail']);
  await expect(run.page.getByTestId('repeat-editor')).toContainText('Cette répétition compte en jours de travail : pour compter en jours du calendrier, utilisez « Changer la façon de compter ».');
  await run.page.keyboard.press('Escape');
  await expect(run.page.getByTestId('repeat-editor')).toHaveCount(0);

  /* ---------------------------------------------------------------- Changer la façon de compter, au clavier (dernière carte faite : J) */
  const change = rowAgain.getByTestId('repeat-mode-change');

  /* « Annuler » et Échap n'envoient rien (relance 1, R12, ecrans-5 et couverture-17) : fenêtre ouverte, autre unité et autre nombre, puis fermée — la fenêtre « Boutons et cartes qui se répètent » reste
     ouverte, la ligne ne change pas, aucune écriture de répétition ne part, l'historique et la liste des automatisations sont identiques, le focus revient au bouton de la ligne. */
  await installSpy(run.app);
  const lineBefore = `Tous les 2 jours de travail, à partir du ${fr(jm3)}`;
  await expect(rowAgain).toContainText(lineBefore);
  const seqBefore = await historySeq(run.page);
  const listBefore = JSON.stringify(await api(run.page, 'automation.list', { projectId }));
  for (const how of ['Annuler', 'Échap'] as const) {
    await tabUntilFocused(run.page, change);
    await run.page.keyboard.press('Enter');
    const opened = dialogOf(run.page, 'repeat-mode-dialog');
    await expect(opened).toBeVisible();
    await opened.getByTestId('repeat-mode-unit').selectOption('day');
    await opened.getByRole('spinbutton').fill('3');
    await expect(opened).toContainText('Les prochaines dates compteront en jours du calendrier');
    if (how === 'Annuler') {
      await tabUntilFocused(run.page, opened.getByRole('button', { name: 'Annuler', exact: true }));
      await run.page.keyboard.press('Enter');
    } else await echapSansEnregistrer(run.page); // le nombre tapé : une question d'abord
    await expect(opened, `fenêtre fermée par ${how}`).toHaveCount(0);
    await expect(dialog, `« Boutons et cartes qui se répètent » reste ouverte après ${how}`).toBeVisible();
    await expect(change, `focus rendu au bouton de la ligne après ${how}`).toBeFocused();
    await expect(rowAgain).toContainText(lineBefore);
  }
  expect(repeatWrites(await callsOf(run.app)), 'aucune écriture de répétition après « Annuler » et Échap').toEqual([]);
  expect(await historySeq(run.page)).toBe(seqBefore);
  expect(JSON.stringify(await api(run.page, 'automation.list', { projectId }))).toBe(listBefore);

  await tabUntilFocused(run.page, change);
  await run.page.keyboard.press('Enter');
  const win = dialogOf(run.page, 'repeat-mode-confirm');
  await expect(win).toBeVisible();
  await expect(win.getByTestId('repeat-mode-unit').locator('option')).toHaveText(['jours', 'semaines', 'mois', 'ans']);
  await win.getByTestId('repeat-mode-unit').selectOption('day');
  await win.getByRole('spinbutton').fill('2');
  await expect(win).toContainText(`Les prochaines dates compteront en jours du calendrier, à partir de la dernière carte faite, le ${fr(j)} : prochaine carte le ${fr(jp2)}. Les cartes déjà faites ne bougent pas.`); // J+3 en jours de travail
  await expect(win).not.toContainText('Ces dates n’ont pas donné de carte et ne seront plus proposées'); // la seule date sans carte, J−3, est avant la dernière carte faite
  // Relance 2, Q7 (essais-5) : la fenêtre s'ouvre AVEC les jours de l'équipe lus (vraie lecture `workcal.get`) : ni « n’ont pas pu être lus » ni « ne se lisent pas ».
  await expect(win).not.toContainText('n’ont pas pu être lus');
  await expect(win).not.toContainText('ne se lisent pas');
  await expect(win).toContainText('Si le bandeau du tableau propose encore « Créer aussi les cartes manquées » pour cette carte, utilisez-le d’abord : après le changement, ces dates ne seront plus créées.');
  await tabUntilFocused(run.page, win.getByTestId('repeat-mode-confirm'));
  await run.page.keyboard.press('Enter');
  await expect(win).toHaveCount(0); // attendre la fermeture de la fenêtre du geste
  await expect(change).toBeFocused(); // le focus revient au bouton de la ligne
  await expect(rowAgain).toContainText(`Tous les 2 jours, à partir du ${fr(jp2)}`);
  expect(repeatWrites(await callsOf(run.app)), 'un seul saveRepeat, celui de la confirmation').toEqual(['automation.saveRepeat']);
  void jp3;

  /* ---------------------------------------------------------------- bandeau du tableau : les dates de l'ancienne façon ne se créent plus */
  await run.page.keyboard.press('Escape'); // ferme « Boutons et cartes qui se répètent »
  await expect(run.page.getByTestId('automations-dialog')).toHaveCount(0);
  await expect(banner(run.page)).toBeVisible();
  await banner(run.page).getByTestId('automation-open-missed').click();
  await expect(banner(run.page)).toContainText('Pas créées : ces dates ne sont plus des dates de la répétition, qui a changé depuis l’ouverture du tableau (Point).');
  expect((await items(run.page, projectId)).filter((i) => i.title === 'Point')).toHaveLength(1);

  /* ---------------------------------------------------------------- relancer : aucune carte créée à l'ouverture */
  run = await reopen(s, 'Cadence cartes', run.app);
  sameDay(j);
  await expect(banner(run.page)).toBeHidden();
  expect((await items(run.page, projectId)).filter((i) => i.title === 'Point')).toHaveLength(1);

  /* ---------------------------------------------------------------- Journal : le résumé, sans date */
  await rubrique(run.page, 'Journal');
  const line = run.page.locator('tbody tr').filter({ hasText: 'Carte qui se répète : compte désormais en jours du calendrier' }).first();
  await expect(line).toBeVisible();
  const subject = line.locator('td').nth(4); // le sujet : le genre de l'élément puis le résumé ; ni l'horodatage ni la colonne de l'action
  await expect(subject).toContainText('Carte qui se répète : compte désormais en jours du calendrier');
  await expect(subject).not.toContainText(fr(jp2));
  await expect(subject).not.toContainText(jp2);
  await expect(subject).not.toContainText('à partir du');
  await run.app.close();
});

test('échéance qui se répète « tous les 2 jours de travail » : la cadence se choisit avant la case ; cocher « Terminé » avance de 2 jours de travail', async () => {
  test.setTimeout(420_000 + MIDNIGHT_WAIT);
  const j = await stableToday();
  const [jp1, jp4] = [1, 4].map((n) => addDays(j, n)) as [string, string];
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Cadence échéance', 0);
  await page.setViewportSize({ width: 1280, height: 813 });
  await api(page, 'workcal.setTeam', cadenceCalendars(j).team);
  await api(page, 'items.create', { projectId, typeKey: 'carte', title: 'Rapport', fields: { echeance: jp1 } });
  await expect(page.locator('.kanban-card', { hasText: 'Rapport' })).toHaveCount(1);

  const section = await openFiche(page, 'Rapport');
  // La cadence est choisie AVANT de cocher « Répéter l’échéance » ; mêmes data-testid.
  await expect(section.getByTestId('due-repeat-unit').locator('option')).toHaveText(['jours', 'jours de travail', 'semaines', 'semaines, jours choisis', 'mois', 'mois, un jour de la semaine', 'ans']);
  /* Nombre invalide (relance 1, R3) : 0 n'est jamais remplacé par 1 — la case est grisée, la phrase des nombres est dite, aucune série n'est créée. */
  await installSpy(app);
  const toggle = section.getByTestId('due-repeat-toggle');
  await section.getByTestId('due-repeat-every').fill('0');
  await section.getByTestId('due-repeat-unit').selectOption('workday');
  await expect(toggle).toBeDisabled();
  await expect(section.getByTestId('due-repeat-every-why')).toHaveText(RULE_EVERY_MESSAGE);
  await toggle.click({ force: true }).catch(() => undefined); // une case grisée ne se coche pas, même forcée
  await expect(toggle).not.toBeChecked();
  expect(repeatWrites(await callsOf(app)), 'aucun setDueRepeat avec un nombre invalide').toEqual([]);
  expect((await api<{ dueRepeats: unknown[] }>(page, 'automation.list', { projectId })).dueRepeats).toHaveLength(0);
  await section.getByTestId('due-repeat-every').fill('2');
  await expect(toggle).toBeEnabled();
  await expect(section.getByTestId('due-repeat-every-why')).toHaveCount(0);
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect(section.getByTestId('due-repeat-summary')).toHaveText('Tous les 2 jours de travail');
  expect(repeatWrites(await callsOf(app))).toEqual(['automation.setDueRepeat']);
  await page.keyboard.press('Escape');
  await expect(section).toHaveCount(0);

  await page.locator('.kanban-card', { hasText: 'Rapport' }).getByTestId('kanban-done-box').click();
  sameDay(j);
  const message = page.getByTestId('due-repeat-layer').getByTestId('automation-message-text');
  await expect(message).toContainText(`Échéance avancée au ${fr(jp4)} (2 jours de travail après la précédente, jours de l’équipe).`); // J+3 en jours du calendrier
  const next = (await items(page, projectId)).filter((i) => i.title === 'Rapport' && i.fields.echeance === jp4);
  expect(next).toHaveLength(1);
  await app.close();
});

test('échéance qui se répète : « Changer la façon de compter… » (jours du calendrier → jours de travail), l’échéance de la carte ne bouge pas, la prochaine avance compte en jours de travail', async () => {
  test.setTimeout(420_000 + MIDNIGHT_WAIT);
  const j = await stableToday();
  const [jp1, jp4] = [1, 4].map((n) => addDays(j, n)) as [string, string];
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Cadence changement', 0);
  await page.setViewportSize({ width: 1280, height: 813 });
  await api(page, 'workcal.setTeam', cadenceCalendars(j).team);
  const bilan = await api<Item>(page, 'items.create', { projectId, typeKey: 'carte', title: 'Bilan', fields: { echeance: jp1 } });
  await expect(page.locator('.kanban-card', { hasText: 'Bilan' })).toHaveCount(1);

  const section = await openFiche(page, 'Bilan');
  await section.getByTestId('due-repeat-every').fill('2');
  await section.getByTestId('due-repeat-unit').selectOption('day');
  const toggle = section.getByTestId('due-repeat-toggle');
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect(section.getByTestId('due-repeat-summary')).toHaveText('Tous les 2 jours');

  const change = section.getByTestId('due-mode-change');

  /* Carte dont l'échéance a été vidée (relance 1, R2) : le geste est grisé et la phrase dit quoi faire ; l'échéance rendue, il redevient actif. */
  const needsDate = 'Donnez d’abord une échéance à la carte : la répétition part de cette date.';
  await expect(change).toBeEnabled();
  await expect(section).not.toContainText(needsDate);
  const bilanNow = (await items(page, projectId)).find((i) => i.id === bilan.id)!;
  const cleared = await api<Item>(page, 'items.update', { id: bilan.id, rev: bilanNow.rev, fields: { echeance: null } });
  await expect(change).toBeDisabled();
  await expect(section).toContainText(needsDate);
  await api(page, 'items.update', { id: bilan.id, rev: cleared.rev, fields: { echeance: jp1 } });
  await expect(change).toBeEnabled();
  await expect(section).not.toContainText(needsDate);

  /* « Annuler » et Échap n'envoient rien : fenêtre fermée, la fiche reste ouverte, la série est inchangée, aucun setDueRepeat, focus rendu au bouton. */
  await installSpy(app);
  const seqBefore = await historySeq(page);
  const listBefore = JSON.stringify(await api(page, 'automation.list', { projectId }));
  for (const how of ['Annuler', 'Échap'] as const) {
    await tabUntilFocused(page, change);
    await page.keyboard.press('Enter');
    const opened = dialogOf(page, 'due-mode-dialog');
    await expect(opened).toBeVisible();
    await opened.getByTestId('due-mode-unit').selectOption('workday');
    await opened.getByRole('spinbutton').fill('3');
    await expect(opened).toContainText('La prochaine échéance comptera en jours de travail');
    if (how === 'Annuler') {
      await tabUntilFocused(page, opened.getByRole('button', { name: 'Annuler', exact: true }));
      await page.keyboard.press('Enter');
    } else await echapSansEnregistrer(page);
    await expect(opened, `fenêtre fermée par ${how}`).toHaveCount(0);
    await expect(section, `la fiche reste ouverte après ${how}`).toBeVisible();
    await expect(change, `focus rendu au bouton après ${how}`).toBeFocused();
    await expect(section.getByTestId('due-repeat-summary')).toHaveText('Tous les 2 jours');
  }
  expect(repeatWrites(await callsOf(app)), 'aucune écriture de répétition après « Annuler » et Échap').toEqual([]);
  expect(await historySeq(page)).toBe(seqBefore);
  expect(JSON.stringify(await api(page, 'automation.list', { projectId }))).toBe(listBefore);

  await tabUntilFocused(page, change);
  await page.keyboard.press('Enter');
  const win = dialogOf(page, 'due-mode-confirm');
  await expect(win).toBeVisible();
  await win.getByTestId('due-mode-unit').selectOption('workday');
  await win.getByRole('spinbutton').fill('2');
  await expect(win).toContainText(`La prochaine échéance comptera en jours de travail (jours de l’équipe), à partir de l’échéance de cette carte, le ${fr(jp1)}, qui ne bouge pas.`);
  await tabUntilFocused(page, win.getByTestId('due-mode-confirm'));
  await page.keyboard.press('Enter');
  await expect(win).toHaveCount(0);
  await expect(change).toBeFocused();
  await expect(section.getByTestId('due-repeat-summary')).toHaveText('Tous les 2 jours de travail');
  expect(repeatWrites(await callsOf(app)), 'un seul setDueRepeat, celui de la confirmation').toEqual(['automation.setDueRepeat']);
  // L'échéance de la carte reste J+1.
  const kept = (await items(page, projectId)).find((i) => i.id === bilan.id)!;
  expect(kept.fields.echeance).toBe(jp1);
  await page.keyboard.press('Escape');
  await expect(section).toHaveCount(0);

  await page.locator('.kanban-card', { hasText: 'Bilan' }).getByTestId('kanban-done-box').click();
  sameDay(j);
  const message = page.getByTestId('due-repeat-layer').getByTestId('automation-message-text');
  await expect(message).toContainText(`Échéance avancée au ${fr(jp4)} (2 jours de travail après la précédente, jours de l’équipe).`); // J+3 en jours du calendrier
  await app.close();
});
