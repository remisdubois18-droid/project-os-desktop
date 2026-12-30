/**
 * D-332 (limite de D-320 levée) : depuis le registre des décisions, un clic ouvre la décision elle-même, pas seulement le haut
 * de la rubrique : la fiche de la demande, l'arbitrage dans l'onglet « Arbitrages » du portefeuille, la décision de jalon dans
 * « Étapes et jalons » (ligne montrée et focus posé), depuis la rubrique de l'espace comme depuis l'onglet du projet.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet, rubriqueProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';

async function api(page: Page, steps: [string, unknown][]): Promise<unknown[]> {
  return page.evaluate(async (steps) => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const out: unknown[] = [];
    for (const [method, params] of steps) {
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      out.push(r.data);
    }
    return out;
  }, steps);
}


test('registre des décisions : chaque ligne ouvre la demande, l’arbitrage ou la décision de jalon concernés', async () => {
  const s = sandbox();
  const { page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Registre');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Registre'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Registre');

  const [alpha] = (await api(page, [['projects.create', { name: 'Refonte intranet', methodKey: 'builtin.phases' }]])) as { id: string; rev: number }[];
  const [request] = (await api(page, [['portfolio.createRequest', { title: 'Portail des associations' }]])) as { id: string; rev: number }[];
  const [project, , arbitration] = (await api(page, [
    ['projects.get', { id: alpha!.id }],
    ['portfolio.decideRequest', { id: request!.id, rev: request!.rev, outcome: 'rejected', note: 'Hors périmètre de la DSI' }],
    ['portfolio.recordArbitration', { title: 'Comité de décembre', decidedOn: '2026-12-10', decision: 'Refonte prioritaire', projects: [{ projectId: alpha!.id, note: 'Prioritaire' }] }],
  ])) as [{ project: { rev: number } }, unknown, { id: string }];
  // Un arbitrage plus ancien, pour que celui qu'on ouvre ne soit pas seul à l'écran.
  await api(page, [
    ['portfolio.recordArbitration', { title: 'Comité de novembre', decidedOn: '2026-11-10', decision: 'Rien ne change', projects: [] }],
    ['phases.decide', { projectId: alpha!.id, rev: project.project.rev, phaseKey: 'cadrage', kind: 'derogation', comment: 'Urgence réglementaire' }],
  ]);

  const openRegister = async () => {
    await rubrique(page, 'Registre des décisions');
    await expect(page.getByRole('heading', { level: 1, name: 'Registre des décisions' })).toBeVisible();
    return page.locator('.decision-register-table');
  };

  // Demande : la fiche de la demande s'ouvre d'emblée (même refusée, hors du filtre « À traiter »).
  let table = await openRegister();
  await table.locator('tr[data-decision-source="demande"]').getByRole('button', { name: /Portail des associations/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Demandes' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: /Portail des associations/ })).toBeVisible();
  await shot(page, 'registre-ouvrir-01-demande');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();

  // Arbitrage : rubrique « Arbitrages » du portefeuille (D-1287), fiche de cet arbitrage montrée et focalisée.
  table = await openRegister();
  await table.locator('tr[data-decision-source="arbitrage"]').filter({ hasText: 'Comité de décembre' }).getByRole('button', { name: /Comité de décembre/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Arbitrages' })).toBeVisible();
  await expect(page.locator('#portfolio-view-title')).toHaveText('Arbitrages');
  const card = page.locator(`[data-anchor="arbitrage:${arbitration.id}"]`);
  await expect(card).toBeFocused();
  await expect(card).toHaveClass(/anchor-target/);
  await expect(card).toBeInViewport();
  await shot(page, 'registre-ouvrir-02-arbitrage');

  // Jalon, depuis la rubrique de l'espace : « Étapes et jalons » du projet, sur la décision.
  table = await openRegister();
  await table.locator('tr[data-decision-source="milestone"]').getByRole('button', { name: / — ouvrir$/ }).click();
  await expect(rubriqueProjet(page, 'Étapes et jalons').and(page.locator('[aria-current="page"]'))).toBeVisible();
  const line = page.locator('.decision-history li[data-anchor^="milestone:"]');
  await expect(line).toBeFocused();
  await expect(line).toContainText('Urgence réglementaire');
  await expect(line).toHaveClass(/anchor-target/);
  await shot(page, 'registre-ouvrir-03-jalon');

  // Même ligne depuis l'onglet du projet ; et l'arbitrage depuis cet onglet ouvre aussi la bonne fiche.
  await ongletProjet(page, 'Registre des décisions', { exact: true });
  const tab = page.locator('.decision-register-table');
  await tab.locator('tr[data-decision-source="milestone"]').getByRole('button', { name: / — ouvrir$/ }).click();
  await expect(rubriqueProjet(page, 'Étapes et jalons').and(page.locator('[aria-current="page"]'))).toBeVisible();
  await expect(page.locator('.decision-history li[data-anchor^="milestone:"]')).toBeFocused();
  await ongletProjet(page, 'Registre des décisions', { exact: true });
  await tab.locator('tr[data-decision-source="arbitrage"]').getByRole('button', { name: /Comité de décembre/ }).click();
  await expect(page.locator('#portfolio-view-title')).toHaveText('Arbitrages');
  await expect(page.locator(`[data-anchor="arbitrage:${arbitration.id}"]`)).toBeFocused();

  // Clôture : la décision s'ouvre dans « Fiche projet », sur la ligne de la clôture.
  const [beta] = (await api(page, [['projects.create', { name: 'Archivage courrier', methodKey: 'builtin.simple' }]])) as { id: string; rev: number }[];
  await api(page, [['projects.close', { id: beta!.id, rev: beta!.rev, kind: 'approved', comment: 'Objectifs atteints' }]]);
  table = await openRegister();
  await table.locator('tr[data-decision-source="milestone"]').filter({ hasText: 'Objectifs atteints' }).getByRole('button', { name: / — ouvrir$/ }).click();
  await expect(rubriqueProjet(page, 'Fiche projet').and(page.locator('[aria-current="page"]'))).toBeVisible();
  const closure = page.locator('.decision-history li[data-anchor^="milestone:"]');
  await expect(closure).toBeFocused();
  await expect(closure).toContainText('Objectifs atteints');
  await shot(page, 'registre-ouvrir-04-cloture');
});
