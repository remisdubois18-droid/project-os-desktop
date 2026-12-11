/**
 * Situation 33 du mandat D-288 (S33-a, tranche X-F2) sur le produit assemblé : un nouvel agent reprend le dossier **au clavier seul**. Depuis
 * « Mon travail », il retrouve ses décisions à prendre, l'objet bloquant (le prédécesseur en retard d'un jalon) et l'action suivante, puis agit :
 *  - erreur : une décision incomplète ne peut pas être enregistrée ; le motif est la description accessible du bouton ;
 *  - annulation : une saisie quittée par Échap demande « Quitter sans enregistrer ? » ; « Continuer la saisie » la garde, « Abandonner les
 *    modifications » ne l'écrit pas ;
 *  - refus de droit : son compte (Valideur) ne modifie pas les éléments ; l'enregistrement refusé est dit dans une alerte, rien n'est écrit ;
 *  - geste permis : il enregistre la décision complète dont il est le décideur.
 * Chaque contrôle est atteint par Tab (`tabUntilFocused` échoue si un contrôle est hors de l'ordre de tabulation), activé par Entrée ou
 * Espace : aucun clic. Noms accessibles et ordre de tabulation vérifiés ; ce qu'un lecteur d'écran dit réellement n'est pas essayé (aucun
 * lecteur d'écran sous Linux) : à qualifier sur un poste Windows avec NVDA ou Narrateur.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays } from '../../src/core/domain/dates';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin/simple-1.3.0';
import { isoToday, launch, sandbox, sansCodeSurCePoste } from './app';
import { tabUntilFocused } from './helpers/keyboard';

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

function jalonsMethod(): MethodDefinition {
  const d = structuredClone(simpleMethod_1_3_0) as MethodDefinition;
  d.key = 'exemple.jalons_clavier';
  d.version = '1.0.0';
  d.name = 'Méthode avec jalons (clavier)';
  d.objectTypes.push({
    key: 'jalon',
    label: 'Jalon',
    pluralLabel: 'Jalons',
    refPrefix: 'J',
    traits: ['milestone'],
    workflow: 'action',
    fields: [
      { key: 'date_jalon', label: 'Date', type: 'date' },
      { key: 'porteur', label: 'Responsable', type: 'person' },
    ],
    roles: { date: 'date_jalon', assignee: 'porteur' },
  } as never);
  return d;
}

let appuis = 0;
/** Atteint `cible` par Tab (jamais par un clic), puis presse `touche`. */
async function clavier(page: Page, cible: Locator, touche = 'Enter'): Promise<void> {
  appuis += await tabUntilFocused(page, cible, 120);
  await page.keyboard.press(touche);
}

/** Nom du contrôle qui a le focus (texte ou `aria-label`), pour relever l'ordre de tabulation. */
const focusName = (page: Page) =>
  page.evaluate(`(() => { const a = document.activeElement; if (!a || a === document.body) return ''; return (a.getAttribute('aria-label') || a.textContent || '').trim().replace(/\\s+/g, ' '); })()`) as Promise<string>;

