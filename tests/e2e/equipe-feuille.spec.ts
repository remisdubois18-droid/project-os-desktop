/**
 * D-547 : la feuille de secours de l'équipe dans l'application assemblée. Seule la fenêtre du système qui choisit le dossier est simulée : deux applications, un
 * vrai dossier partagé, l'ordinateur perdu et celui qui revient. Les règles entre ordinateurs sont prouvées par `tests/integration/equipe-feuille-retour.test.ts`.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { TeamActiveView, TeamOverview } from '../../src/core/contracts/api/team';
import { ensureTestVault, launch, sandbox, type Sandbox } from './app';
import { installerEquipe } from './helpers/equipe';
import { rubrique } from './helpers/espaces';
import { appelPont } from './helpers/pont';

const MOT_DE_PASSE = 'essai-chiffrement';
interface Poste {
  s: Sandbox;
  app: ElectronApplication;
  page: Page;
}
async function ouvrir(nom: string): Promise<Poste> {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.setDefaultTimeout(10_000);
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, nom));
  await page.locator('#ws-password').fill(MOT_DE_PASSE);
  await page.locator('#ws-password2').fill(MOT_DE_PASSE);
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toBeVisible();
  // La boîte d'impression du système ne s'ouvre pas en essai : ce qui s'imprimerait est relevé.
  await page.evaluate(`(() => { window.__printed = []; window.print = () => { const z = document.querySelector('[data-print-active]'); window.__printed.push(z ? z.innerText : null); }; })()`);
  return { s, app, page };
}
const fenetre = (page: Page, titre: string | RegExp) => page.getByRole('dialog', { name: titre });
const mots = async (page: Page): Promise<string[]> => {
  await expect(page.locator('[data-recovery-sheet]')).toBeVisible();
  return page.locator('[data-recovery-sheet] .recovery-words strong').allTextContents();
};
/** Recopie les trois mots demandés ; `faux` : se trompe. */
async function recopier(page: Page, feuille: readonly string[], faux = false): Promise<Locator> {
  const verifier = fenetre(page, 'Vérifiez votre feuille');
  const libelles = await verifier.locator('label').allTextContents();
  expect(libelles).toHaveLength(3);
  for (const l of libelles) {
    const n = Number(/Mot (\d+)/.exec(l)![1]);
    await verifier.locator('.form-field', { hasText: new RegExp(`^Mot ${n}\\b`) }).locator('input').fill(faux ? 'pasla' : feuille[n - 1]!);
  }
  return verifier;
}
/** Colle les mots de la feuille d'un bloc : ils se répartissent. */
async function coller(app: ElectronApplication, dans: Locator, feuille: readonly string[]): Promise<void> {
  await app.evaluate(({ clipboard }, text) => clipboard.writeText(text), feuille.map((w, i) => `${i + 1}. ${w}`).join('\n'));
  await dans.locator('[data-recovery-words] input').first().press('ControlOrMeta+v');
}

test('ordinateur perdu : la feuille imprimée fait entrer un ordinateur neuf à sa place, sur un vrai dossier partagé', async () => {
  test.setTimeout(300_000);
  const ana = await ouvrir('Ana');
  let neuf: Poste | null = null;
  try {
    const vue = (p: Poste): Promise<TeamOverview> => appelPont<TeamOverview>(p.page, 'team.overview');
    const folderPath = join(ana.s.root, 'partage');
    mkdirSync(folderPath);
    await ensureTestVault(ana.page);
    await appelPont(ana.page, 'team.create', { name: 'Projets communs', memberName: 'Ana', personId: null, deviceLabel: 'Portable', folderPath });
    await rubrique(ana.page, 'Équipe');
    const mienne = ana.page.getByTestId('team-sheet');
    await mienne.getByRole('button', { name: 'Imprimer une feuille de secours…' }).click();
    const imprimer = fenetre(ana.page, 'Imprimer une feuille de secours de l’équipe');
    await imprimer.getByLabel('Mot de passe de l’Espace de travail').fill('pas le bon');
    await imprimer.getByRole('button', { name: 'Montrer la feuille' }).click();
    await expect(imprimer).toContainText('Ce mot de passe n’ouvre pas cet Espace de travail');
    await imprimer.getByLabel('Mot de passe de l’Espace de travail').fill(MOT_DE_PASSE);
    await imprimer.getByRole('button', { name: 'Montrer la feuille' }).click();
    const feuille = await mots(ana.page);
    expect(feuille).toHaveLength(13);
    await ana.page.getByRole('button', { name: 'J’ai ma feuille' }).click();
    await (await recopier(ana.page, feuille)).getByRole('button', { name: 'Garder cette feuille' }).click();
    await expect(mienne).toContainText(/^Feuille de secours \S+, imprimée le \d\d\/\d\d\/\d{4}\./);
    // Prête une fois son contenu à l'endroit des échanges.
    await expect.poll(async () => ((await vue(ana)) as TeamActiveView).members[0]!.sheet?.ready, { timeout: 60_000 }).toBe(true);
    await expect(mienne).not.toContainText('après le prochain échange', { timeout: 15_000 });
    await ana.app.close();

    neuf = await ouvrir('Neuf');
    const { app, page } = neuf;
    await ensureTestVault(page);
    await installerEquipe(app, { 'shell.chooseDirectory': { data: folderPath } });
    await rubrique(page, 'Équipe');
    await page.getByRole('button', { name: 'J’ai une feuille de secours…' }).click();
    const revenir = fenetre(page, 'Revenir avec une feuille de secours');
    await coller(app, revenir, feuille);
    await revenir.getByLabel('Nom de cet ordinateur').fill('Poste neuf');
    await revenir.getByRole('button', { name: 'Choisir le dossier…' }).click();
    await revenir.getByRole('button', { name: 'Se servir de la feuille' }).click();
    const retour = page.getByTestId('team-rescue');
    await expect(retour).toHaveAttribute('data-step', 'choose', { timeout: 60_000 });
    await expect(retour.getByLabel(/Portable/)).toBeChecked();
    await retour.getByRole('button', { name: 'Revenir dans l’équipe' }).click();
    await expect(page.getByRole('heading', { name: 'Équipe « Projets communs »' })).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('[data-member="Ana"]')).toContainText('1 ordinateur');
    await expect(page.getByTestId('team-returns')).toContainText('Cette feuille ne sert plus : détruisez-la, puis imprimez-en une autre.');
    expect((await vue(neuf)) as TeamActiveView).toMatchObject({ admin: true, members: [{ name: 'Ana', sheet: null, devices: [{ label: 'Poste neuf', here: true }] }] });
  } finally {
    await ana.app.close().catch(() => undefined);
    await neuf?.app.close();
  }
});
