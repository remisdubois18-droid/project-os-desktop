/**
 * SM-25 — l'assistant « Créer ma méthode » en 7 pages dans l'application assemblée (Electron réel, Linux, personne devant l'écran) :
 * Test A (5 étapes, 2 validations, 3 documents, essayés puis publiés en moins de 10 actions principales), brouillon jamais publié
 * par l'assistant, méthode sans objet neuf en v1, « Retour » qui garde les réponses.
 *
 * Compte des actions principales (ARB-R-13) : un clic qui fait avancer le parcours ; écrire, ajouter, cocher n'en sont pas.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';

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

async function createWorkspace(page: Page, dir: string, name: string) {
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(dir);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
}

async function openMethods(page: Page) {
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
}

type Summary = { key: string; version: string; status: string };
const userMethods = async (page: Page) => (await api<Summary[]>(page, 'methods.list', { includeDrafts: true })).filter((m) => m.key.startsWith('user.'));

type Def = {
  formatVersion: number;
  phases: { key: string; label: string; points?: { id: string; label: string; level: string }[] }[];
  deliverables?: { id: string; label: string; phase: string | null; obligation: string; point?: string }[];
  expectedMeetings?: unknown[];
};

test('Test A : 5 étapes, 2 validations, 3 documents — créés, essayés, publiés en moins de 10 actions principales', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await createWorkspace(page, join(s.workspaces, 'Atelier'), 'Atelier');
  await openMethods(page);
  let actions = 0;

  actions += 1; // 1 [Créer avec un assistant]
  await page.getByRole('button', { name: 'Créer avec un assistant' }).click();
  const dialog = page.getByRole('dialog', { name: 'Créer ma méthode' });
  const next = dialog.getByRole('button', { name: 'Suivant' });
  const tryIt = dialog.getByRole('button', { name: 'Créer et essayer ma méthode' });

  // Page 1 : nom et « À quels projets ? » (facultatif) ; « Créer et essayer » n'est pas encore offert.
  await expect(dialog).toContainText('Page 1 sur 7');
  await expect(next).toBeDisabled();
  await expect(dialog).toContainText('Donnez un nom à votre méthode.');
  await expect(tryIt).toHaveCount(0);
  await dialog.getByLabel('Nom de la méthode').fill('Méthode Atelier');
  await dialog.getByLabel('À quels projets s’applique-t-elle ? (facultatif)').fill('Projets de plus de dix jours.');
  await expect(dialog).toContainText('Ce texte aide à choisir la bonne méthode ; il ne change rien au fonctionnement des projets.');
  await shot(page, 'sm25-01-nom');
  actions += 1; // 2 [Suivant]
  await next.click();

  // Page 2 : les étapes ; refus des doublons, aperçu ; « Créer et essayer ma méthode » est offert dès ici.
  await expect(dialog).toContainText('Page 2 sur 7');
  await expect(tryIt).toBeVisible();
  await expect(tryIt).toBeDisabled();
  await dialog.getByLabel('Vos étapes, une par ligne').fill('Demande\nÉtude\nRéalisation\nétude');
  await expect(dialog).toContainText('Deux étapes portent le même nom : « Étude ».');
  await expect(next).toBeDisabled();
  await dialog.getByLabel('Vos étapes, une par ligne').fill('Demande\nÉtude\nRéalisation\nRecette\nBilan');
  await expect(dialog).toContainText('Aperçu : Demande → Étude → Réalisation → Recette → Bilan (5 étapes)');
  await shot(page, 'sm25-02-etapes');
  actions += 1; // 3 [Suivant]
  await next.click();

  // Page 3 : deux validations, nommées.
  await expect(dialog).toContainText('Page 3 sur 7');
  await dialog.getByLabel('Valider l’étape « Étude »').check();
  await dialog.locator('#wz-point-1').fill('Validation de l’étude');
  await dialog.getByLabel('Valider l’étape « Recette »').check();
  await dialog.locator('#wz-point-3').fill('Recette prononcée');
  await shot(page, 'sm25-03-validations');
  actions += 1; // 4 [Suivant]
  await next.click();

  // « Retour » garde les réponses.
  await dialog.getByRole('button', { name: 'Retour' }).click();
  await expect(dialog).toContainText('Page 3 sur 7');
  await expect(dialog.locator('#wz-point-1')).toHaveValue('Validation de l’étude');
  await next.click();

  // Page 4 : trois documents obligatoires, chacun à son étape ; le point qui le demande est dit.
  await expect(dialog).toContainText('Page 4 sur 7');
  const docs: [string, string][] = [
    ['Dossier d’étude', 'Étude'],
    ['Procès-verbal de recette', 'Recette'],
    ['Bilan du projet', 'Bilan'],
  ];
  for (const [i, [label, step]] of docs.entries()) {
    await dialog.getByRole('button', { name: 'Ajouter un document' }).click();
    await dialog.getByLabel(`Nom du document ${i + 1}`).fill(label);
    await dialog.getByLabel(`Étape du document ${i + 1}`).selectOption({ label: step });
    await dialog.locator('li.wizard-item').nth(i).getByLabel('Obligatoire').check();
  }
  await expect(dialog).toContainText('Demandé pour « Validation de l’étude ».');
  await expect(dialog).toContainText('Demandé pour « Recette prononcée ».');
  await shot(page, 'sm25-04-documents');

  // Rien n'existe encore : l'assistant n'écrit qu'à « Créer et essayer ma méthode ».
  expect(await userMethods(page)).toEqual([]);
  actions += 1; // 5 [Créer et essayer ma méthode]
  await tryIt.click();

  // Le brouillon est créé, rien n'est publié.
  await expect(page.getByText('Brouillon créé : rien n’est publié.')).toBeVisible();
  // SM-29 (Demande D1 de SM-25) : l'essai s'ouvre dès la création, sans clic de plus.
  const trial = page.getByRole('dialog', { name: 'Essayer ma méthode' });
  await expect(trial).toBeVisible();
  const made = await userMethods(page);
  expect(made).toHaveLength(1);
  expect(made[0]).toMatchObject({ key: 'user.methode_atelier', version: '1.0.0', status: 'draft' });
  const rec = await api<{ status: string; appliesTo?: string; definition: Def }>(page, 'methods.get', { key: 'user.methode_atelier', version: '1.0.0' });
  expect(rec.status).toBe('draft');
  expect(rec.appliesTo).toBe('Projets de plus de dix jours.');
  const def = rec.definition;
  expect(def.formatVersion).toBe(2);
  expect(def.phases.map((p) => p.label)).toEqual(['Demande', 'Étude', 'Réalisation', 'Recette', 'Bilan']);
  expect(def.phases.flatMap((p) => (p.points ?? []).map((pt) => pt.label))).toEqual(['Validation de l’étude', 'Recette prononcée']);
  expect((def.deliverables ?? []).map((d) => [d.label, d.obligation])).toEqual([
    ['Dossier d’étude', 'required'],
    ['Procès-verbal de recette', 'required'],
    ['Bilan du projet', 'required'],
  ]);
  expect((def.deliverables ?? []).filter((d) => d.point !== undefined)).toHaveLength(2);
  // Intégration g38 : depuis SM-24, le Test A porte des « à vérifier » (critère 6 de SM-24) ; aucun bloquant. (L'essai est ouvert devant :
  // la région est lue dans le document, sans passer par l'arbre d'accessibilité que la fenêtre masque.)
  await expect(page.locator('[aria-label="Problèmes de la méthode"]')).toContainText(/détectés? : 0 bloquant,/);
  await shot(page, 'sm25-05-brouillon');

  // Essai (déjà ouvert) puis publication.
  actions += 1; // 6 [Publier…]
  await trial.getByRole('button', { name: 'Publier…' }).click();
  const publish = page.getByRole('dialog', { name: /Publier « Méthode Atelier » version 1\.0\.0/ });
  await expect(publish).toBeVisible();
  // Les points « à vérifier » sont nommés ; la case qui les reconnaît n'est pas une action principale (cocher).
  const confirm = publish.getByRole('checkbox');
  if ((await confirm.count()) > 0) await confirm.first().check();
  actions += 1; // 7 [Publier définitivement…]
  await publish.getByRole('button', { name: /^Publier définitivement la version 1\.0\.0/ }).click();
  await expect(publish).toBeHidden();
  const published = await userMethods(page);
  expect(published).toMatchObject([{ key: 'user.methode_atelier', version: '1.0.0', status: 'published' }]);

  expect(actions, `actions principales : ${actions}`).toBeLessThan(10);
  await app.close();
});

test('sans objet neuf : une méthode v1 ; jamais publiée ; « Préciser davantage » ouvre l’assistant actuel', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await createWorkspace(page, join(s.workspaces, 'Simple'), 'Simple');
  await openMethods(page);
  await page.getByRole('button', { name: 'Créer avec un assistant' }).click();
  const dialog = page.getByRole('dialog', { name: 'Créer ma méthode' });

  // « Préciser davantage » : l'assistant actuel, le nom déjà écrit est repris.
  await dialog.getByLabel('Nom de la méthode').fill('Suivi simple');
  await dialog.getByRole('button', { name: 'Préciser davantage' }).click();
  await expect(dialog).toContainText('Étape 1 sur 6');
  await expect(dialog.getByLabel('Nom de la méthode')).toHaveValue('Suivi simple');
  page.once('dialog', (d) => void d.accept());
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(dialog).toBeHidden();

  // Nom et étapes seulement, créés dès la page 2.
  await page.getByRole('button', { name: 'Créer avec un assistant' }).click();
  await dialog.getByLabel('Nom de la méthode').fill('Suivi simple');
  await dialog.getByRole('button', { name: 'Suivant' }).click();
  await dialog.getByLabel('Vos étapes, une par ligne').fill('Préparer\nFaire\nClore');
  await dialog.getByRole('button', { name: 'Créer et essayer ma méthode' }).click();
  await expect(page.getByRole('heading', { name: /Suivi simple v1\.0\.0/ })).toBeVisible();
  const rec = await api<{ status: string; definition: Def }>(page, 'methods.get', { key: 'user.suivi_simple', version: '1.0.0' });
  expect(rec.status).toBe('draft');
  expect(rec.definition.formatVersion).toBe(1);
  expect(rec.definition.phases.map((p) => p.label)).toEqual(['Préparer', 'Faire', 'Clore']);
  expect(rec.definition.deliverables ?? []).toEqual([]);
  expect((await userMethods(page)).every((m) => m.status === 'draft')).toBe(true);
  await app.close();
});
