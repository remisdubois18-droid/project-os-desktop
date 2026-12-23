/**
 * BAO-12, étape 1 — parties prenantes dans l'application assemblée : exemple recommandé posé depuis le Studio, onglet présent
 * seulement pour une méthode configurée, personne choisie dans la liste des personnes existante (aucune autre liste de noms),
 * registre et carte influence × intérêt (même partie prenante, même fiche), mention « nom non reconnu », clavier.
 * Noms fictifs seulement.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { NOMS } from '../fixtures/bao12/methode';
import { launch, sandbox, shot } from './app';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { enregistrerEtFermer } from './helpers/fiche';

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

test('exemple recommandé depuis le Studio, puis registre et carte dans un projet', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Parties');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Parties'));
  await page.getByLabel('Votre nom').fill('Léa Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Parties');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  const dialog = page.getByRole('dialog');

  // La liste des personnes existante (RES-PERS2) : une personne inscrite ; le module n'en crée aucune autre.
  await api(page, 'people.add', { name: NOMS.claire });
  // La liste est propre au poste et n'émet aucun événement : l'écran qui l'écrit prévient les autres. Ici elle est écrite par
  // l'API, donc la page est rechargée pour que le cadre de l'espace la relise (l'espace reste ouvert côté principal).
  await page.reload();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Parties');
  const draft = await api<{ key: string; version: string }>(page, 'methods.createDraft', {
    from: { key: 'builtin.simple', version: '1.3.0' },
    key: 'test.parties',
    name: 'Méthode de test parties prenantes',
  });

  // 1. Studio : l'emplacement « Parties prenantes » de l'onglet « Types d'éléments » propose l'exemple, dit ce qu'il ajoute.
  await rubrique(nav, 'Méthodes');
  await page.getByRole('button', { name: /^Modifier « Méthode de test parties prenantes »/ }).click();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  const insert = page.locator('[data-stk="studio"]');
  await insert.locator('summary').click();
  const additions = insert.getByRole('list', { name: 'Ce que l’exemple ajouterait' });
  await expect(additions).toContainText('type d’élément « Partie prenante »');
  await expect(additions).toContainText('statuts « Suivi des parties prenantes »');
  await expect(insert).toContainText('aucune coordonnée');
  await insert.getByRole('button', { name: 'Partir de l’exemple recommandé' }).click();
  await expect(insert.locator('[data-stk="studio-etat"]')).toContainText('Configuration présente : « Partie prenante ».');
  await expect(insert).toContainText('L’exemple recommandé n’a rien à ajouter à ce brouillon.');
  await expect(page.getByRole('button', { name: /^Partie prenante/ })).toBeVisible();
  await shot(page, 'bao12-e1-studio');
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: `Publier définitivement la version ${draft.version}` }).click();
  await expect(dialog).toBeHidden();

  // 2. L'onglet n'existe que pour une méthode configurée.
  const sans = await api<{ id: string }>(page, 'projects.create', { name: 'Sans configuration', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  expect(sans.id).toBeTruthy();
  await api(page, 'projects.create', { name: 'Refonte', methodKey: 'test.parties', fields: {} });
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Sans configuration');
  await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets)).toContain('Tableau de bord');
  await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets)).not.toContain('Parties prenantes');
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Refonte');
  await ongletProjet(page, 'Parties prenantes', { exact: true });
  const registre = page.locator('[data-stk="registre"]');
  await expect(registre).toContainText('Aucune partie prenante');
  await expect(page.locator('[data-stk="avis"]')).toContainText('appréciations sur des personnes');

  // 3. Création : la personne d'abord, proposée par la liste des personnes ; son nom devient le titre proposé.
  await page.getByRole('button', { name: 'Nouvel élément : Partie prenante' }).click();
  const proposes = await dialog.locator('select[data-person-picker] option').evaluateAll((os) => os.map((o) => (o as unknown as { value: string }).value));
  expect(proposes).toContain(NOMS.claire); // venu de la liste des personnes
  expect(proposes).toContain('Léa Test'); // et du profil, comme tout champ « personne »
  await pickPerson(dialog.getByLabel('Personne', { exact: true }), NOMS.claire);
  await expect(dialog.getByLabel('Personne ou groupe')).toHaveValue(NOMS.claire);
  await expect(dialog.locator('[data-stk="non-masque"]')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Continuer' }).click();
  await expect(dialog.getByLabel('Personne ou groupe')).toHaveValue(NOMS.claire);
  await expect(dialog.getByLabel('Personne', { exact: true })).toHaveValue(NOMS.claire);
  await dialog.getByLabel('Influence').selectOption({ label: 'Forte' });
  await dialog.getByLabel('Intérêt').selectOption({ label: 'Fort' });
  // « Attentes » est un texte long : éditeur de texte mis en forme, chargé à la demande (sur une machine lente, la zone n'est pas
  // encore un champ quand on y écrit) — on attend l'éditeur prêt, puis on y tape.
  const attentes = dialog.locator('#item-f-attentes [data-testid="rich-editor-input"]');
  await expect(attentes).toHaveAttribute('contenteditable', 'true');
  await attentes.click();
  await page.keyboard.type('Être consultée avant chaque jalon');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  // Un groupe, sans personne : la limite est dite avant de continuer, puis au registre.
  await page.getByRole('button', { name: 'Nouvel élément : Partie prenante' }).click();
  await dialog.getByLabel('Personne ou groupe').fill('Riverains du chantier');
  await expect(dialog.locator('[data-stk="non-masque"]')).toContainText('Nom non reconnu : il ne sera pas masqué.');
  await dialog.getByRole('button', { name: 'Continuer' }).click();
  await dialog.getByLabel('Influence').selectOption({ label: 'Faible' });
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  // 4. Registre et carte : même partie prenante, écrite et comptée (rien n'est porté par la seule couleur).
  const ligne = registre.locator('tr[data-item-ref="PP-1"]');
  await expect(ligne).toContainText(NOMS.claire);
  await expect(ligne).toContainText('Forte');
  await expect(ligne).toContainText('Être consultée avant chaque jalon');
  await expect(ligne).toContainText('Identifiée');
  await expect(ligne.locator('[data-stk="non-masque"]')).toHaveCount(0);
  await expect(registre.locator('tr[data-item-ref="PP-2"] [data-stk="non-masque"]')).toHaveText('nom non reconnu : il ne sera pas masqué');
  const carte = page.locator('[data-stk="carte"]');
  const caseDe = (i: string, n: string) => carte.locator(`td[data-influence="${i}"][data-interest="${n}"]`);
  await expect(caseDe('forte', 'fort')).toHaveAttribute('data-count', '1');
  await expect(caseDe('forte', 'fort')).toContainText('Associer étroitement');
  await expect(caseDe('forte', 'fort')).toContainText('1 partie prenante');
  await expect(caseDe('forte', 'fort').getByRole('list', { name: 'Influence Forte, intérêt Fort' }).getByRole('button')).toHaveText([NOMS.claire]);
  await expect(caseDe('faible', 'fort')).toHaveAttribute('data-count', '0');
  await expect(caseDe('faible', 'fort')).toContainText('Aucune partie prenante');
  await expect(carte.getByRole('columnheader').nth(1)).toHaveText('Intérêt : Faible');
  await expect(carte.getByRole('rowheader').first()).toHaveText('Influence : Forte');
  const nonPlacees = page.locator('[data-stk="non-placees"]');
  await expect(nonPlacees).toContainText('Non placées sur la carte : 1');
  await expect(nonPlacees).toContainText('Riverains du chantier — Intérêt non renseigné');
  await shot(page, 'bao12-e1-carte');

  // 5. Clavier : depuis la case, Entrée ouvre la fiche de la même partie prenante ; l'intérêt changé déplace la case.
  await caseDe('forte', 'fort').getByRole('button', { name: `${NOMS.claire} (PP-1) — ouvrir la fiche` }).focus();
  await page.keyboard.press('Enter');
  await expect(dialog.getByLabel('Personne ou groupe')).toHaveValue(NOMS.claire);
  await dialog.getByLabel('Intérêt').selectOption({ label: 'Faible' });
  await enregistrerEtFermer(dialog);
  await expect(dialog).toBeHidden();
  await expect(caseDe('forte', 'fort')).toHaveAttribute('data-count', '0');
  await expect(caseDe('forte', 'faible')).toHaveAttribute('data-count', '1');
  await expect(caseDe('forte', 'faible')).toContainText('Tenir satisfait');
  await app.close();
});
