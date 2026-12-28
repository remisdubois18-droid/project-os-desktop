/**
 * Exigences, preuves et formations dans l'application assemblée (D-799 à D-802 ; UC-16, UC-25) : la méthode se règle au Studio ; une preuve est
 * acceptée, renouvelée et un contrôle noté ; des personnes sont inscrites, au-delà des places aussi, puis leurs présences notées ; encarts et
 * rappels disent la même chose ; un projet clos se lit seulement.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedCompliance } from '../../src/core/compliance';
import { addDays } from '../../src/core/domain/dates';
import { withRecommendedTraining } from '../../src/core/training';
import { isoToday, launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { nouveauProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirReglagesSiEditeur } from './helpers/studio-reglages';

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

async function espace(page: Page, dossier: string, nom: string): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(dossier, nom));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
}

/** Un projet dont la méthode porte les deux réglages. */
async function projet(page: Page): Promise<string> {
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.exigences', name: 'Méthode de test' });
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: withRecommendedTraining(withRecommendedCompliance(draft.definition)) });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode de test/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet essai');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Projet essai' })).toBeVisible();
  return (await api<{ id: string }[]>(page, 'projects.list', {}))[0]!.id;
}

test('exigences : accepter, renouveler, noter un contrôle ; encart, rappels et projet clos', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s.workspaces, 'Exigences');
  const projectId = await projet(page);
  const make = (typeKey: string, title: string, fields: object = {}) => api<Item>(page, 'items.create', { projectId, typeKey, title, fields });
  const accept = (i: Item) => api<Item>(page, 'items.transition', { id: i.id, rev: i.rev, to: 'acceptee' });
  const today = isoToday();
  const ex = await make('exigence', 'Accueil accessible à tous', { controle_mois: 12, prochain_controle: addDays(today, -4) });
  await make('exigence', 'Données gardées en France');
  const old = await accept(await make('preuve', 'Attestation d’assurance', { valable_du: addDays(today, -355), valable_au: addDays(today, 10) }));
  await accept(await make('preuve', 'Habilitation électrique', { valable_au: addDays(today, -2) }));
  const pv = await make('preuve', 'Procès-verbal de visite', { exigences: [ex.id], attendue_le: addDays(today, 5) });

  await ongletProjet(page, 'Exigences et preuves', { exact: true });
  const row = page.locator(`[data-requirement="${ex.ref}"]`);
  await expect(row).toHaveAttribute('data-cover', 'none');
  await expect(row).toContainText('Procès-verbal de visite');
  await shot(page, 'd799-01-exigences');
  await lisibleClairEtSombre(page, 'Exigences et preuves');

  // Contrôle : le prochain est proposé d'après le nombre de mois.
  await row.getByRole('button', { name: `Contrôle fait : ${ex.ref}` }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Contrôle fait le')).toHaveValue(today);
  await expect(dialog.getByLabel('Prochain contrôle')).not.toHaveValue('');
  await shot(page, 'd799-02-controle');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeHidden();
  await expect(row).toContainText(`Dernier : ${today.split('-').reverse().join('/')}`);

  // Accepter d'un clic : l'exigence est couverte.
  await page.getByRole('tab', { name: /^Toutes les preuves/ }).click();
  await page.getByRole('button', { name: `Accepter ${pv.ref}` }).click();
  await expect(page.locator(`[data-proof="${pv.ref}"]`)).toHaveAttribute('data-status', 'valid');
  await shot(page, 'd799-03-preuves');
  await lisibleClairEtSombre(page, 'Toutes les preuves');

  // Renouveler : la preuve suivante est préremplie, l'ancienne reste valable.
  await page.getByRole('button', { name: `Renouveler ${old.ref}` }).click();
  await expect(dialog.getByLabel('Valable du')).toHaveValue(addDays(today, 11));
  await expect(dialog.getByLabel('Remplace')).toHaveValue(old.id);
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator(`[data-proof="${old.ref}"]`)).toContainText('Renouvellement en cours');
  await expect(page.locator(`[data-proof="${old.ref}"]`)).toHaveAttribute('data-status', 'soon');

  await page.getByRole('tab', { name: /^Par exigence/ }).click();
  await expect(row).toHaveAttribute('data-cover', 'covered');
  await page.getByLabel('Montrer').selectOption('todo');
  await expect(row).toHaveCount(0);

  await ongletProjet(page, 'Tableau de bord');
  await page.getByText(/^Voir le détail \(/).click();
  const card = page.locator('[data-cockpit="exigences"]');
  await expect(card).toContainText('Habilitation électrique : échue');
  await expect(card).toContainText('Attestation d’assurance : à renouveler');
  await expect(card).toBeVisible();
  await card.scrollIntoViewIfNeeded();
  await shot(page, 'd799-04-encart');

  await page.getByTestId('reminders-button').click();
  await expect(page.getByTestId('reminders-panel').locator('[data-group="modules"]')).toContainText('Habilitation électrique');
  await shot(page, 'd799-05-rappels');
  await page.keyboard.press('Escape');

  const { project } = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId });
  await api(page, 'projects.close', { id: projectId, rev: project.rev, kind: 'approved', comment: 'Terminé' });
  await expect(page.getByRole('heading', { level: 1, name: 'Projet essai' })).toBeVisible();
  await ongletProjet(page, 'Exigences et preuves', { exact: true });
  await expect(row).toBeVisible();
  await expect(page.getByRole('button', { name: /^(Ajouter|Contrôle fait|Renouveler|Accepter)/ })).toHaveCount(0);
  await app.close();
});

