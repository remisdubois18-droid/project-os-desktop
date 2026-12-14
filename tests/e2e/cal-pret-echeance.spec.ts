/**
 * CAL-j sur l'application assemblée (D-136 Q1, Q4 (a), Q5 (a), D-181) — l'échéance d'un prêt se compte en jours de travail : chez celui qui prête avec les jours de
 * l'équipe de son poste, chez celui qui tient le projet avec les jours portés par le prêt ; la date n'est jamais déplacée, l'écran dit qu'elle tombe un jour non travaillé.
 * **Deux applications Electron réelles** (Paul et Marie : deux bacs à sable, deux profils, deux espaces) qui règlent le même dossier de la même machine (dialogue natif simulé
 * comme dans `f3-relais-projet.spec.ts`). Statut visé « intégré (Linux), postes simulés » : ni vrai dossier réseau, ni deux ordinateurs, ni Windows.
 *
 * Jour réel J (`isoToday`, jour local) ; calendriers posés autour de J par `pretCalendars(J)` (sept jours sur sept, fériés retirés pour y−1, y et y+1) : ni le jour de la
 * semaine ni un férié n'y changent rien. Paul : équipe fermée à J et à J+2 ; Marie : sept jours sur sept, aucune fermeture, aucun jour noté pour elle-même. Paul prête
 * « Déménagement » à Marie jusqu'à J+2 et « Bureau » jusqu'à J. Avec ses seuls jours, Marie compterait J et J+2 comme travaillés : la phrase serait absente.
 *
 * **Limites écrites** : le retard ne s'observe pas en e2e (l'horloge du processus principal n'est pas injectable, D-142 ; une date de fin passée est refusée) ; il est prouvé
 * en intégration. L'essai dépend de l'heure réelle près de minuit : garde de minuit (attente bornée, contrôle du jour avant chaque assertion qui dépend d'« aujourd'hui »).
 * Écran de 1280×813 ; « Prolonger » au clavier, focus rendu.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { ensureTestVault, isoToday, launch, sandbox, type Sandbox } from './app';
import { pretCalendars } from './helpers/cal-pret-calendrier';
import { tabUntilFocused } from './helpers/keyboard';

test.describe.configure({ mode: 'serial' });

const paulBox = sandbox();
const marieBox = sandbox();
const share = join(paulBox.root, 'partage');

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const section = (page: Page, name: string) => nav(page).getByRole('button', { name, exact: true });
const frDay = (iso: string): string => iso.split('-').reverse().join('/');
const activeId = (page: Page): Promise<string> => page.evaluate("document.activeElement ? document.activeElement.id : ''") as Promise<string>;
const activeLabel = (page: Page): Promise<string> =>
  page.evaluate("document.activeElement ? ((document.activeElement.getAttribute('aria-label') || document.activeElement.textContent || '').trim()) : ''") as Promise<string>;

async function invoke<T = any>(page: Page, method: string, params: unknown = {}): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} : ${r.error.message}`);
      return r.data;
    },
    [method, params] as [string, unknown],
  ) as Promise<T>;
}

async function stubChoose(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, dir) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
  }, path);
}

async function createSpace(page: Page, s: Sandbox, space: string, person: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(space);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, space));
  await page.getByLabel('Votre nom').fill(person);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(space);
}

async function chooseSharedFolder(app: ElectronApplication, page: Page): Promise<void> {
  await section(page, 'Dossier des documents').click();
  const screen = page.locator('.documents-folder');
  await expect(screen.getByRole('heading', { name: 'Dossier des documents' })).toBeVisible();
  await stubChoose(app, share);
  await screen.getByRole('button', { name: 'Choisir un dossier…' }).click();
  await expect(screen.getByRole('status')).toContainText('Réglage enregistré');
}

async function openProject(page: Page, name: string): Promise<void> {
  await section(page, 'Projets').click();
  await page.getByRole('link', { name: new RegExp(name) }).or(page.getByRole('button', { name: new RegExp(`^${name}`) })).first().click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
}

/** Garde de minuit : à 10 minutes ou moins de minuit, attendre minuit plus 5 secondes avant de calculer J (attente bornée à 10 minutes). */
async function waitPastMidnight(): Promise<void> {
  const now = new Date();
  const toMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
  if (toMidnight <= 600_000) await new Promise((resolve) => setTimeout(resolve, toMidnight + 5_000));
}
const sameDay = (day: string): void => {
  if (isoToday() !== day) throw new Error('minuit franchi pendant l’essai : rejouer');
};