test('S33-a — au clavier seul depuis « Mon travail » : décisions, objet bloquant, action suivante ; erreur, annulation, refus de droit, geste permis', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’espace').fill('Reprise au clavier');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Clavier'));
  await page.getByLabel('Votre nom').fill('Léa Martin');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Aide', exact: true }).click();

  // Dossier repris (données fictives) : une décision incomplète et une décision complète dont Nina est décideuse, une action en retard
  // dont elle est responsable, un jalon qu'elle porte, menacé par cette action.
  const today = isoToday();
  await api(page, 'methods.importDefinition', { definition: jalonsMethod() });
  const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Accueil numérique', methodKey: 'exemple.jalons_clavier', methodVersion: '1.0.0', fields: {} });
  const budget = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: projet.id, typeKey: 'decision', title: 'Valider le budget', fields: { decideur: 'Nina Roche' } });
  const prestataire = await api<{ id: string }>(page, 'items.create', { projectId: projet.id, typeKey: 'decision', title: 'Choisir le prestataire', fields: { decideur: 'Nina Roche', date_decision: addDays(today, 3) } });
  const cablage = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Livrer le câblage', fields: { responsable: 'Nina Roche', echeance: addDays(today, -4) } });
  const ouverture = await api<{ id: string }>(page, 'items.create', { projectId: projet.id, typeKey: 'jalon', title: 'Ouverture au public', fields: { date_jalon: addDays(today, 45), porteur: 'Nina Roche' } });
  await api(page, 'links.create', { projectId: projet.id, fromId: ouverture.id, toId: cablage.id, kind: 'depends_on' });
  await api(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const nina = await api<{ id: string }>(page, 'access.createAccount', { name: 'Nina Roche' });
  const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Valideur du projet', fromPreset: 'valideur' });
  await api(page, 'access.assign', { accountId: nina.id, roleId: role.id, scope: { kind: 'project', projectId: projet.id } });
  await api(page, 'access.selectAccount', { accountId: nina.id });
  await expect(page.getByTestId('current-account')).toContainText('Nina Roche');

  // Arrivée au clavier sur « Mon travail ».
  await page.locator('body').click({ position: { x: 1, y: 1 } }); // départ en haut de la page (seul geste de souris : poser le point de départ)
  await clavier(page, nav.getByRole('button', { name: 'Mon travail', exact: true }));
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ce qui me concerne' })).toHaveAttribute('aria-pressed', 'true');
  const decisions = page.locator('[data-cockpit="my-work-decisions"]');
  const jalons = page.locator('[data-cockpit="my-work-milestones"]');
  const retard = page.locator('[data-cockpit="my-work-overdue"]');
  // Noms accessibles : chaque encart est une région nommée par son titre ; chaque ligne est un bouton qui dit la référence et le titre.
  await expect(page.getByRole('region', { name: /Décisions à prendre/ })).toBeVisible();
  await expect(page.getByRole('region', { name: /Jalons à surveiller/ })).toBeVisible();
  const boutonBudget = decisions.getByRole('button', { name: /^D-\d+ Valider le budget$/ });
  const boutonPrestataire = decisions.getByRole('button', { name: /^D-\d+ Choisir le prestataire$/ });
  const boutonJalon = jalons.getByRole('button', { name: /^J-\d+ Ouverture au public$/ });
  const boutonBloquant = jalons.getByRole('button', { name: /^Prédécesseur en retard : A-\d+ Livrer le câblage$/ });
  const boutonAction = retard.getByRole('button', { name: /^A-\d+ Livrer le câblage$/ });
  await expect(decisions).toContainText('décideur : Nina Roche');
  await expect(jalons.getByRole('list', { name: /Prédécesseurs en retard de J-\d+ Ouverture au public/ })).toBeVisible();

  // Ordre de tabulation : celui de la lecture (action suivante, décisions, jalon, puis son objet bloquant).
  const ordre: string[] = [];
  await tabUntilFocused(page, page.getByRole('button', { name: 'Ce qui me concerne' }), 60);
  for (let i = 0; i < 40; i++) {
    ordre.push(await focusName(page));
    await page.keyboard.press('Tab');
  }
  const rang = (re: RegExp) => ordre.findIndex((n) => re.test(n));
  // Décisions dans l'ordre du noyau (date attendue, puis sans date) : la décision datée vient d'abord.
  const rangs = [/^A-\d+ Livrer le câblage$/, /Choisir le prestataire$/, /Valider le budget$/, /^J-\d+ Ouverture au public$/, /^Prédécesseur en retard/].map(rang);
  expect(rangs.every((r) => r >= 0), `ordre relevé : ${ordre.join(' | ')}`).toBe(true);
  expect([...rangs].sort((a, b) => a - b)).toEqual(rangs);

  // Objet bloquant : sa fiche s'ouvre au clavier, le focus entre dans la fiche ; Échap la ferme (rien de modifié).
  await expect(boutonAction).toBeVisible();
  await clavier(page, boutonBloquant);
  const fiche = page.getByRole('dialog', { name: /Livrer le câblage/ });
  await expect(fiche).toBeVisible();
  await expect(page.locator('#item-title')).toHaveValue('Livrer le câblage');
  expect(await page.evaluate(`!!document.activeElement && !!document.activeElement.closest('[role="dialog"]')`)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(fiche).toBeHidden();

  // Erreur : la décision incomplète. Le bouton d'enregistrement est désactivé, et son motif est sa description accessible.
  await clavier(page, nav.getByRole('button', { name: 'Mon travail', exact: true }));
  await clavier(page, boutonBudget);
  const ficheBudget = page.getByRole('dialog', { name: /Valider le budget/ });
  await expect(ficheBudget).toBeVisible();
  const enregistrerDecision = ficheBudget.getByRole('button', { name: 'Enregistrer la décision' });
  await expect(enregistrerDecision).toBeDisabled();
  await expect(enregistrerDecision).toHaveAccessibleDescription(/date|Date/);

  // Annulation : une saisie quittée par Échap ; « Continuer la saisie » (focus par défaut) la garde, « Abandonner » ne l'écrit pas.
  await clavier(page, ficheBudget.locator('#item-title'));
  await page.keyboard.press('End');
  await page.keyboard.type(' (révisé)');
  await expect(page.getByTestId('item-save-state')).toHaveText('Modifications non enregistrées');
  await page.keyboard.press('Escape');
  const quitter = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
  await expect(quitter).toBeVisible();
  await expect(quitter.getByRole('button', { name: 'Continuer la saisie' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(quitter).toBeHidden();
  await expect(page.getByTestId('item-save-state')).toHaveText('Modifications non enregistrées');
  await expect(ficheBudget.locator('#item-title')).toHaveValue('Valider le budget (révisé)');

  // Refus de droit : le compte Valideur ne modifie pas les éléments — l'enregistrement est refusé et dit, rien n'est écrit.
  await clavier(page, ficheBudget.getByRole('button', { name: 'Enregistrer', exact: true }));
  const alerte = ficheBudget.getByRole('alert');
  await expect(alerte).toBeVisible();
  console.log(`CLAVIER S33-a | refus dit : ${(await alerte.innerText()).replace(/\s+/g, ' ')}`);
  await page.keyboard.press('Escape');
  await expect(quitter).toBeVisible();
  await clavier(page, quitter.getByRole('button', { name: 'Abandonner les modifications' }));
  await expect(ficheBudget).toBeHidden();
  const relu = await api<{ rev: number; title: string }>(page, 'items.get', { id: budget.id });
  expect(relu.rev).toBe(budget.rev);
  expect(relu.title).toBe('Valider le budget');

  // Geste permis : la décision complète dont Nina est décideuse est enregistrée au clavier.
  await clavier(page, nav.getByRole('button', { name: 'Mon travail', exact: true }));
  await clavier(page, boutonPrestataire);
  const fichePrestataire = page.getByRole('dialog', { name: /Choisir le prestataire/ });
  await expect(fichePrestataire).toBeVisible();
  await clavier(page, fichePrestataire.getByRole('button', { name: 'Enregistrer la décision' }));
  await expect.poll(async () => (await api<{ state: string }>(page, 'items.get', { id: prestataire.id })).state).toBe('prise');
  await page.keyboard.press('Escape');
  await expect(fichePrestataire).toBeHidden();
  await clavier(page, nav.getByRole('button', { name: 'Mon travail', exact: true }));
  await expect(decisions).not.toContainText('Choisir le prestataire');
  await expect(boutonJalon).toBeVisible();

  console.log(`CLAVIER S33-a | ${appuis} appuis sur Tab, aucun clic sur un contrôle ; ordre relevé : ${ordre.slice(0, 14).join(' | ')}`);
  expect(erreurs).toEqual([]);
  await app.close();
});
