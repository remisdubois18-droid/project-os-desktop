/**
 * CAL-i sur l'application assemblée (D-136 Q5 (a), D-177) — les jours de travail voyagent avec un projet prêté, avec **deux applications Electron réelles**
 * (Paul et Marie : deux bacs à sable, deux profils, deux espaces) qui règlent le même dossier de la même machine (dialogue natif simulé comme dans
 * `f3-relais-projet.spec.ts`). **Dit** : ni vrai dossier réseau, ni deux ordinateurs, ni Windows ; statut visé « intégré (Linux), postes simulés ».
 *
 * L'essai part du **jour réel** et pose lui-même son calendrier autour de ce jour (sept jours sur sept, fériés retirés pour y−1, y et y+1) : ni le jour de la semaine
 * ni un férié n'y changent rien, et l'attendu est écrit d'après ce calendrier. Paul : équipe fermée à J+1 et J+2 ; Claire (sans compte) absente à J+3 ; sa carte, confiée à
 * Claire, est due à J+5. Marie : sept jours sur sept, aucune fermeture, aucun jour noté pour elle-même.
 *
 * Avec les jours portés par le prêt, J, J+4 et J+5 comptent : « dans 3 jours de travail », 2 jours de travail après aujourd'hui, donc proche (`SOON_DAYS` = 3). Avec les seuls
 * jours de Marie : 6 jours, dont 5 après aujourd'hui, pas proche. Écran de 1280×813, clavier seul pour « Voir ce qui voyage », le bandeau et sa liste de dates.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { frenchHolidays } from '../../src/core/domain/public-holidays';
import { ensureTestVault, isoToday, launch, sandbox, type Sandbox } from './app';
import { tabUntilFocused } from './helpers/keyboard';

test.describe.configure({ mode: 'serial' });

const METROPOLE_KEYS = frenchHolidays(2000).map((h) => h.key);
const paulBox = sandbox();
const marieBox = sandbox();
const share = join(paulBox.root, 'partage');

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const section = (page: Page, name: string) => nav(page).getByRole('button', { name, exact: true });
const frDay = (iso: string): string => iso.split('-').reverse().join('/');
const SEVEN = { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' as const }))], anchor: null };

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

async function recognizeOnScreen(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Reconnaître cette personne' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'C’est bien cette personne' }).click();
  await expect(dialog).toBeHidden();
}

/** Le calendrier posé par l'essai : sept jours sur sept, aucun férié retenu. */
const holidaysOff = (year: number) => [year - 1, year, year + 1].flatMap((y) => METROPOLE_KEYS.map((key) => ({ year: y, key })));

