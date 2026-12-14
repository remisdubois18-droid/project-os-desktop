/**
 * CAL-l sur l'application assemblée (D-183 (3) et (4), D-184 QL-5, D-177) — la charge partagée du portefeuille compte un projet emprunté avec les jours portés par le prêt, comme son
 * onglet « Charge » ; la capacité reste celle de l'espace. **Deux applications Electron réelles** (Paul et Marie : deux bacs à sable, deux profils, deux espaces) sur le même dossier de
 * la même machine (dialogue natif simulé comme dans `cal-pret-jours.spec.ts`). **Dit** : ni vrai dossier réseau, ni deux ordinateurs, ni Windows ; statut visé « intégré (Linux), postes simulés ».
 *
 * Au **jour réel** J, calendriers par `chargePretCalendars(J)` : W1 et W2 sont les lundis des deux semaines qui suivent celle de J. Paul : lundi à vendredi, fériés retirés, équipe fermée toute
 * la semaine W2 ; Marie : lundi à vendredi, fériés retirés, aucune fermeture. Un élément de 10 jours, de W1 au dimanche de W2, confié à Claire : avec les jours portés par le prêt (ceux de Paul)
 * 10 en W1 et 0 en W2 ; avec les seuls jours de Marie, 5 et 5. Écran de 1280×813.
 *
 * **Garde de minuit** [P, précédent CAL-j] : si l'heure locale est à 10 minutes ou moins de minuit, attendre minuit plus 5 secondes avant de calculer J ; avant chaque assertion qui dépend
 * d'aujourd'hui, vérifier que `isoToday()` vaut toujours J, sinon échec « minuit franchi pendant l'essai : rejouer ». Limite écrite : l'essai de deux applications dure plusieurs minutes (durée
 * de `cal-pret-jours.spec.ts` au dernier e2e complet, relevée à l'étape 0 du lot).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { ensureTestVault, isoToday, launch, sandbox, type Sandbox } from './app';
import { chargePretCalendars } from './helpers/cal-l-calendriers';
import { ongletProjet } from './helpers/onglets-projet';

test.describe.configure({ mode: 'serial' });

const paulBox = sandbox();
const marieBox = sandbox();
const share = join(paulBox.root, 'partage');

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const section = (page: Page, name: string) => nav(page).getByRole('button', { name, exact: true });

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

async function stableToday(): Promise<string> {
  const now = new Date();
  const untilMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
  if (untilMidnight <= 10 * 60_000) await new Promise((r) => setTimeout(r, untilMidnight + 5_000));
  return isoToday();
}
/** Attente maximale de la garde de minuit de `stableToday` (10 minutes + 5 secondes) : comprise dans le délai de l’essai, pour que la garde ne consomme pas le temps de l’essai. */
const MIDNIGHT_WAIT = 10 * 60_000 + 5_000;
const sameDay = (j: string): void => {
  if (isoToday() !== j) throw new Error('minuit franchi pendant l’essai : rejouer');
};