/** Confirme la fenêtre « Votre nom sera dans l'historique » si elle s'ouvre (première fois de ce poste), puis attend le message de résultat qui dit `text`. */
async function confirmNameThenResult(page: Page, result: string, text: string): Promise<void> {
  const keep = page.getByRole('dialog').getByRole('button', { name: 'Garder ce nom' });
  await expect
    .poll(
      async () => {
        if (await keep.isVisible()) {
          await keep.click();
          return 'confirmé';
        }
        return ((await page.locator(result).textContent().catch(() => '')) ?? '').includes(text) ? 'fait' : 'attente';
      },
      { timeout: 30_000 },
    )
    .not.toBe('attente');
  await expect(page.locator(result)).toContainText(text);
}

/** Paul donne le projet à Marie jusqu'à `until`, par l'écran (« Voir ce qui voyage », puis « Donner le projet »), au clavier. */
async function give(page: Page, label: string, name: string, until: string, today: string): Promise<void> {
  sameDay(today);
  await section(page, 'Partage de projets').click();
  await page.getByLabel('Projet à donner').selectOption({ label });
  await page.getByLabel('À qui ? (facultatif)').fill('Marie');
  await page.getByLabel(/Jusqu’au/).fill(until);
  await tabUntilFocused(page, page.getByRole('button', { name: 'Voir ce qui voyage' }));
  await page.keyboard.press('Enter');
  await expect(page.locator('#relay-give-preview')).toContainText(`Ce qui voyage avec « ${name} »`);
  // Le produit pose le focus sur l’aperçu un instant après l’avoir affiché : le parcours au clavier part de l’aperçu, une fois ce focus posé.
  await expect(page.locator('#relay-give-preview')).toBeFocused();
  await tabUntilFocused(page, page.getByRole('button', { name: 'Donner le projet' }));
  await page.keyboard.press('Enter');
  await confirmNameThenResult(page, '#relay-give-result', `Le projet « ${name} » est donné à Marie jusqu’au ${frDay(until)}`);
}

/** Marie reprend le projet (adressé à elle : aucun motif). */
async function take(page: Page, name: string): Promise<void> {
  await section(page, 'Partage de projets').click();
  // Après une première reprise, l'écran garde le détail du fichier : retour à la liste.
  const back = page.getByRole('button', { name: 'Retour à la liste' });
  if (await back.isVisible().catch(() => false)) await back.click();
  await page.getByRole('button', { name: 'Actualiser' }).click();
  await page.getByRole('button', { name: `Voir ce que contient le fichier du projet ${name}` }).click();
  await expect(page.getByRole('heading', { name, level: 2 })).toBeVisible();
  const recognize = page.getByRole('button', { name: 'Reconnaître cette personne' });
  if (await recognize.isVisible().catch(() => false)) {
    await recognize.click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'C’est bien cette personne' }).click();
    await expect(dialog).toBeHidden();
  }
  const reprendre = page.getByRole('button', { name: 'Reprendre', exact: true });
  await tabUntilFocused(page, reprendre);
  await page.keyboard.press('Enter');
  await confirmNameThenResult(page, '#sharing-create-result', `Le projet « ${name} » est repris sur ce poste`);
}

const rowOf = (page: Page, name: string) => page.getByRole('list', { name: 'Prêts et dons de ce poste' }).getByRole('listitem').filter({ hasText: name });