test('formations : inscrire au-delà des places, noter les présences, voir qui reste à former', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s.workspaces, 'Formations');
  const projectId = await projet(page);
  const make = (typeKey: string, title: string, fields: object = {}) => api<Item>(page, 'items.create', { projectId, typeKey, title, fields });
  const today = isoToday();
  const course = await make('formation', 'Prise en main du logiciel', { places: 2, validite_mois: 24 });
  const now = await make('session_formation', 'Prise en main, matin', { formation: course.id, date_session: today, lieu: 'Salle A' });
  const later = await make('session_formation', 'Prise en main, reprise', { formation: course.id, date_session: addDays(today, 7), lieu: 'Salle B' });

  await ongletProjet(page, 'Formations', { exact: true });
  await page.getByRole('button', { name: `Inscrire à la session ${now.ref}` }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Ou collez une liste').fill('Alix Martin\nSacha Bernard\nCamille Petit\nalix martin');
  await expect(dialog.locator('[data-training-plan]')).toContainText('2 personnes inscrites à la session ; 1 personne à placer, faute de place');
  await shot(page, 'd802-01-inscrire');
  await dialog.getByRole('button', { name: 'Inscrire', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-training="to-place"]')).toContainText('Camille Petit');
  await expect(page.getByRole('button', { name: `Inscrire à la session ${now.ref}` })).toHaveCount(0);

  await page.getByRole('button', { name: `Noter les présences de ${now.ref}` }).click();
  await dialog.getByRole('button', { name: 'Tout le monde était là' }).click();
  await dialog.getByRole('radio', { name: 'Sacha Bernard : absence' }).check();
  await expect(dialog.getByRole('status')).toContainText('1 présence, 1 absence, 0 à noter.');
  await shot(page, 'd802-02-presences');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-training="to-place"]')).toContainText('Sacha Bernard');

  // La personne absente et celle sans place prennent la session suivante ; l'absence reste écrite.
  await page.getByRole('button', { name: `Inscrire à la session ${later.ref}` }).click();
  await dialog.getByLabel('Ou collez une liste').fill('Sacha Bernard\nCamille Petit');
  await dialog.getByRole('button', { name: 'Inscrire', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-training="to-place"]')).toHaveCount(0);
  await shot(page, 'd802-03-formations');
  await lisibleClairEtSombre(page, 'Formations');
  expect((await api<Item[]>(page, 'items.list', { projectId })).filter((i) => i.typeKey === 'inscription').map((i) => i.state).sort()).toEqual(['absence', 'inscrite', 'inscrite', 'suivie']);

  await page.getByRole('tab', { name: /^Par personne/ }).click();
  await expect(page.locator('[data-person="Alix Martin"] td')).toHaveAttribute('data-status', 'trained');
  await shot(page, 'd802-04-personnes');
  await lisibleClairEtSombre(page, 'Formations par personne');
  await page.getByLabel('Montrer').selectOption('missing');
  await expect(page.locator('[data-person]')).toHaveCount(2);

  await ongletProjet(page, 'Tableau de bord');
  await page.getByText(/^Voir le détail \(/).click();
  const card = page.locator('[data-cockpit="formations"]');
  await expect(card).toBeVisible();
  await card.scrollIntoViewIfNeeded();
  await shot(page, 'd802-05-encart');
  await app.close();
});

test('Studio : les deux réglages se posent, se règlent et se retirent dans un brouillon', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s.workspaces, 'Studio');
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: 'Créer une méthode vide' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom de la méthode').fill('Méthode à régler');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();

  const proofs = page.getByTestId('compliance-studio');
  await proofs.locator('summary').click();
  await proofs.getByRole('button', { name: 'Partir de l’exemple recommandé' }).click();
  await expect(proofs.getByLabel('Fin de validité')).toHaveValue('valable_au');
  await proofs.getByLabel(/^Prévenir avant la fin \(jours\), si/).fill('45');
  const training = page.getByTestId('training-studio');
  await training.locator('summary').click();
  await training.getByRole('button', { name: 'Partir de l’exemple recommandé' }).click();
  await training.scrollIntoViewIfNeeded();
  await shot(page, 'd799-06-studio');
  await lisibleClairEtSombre(page, 'Réglages du Studio');
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();

  const draft = (await api<{ key: string; version: string; status: string }[]>(page, 'methods.list', { includeDrafts: true })).find((d) => d.status === 'draft')!;
  const read = async () => (await api<{ definition: MethodDefinition }>(page, 'methods.get', { key: draft.key, version: draft.version })).definition;
  expect((await read()).modules).toMatchObject({ compliance: { noticeDays: 45 }, training: { registrations: { trainedState: 'suivie' } } });

  await training.getByRole('button', { name: 'Retirer ce réglage de la méthode' }).click();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const after = await read();
  expect(after.modules).not.toHaveProperty('training');
  // Les types restent : retirer un réglage n'efface aucune donnée.
  expect(after.objectTypes.map((t) => t.key)).toEqual(expect.arrayContaining(['exigence', 'preuve', 'formation', 'session_formation', 'inscription']));
  await app.close();
});
