/**
 * E1-METHODE-GUIDEE, étape 2 — l'assistant « Créer ma méthode » dans l'application assemblée (tranche guidée d'UC-07, sans
 * relations) : questions en mots simples, brouillon ordinaire ouvert dans les réglages détaillés (mode expert) sans perte,
 * tableau libre, droits lus sans trace, double clic. Preuve **e2e** (Electron réel, Linux, personne devant l'écran).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, sansCodeSurCePoste, shot } from './app';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';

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
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
}

async function openMethods(page: Page) {
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
}

type Summary = { key: string; version: string; status: string };
const userDrafts = async (page: Page) => (await api<Summary[]>(page, 'methods.list', { includeDrafts: true })).filter((m) => m.key.startsWith('user.'));

test('assistant : actions et documents, étapes avec blocage, calendrier → brouillon sans erreur, mode expert sans perte, relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await createWorkspace(page, join(s.workspaces, 'Assistant'), 'Assistant');
  await openMethods(page);
  const create = page.getByRole('button', { name: 'Créer avec un assistant' });
  await expect(create).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Créer une méthode', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Créer une méthode vide' })).toBeVisible();
  await shot(page, 'e-methode-01-catalogue');

  await create.click();
  const dialog = page.getByRole('dialog', { name: 'Créer ma méthode' });
  // SM-25 : l'assistant s'ouvre en 7 pages ; l'assistant ci-dessous est celui de « Préciser davantage ».
  await dialog.getByRole('button', { name: 'Préciser davantage' }).click();
  const next = dialog.getByRole('button', { name: 'Suivant' });
  // Page 1 : le nom ; « Suivant » est désactivé tant qu'il manque, avec la raison.
  await expect(dialog).toContainText('Étape 1 sur 6');
  await expect(next).toBeDisabled();
  await expect(dialog).toContainText('Donnez un nom à votre méthode.');
  await dialog.getByLabel('Nom de la méthode').fill('Suivi des travaux');
  await dialog.getByLabel('À quoi sert-elle ? (facultatif)').fill('Suivre les travaux de la commune.');
  await shot(page, 'e-methode-02-nom');
  await next.click();
  // Page 2 : ce que l'on suit.
  await expect(next).toBeDisabled();
  await expect(dialog).toContainText('Choisissez au moins une chose à suivre.');
  await dialog.getByLabel('Des actions').check();
  await dialog.getByLabel('Des documents').check();
  await shot(page, 'e-methode-03-genres');
  await expect(dialog).toContainText('Étape 2 sur 7');
  await next.click();
  // Page 3 : étapes fixes « avec blocage ».
  await expect(dialog).toContainText('Comment avancent vos actions ?');
  await dialog.getByLabel('Modèle de statuts', { exact: true }).selectOption({ label: 'Suivi avec blocage et abandon' });
  await expect(dialog).toContainText('À faire → En cours → Bloqué → Terminé → Abandonné');
  await shot(page, 'e-methode-04-etapes');
  await next.click();
  // Page 4 : informations, un genre à la fois (actions, puis documents).
  await expect(dialog).toContainText('Quelles informations voulez-vous remplir pour chaque action ?');
  await expect(dialog.getByLabel('Échéance')).toBeChecked();
  await shot(page, 'e-methode-05-informations');
  await next.click();
  await expect(dialog).toContainText('Quelles informations voulez-vous remplir pour chaque document ?');
  await expect(dialog.getByLabel('Obligatoire')).toHaveCount(0);
  await next.click();
  // Page 5 : sortes de documents.
  await dialog.getByRole('button', { name: 'Ajouter une sorte de document' }).click();
  await dialog.getByLabel('Nom de la sorte de document 1').fill('Compte rendu');
  await shot(page, 'e-methode-06-documents');
  await next.click();
  // Page 6 : vues, avec le calendrier.
  await expect(dialog).toContainText('Comment voulez-vous voir vos actions ?');
  await dialog.getByLabel('Calendrier').check();
  await shot(page, 'e-methode-07-vues');
  await next.click();
  // Page 7 : récapitulatif en phrases.
  await expect(dialog).toContainText('Voici votre méthode');
  await expect(dialog).toContainText('Votre méthode s’appelle « Suivi des travaux ».');
  await expect(dialog).toContainText('Vous suivrez : des actions et des documents (Compte rendu).');
  await shot(page, 'e-methode-08-recapitulatif');
  expect(await userDrafts(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();

  // L'éditeur actuel s'ouvre sur le brouillon : zéro erreur, bandeau « mode expert », types, étapes et vues attendus.
  await expect(page.getByRole('heading', { name: /Suivi des travaux v1\.0\.0/ })).toBeVisible();
  await expect(page.getByText('Votre méthode « Suivi des travaux » est prête, en brouillon : essayez-la, puis publiez-la quand elle vous convient.')).toBeVisible();
  await ouvrirReglagesDetailles(page);
  await expect(page.getByRole('region', { name: 'Réglages détaillés (mode expert)' })).toContainText('Réglages détaillés (mode expert)');
  await expect(page.getByText('Validation : aucune erreur bloquante. Simulation : aucune alerte')).toBeVisible();
  await shot(page, 'e-methode-09-mode-expert');
  const drafts = await userDrafts(page);
  expect(drafts).toHaveLength(1);
  expect(drafts[0]).toMatchObject({ key: 'user.suivi_des_travaux', version: '1.0.0', status: 'draft' });
  const before = await api<{ checksum: string; definition: { objectTypes: { key: string }[]; workflows: { states: { key: string }[] }[]; views: { kind: string }[] } }>(page, 'methods.get', { key: 'user.suivi_des_travaux', version: '1.0.0' });
  expect(before.definition.objectTypes.map((t) => t.key)).toEqual(['action', 'compte_rendu']);
  expect(before.definition.workflows[0]!.states.map((st) => st.key)).toEqual(['a_faire', 'en_cours', 'bloque', 'termine', 'abandonne']);
  expect(before.definition.views.map((v) => v.kind)).toEqual(['list', 'kanban', 'calendar', 'list']);

  // Enregistrer sans rien changer : rien à enregistrer, même empreinte.
  await expect(page.getByRole('button', { name: 'Enregistrer le brouillon' })).toBeDisabled();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  // Mode expert : ajouter un champ à la main, enregistrer.
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  await expect(page.getByRole('button', { name: /^Action/ })).toHaveAttribute('aria-current', 'true');
  await page.getByLabel('Libellé du nouveau champ').fill('Charge (j)');
  await page.getByLabel('Type du nouveau champ').selectOption({ label: 'Nombre' });
  await page.getByRole('button', { name: 'Ajouter le champ' }).click();
  await expect(page.getByRole('group', { name: 'Champ Charge (j)' })).toContainText('charge_j');
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const saved = await api<{ checksum: string; definition: { objectTypes: { key: string; fields: { key: string }[] }[] } }>(page, 'methods.get', { key: 'user.suivi_des_travaux', version: '1.0.0' });
  expect(saved.checksum).not.toBe(before.checksum);

  // Relance de l'application : la modification est là, et rien d'autre n'a bougé.
  await app.close();
  ({ app, page } = await launch(s));
  await openMethods(page);
  await expect(page.locator('tr[data-method="user.suivi_des_travaux@1.0.0"]')).toContainText('Brouillon');
  await page.getByRole('button', { name: 'Modifier « Suivi des travaux » v1.0.0' }).click();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  await expect(page.getByRole('group', { name: 'Champ Charge (j)' })).toBeVisible();
  const after = await api<{ checksum: string; definition: { objectTypes: { key: string; fields: { key: string }[] }[] } }>(page, 'methods.get', { key: 'user.suivi_des_travaux', version: '1.0.0' });
  expect(after.checksum).toBe(saved.checksum);
  const without = (d: typeof after.definition) => d.objectTypes.map((t) => [t.key, t.fields.map((f) => f.key).filter((k) => k !== 'charge_j')]);
  expect(without(after.definition)).toEqual(without(before.definition as never));
  await app.close();
});

test('assistant : tableau libre (ni échéance ni début, calendrier et planning grisés), garde de sortie, double clic = un seul brouillon', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await createWorkspace(page, join(s.workspaces, 'Libre'), 'Libre');
  await openMethods(page);
  await page.getByRole('button', { name: 'Créer avec un assistant' }).click();
  const dialog = page.getByRole('dialog', { name: 'Créer ma méthode' });
  await dialog.getByRole('button', { name: 'Préciser davantage' }).click();
  const next = dialog.getByRole('button', { name: 'Suivant' });

  // Garde de sortie : une saisie en cours n'est jamais perdue sans confirmation.
  await dialog.getByLabel('Nom de la méthode').fill('Mon tableau');
  // W5-1 : fenêtre de l'application (« Quitter sans enregistrer ? »), jamais la boîte du système.
  const natives: string[] = [];
  page.on('dialog', (d) => {
    natives.push(d.message());
    void d.dismiss();
  });
  const quitter = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(quitter.getByRole('paragraph')).toHaveText('Des modifications ne sont pas enregistrées. Quitter sans les enregistrer ?');
  await quitter.getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(quitter).toBeHidden();
  await expect(dialog).toBeVisible();
  expect(natives, 'aucune boîte du système').toEqual([]);

  await next.click();
  await dialog.getByLabel('Des actions').check();
  await next.click();
  await dialog.getByLabel('Un tableau libre : je crée mes colonnes dans chaque projet').check();
  await expect(dialog).toContainText('Tableau libre : les colonnes ne sont pas fixées par la méthode, chaque projet crée les siennes ; déplacer une carte ne la termine pas.');
  await expect(dialog).toContainText('Le tableau de bord ne compte donc ni cartes terminées ni cartes en retard pour ce tableau : ces cartes n’ont pas d’échéance.');
  await shot(page, 'e-methode-10-tableau-libre');
  await next.click();
  // Ni Échéance ni Début ne sont proposés pour ce tableau.
  await expect(dialog).toContainText('Quelles informations voulez-vous remplir pour chaque action ?');
  await expect(dialog.getByLabel('Description')).toBeChecked();
  await expect(dialog.getByLabel('Échéance')).toHaveCount(0);
  await expect(dialog.getByLabel('Début')).toHaveCount(0);
  await next.click();
  // Calendrier et planning grisés, avec la raison.
  await expect(dialog.getByLabel('Calendrier')).toBeDisabled();
  await expect(dialog.getByLabel('Planning')).toBeDisabled();
  await expect(dialog.getByLabel('Tableau (Kanban)')).toBeDisabled();
  await expect(dialog).toContainText('Un tableau libre n’a pas d’échéance : le calendrier et le planning n’auraient rien à montrer.');
  await shot(page, 'e-methode-11-vues-tableau-libre');
  await next.click();
  await expect(dialog).toContainText('Pour vos actions, vous utilisez un tableau libre : vous créez vos colonnes dans chaque projet.');
  await shot(page, 'e-methode-12-recapitulatif-tableau-libre');

  // Double clic sur « Créer le brouillon » : un seul brouillon.
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).dblclick();
  await expect(page.getByRole('heading', { name: /Mon tableau v1\.0\.0/ })).toBeVisible();
  await expect(page.getByText('Validation : aucune erreur bloquante. Simulation : aucune alerte')).toBeVisible();
  expect(await userDrafts(page)).toHaveLength(1);
  const draft = await api<{ definition: { workflows: unknown[]; objectTypes: { roles?: Record<string, string>; workflow?: string; fields: { key: string }[] }[]; views: { kind: string }[] } }>(page, 'methods.get', { key: 'user.mon_tableau', version: '1.0.0' });
  expect(draft.definition.workflows).toEqual([]);
  expect(draft.definition.objectTypes[0]!.workflow).toBeUndefined();
  expect(draft.definition.objectTypes[0]!.roles?.due).toBeUndefined();
  expect(draft.definition.objectTypes[0]!.roles?.start).toBeUndefined();
  expect(draft.definition.views.map((v) => v.kind)).toEqual(['list', 'kanban']);
  // La même remarque dans l'onglet des vues et dans la simulation (information, jamais une alerte).
  const remark = 'Tableau libre : les colonnes ne sont pas fixées par la méthode, chaque projet crée les siennes ; déplacer une carte ne la termine pas.';
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Vues' }).click();
  const note = page.getByRole('note').filter({ hasText: remark });
  await expect(note).toBeVisible();
  await note.scrollIntoViewIfNeeded();
  await shot(page, 'e-methode-17-remarque-tableau-libre');
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await expect(page.locator('.studio-finding-info').filter({ hasText: remark })).toBeVisible();
  await expect(page.locator('.studio-finding-warning')).toHaveCount(0);
  await app.close();
});

test('équipe : un compte limité à la lecture n’a pas le bouton « Créer ma méthode » et aucun refus n’est inscrit au Journal', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Aide', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Aide', exact: true })).toBeVisible();

  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const lecture = await api<{ id: string }>(page, 'access.createRole', { name: 'Lecture seule', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await api(page, 'access.assign', { accountId: lou.id, roleId: lecture.id, scope: { kind: 'workspace' } });
  const before = await api<{ seq: number }[]>(page, 'history.list', { limit: 1 });
  const fromSeq = before[0]?.seq ?? 0;

  await api(page, 'access.selectAccount', { accountId: lou.id });
  await expect(page.getByTestId('current-account')).toContainText('Lou');
  await openMethods(page);
  await expect(page.locator('tr[data-method="builtin.simple@1.6.0"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Créer avec un assistant' })).toHaveCount(0);
  await expect(page.locator('[data-gallery-paths]')).toHaveCount(0);

  // Le compte qui a le droit voit le bouton.
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  await expect(page.getByTestId('current-account')).toContainText('Camille');
  await expect(page.getByRole('button', { name: 'Créer avec un assistant' })).toBeVisible();

  const events = await api<{ seq: number; entityKind: string; entityId: string }[]>(page, 'history.list', { limit: 1000 });
  expect(events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial').map((e) => e.entityId)).toEqual([]);
  await app.close();
});