test('l’échéance d’un prêt se compte avec les jours de l’équipe chez Paul et les jours portés chez Marie ; « tombe un jour non travaillé » ; Prolonger', async () => {
  test.setTimeout(480_000 + 600_000);
  mkdirSync(share, { recursive: true });
  await waitPastMidnight();
  const today = isoToday();
  const [j2, j3] = [2, 3].map((n) => addDays(today, n)) as [string, string];
  const calendars = pretCalendars(today);
  const paul = await launch(paulBox);
  const marie = await launch(marieBox);
  try {
    /* ------------------------------------------------------------------ Paul : ses jours, deux projets, deux prêts */
    const p = paul.page;
    await p.setViewportSize({ width: 1280, height: 813 });
    await createSpace(p, paulBox, 'Espace de Paul', 'Paul');
    await ensureTestVault(p);
    await invoke(p, 'workcal.setTeam', calendars.paul);
    await invoke(p, 'projects.create', { name: 'Déménagement', code: 'DEM', methodKey: 'builtin.simple' });
    await invoke(p, 'projects.create', { name: 'Bureau', code: 'BUR', methodKey: 'builtin.simple' });
    await chooseSharedFolder(paul.app, p);
    await give(p, 'Déménagement (DEM)', 'Déménagement', j2, today);
    await give(p, 'Bureau (BUR)', 'Bureau', today, today);

    // Chez Paul, la liste dit que la date tombe un jour non travaillé (jours de l'équipe) ; la date n'est jamais déplacée.
    sameDay(today);
    await section(p, 'Partage de projets').click();
    await expect(rowOf(p, 'Déménagement')).toContainText(`À rendre le ${frDay(j2)} : tombe un jour non travaillé (jours de l’équipe)`);
    await expect(rowOf(p, 'Bureau')).toContainText('À rendre aujourd’hui : tombe un jour non travaillé (jours de l’équipe)');
    await expect(rowOf(p, 'Déménagement')).toContainText(`jusqu’au ${frDay(j2)}`);
    // Le bandeau de « Bureau » le dit à partir du jour de l'échéance.
    await openProject(p, 'Bureau');
    await expect(p.getByRole('note', { name: 'Partage de ce projet' })).toContainText(`Chez Marie jusqu’au ${frDay(today)}. À rendre aujourd’hui : tombe un jour non travaillé (jours de l’équipe)`);

    /* ------------------------------------------------------------------ Marie : ses jours (aucun noté pour elle), elle reprend les deux */
    const m = marie.page;
    await m.setViewportSize({ width: 1280, height: 813 });
    await createSpace(m, marieBox, 'Espace de Marie', 'Marie');
    await ensureTestVault(m);
    await invoke(m, 'workcal.setTeam', calendars.marie);
    await chooseSharedFolder(marie.app, m);
    await take(m, 'Déménagement');
    await take(m, 'Bureau');

    sameDay(today);
    await section(m, 'Partage de projets').click();
    await expect(rowOf(m, 'Déménagement')).toContainText(`À rendre le ${frDay(j2)} : tombe un jour non travaillé (jours du projet)`);
    await expect(rowOf(m, 'Bureau')).toContainText('À rendre aujourd’hui : tombe un jour non travaillé (jours du projet)');
    await openProject(m, 'Bureau');
    await expect(m.getByRole('note', { name: 'Partage de ce projet' })).toContainText('À rendre aujourd’hui : tombe un jour non travaillé (jours du projet)');

    /* ------------------------------------------------------------------ Marie prolonge « Déménagement » à J+3, au clavier */
    sameDay(today);
    await section(m, 'Partage de projets').click();
    const extend = m.getByRole('button', { name: 'Prolonger le prêt du projet Déménagement' });
    await tabUntilFocused(m, extend);
    await m.keyboard.press('Enter');
    const dlg = m.getByRole('dialog');
    await expect(dlg.getByRole('heading', { name: 'Prolonger le prêt du projet Déménagement' })).toBeVisible();
    await m.keyboard.press('Escape');
    await expect(dlg).toBeHidden();
    await expect.poll(() => activeLabel(m)).toBe('Prolonger le prêt du projet Déménagement');
    await m.keyboard.press('Enter');
    await dlg.getByLabel('Nouvelle date de fin').fill(j3);
    await tabUntilFocused(m, dlg.getByRole('button', { name: 'Prolonger', exact: true }));
    await m.keyboard.press('Enter');
    await expect(dlg).toBeHidden();
    await expect(m.locator('#relay-result')).toContainText(`prolongé jusqu’au ${frDay(j3)} sur ce poste`);
    await expect.poll(() => activeId(m)).toBe('relay-result');
    sameDay(today);
    // J+3 est travaillé : la ligne dit la date, sans « tombe un jour non travaillé ».
    await expect(rowOf(m, 'Déménagement')).toContainText(`À rendre le ${frDay(j3)}`);
    await expect(rowOf(m, 'Déménagement')).not.toContainText('tombe un jour non travaillé');
    // La ligne de Paul garde sa date (Prolonger est propre au poste).
    await section(p, 'Partage de projets').click();
    await expect(rowOf(p, 'Déménagement')).toContainText(`À rendre le ${frDay(j2)} : tombe un jour non travaillé (jours de l’équipe)`);
  } finally {
    await marie.app.close();
    await paul.app.close();
  }
});
