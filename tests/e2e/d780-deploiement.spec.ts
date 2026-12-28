/**
 * D-779 à D-781 (UC-11, UC-15, UC-16), sur le produit construit : un déploiement par vagues de bout en bout. Le Studio ajoute la grille ; dans un
 * projet, la personne colle des lignes, les range dans une vague, note une étape sur plusieurs à la fois, signale un blocage avec sa raison, le
 * lève, termine la vague, lit la courbe et exporte. Puis une tâche dont tous les sous-éléments sont finis se propose à terminer.
 */
import { expect, test, type Page } from '@playwright/test';
import { BUILTIN_METHODS, simpleMethod } from '../../src/core/methods/builtin';
import { addDays } from '../../src/core/domain/dates';
import { withRecommendedRollout } from '../../src/core/rollout';
import { isoToday, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { tousLesProjets } from './helpers/projets-filtre';
import { ouvrirReglagesSiEditeur } from './helpers/studio-reglages';
import { api, setupFree } from './helpers/t6-colonnes';

type ItemLite = { id: string; ref: string; title: string; rev: number; state: string; fields: Record<string, unknown> };
const theme = (page: Page, name: 'light' | 'dark') => page.evaluate(`document.documentElement.setAttribute('data-theme', '${name}')`);

async function images(page: Page, name: string, label: string): Promise<void> {
  await shot(page, `${name}-clair`);
  await lisibleClairEtSombre(page, label);
  await theme(page, 'dark');
  await shot(page, `${name}-sombre`);
  await theme(page, 'light');
}

test('Studio : la grille part de l’exemple, ses étapes se renomment, s’ajoutent et se déplacent', async () => {
  const { app, page } = await setupFree(sandbox(), 'Point de départ', 0, false, /Méthode simple/, 'action');
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: 'Créer une méthode vide' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom de la méthode').fill('Méthode terrain');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  const insert = page.getByTestId('rollout-studio');
  await insert.locator('summary').click();
  await insert.getByRole('button', { name: 'Partir de l’exemple recommandé' }).click();
  await expect(insert.locator('.rollout-studio-steps li')).toHaveCount(4);
  await insert.getByLabel('Nouvelle étape').fill('Formation');
  await insert.getByRole('button', { name: 'Ajouter l’étape' }).click();
  await insert.getByRole('button', { name: 'Monter « Formation »' }).click();
  await insert.getByLabel('Nom de l’étape 1').fill('Visite');
  await insert.getByLabel('Nom de l’étape 1').blur();
  const names = insert.locator('.rollout-studio-steps input');
  await expect.poll(() => names.evaluateAll((els) => els.map((e) => (e as unknown as { value: string }).value))).toEqual(['Visite', 'Installation', 'Vérification', 'Formation', 'Mise en service']);
  await insert.getByRole('button', { name: 'Ajouter une grille…' }).click();
  await insert.getByLabel('Partir de').selectOption('inventaire');
  await insert.getByRole('button', { name: 'Ajouter la grille' }).click();
  await expect(insert.locator('[data-rollout-grid]')).toHaveCount(2);
  await insert.scrollIntoViewIfNeeded();
  await images(page, 'd779-studio', 'Réglage du déploiement');
  await app.close();
});

test('déploiement : lignes collées, vague, étape à plusieurs, blocage, fin de vague, courbe, tableau de bord ; parent à terminer', async () => {
  test.setTimeout(300_000);
  const { app, page } = await setupFree(sandbox(), 'Point de départ', 0, false, /Méthode simple/, 'action');
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await api(page, 'methods.importDefinition', { definition: { ...withRecommendedRollout(simpleMethod), key: 'test.vagues', name: 'Avec déploiement', version: '1.0.0' } });
  const { id: projectId } = await api<{ id: string }>(page, 'projects.create', { name: 'Nouveaux postes', methodKey: 'test.vagues' });
  const today = isoToday();
  const list = () => api<ItemLite[]>(page, 'items.list', { projectId });
  const named = async (title: string) => (await list()).find((i) => i.title === title)!;
  await api(page, 'items.create', { projectId, typeKey: 'vague_deploiement', title: 'Vague 1', fields: { debut: addDays(today, -21), fin: addDays(today, 7) } });
  await api(page, 'items.create', { projectId, typeKey: 'vague_deploiement', title: 'Vague 2', fields: { debut: addDays(today, 8), fin: addDays(today, 40) } });

  await rubrique(page, 'Projets');
  await tousLesProjets(page);
  await page.locator('.project-card', { hasText: 'Nouveaux postes' }).click();
  await ongletProjet(page, 'Déploiement', { exact: true });
  const tab = page.locator('[data-rollout="onglet"]');
  const dialog = page.getByRole('dialog');
  const group = (name: string) => tab.locator(`tbody[data-group="${name}"]`);
  const row = (name: string) => tab.locator('tr[data-item-ref]', { hasText: name });

  // Lignes collées d'un tableur, dans la vague 1.
  await page.getByRole('button', { name: 'Ajouter plusieurs lignes…' }).click();
  await dialog.getByLabel(/Noms, un par ligne/).fill('Accueil\tBâtiment A\nComptabilité\tBâtiment A\nAtelier\tBâtiment B\nAccueil');
  await expect(dialog.getByRole('status')).toContainText('1 nom déjà suivi ou écrit deux fois');
  await dialog.getByLabel('Nature').selectOption({ label: 'Service' });
  await dialog.getByLabel('Vague').selectOption({ label: 'Vague 1' });
  await shot(page, 'd780-ajouter-clair');
  await dialog.getByRole('button', { name: 'Ajouter 3 lignes' }).click();
  await expect(group('Vague 1').locator('tr[data-item-ref]')).toHaveCount(3);
  await page.getByRole('button', { name: 'Ajouter plusieurs lignes…' }).click();
  await dialog.getByLabel(/Noms, un par ligne/).fill('Entrepôt\nMagasin');
  await dialog.getByRole('button', { name: 'Ajouter 2 lignes' }).click();
  await expect(group('Sans vague').locator('tr[data-item-ref]')).toHaveCount(2);

  // Vague changée pour deux lignes à la fois.
  await tab.getByRole('checkbox', { name: 'Choisir les lignes de « Sans vague »' }).check();
  await tab.getByRole('button', { name: 'Changer de vague…' }).click();
  await dialog.getByLabel('Vague').selectOption({ label: 'Vague 2' });
  await dialog.getByRole('button', { name: 'Changer de vague' }).click();
  await expect(group('Vague 2').locator('tr[data-item-ref]')).toHaveCount(2);

  // Dates prévues, puis une étape faite, à plusieurs.
  const plan = async (names: string[], step: string, offset: number) => {
    for (const n of names) await tab.getByRole('checkbox', { name: `Choisir ${n}`, exact: true }).check();
    await tab.getByRole('button', { name: 'Noter une étape…' }).click();
    await dialog.getByLabel('Étape').selectOption({ label: step });
    await dialog.getByRole('radio', { name: 'Sa date prévue' }).check();
    await dialog.getByLabel('Prévue le').fill(addDays(today, offset));
    await dialog.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(dialog).toHaveCount(0);
  };
  const first = ['Accueil', 'Comptabilité', 'Atelier'];
  await plan(first, 'Préparation', -20);
  await plan(first, 'Installation', -10);
  await plan(first, 'Vérification', -3);
  await plan(first, 'Mise en service', 5);
  await plan(['Entrepôt', 'Magasin'], 'Mise en service', 30);
  const doneOn = async (names: string[], step: string, offset: number) => {
    for (const n of names) await tab.getByRole('checkbox', { name: `Choisir ${n}`, exact: true }).check();
    await tab.getByRole('button', { name: 'Noter une étape…' }).click();
    await dialog.getByLabel('Étape').selectOption({ label: step });
    await dialog.getByLabel('Faite le').fill(addDays(today, offset));
    await dialog.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(dialog).toHaveCount(0);
  };
  await doneOn(first, 'Préparation', -18);
  await expect.poll(async () => (await named('Atelier')).state).toBe('en_cours');
  await doneOn(['Accueil', 'Comptabilité'], 'Installation', -9);
  await doneOn(['Accueil'], 'Vérification', -4);
  await doneOn(['Accueil'], 'Mise en service', -1);
  await expect.poll(async () => (await named('Accueil')).state).toBe('termine');
  await expect(group('Vague 1').locator('[data-rollout="avancement"]')).toHaveText('1 ligne finie sur 3');

  // Blocage, avec sa raison dans la grille.
  await tab.getByRole('checkbox', { name: 'Choisir Atelier', exact: true }).check();
  await tab.getByRole('button', { name: 'Signaler un blocage…' }).click();
  await expect(dialog.getByRole('button', { name: 'Signaler' })).toBeDisabled();
  await dialog.getByLabel(/Raison du blocage/).fill('Écrans non livrés');
  await dialog.getByRole('button', { name: 'Signaler' }).click();
  await expect(row('Atelier')).toContainText('Écrans non livrés');
  await images(page, 'd780-grille', 'Déploiement');
  await tab.getByLabel('Lignes à montrer').selectOption({ label: 'Bloquées' });
  await expect(tab.locator('tr[data-item-ref]')).toHaveCount(1);
  await tab.getByLabel('Lignes à montrer').selectOption({ label: 'Toutes les lignes' });

  // Une case, au clavier ; « Annuler » défait la date et le statut.
  const cell = row('Magasin').locator('[data-step="preparation"] button');
  await cell.focus();
  await page.keyboard.press('Enter');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect.poll(async () => (await named('Magasin')).state).toBe('en_cours');
  await page.getByRole('button', { name: 'Annuler', exact: true }).last().click();
  await expect.poll(async () => (await named('Magasin')).state).toBe('a_faire');

  // Fin de la vague 1.
  await tab.getByRole('checkbox', { name: 'Choisir Atelier', exact: true }).check();
  await tab.getByRole('button', { name: 'Lever le blocage' }).click();
  await expect.poll(async () => (await named('Atelier')).state).toBe('en_cours');
  await doneOn(['Atelier'], 'Installation', -2);
  await doneOn(['Comptabilité', 'Atelier'], 'Vérification', -1);
  await doneOn(['Comptabilité', 'Atelier'], 'Mise en service', 0);
  await tab.getByRole('button', { name: 'Terminer la vague « Vague 1 »' }).click();
  await expect.poll(async () => (await named('Vague 1')).state).toBe('terminee');
  await tab.locator('[data-rollout="courbe"]').scrollIntoViewIfNeeded();
  await images(page, 'd780-courbe', 'Courbe du déploiement');

  // Tableau de bord.
  await ongletProjet(page, 'Tableau de bord');
  const card = page.locator('[data-cockpit="deploiement"]');
  await expect(card).toContainText('3 sur 5');
  if (!(await card.isVisible())) await page.getByText(/^Voir le détail \(\d+ encarts de plus/).click();
  await expect(card).toBeVisible();
  await card.scrollIntoViewIfNeeded();
  await images(page, 'd780-encart', 'Encart du déploiement');

  // D-781 : le dernier sous-élément terminé depuis la fiche du parent, qui se propose alors à terminer.
  const make = (title: string, parentId?: string) => api<ItemLite>(page, 'items.create', { projectId, typeKey: 'action', title, fields: {}, ...(parentId ? { parentId } : {}) });
  const parent = await make('Préparer la salle');
  const one = await make('Chaises', parent.id);
  const two = await make('Écran', parent.id);
  const done = async (i: ItemLite) => {
    const o = (await api<{ to: string; allowed: boolean }[]>(page, 'items.availableTransitions', { id: i.id })).find((x) => /termine/.test(x.to))!;
    await api(page, 'items.transition', { id: i.id, rev: (await named(i.title)).rev, to: o.to });
  };
  await done(one);
  await ongletProjet(page, 'Actions', { exact: true });
  await page.getByRole('checkbox', { name: `Terminer ${two.ref}` }).click();
  const offer = page.getByText('Tous les sous-éléments de « Préparer la salle » sont terminés.');
  await expect(offer).toBeVisible();
  await shot(page, 'd781-proposition-clair');
  await page.getByRole('button', { name: 'Le terminer aussi' }).click();
  await expect.poll(async () => (await named('Préparer la salle')).state).toMatch(/termine/);

  const second = await make('Préparer les badges');
  await done(await make('Imprimer', second.id));
  await page.getByRole('button', { name: 'Préparer les badges' }).first().click();
  const sheet = page.getByTestId('parent-done');
  await expect(sheet).toBeVisible();
  await images(page, 'd781-fiche', 'Fiche d’un parent à terminer');
  await sheet.getByRole('button', { name: 'Toujours le faire' }).click();
  await expect.poll(async () => (await named('Préparer les badges')).state).toMatch(/termine/);
  const { flows } = await api<{ flows: { enabled: boolean; name: string }[] }>(page, 'flow.list', { projectId });
  expect(flows).toEqual([expect.objectContaining({ enabled: true, name: 'Terminer un élément quand tous ses sous-éléments le sont' })]);
  expect(erreurs).toEqual([]);
  await app.close();
});

test('D-782 : le matériel reçu devient une ligne du déploiement, qui dit où il en est', async () => {
  const { app, page } = await setupFree(sandbox(), 'Point de départ', 0, false, /Méthode simple/, 'action');
  const phases = BUILTIN_METHODS.find((m) => m.key === 'builtin.phases' && m.version === '1.16.0')!;
  await api(page, 'methods.importDefinition', { definition: { ...withRecommendedRollout(phases), key: 'test.postes', name: 'Postes à déployer', version: '1.0.0' } });
  const { id: projectId } = await api<{ id: string }>(page, 'projects.create', { name: 'Postes reçus', methodKey: 'test.postes' });
  for (const serie of ['SN-1', 'SN-2']) await api(page, 'items.create', { projectId, typeKey: 'materiel', title: 'Portable', fields: { numero_serie: serie } });
  await rubrique(page, 'Projets');
  await tousLesProjets(page);
  await page.locator('.project-card', { hasText: 'Postes reçus' }).click();
  await ongletProjet(page, 'Déploiement', { exact: true });
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Ajouter plusieurs lignes…' }).click();
  await dialog.getByRole('checkbox', { name: 'Tout choisir : une ligne pour chacun' }).check();
  await dialog.getByRole('checkbox', { name: 'Portable, SN-2' }).uncheck();
  await dialog.getByLabel(/noms, un par ligne/i).fill('Salle de réunion');
  await images(page, 'd782-02-ajouter', 'Matériel reçu à suivre');
  await dialog.getByRole('button', { name: 'Ajouter 2 lignes' }).click();
  const row = page.locator('[data-rollout="onglet"] tr[data-item-ref]', { hasText: 'SN-1' });
  await expect(row).toContainText('reçu, pas encore remis');
  await expect(page.locator('[data-rollout="onglet"] tr[data-item-ref]')).toHaveCount(2);
  await images(page, 'd782-03-grille', 'Déploiement avec son matériel');
  await page.getByRole('button', { name: 'Ajouter plusieurs lignes…' }).click();
  await expect(dialog.getByRole('checkbox', { name: 'Portable, SN-2' })).toBeVisible();
  await expect(dialog.getByRole('checkbox', { name: 'Portable, SN-1' })).toHaveCount(0);
  await app.close();
});
