/**
 * BAO-15, étape 3 (UC-19, UC-16) — produit construit : une demande approuvée à la main (transition existante, geste humain) avec un impact de 3 jours
 * de travail, liée à un élément qui a un successeur ; dans l'onglet « Impacts et fins réelles », aperçu du report (concerné puis successeur), la
 * personne confirme, « 2 éléments repoussés » ; un seul « Annuler » remet les dates et retire la trace ; reporté de nouveau, la trace survit à la
 * relance et le second report est refusé. Relance 1 : un compte « Planificateur » (lectures, `items.update`, `links.create`, sans `links.delete`)
 * reporte puis annule : dates remises, traces gardées et dites, aucun refus inscrit au Journal. Le réglage des impacts dans le Studio est couvert par `changements.spec.ts` (ici : par l'API).
 *
 * Valeurs comptées à la main, jours de l'équipe du lundi au vendredi (octobre 2031 : 13 lu, 17 ve, 20 lu, 24 ve ; aucun jour férié).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, sansCodeSurCePoste, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('report d’une demande approuvée au planning : aperçu, confirmation, annulation, trace après relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Report au planning');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Report au planning'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Report au planning');

  // Méthode : copie de la méthode par phases avec le bloc `modules.changes` (réglé dans le Studio par `changements.spec.ts`).
  const phases = (await api<{ key: string; version: string; status: string }[]>(page, 'methods.list')).find((m) => m.key === 'builtin.phases')!;
  const draft = await api<{ key: string; version: string }>(page, 'methods.createDraft', { from: { key: phases.key, version: phases.version } });
  const stored = await api<{ definition: Record<string, unknown> }>(page, 'methods.get', { key: draft.key, version: draft.version });
  const definition = { ...stored.definition, modules: { ...((stored.definition.modules as object) ?? {}), changes: { types: [{ typeKey: 'changement', delayField: 'impact_delai' }] } } };
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });

  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Gymnase', methodKey: draft.key, methodVersion: draft.version });
  const a = await api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Terrasser', fields: { debut: '2031-10-13', echeance: '2031-10-17' } });
  const b = await api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Couler la dalle', fields: { debut: '2031-10-20', echeance: '2031-10-21' } });
  await api(page, 'links.create', { projectId: project.id, fromId: b.id, toId: a.id, kind: 'depends_on' });
  const c = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: project.id, typeKey: 'changement', title: 'Sol instable', fields: { impact_delai: 3, justification: 'Étude de sol' } });
  await api(page, 'items.transition', { id: c.id, rev: c.rev, to: 'en_instruction' });

  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Gymnase' }).first().click();

  // Approbation : la transition existante, faite par la personne, avec son commentaire.
  const dialog = page.getByRole('dialog');
  await ongletProjet(page, 'Changements', { exact: true });
  await page.locator('tr[data-item-ref="C-1"]').getByRole('button', { name: 'Sol instable' }).click();
  await dialog.getByRole('button', { name: 'Approuver' }).click();
  await dialog.getByLabel('Commentaire pour « Approuver »').fill('Accord du comité');
  await dialog.getByRole('button', { name: 'Confirmer' }).click();
  await expect(dialog.getByRole('button', { name: 'Approuver' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Annuler' }).click();

  // Élément concerné, puis aperçu du report.
  await ongletProjet(page, 'Impacts et fins réelles', { exact: true });
  const row = page.locator('tr[data-change-ref="C-1"]');
  await row.getByLabel('Élément concerné par C-1').selectOption({ label: 'A-1 — Terrasser' });
  await row.getByRole('button', { name: 'Lier à C-1' }).click();
  await expect(row.locator('[data-affected="A-1"]')).toBeVisible();
  const section = page.locator('[data-changes="report"]');
  await expect(section.locator('[data-report="C-1"]')).toContainText('+3 jours de travail');
  await section.getByRole('button', { name: 'Aperçu du report de C-1' }).click();
  const preview = section.locator('[data-changes="report-apercu"]');
  await expect(preview.locator('[data-report-step="A-1"]')).toContainText('concerné par la demande');
  await expect(preview.locator('[data-report-step="A-1"] [data-col="dates"]')).toHaveText('du 16/10/2031 au 22/10/2031');
  await expect(preview.locator('[data-report-step="A-2"]')).toContainText('successeur');
  await expect(preview.locator('[data-report-step="A-2"] [data-col="dates"]')).toHaveText('du 23/10/2031 au 24/10/2031');
  // Rien n'est écrit avant la confirmation.
  expect((await api<{ fields: Record<string, unknown> }>(page, 'items.get', { id: a.id })).fields.echeance).toBe('2031-10-17');
  await shot(page, 'bao15-03-apercu-report');

  const message = section.locator('[data-changes="report-message"]');
  await preview.getByRole('button', { name: 'Confirmer le report' }).click();
  await expect(message).toContainText('2 éléments repoussés.');
  const dates = async (id: string) => {
    const f = (await api<{ fields: Record<string, unknown> }>(page, 'items.get', { id })).fields;
    return [f.debut, f.echeance];
  };
  expect(await dates(a.id)).toEqual(['2031-10-16', '2031-10-22']);
  expect(await dates(b.id)).toEqual(['2031-10-23', '2031-10-24']);
  expect((await api<{ state: string }>(page, 'items.get', { id: c.id })).state).toBe('approuvee');
  await expect(section.locator('[data-report="C-1"] [data-report-done]')).toContainText('Déjà reportée (A-1, A-2)');

  // Un seul « Annuler » : dates remises, trace retirée, report de nouveau offert.
  await section.getByTestId('changes-report-undo').click();
  await expect(message).toContainText('Report annulé.');
  await expect(message).toContainText('Traces du report retirées.');
  expect(await dates(a.id)).toEqual(['2031-10-13', '2031-10-17']);
  expect(await dates(b.id)).toEqual(['2031-10-20', '2031-10-21']);
  expect(await api<unknown[]>(page, 'links.list', { projectId: project.id, kind: 'changes.reported' })).toEqual([]);

  // Reporté de nouveau : la trace survit à la relance et le second report est refusé.
  await section.getByRole('button', { name: 'Aperçu du report de C-1' }).click();
  await preview.getByRole('button', { name: 'Confirmer le report' }).click();
  await expect(message).toContainText('2 éléments repoussés.');
  await app.close();

  ({ app, page } = await launch(s));
  try {
    await page.getByRole('button', { name: 'Gymnase' }).first().click();
    await ongletProjet(page, 'Impacts et fins réelles', { exact: true });
    const again = page.locator('[data-changes="report"] [data-report="C-1"]');
    await expect(again.locator('[data-report-done]')).toContainText('Déjà reportée (A-1, A-2)');
    await expect(again.getByRole('button', { name: 'Aperçu du report de C-1' })).toHaveCount(0);
    expect(await dates(a.id)).toEqual(['2031-10-16', '2031-10-22']);
  } finally {
    await app.close();
  }
});

test('relance 1 : « Planificateur » sans links.delete — « Annuler » remet les dates, garde les traces et le dit, aucun refus au Journal', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Report sans retrait');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Report sans retrait'));
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Report sans retrait');
    const phases = (await api<{ key: string; version: string }[]>(page, 'methods.list')).find((m) => m.key === 'builtin.phases')!;
    const draft = await api<{ key: string; version: string }>(page, 'methods.createDraft', { from: { key: phases.key, version: phases.version } });
    const stored = await api<{ definition: Record<string, unknown> }>(page, 'methods.get', { key: draft.key, version: draft.version });
    const definition = { ...stored.definition, modules: { ...((stored.definition.modules as object) ?? {}), changes: { types: [{ typeKey: 'changement', delayField: 'impact_delai' }] } } };
    await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition });
    await api(page, 'methods.publish', { key: draft.key, version: draft.version });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Préau', methodKey: draft.key, methodVersion: draft.version });
    const a = await api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Terrasser', fields: { debut: '2031-10-13', echeance: '2031-10-17' } });
    const b = await api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Couler la dalle', fields: { debut: '2031-10-20', echeance: '2031-10-21' } });
    await api(page, 'links.create', { projectId: project.id, fromId: b.id, toId: a.id, kind: 'depends_on' });
    // Approbation préparée par l'API (le geste humain est couvert par le parcours précédent).
    let c = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: project.id, typeKey: 'changement', title: 'Sol instable', fields: { impact_delai: 3 } });
    c = await api(page, 'items.transition', { id: c.id, rev: c.rev, to: 'en_instruction' });
    await api(page, 'items.transition', { id: c.id, rev: c.rev, to: 'approuvee', comment: 'Accord du comité' });
    await api(page, 'links.create', { projectId: project.id, fromId: c.id, toId: a.id, kind: 'changes.affects' });

    await api(page, 'access.enableTeam', { confirm: true });
    await sansCodeSurCePoste(page);
    const ws = { kind: 'workspace' };
    const role = await api<{ id: string }>(page, 'access.createRole', {
      name: 'Planificateur',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: ws },
        { grant: { kind: 'capability', method: 'items.update' }, scope: ws },
        { grant: { kind: 'capability', method: 'links.create' }, scope: ws },
      ],
    });
    const max = await api<{ id: string }>(page, 'access.createAccount', { name: 'Max' });
    await api(page, 'access.assign', { accountId: max.id, roleId: role.id, scope: ws });
    const denials = async () => (await api<{ entityKind: string }[]>(page, 'history.list', { limit: 500 })).filter((e) => e.entityKind === 'access_denial').length;
    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await nav.getByRole('button', { name: 'Aide', exact: true }).click();
    await api(page, 'access.selectAccount', { accountId: max.id });
    await expect(page.getByTestId('current-account')).toContainText('Max');
    const before = await denials();

    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Préau' }).first().click();
    await ongletProjet(page, 'Impacts et fins réelles', { exact: true });
    const section = page.locator('[data-changes="report"]');
    await section.getByRole('button', { name: 'Aperçu du report de C-1' }).click();
    const message = section.locator('[data-changes="report-message"]');
    await section.locator('[data-changes="report-apercu"]').getByRole('button', { name: 'Confirmer le report' }).click();
    await expect(message).toContainText('2 éléments repoussés.');

    await section.getByTestId('changes-report-undo').click();
    await expect(message).toContainText('Report annulé.');
    await expect(message).toContainText('Traces gardées : votre compte ne peut pas retirer de lien.');
    const dates = async (id: string) => {
      const f = (await api<{ fields: Record<string, unknown> }>(page, 'items.get', { id })).fields;
      return [f.debut, f.echeance];
    };
    expect(await dates(a.id)).toEqual(['2031-10-13', '2031-10-17']);
    expect(await dates(b.id)).toEqual(['2031-10-20', '2031-10-21']);
    expect(await api<unknown[]>(page, 'links.list', { projectId: project.id, kind: 'changes.reported' })).toHaveLength(2);
    await expect(section.locator('[data-report="C-1"] [data-report-done]')).toContainText('Déjà reportée (A-1, A-2)');
    expect(await denials()).toBe(before);
    await shot(page, 'bao15-04-traces-gardees-sans-droit');
  } finally {
    await app.close();
  }
});