test('un projet prêté se compte avec les jours portés par le prêt : dates montrées avant le prêt, bandeau et liste de dates chez Marie, rappels en jours de travail', async () => {
  test.setTimeout(480_000);
  mkdirSync(share, { recursive: true });
  const today = isoToday();
  const year = Number(today.slice(0, 4));
  const [j1, j2, j3, j5, j20] = [1, 2, 3, 5, 20].map((n) => addDays(today, n)) as [string, string, string, string, string];
  const paul = await launch(paulBox);
  const marie = await launch(marieBox);
  try {
    /* ------------------------------------------------------------------ Paul : ses jours, son projet, « Voir ce qui voyage » */
    const p = paul.page;
    await p.setViewportSize({ width: 1280, height: 813 });
    await createSpace(p, paulBox, 'Espace de Paul', 'Paul');
    await ensureTestVault(p);
    await invoke(p, 'workcal.setTeam', { rhythm: SEVEN, closed: [{ from: j1, to: j2, part: 'day' }], worked: [], alsaceMoselle: false, holidaysOff: holidaysOff(year) });
    await invoke(p, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [{ from: j3, to: j3, part: 'day' }], worked: [] });
    const project = await invoke(p, 'projects.create', { name: 'Déménagement', code: 'DEM', methodKey: 'builtin.simple' });
    await invoke(p, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Commander les licences', fields: { echeance: j5, responsable: 'Claire' } });
    await chooseSharedFolder(paul.app, p);
    await section(p, 'Partage de projets').click();
    await p.getByLabel('Projet à donner').selectOption({ label: 'Déménagement (DEM)' });
    await p.getByLabel('À qui ? (facultatif)').fill('Marie');
    // Sans date de fin : don définitif, rien ne voyage.
    await tabUntilFocused(p, p.getByRole('button', { name: 'Voir ce qui voyage' }));
    await p.keyboard.press('Enter');
    await expect(p.locator('#relay-give-preview')).toContainText('Aucun jour de travail ne voyage avec un don définitif.');
    // Avec une date de fin à J+20 : prêt, la phrase cite Claire et la liste repliable montre J+1, J+2 et J+3.
    await p.getByLabel(/Jusqu’au/).fill(j20);
    await tabUntilFocused(p, p.getByRole('button', { name: 'Voir ce qui voyage' }));
    await p.keyboard.press('Enter');
    const preview = p.locator('#relay-give-preview');
    await expect(preview).toContainText('les jours et le rythme de travail de Claire');
    await expect(preview).toContainText('dates seules, sans motif');
    await expect(preview).toContainText('toute personne qui lit le dossier partagé peut les lire');
    const dates = preview.locator('details.sharing-dates');
    // Le produit pose le focus sur l’aperçu un instant après l’avoir affiché : le parcours au clavier part de l’aperçu, une fois ce focus posé.
    await expect(preview).toBeFocused();
    await tabUntilFocused(p, dates.locator('summary'));
    await p.keyboard.press('Enter');
    await expect(dates).toHaveAttribute('open', '');
    for (const d of [j1, j2, j3]) await expect(dates).toContainText(frDay(d));
    await tabUntilFocused(p, p.getByRole('button', { name: 'Donner le projet' }));
    await p.keyboard.press('Enter');
    const nameDialog = p.getByRole('dialog');
    await nameDialog.getByRole('button', { name: 'Garder ce nom' }).click();
    await expect(p.locator('#relay-give-result')).toContainText(`Le projet « Déménagement » est donné à Marie jusqu’au ${frDay(j20)}`);

    /* ------------------------------------------------------------------ Marie : ses jours (aucun noté pour elle), elle reprend */
    const m = marie.page;
    await m.setViewportSize({ width: 1280, height: 813 });
    await createSpace(m, marieBox, 'Espace de Marie', 'Marie');
    await ensureTestVault(m);
    await invoke(m, 'workcal.setTeam', { rhythm: SEVEN, closed: [], worked: [], alsaceMoselle: false, holidaysOff: holidaysOff(year) });
    await chooseSharedFolder(marie.app, m);
    await section(m, 'Partage de projets').click();
    await m.getByRole('button', { name: 'Actualiser' }).click();
    await m.getByRole('button', { name: 'Voir ce que contient le fichier du projet Déménagement' }).click();
    await recognizeOnScreen(m);
    const take = m.getByRole('button', { name: 'Reprendre', exact: true });
    await tabUntilFocused(m, take);
    await m.keyboard.press('Enter');
    const md = m.getByRole('dialog');
    await md.getByRole('button', { name: 'Garder ce nom' }).click();
    await expect(m.locator('#sharing-create-result')).toContainText('Le projet « Déménagement » est repris sur ce poste');
    // Le produit pose le focus sur le résultat un instant après l’avoir affiché : Tab ne part du résultat qu’une fois ce focus posé (avant, il part du haut de la page).
    await expect(m.locator('#sharing-create-result')).toBeFocused();
    await m.keyboard.press('Tab');
    await expect(m.getByRole('button', { name: 'Ouvrir le projet', exact: true })).toBeFocused();
    await m.keyboard.press('Enter');
    await expect(m.getByRole('heading', { name: 'Déménagement', level: 1 })).toBeVisible();

    // Le bandeau dit que le projet compte avec les jours portés par le prêt ; ouverte au clavier, la liste montre J+1, J+2 et J+3.
    const banner = m.getByRole('note', { name: 'Partage de ce projet' });
    await expect(banner).toContainText('Ce projet compte avec les jours de travail portés par le prêt de Paul, en lecture seule.');
    const carried = banner.locator('details.sharing-dates');
    await tabUntilFocused(m, carried.locator('summary'));
    await m.keyboard.press('Enter');
    await expect(carried).toHaveAttribute('open', '');
    await expect(carried.locator('summary')).toHaveText('Dates portées par ce prêt');
    for (const d of [j1, j2, j3]) await expect(carried).toContainText(frDay(d));
    await expect(carried.locator('input, textarea, select, button')).toHaveCount(0); // lecture seule

    // Rappels : J, J+4 et J+5 comptent (J+1, J+2 fermés chez Paul, J+3 Claire absente) → « dans 3 jours de travail » ; la carte est « proche » (2 jours de travail après aujourd'hui).
    const button = m.getByTestId('reminders-button');
    await tabUntilFocused(m, button);
    await m.keyboard.press('Enter');
    const panel = m.getByTestId('reminders-panel');
    await expect(panel.locator('[data-group="soon"]').getByRole('button', { name: /Commander les licences/ })).toContainText('dans 3 jours de travail');
    await expect(panel).toContainText('compté avec les jours de travail portés par le prêt');
  } finally {
    await marie.app.close();
    await paul.app.close();
  }
});
