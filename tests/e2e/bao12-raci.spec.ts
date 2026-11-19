/**
 * BAO-12, étape 2 — matrice RACI dans l'application assemblée : poser, changer et retirer une lettre (une lettre = un lien),
 * au clavier compris ; avertissements de ligne ; rechargement de l'écran : même matrice ; deux lettres dans une case (posées
 * comme le feraient deux postes) montrées « à corriger », puis une seule gardée ; projet clôturé : lecture seule, dite.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { NOMS, methodeEssai } from '../fixtures/bao12/methode';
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

type LinkRow = { id: string; fromId: string; toId: string; kind: string };

test('matrice RACI : lettres posées, changées, retirées ; avertissements ; case à corriger', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('RACI');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'RACI'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('RACI');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });

  await api(page, 'methods.importDefinition', { definition: methodeEssai() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte', methodKey: 'test.parties', fields: {} });
  const item = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<{ id: string; rev: number }>(page, 'items.create', { projectId: project.id, typeKey, title, fields });
  const claire = await item('partie_prenante', NOMS.claire, { personne: NOMS.claire });
  await item('partie_prenante', NOMS.octave, { personne: NOMS.octave });
  const cahier = await item('action', 'Rédiger le cahier des charges');
  await item('action', 'Valider le budget');
  const liens = async () => (await api<LinkRow[]>(page, 'links.list', { projectId: project.id })).filter((l) => l.kind.startsWith('stakeholders.raci_'));

  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Refonte' }).first().click();
  await page.getByRole('tab', { name: 'Parties prenantes', exact: true }).click();
  await page.getByRole('tab', { name: 'Matrice RACI', exact: true }).click();
  const raci = page.locator('[data-stk="raci"]');
  await expect(raci.locator('[data-stk="raci-legende"]')).toContainText('R = Réalise ; A = Approuve et rend compte ; C = Consulté ; I = Informé');
  const ligne = (ref: string) => raci.locator(`tr[data-item-ref="${ref}"]`);
  const caseDe = (ref: string, pp: string) => ligne(ref).locator(`td[data-stakeholder="${pp}"]`);
  const choix = (activite: string, nom: string) => raci.getByRole('combobox', { name: `${activite} — ${nom}` });
  await expect(ligne('A-1').locator('[data-stk="raci-avis"]')).toHaveText('Aucune lettre');

  // 1. Poser : une lettre = un lien, de la partie prenante vers l'activité.
  await choix('Rédiger le cahier des charges', NOMS.claire).selectOption('R');
  await expect(caseDe('A-1', 'PP-1')).toHaveAttribute('data-letters', 'R');
  expect(await liens()).toMatchObject([{ fromId: claire.id, toId: cahier.id, kind: 'stakeholders.raci_r' }]);
  await expect(ligne('A-1').locator('[data-stk="raci-avis"]')).toHaveText('Aucun « A »');

  // 2. Au clavier : la liste de la case voisine, flèche bas jusqu'à « A ».
  await choix('Rédiger le cahier des charges', NOMS.octave).focus();
  await page.keyboard.press('ArrowDown'); // R
  await page.keyboard.press('ArrowDown'); // A
  await expect(caseDe('A-1', 'PP-2')).toHaveAttribute('data-letters', 'A');
  await expect(ligne('A-1').locator('[data-stk="raci-avis"]')).toHaveText('—');
  // La lettre survolée par la première flèche (« R ») n'a jamais été écrite : un seul lien pour cette case, à l'historique aussi.
  expect((await liens()).map((l) => l.kind).sort()).toEqual(['stakeholders.raci_a', 'stakeholders.raci_r']);
  const journal = JSON.stringify(await api(page, 'history.list', { projectId: project.id }));
  expect(journal.split('stakeholders.raci_').length - 1).toBe(2);

  // 3. Changer : un seul lien reste pour la case ; deux « A » sur la ligne : avertissement, jamais un refus.
  await choix('Rédiger le cahier des charges', NOMS.claire).selectOption('A');
  await expect(caseDe('A-1', 'PP-1')).toHaveAttribute('data-letters', 'A');
  await expect(ligne('A-1').locator('[data-stk="raci-avis"]')).toHaveText('Plusieurs « A » (2)');
  expect((await liens()).map((l) => l.kind).sort()).toEqual(['stakeholders.raci_a', 'stakeholders.raci_a']);
  await shot(page, 'bao12-e2-raci');

  // 4. Recharger l'écran : même matrice.
  await page.getByRole('tab', { name: 'Tableau de bord', exact: true }).click();
  await page.getByRole('tab', { name: 'Parties prenantes', exact: true }).click();
  await page.getByRole('tab', { name: 'Matrice RACI', exact: true }).click();
  await expect(caseDe('A-1', 'PP-1')).toHaveAttribute('data-letters', 'A');
  await expect(caseDe('A-1', 'PP-2')).toHaveAttribute('data-letters', 'A');
  await expect(caseDe('A-2', 'PP-1')).toHaveAttribute('data-letters', '');

  // 5. Retirer.
  await choix('Rédiger le cahier des charges', NOMS.octave).selectOption('');
  await expect(caseDe('A-1', 'PP-2')).toHaveAttribute('data-letters', '');
  expect(await liens()).toHaveLength(1);

  // 6. Deux lettres dans la même case (comme après deux postes) : toutes montrées, « à corriger », puis une seule gardée.
  await api(page, 'links.create', { projectId: project.id, fromId: claire.id, toId: cahier.id, kind: 'stakeholders.raci_i' });
  await expect(caseDe('A-1', 'PP-1')).toHaveAttribute('data-letters', 'AI');
  await expect(raci.locator('[data-stk="raci-conflits"]')).toContainText('À corriger : 1 case porte plusieurs lettres.');
  await expect(choix('Rédiger le cahier des charges', NOMS.claire).locator('option:checked')).toHaveText('À corriger : A, I');
  await shot(page, 'bao12-e2-raci-a-corriger');
  await choix('Rédiger le cahier des charges', NOMS.claire).selectOption({ label: 'Garder I seulement' });
  await expect(caseDe('A-1', 'PP-1')).toHaveAttribute('data-letters', 'I');
  await expect(raci.locator('[data-stk="raci-conflits"]')).toHaveCount(0);
  expect((await liens()).map((l) => l.kind)).toEqual(['stakeholders.raci_i']);

  // 7. Activité terminée : hors de la sélection « ouvertes », dite ; visible avec « Toutes ».
  const actuel = await api<{ rev: number }>(page, 'items.get', { id: cahier.id });
  await api(page, 'items.transition', { id: cahier.id, rev: actuel.rev, to: 'terminee' });
  await expect(ligne('A-1')).toHaveCount(0);
  await expect(raci).toContainText('1 activité terminée ou annulée non montrée.');
  await raci.getByLabel('Activités').selectOption('all');
  await expect(caseDe('A-1', 'PP-1')).toHaveAttribute('data-letters', 'I');
  await app.close();
});

test('matrice RACI en équipe : lecture seule, droit « selon l’élément », lier sans pouvoir retirer — l’écran le dit', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('RACI équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'RACI équipe'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('RACI équipe');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });

  await api(page, 'methods.importDefinition', { definition: methodeEssai() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte', methodKey: 'test.parties', fields: {} });
  const item = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey, title, fields });
  const claire = await item('partie_prenante', NOMS.claire, { personne: NOMS.claire });
  await item('partie_prenante', NOMS.octave, { personne: NOMS.octave });
  const cahier = await item('action', 'Rédiger le cahier des charges');
  await api(page, 'links.create', { projectId: project.id, fromId: claire.id, toId: cahier.id, kind: 'stakeholders.raci_a' });

  await api(page, 'access.enableTeam', { confirm: true });
  const WS = { kind: 'workspace' };
  const READ = { grant: { kind: 'nature', nature: 'read' }, scope: WS };
  const compte = async (name: string, permissions: unknown[]) => {
    const acc = await api<{ id: string }>(page, 'access.createAccount', { name });
    const role = await api<{ id: string }>(page, 'access.createRole', { name: `Rôle ${name}`, permissions });
    await api(page, 'access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    return acc;
  };
  const lise = await compte('Lise', [READ]);
  const paul = await compte('Paul', [READ, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'type', typeKey: 'partie_prenante' } }]);
  const noa = await compte('Noa', [READ, { grant: { kind: 'capability', method: 'links.create' }, scope: WS }]);
  // Créer un lien partout, en retirer « selon l'élément » (droit de retrait limité à un type).
  const mael = await compte('Maël', [
    READ,
    { grant: { kind: 'capability', method: 'links.create' }, scope: WS },
    { grant: { kind: 'capability', method: 'links.delete' }, scope: { kind: 'type', typeKey: 'partie_prenante' } },
  ]);

  const raci = page.locator('[data-stk="raci"]');
  const caseDe = (pp: string) => raci.locator(`tr[data-item-ref="A-1"] td[data-stakeholder="${pp}"]`);
  const ouvrir = async (accountId: string) => {
    await api(page, 'access.selectAccount', { accountId });
    await page.reload();
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Refonte' }).first().click();
    await page.getByRole('tab', { name: 'Parties prenantes', exact: true }).click();
    await page.getByRole('tab', { name: 'Matrice RACI', exact: true }).click();
    await expect(caseDe('PP-1')).toHaveAttribute('data-letters', 'A');
  };

  // 1. Lecture seule : la matrice se lit, aucune liste de saisie, et l'écran dit pourquoi.
  await ouvrir(lise.id);
  await expect(raci.locator('[data-stk="raci-lecture"]')).toHaveText('Matrice en lecture : vous n’avez pas le droit de créer un lien dans ce projet.');
  await expect(raci.getByRole('combobox', { name: / — / })).toHaveCount(0);
  await expect(caseDe('PP-1')).toContainText('A');
  // Relance 1 — boutons de création selon le droit de créer un élément : aucun bouton pour ce compte, et l'écran le dit.
  const stk = page.locator('.stk');
  await page.getByRole('tab', { name: 'Registre et carte', exact: true }).click();
  await expect(stk.locator('[data-stk="creation-refusee"]')).toHaveText('Vous n’avez pas le droit de créer un élément dans ce projet : rien ne peut être ajouté ici.');
  await expect(stk.getByRole('button', { name: /Nouvel élément/ })).toHaveCount(0);
  await expect(stk.getByRole('button', { name: /Reprendre d’un autre projet/ })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Plan de communication', exact: true }).click();
  await expect(stk.locator('[data-stk="creation-refusee"]')).toBeVisible();
  await expect(stk.getByRole('button', { name: /Nouvel élément/ })).toHaveCount(0);
  await expect(stk.getByRole('button', { name: 'Ouvrir les communications' })).toBeVisible();

  // 2. Droit d'écriture limité à un type (« selon l'élément ») : en lecture avec une phrase ; rien n'est tenté sans geste explicite.
  await ouvrir(paul.id);
  const partiel = raci.locator('[data-stk="raci-ecriture-partielle"]');
  await expect(partiel).toContainText('Matrice en lecture : vos droits d’écriture dépendent de l’élément.');
  await expect(raci.getByRole('combobox', { name: / — / })).toHaveCount(0);
  await partiel.getByRole('button', { name: 'Essayer de modifier quand même' }).click();
  await raci.getByRole('combobox', { name: `Rédiger le cahier des charges — ${NOMS.octave}` }).selectOption('R');
  await expect(raci.locator('[data-stk="raci-echec"]')).toContainText('Le changement n’a pas été fait :');
  await expect(caseDe('PP-2')).toHaveAttribute('data-letters', '');
  // Relance 1 — droit de créer limité à un type : le bouton est offert, avec l'avertissement.
  await page.getByRole('tab', { name: 'Registre et carte', exact: true }).click();
  await expect(stk.locator('[data-stk="creation-selon-type"]')).toContainText('Vos droits de création dépendent du type d’élément');
  await expect(stk.getByRole('button', { name: 'Nouvel élément : Partie prenante' })).toBeVisible();

  // 3. Lier sans pouvoir retirer : une case vide se remplit ; une case remplie ne se change ni ne se retire, et l'écran le dit.
  await ouvrir(noa.id);
  await expect(raci.locator('[data-stk="raci-sans-retrait"]')).toContainText('ni la changer ni la retirer : il vous manque le droit de supprimer un lien.');
  // Case remplie : la liste ne propose que sa lettre (ni autre lettre, ni « — »).
  await expect(raci.getByRole('combobox', { name: `Rédiger le cahier des charges — ${NOMS.claire}` }).locator('option')).toHaveText(['A']);
  // Au clavier, trois flèches pour atteindre « C » : seule « C » est écrite — ni « R » ni « A » en chemin, donc aucune case à
  // corriger que ce compte ne pourrait plus corriger, et aucun retrait tenté.
  const octave = raci.getByRole('combobox', { name: `Rédiger le cahier des charges — ${NOMS.octave}` });
  await octave.focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
  await expect(caseDe('PP-2')).toHaveAttribute('data-letters', 'C');
  await expect(octave.locator('option')).toHaveText(['C']);
  await expect(octave).toBeFocused();
  await expect(raci.locator('[data-stk="raci-conflits"]')).toHaveCount(0);
  await expect(raci.locator('[data-stk="raci-echec"]')).toHaveCount(0);
  const tous = await api<{ kind: string }[]>(page, 'links.list', { projectId: project.id });
  expect(tous.map((l) => l.kind).sort()).toEqual(['stakeholders.raci_a', 'stakeholders.raci_c']);

  // 4. Relance 1 — retrait « selon l'élément » : traité comme la création partielle. Sans geste explicite, une case remplie ne
  // propose que sa lettre (aucun retrait tenté) ; l'écran le dit et offre d'essayer.
  await ouvrir(mael.id);
  const retraitPartiel = raci.locator('[data-stk="raci-retrait-partiel"]');
  await expect(retraitPartiel).toContainText('Changer ou retirer une lettre demande de supprimer un lien, et ce droit dépend de l’élément');
  await expect(raci.locator('[data-stk="raci-sans-retrait"]')).toHaveCount(0);
  await expect(raci.getByRole('combobox', { name: `Rédiger le cahier des charges — ${NOMS.claire}` }).locator('option')).toHaveText(['A']);
  await retraitPartiel.getByRole('button', { name: 'Essayer de changer ou de retirer quand même' }).click();
  await expect(retraitPartiel).toHaveCount(0);
  await expect(raci.getByRole('combobox', { name: `Rédiger le cahier des charges — ${NOMS.claire}` }).locator('option')).toHaveText(['—', 'R', 'A', 'C', 'I']);
  expect((await api<{ kind: string }[]>(page, 'links.list', { projectId: project.id })).map((l) => l.kind).sort()).toEqual(['stakeholders.raci_a', 'stakeholders.raci_c']);
  await app.close();
});