test('charge partagée d’un projet emprunté : chez Marie, 10 et 0 comme dans son onglet « Charge » (jours portés), jours de son espace sous le nom ; chez Paul, l’étiquette du départ', async () => {
  test.setTimeout(540_000 + MIDNIGHT_WAIT);
  mkdirSync(share, { recursive: true });
  const j = await stableToday();
  const cal = chargePretCalendars(j);
  const [w1, w2] = [cal.w1, cal.w2];
  const end = addDays(w2, 6); // dimanche de W2
  const until = addDays(w2, 20);
  const paul = await launch(paulBox);
  const marie = await launch(marieBox);
  try {
    /* ------------------------------------------------------------------ Paul : projet, élément de 10 jours, l'étiquette du départ avant tout réglage */
    const p = paul.page;
    await p.setViewportSize({ width: 1280, height: 813 });
    await createSpace(p, paulBox, 'Espace de Paul', 'Paul');
    await ensureTestVault(p);
    await invoke(p, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
    const project = await invoke(p, 'projects.create', { name: 'Déménagement', code: 'DEM', methodKey: 'exemple.simple_pilotage', fields: {} });
    await invoke(p, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Migration des postes', fields: { responsable: 'Claire', charge: 10, debut: w1, echeance: end } });
    await p.getByRole('button', { name: 'Projets', exact: true }).click();
    await p.getByRole('button', { name: 'Déménagement' }).first().click();
    await ongletProjet(p, 'Charge', { exact: true });
    const paulClaire = p.locator('tr[data-resource="Claire"]');
    expect.soft(await paulClaire.locator('[data-finance="jours-ressource"]').textContent(), 'étiquette du départ chez Paul').toBe('lundi à vendredi hors fériés, jours de départ'); // aucun réglage encore (soft : le montage continue jusqu’à Marie)

    /* ------------------------------------------------------------------ Paul règle ses jours (W2 fermée), puis prête à Marie */
    await invoke(p, 'workcal.setTeam', cal.paul);
    await expect(paulClaire.locator(`td[data-period="${w1}"]`)).toContainText('10 j');
    sameDay(j);
    await chooseSharedFolder(paul.app, p);
    await section(p, 'Partage de projets').click();
    await p.getByLabel('Projet à donner').selectOption({ label: 'Déménagement (DEM)' });
    await p.getByLabel('À qui ? (facultatif)').fill('Marie');
    await p.getByLabel(/Jusqu’au/).fill(until);
    await p.getByRole('button', { name: 'Voir ce qui voyage' }).click();
    await expect(p.locator('#relay-give-preview')).toContainText('les jours de travail de votre équipe');
    await p.getByRole('button', { name: 'Donner le projet' }).click();
    await p.getByRole('dialog').getByRole('button', { name: 'Garder ce nom' }).click();
    await expect(p.locator('#relay-give-result')).toContainText('Le projet « Déménagement » est donné à Marie');

    /* ------------------------------------------------------------------ Marie : ses propres jours (aucune fermeture), elle reprend */
    const m = marie.page;
    await m.setViewportSize({ width: 1280, height: 813 });
    await createSpace(m, marieBox, 'Espace de Marie', 'Marie');
    await ensureTestVault(m);
    await invoke(m, 'workcal.setTeam', cal.marie);
    await chooseSharedFolder(marie.app, m);
    await section(m, 'Partage de projets').click();
    await m.getByRole('button', { name: 'Actualiser' }).click();
    await m.getByRole('button', { name: 'Voir ce que contient le fichier du projet Déménagement' }).click();
    await recognizeOnScreen(m);
    await m.getByRole('button', { name: 'Reprendre', exact: true }).click();
    await m.getByRole('dialog').getByRole('button', { name: 'Garder ce nom' }).click();
    await expect(m.locator('#sharing-create-result')).toContainText('Le projet « Déménagement » est repris sur ce poste');
    // Le produit pose le focus sur le résultat un instant après l’avoir affiché : Tab ne part du résultat qu’une fois ce focus posé (avant, il part du haut de la page).
    await expect(m.locator('#sharing-create-result')).toBeFocused();
    await m.keyboard.press('Tab');
    await expect(m.getByRole('button', { name: 'Ouvrir le projet', exact: true })).toBeFocused();
    await m.keyboard.press('Enter');
    await expect(m.getByRole('heading', { name: 'Déménagement', level: 1 })).toBeVisible();

    // Son onglet « Charge » : jours portés par le prêt → 10 en W1 et 0 en W2.
    await ongletProjet(m, 'Charge', { exact: true });
    const marieClaire = m.locator('tr[data-resource="Claire"]');
    await expect(marieClaire.locator(`td[data-period="${w1}"]`)).toContainText('10 j');
    await expect(marieClaire.locator(`td[data-period="${w2}"]`)).not.toContainText('5 j');

    // Charge partagée du portefeuille : la même charge, par semaine ; l'explication du projet emprunté.
    await m.getByRole('button', { name: 'Portefeuille', exact: true }).click();
    await m.getByRole('tab', { name: 'Charge partagée' }).click();
    const shared = m.locator('[data-portfolio="charge"]');
    const sClaire = shared.locator('tr[data-resource="Claire"]');
    await expect(sClaire.locator(`td[data-period="${w1}"]`)).toContainText('10 j');
    await expect(sClaire.locator(`td[data-period="${w2}"]`)).not.toContainText('5 j');
    // Sous le nom : les jours de l’espace de Marie (son équipe), jamais « jours du projet » (l’étiquette de l’onglet « Charge » avec les jours portés).
    await expect(sClaire.locator('[data-portfolio="jours-ressource"]')).toHaveText('jours de l’équipe');
    // La phrase est dans le bloc replié « Règles de calcul » : cachée d’office, visible une fois le bloc ouvert au clavier (focus sur le résumé, Entrée).
    const phrase = shared
      .locator('details.portfolio-rules li')
      .filter({ hasText: 'Projet emprunté « Déménagement » : sa charge est répartie avec les jours de travail portés par le prêt, comme dans son onglet « Charge » ; les jours dits sous chaque nom sont ceux de votre espace : ils réduisent la capacité partagée de chaque période, pas la charge de ce projet.' });
    await expect(phrase).toHaveCount(1);
    await expect(phrase).toBeHidden();
    await shared.locator('details.portfolio-rules > summary', { hasText: 'Règles de calcul' }).focus();
    await m.keyboard.press('Enter');
    await expect(phrase).toBeVisible();
    sameDay(j);
  } finally {
    await marie.app.close();
    await paul.app.close();
  }
});
