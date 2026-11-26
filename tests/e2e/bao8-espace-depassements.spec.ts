/**
 * BAO-8, étape 4d (D-271, réponse 14 ; UC-18, UC-37, UC-08) — espace des dépassements dans l'application assemblée :
 * - parcours de l'exemple de la réponse 14 dans l'onglet Budget : « Marquer vu » (500 €), commande relevée à 7 000 € dans la
 *   fiche de la ligne (le dépassement disparaît), payé 7 300 € (nouveau dépassement de 300 €), cause « Frais de port » ;
 * - la section « Dépassements », sous les alertes, est repliée : état présent seulement ; « Afficher les dépassements
 *   passés » montre les deux dépassements, chacun avec son geste, sa date et son auteur ;
 * - l'export Excel (avec l'historique) relit le tableau « Dépassements » ;
 * - projet en équipe : un second compte qui lit le projet et son budget **sans l'historique** voit l'état présent seulement
 *   et la phrase, sans bouton.
 * Méthode : l'exemple du budget (cause facultative par défaut). Valeurs écrites à la main.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { readSheet } from '../../src/core/imports/xlsx';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { launch, sandbox, sansCodeSurCePoste, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

const api = async <T>(page: Page, method: string, params: unknown): Promise<T> =>
  page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;

async function publishMethod(page: Page): Promise<{ key: string; committedLabel: string }> {
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.bao8.espace', name: 'Méthode espace des dépassements' });
  const definition = withRecommendedFinance(draft.definition);
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
  const committedLabel = definition.objectTypes.find((t) => t.key === 'ligne_budgetaire')!.fields.find((f) => f.key === 'montant_engage')!.label;
  return { key: draft.key, committedLabel };
}

async function openProject(page: Page, name: string) {
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name }).first().click();
}

const lineRow = (page: Page, title: string) => page.locator('[data-finance="lignes"] tbody tr', { hasText: title });
const DAY = /\d{2}\/\d{2}\/\d{4}/.source;

test('espace des dépassements : exemple de la réponse 14 dans l’onglet Budget, section repliée puis ouverte, export, compte sans historique', async () => {
  const s = sandbox();
  const { app, page } = (await launch(s)) as { app: ElectronApplication; page: Page };
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’espace').fill('Espace des dépassements');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace des dépassements'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  const method = await publishMethod(page);
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet espace', methodKey: method.key, fields: {} });
  const licences = await api<{ id: string; ref: string }>(page, 'items.create', { projectId: project.id, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 } });

  await page.reload();
  await openProject(page, 'Projet espace');
  await ongletProjet(page, 'Budget', { exact: true });
  const section = page.locator('[data-finance="depassements"]');
  const etat = lineRow(page, 'Licences').locator('[data-finance="depassement-etat"]');
  const dialog = page.getByRole('dialog');
  const saisir = async (label: string, montant: string) => {
    await page.locator('[data-finance="lignes"]').getByRole('button', { name: 'Licences' }).click();
    await dialog.getByLabel(label).fill(montant);
    await dialog.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(dialog).toBeHidden();
  };

  // Section repliée : état présent seulement, aucun geste, aucune date.
  await expect(section.getByRole('heading')).toHaveText('Dépassements (1)');
  await expect(section).toContainText(/« Licences » — dépassement présent : de 500\s€/);
  await expect(section.getByRole('button', { name: 'Afficher les dépassements passés' })).toBeVisible();
  await expect(section).not.toContainText('apparu le');

  // « vu » pour 500 €, commande relevée à 7 000 €, payé 7 300 €, cause « Frais de port ».
  await lineRow(page, 'Licences').getByRole('button', { name: 'Marquer vu' }).click();
  await expect(etat).toHaveText('Dépassement vu');
  await expect(section).toContainText('dépassement présent : vu');
  await saisir(method.committedLabel, '7000');
  await expect(lineRow(page, 'Licences').locator('[data-finance="depassement-commande"]')).toHaveCount(0);
  await expect(section.getByRole('heading')).toHaveText('Dépassements (0)');
  await saisir('Montant payé', '7300');
  await expect(etat).toHaveText(/^Dépassement de 300\s€ — nouveau : le précédent, traité pour 500\s€, a disparu ; sa trace reste dans l’historique de la ligne$/);
  await lineRow(page, 'Licences').getByRole('button', { name: 'Écrire la cause…' }).click();
  await dialog.getByLabel('Cause du dépassement').fill('Frais de port');
  await dialog.getByRole('button', { name: 'Enregistrer la cause' }).click();
  await expect(dialog).toBeHidden();
  await expect(etat).toHaveText('Dépassement expliqué');
  await expect(section.getByRole('heading')).toHaveText('Dépassements (1)');
  await expect(section).toContainText('dépassement présent : expliqué');
  await expect(section).not.toContainText('commande relevée');

  // Section ouverte : les deux dépassements, chacun avec son geste, sa date et son auteur.
  await section.getByRole('button', { name: 'Afficher les dépassements passés' }).click();
  await expect(section.getByRole('heading')).toHaveText('Dépassements (2)');
  const entry = section.locator(`[data-overrun-ref="${licences.ref}"]`);
  await expect(entry.locator('[data-overrun-present="non"]')).toHaveText(new RegExp(`dépassement apparu le ${DAY} \\(payé 6\\s500\\s€, commandé 6\\s000\\s€\\), « vu » pour 500\\s€ le ${DAY} par .+, disparu le ${DAY} \\(commande relevée\\)`));
  await expect(entry.locator('[data-overrun-present="oui"]')).toHaveText(new RegExp(`dépassement apparu le ${DAY} \\(payé 7\\s300\\s€, commandé 7\\s000\\s€\\), cause « Frais de port » le ${DAY} par .+, présent : expliqué`));
  await expect(section.getByRole('button', { name: 'Masquer les dépassements passés' })).toBeVisible();
  // Relance 1 (m4) : « Actualiser » relit tout ; le contenu reste le même.
  await section.getByRole('button', { name: 'Actualiser' }).click();
  await expect(entry.locator('[data-overrun-present="non"]')).toContainText('disparu le');
  await expect(section.getByRole('heading')).toHaveText('Dépassements (2)');
  await expect(section.getByRole('button', { name: 'Actualiser' })).toBeEnabled();
  await section.scrollIntoViewIfNeeded();
  await shot(page, 'bao8-espace-depassements', { hideNotifications: true });

  // Export Excel, avec l'historique : le tableau « Dépassements » est relu.
  const target = join(s.root, 'espace.xlsx');
  await api(page, 'finance.exportBudget', { projectId: project.id, format: 'xlsx', targetPath: target, overrunHistory: true });
  const rows = readSheet(zipEntries(target).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8'), [], new Set(), false).records.map((r) => r.cells);
  const title = rows.findIndex((r) => r[0] === 'Dépassements (2)');
  expect(title).toBeGreaterThan(-1);
  const head = rows[title + 1]!;
  expect(head.slice(0, 14)).toEqual(['Réf.', 'Objet', 'Apparu le', 'Payé à l’apparition', 'Commandé à l’apparition', 'Dépassement le plus haut', 'Geste', 'Cause', 'Coût du dépassement', 'Somme gardée', 'Geste par', 'Geste le', 'Disparu le', 'Raison']);
  const col = (n: string) => head.indexOf(n);
  const body = [rows[title + 2]!, rows[title + 3]!];
  expect(body.map((r) => [r[0], r[col('Payé à l’apparition')], r[col('Commandé à l’apparition')], r[col('Dépassement le plus haut')], r[col('Geste')], r[col('Cause')], r[col('Somme gardée')], r[col('Raison')]])).toEqual([
    [licences.ref, '6500', '6000', '500', 'Vu', '—', '500', 'commande relevée'],
    [licences.ref, '7300', '7000', '300', 'Cause écrite', 'Frais de port', '300', 'présent : expliqué'],
  ]);

  // Projet en équipe : un second compte lit le projet et son budget, pas l'historique.
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const noe = await api<{ id: string }>(page, 'access.createAccount', { name: 'Noé' });
  const groups = ['projects', 'items', 'documents', 'recordings', 'meetings', 'connectors', 'templates', 'finance', 'providers', 'imports', 'portfolio', 'checklist', 'extensions', 'methods', 'packs', 'communications', 'milestones', 'proposals', 'links', 'risks', 'files', 'workcal', 'workspace'];
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Lecture sans historique',
    permissions: groups.map((group) => ({ grant: { kind: 'group', group, nature: 'read' }, scope: { kind: 'workspace' } })),
  });
  await api(page, 'access.assign', { accountId: noe.id, roleId: role.id, scope: { kind: 'workspace' } });
  await api(page, 'access.selectAccount', { accountId: noe.id });
  await page.reload();
  await expect(page.getByTestId('current-account')).toContainText('Noé');
  const mine = await api<{ capabilities: { method: string; decision: string }[] }>(page, 'access.myPermissions', { projectId: project.id });
  expect(['always', 'granted', 'partial']).not.toContain(mine.capabilities.find((c) => c.method === 'history.list')?.decision);
  await openProject(page, 'Projet espace');
  await ongletProjet(page, 'Budget', { exact: true });
  await expect(section.getByRole('heading')).toHaveText('Dépassements (1)');
  await expect(section).toContainText('dépassement présent : expliqué');
  await expect(section).toContainText('L’historique des dépassements n’est pas montré : votre compte ne lit pas l’historique de ce projet.');
  await expect(section.getByRole('button', { name: 'Afficher les dépassements passés' })).toHaveCount(0);
  await expect(section).not.toContainText('apparu le');
  await expect(section).not.toContainText('commande relevée');
  await section.scrollIntoViewIfNeeded();
  await shot(page, 'bao8-espace-depassements-sans-historique', { hideNotifications: true });
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  await app.close();
});
