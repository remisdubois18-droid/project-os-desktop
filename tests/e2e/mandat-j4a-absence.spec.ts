/**
 * Mandat D-288, tranche j4a (S04-b, UC-09, UC-20 ; D-297, D-64) : absence datée du titulaire d'un rôle, sur l'application assemblée,
 * poste seul. Méthode publiée par l'API (comme s05 et s24a) : point « Arbitrage budgétaire » réservé au « Responsable du budget »,
 * délégataire prévu « Suppléant ». Claire attribue les rôles à l'écran (Marie Martin, Luc Petit), déclare l'absence de Marie
 * (panne : début après fin, refus dit dans la fenêtre restée ouverte), relance l'application au milieu, puis retire l'absence :
 * marquée « retirée », rien d'effacé. Dates relatives au jour de l'essai (aucune horloge injectable dans Electron).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { rubrique } from './helpers/espaces';
import { escapeRegExp } from '../helpers/texte-html';

type Json = Record<string, any>;

async function api<T = Json>(page: Page, method: string, params?: unknown): Promise<T> {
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

/** Jour local décalé, au format AAAA-MM-JJ. */
const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const fr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
/** « du 10/12 au 20/12 » ; années différentes : dates entières. */
const period = (from: string, to: string) => (from.slice(0, 4) === to.slice(0, 4) ? `du ${fr(from).slice(0, 5)} au ${fr(to).slice(0, 5)}` : `du ${fr(from)} au ${fr(to)}`);

const roles = (page: Page) => page.locator('[data-phases="roles"]');
const ligne = (page: Page, cle: string) => roles(page).locator(`tr[data-role="${cle}"]`);

async function ouvrirProjet(page: Page) {
  await rubrique(page, 'Projets');
  await page.locator('.project-card', { hasText: 'Square des Tilleuls' }).click();
  await ongletProjet(page, 'Étapes et jalons');
}

test('absence du titulaire : déclarée (panne « début après fin »), gardée après relance, retirée et marquée', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’Espace de travail').fill('Quartiers');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Quartiers'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Quartiers');

  // Méthode publiée par l'API : la méthode par phases fournie, deux rôles, le point réservé de la première étape.
  const key = 'user.amenagement_absence';
  const source = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(source, { key, version: '1.0.0', name: 'Aménagement de quartier', formatVersion: 2 });
  source.projectRoles = [{ key: 'resp_budget', label: 'Responsable du budget' }, { key: 'suppleant', label: 'Suppléant' }];
  source.phases[0].points = [{ id: 'pt_arbitrage', label: 'Arbitrage budgétaire', level: 'info', deciderRole: 'resp_budget', approval: 'reserved', delegateRoles: ['suppleant'], checks: [] }];
  await api(page, 'methods.createDraft', { key, version: '1.0.0', name: source.name, definition: source });
  await api(page, 'methods.publish', { key, version: '1.0.0' });
  await api(page, 'projects.create', { name: 'Square des Tilleuls', methodKey: key, methodVersion: '1.0.0' });

  // Rôles attribués à l'écran.
  await ouvrirProjet(page);
  await pickPerson(page.getByLabel('Personne du rôle « Responsable du budget »'), 'Marie Martin');
  await ligne(page, 'resp_budget').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(ligne(page, 'resp_budget').getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
  // Rôle non attribué : aucun bouton d'absence.
  await expect(ligne(page, 'suppleant').getByRole('button', { name: 'Absence du titulaire…' })).toHaveCount(0);
  await pickPerson(page.getByLabel('Personne du rôle « Suppléant »'), 'Luc Petit');
  await ligne(page, 'suppleant').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(ligne(page, 'suppleant').getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
  await expect(page.locator('[data-approval="holder-absence"]')).toHaveCount(0);

  // Fenêtre au clavier : Échap la referme et rend le focus au bouton.
  const ouvrir = ligne(page, 'resp_budget').getByRole('button', { name: 'Absence du titulaire…' });
  await ouvrir.focus();
  await page.keyboard.press('Enter');
  const fenetre = page.getByRole('dialog', { name: 'Absence du titulaire' });
  await expect(fenetre).toBeVisible();
  await expect(fenetre).toContainText('Absence de Marie Martin (rôle « Responsable du budget »)');
  // Délégataire montré avant l'enregistrement, jamais choisi (D-297).
  await expect(fenetre.locator('[data-role-absence="delegates"]')).toHaveText('Délégataire prévu : Luc Petit (« Suppléant »).');
  await expect(fenetre.getByLabel('Du')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(fenetre).toBeHidden();
  await expect(ouvrir).toBeFocused();

  // Panne : début après fin. Refus dit dans la fenêtre, qui reste ouverte ; rien d'écrit.
  const from = day(-1);
  const to = day(5);
  await ouvrir.click();
  await fenetre.getByLabel('Du').fill(to);
  await fenetre.getByLabel('Au').fill(from);
  await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(fenetre.getByRole('alert')).toContainText(`La date de début (${fr(to)}) est après la date de fin (${fr(from)}).`);
  await expect(fenetre).toBeVisible();
  await expect(roles(page).locator('[data-role-absences]')).toHaveCount(0);
  // Champ vidé : la phrase ne montre jamais le format technique (relance 1, C8).
  await fenetre.getByLabel('Du').fill('');
  await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(fenetre.getByRole('alert')).toHaveText(/Saisissez la date de début\./);
  // Correction : enregistrée.
  await fenetre.getByLabel('Du').fill(from);
  await fenetre.getByLabel('Au').fill(to);
  await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(fenetre).toBeHidden();
  const texte = `absence de Marie Martin ${period(from, to)} — délégataire prévu : Luc Petit (« Suppléant »)`;
  await expect(ligne(page, 'resp_budget').locator('[data-absence-state="current"]')).toHaveText(new RegExp(`^En vigueur\\s: ${escapeRegExp(texte)}`));
  await expect(page.locator('[data-approval="holder-absence"]')).toHaveText(`Absence de Marie Martin ${period(from, to)} : Luc Petit peut décider à sa place.`);
  await ongletProjet(page, 'Historique');
  await expect(page.locator('.project-history')).toContainText(`Rôle « Responsable du budget » : absence de Marie Martin ${period(from, to)}`);

  // Relance au milieu : l'absence est relue.
  await app.close();
  ({ app, page } = await launch(s));
  page.on('pageerror', (e) => erreurs.push(e.message));
  await ouvrirProjet(page);
  await expect(ligne(page, 'resp_budget').locator('[data-absence-state="current"]')).toContainText(texte);
  await expect(page.locator('[data-approval="holder-absence"]')).toContainText('Luc Petit peut décider à sa place');

  // Retrait : marquée « retirée », jamais effacée ; la note du point disparaît.
  await ligne(page, 'resp_budget').getByRole('button', { name: `Retirer l’absence de Marie Martin ${period(from, to)}` }).click();
  await expect(ligne(page, 'resp_budget').locator('[data-absence-state="withdrawn"]')).toHaveText(`Retirée : ${texte}`);
  await expect(ligne(page, 'resp_budget').getByRole('button', { name: /^Retirer l’absence/ })).toHaveCount(0);
  await expect(ligne(page, 'resp_budget').getByRole('button', { name: 'Absence du titulaire…' })).toBeFocused();
  await expect(page.locator('[data-approval="holder-absence"]')).toHaveCount(0);
  await ongletProjet(page, 'Historique');
  await expect(page.locator('.project-history')).toContainText(`Rôle « Responsable du budget » : absence de Marie Martin ${period(from, to)} retirée`);
  expect(erreurs).toEqual([]);
  await app.close();
});
