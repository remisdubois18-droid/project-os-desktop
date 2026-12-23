/**
 * Mandat D-288, tranche x-d (EXT-D5, EXT-D1, EXT-D3, S19, EXT-D4) — produit construit, données fictives écrites à la main. Recette du mandat :
 * une référence initiale (Licences prévu 2 000 €, enveloppe 10 000 €), une hausse approuvée de 1 000 € et une économie approuvée de 500 € ;
 * le chef de projet reporte la hausse (geste à l'écran), lit dans « Impacts et fins réelles » les montants initiaux, révisés et réalisés et les
 * deux décisions qui expliquent les écarts (l'économie montrée sans effet choisi : « constater plus tard », D-290) ; puis, dans le dossier d'opportunité, rapproche
 * ses hypothèses du budget et fige le rapprochement (montants tapés jamais remplacés). Panne : version concurrente du dossier, refusée, le
 * rapprochement figé reste. L'accès limité est vérifié par l'essai d'intégration `mandat-extd.test.ts` (comptes d'équipe).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { OpportunityData } from '../../src/core/analyses/opportunity';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { formatMoney } from '../../src/core/finance/format';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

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

const eur = (n: number) => `${formatMoney(n)} €`;
type Budget = { envelope: { value: number | null } | null; totals: { planned: number; actual: number }; lines: { title: string; planned: number | null; committed: number | null; actual: number | null }[] };
type Analysis = { id: string; rev: number; title: string; data: OpportunityData };

test('arbitrages financiers : hausse reportée, économie sans effet, écarts expliqués ; rapprochement du dossier figé', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Arbitrages');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Arbitrages'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Arbitrages');

    // Méthode : copie de la méthode par phases, budget recommandé, impacts des changements et onglet des analyses.
    const phases = (await api<{ key: string; version: string }[]>(page, 'methods.list')).find((m) => m.key === 'builtin.phases')!;
    const draft = await api<{ key: string; version: string }>(page, 'methods.createDraft', { from: { key: phases.key, version: phases.version } });
    const stored = await api<{ definition: MethodDefinition }>(page, 'methods.get', { key: draft.key, version: draft.version });
    const fin = withRecommendedFinance(stored.definition);
    const definition = { ...fin, modules: { ...(fin.modules ?? {}), changes: { types: [{ typeKey: 'changement', costField: 'impact_cout' }] }, analyses: {} } };
    await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition });
    await api(page, 'methods.publish', { key: draft.key, version: draft.version });

    const created = await api<{ id: string; rev: number }>(page, 'projects.create', { name: 'Médiathèque', methodKey: draft.key, methodVersion: draft.version });
    const projectId = created.id;
    await api(page, 'projects.update', { id: projectId, rev: created.rev, fields: { enveloppe_budgetaire: 10000 } });
    const licences = await api<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 2000 } });
    await api(page, 'baselines.capture', { projectId, label: 'Référence initiale' });
    // Approbations par la transition existante (le geste d'approbation à l'écran est couvert par `changements-report-budget.spec.ts`).
    const approve = async (title: string, impact: number) => {
      let c = await api<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey: 'changement', title, fields: { impact_cout: impact } });
      c = await api(page, 'items.transition', { id: c.id, rev: c.rev, to: 'en_instruction' });
      return api<{ id: string; rev: number }>(page, 'items.transition', { id: c.id, rev: c.rev, to: 'approuvee', comment: 'Accord du comité' });
    };
    await approve('Mobilier en plus', 1000);
    await approve('Marché renégocié', -500);

    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Projets');
    await ouvrirProjet(page, 'Médiathèque');
    await ongletProjet(page, 'Impacts et fins réelles', { exact: true });

    const section = page.locator('[data-changes="budget"]');
    const ecarts = section.locator('[data-changes="budget-ecarts"]');
    const cells = (measure: string) => ecarts.locator(`[data-ecart="${measure}"] > *`);
    // Avant le report : aucun écart ; la hausse n'est pas encore reportée, l'économie n'a aucun effet.
    await expect(cells('planned')).toHaveText(['Prévu', eur(2000), eur(2000), eur(0), eur(0), eur(0)]);
    await expect(ecarts.locator('[data-decision="C-1"]')).toContainText('hausse approuvée, pas encore reportée au budget.');
    await expect(ecarts.locator('[data-decision="C-2"]')).toContainText(`−${eur(500)} : économie approuvée : aucun effet au budget`);

    // Geste du chef de projet : report de la hausse (ligne et enveloppe, EXT-D1).
    await section.getByRole('button', { name: 'Aperçu du report au budget de C-1' }).click();
    await section.locator('[data-changes="budget-apercu"]').getByRole('button', { name: 'Confirmer le report au budget' }).click();
    await expect(section.locator('[data-changes="budget-message"]')).toContainText(`Ligne budgétaire créée : prévu ${eur(1000)} ; enveloppe relevée à ${eur(11000)}.`);
    // L'économie n'a jamais de bouton de report (EXT-D3).
    await expect(section.getByRole('button', { name: 'Aperçu du report au budget de C-2' })).toHaveCount(0);

    // Réalisé saisi ailleurs (fictif) : le bloc se relit.
    const lic = await api<{ id: string; rev: number }>(page, 'items.get', { id: licences.id });
    await api(page, 'items.update', { id: lic.id, rev: lic.rev, fields: { montant_realise: 1200 } });

    await expect(cells('planned')).toHaveText(['Prévu', eur(2000), eur(3000), `+${eur(1000)}`, `+${eur(1000)}`, eur(0)]);
    await expect(cells('envelope')).toHaveText(['Enveloppe', eur(10000), eur(11000), `+${eur(1000)}`, '—', '—']);
    await expect(cells('actual')).toHaveText(['Réalisé', eur(0), eur(1200), `+${eur(1200)}`, '—', '—']);
    await expect(ecarts.locator('caption')).toContainText('Référence n° 1 « Référence initiale »');
    await expect(ecarts.locator('[data-decision="C-1"]')).toContainText(`+${eur(1000)} : reportée au budget (B-2) le `);
    await expect(ecarts.locator('[data-decision="C-2"]')).toContainText('aucun effet au budget');
    await shot(page, 'mandat-extd-01-ecarts-decisions');

    // S19 et EXT-D3 : totaux sans double comptage ; aucune ligne ni montant négatif venus de l'économie ; enveloppe relevée une seule fois.
    const budget = await api<Budget>(page, 'finance.budget', { projectId });
    expect(budget.totals.planned).toBe(3000);
    expect(budget.envelope?.value).toBe(11000);
    expect(budget.lines.map((l) => l.title)).toEqual(['Licences', 'Changement C-1 : Mobilier en plus']);
    for (const l of budget.lines) for (const n of [l.planned, l.committed, l.actual]) expect(n === null || n >= 0).toBe(true);

    // EXT-D4 : dossier d'opportunité, hypothèses tapées, rapprochement lu sur demande puis figé.
    await ongletProjet(page, 'Analyses', { exact: true });
    await page.locator('[data-analyses="racine"]').waitFor();
    await page.getByLabel('Nouvelle analyse').selectOption('opportunity');
    await page.getByRole('button', { name: 'Créer', exact: true }).click();
    const editor = page.locator('[data-analyses="editeur"]');
    await editor.getByLabel('Titre').fill('Dossier de la médiathèque');
    await editor.getByLabel('Investissement de départ').fill('2500');
    await editor.getByLabel('Coûts de l’année 1').fill('200');
    await editor.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(editor.getByRole('status').filter({ hasText: 'Enregistré.' })).toBeVisible();

    const rapprochement = editor.locator('[data-dossier="rapprochement"]');
    await rapprochement.getByRole('button', { name: 'Rapprocher du budget' }).click();
    const apercu = rapprochement.locator('[data-dossier="rapprochement-apercu"]');
    await expect(apercu.locator('[data-rapprochement="investment"] > *')).toHaveText(['Hypothèse du dossier', 'Investissement de départ', eur(2500), '']);
    await expect(apercu.locator('[data-rapprochement="planned"] > *')).toHaveText(['Budget approuvé', 'Prévu au budget', eur(3000), `+${eur(500)}`]);
    await expect(apercu.locator('[data-rapprochement="envelope"] > *')).toHaveText(['Budget approuvé', 'Enveloppe du projet', eur(11000), `+${eur(8500)}`]);
    await expect(apercu.locator('[data-rapprochement="actual"] > *')).toHaveText(['Réalisé et prévision', 'Réalisé (payé)', eur(1200), `−${eur(1300)}`]);
    await rapprochement.getByRole('button', { name: 'Figer ce rapprochement' }).click();
    await expect(rapprochement.locator('[data-dossier="rapprochement-message"]')).toHaveText('Rapprochement figé dans le dossier : enregistrez le dossier pour le garder.');
    await expect(rapprochement.locator('[data-dossier="rapprochement-fige"] caption')).toHaveText(/^Rapprochement figé le \d\d\/\d\d\/\d{4} par .+$/);
    await editor.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(editor.getByRole('status').filter({ hasText: 'Enregistré.' })).toBeVisible();
    await shot(page, 'mandat-extd-02-rapprochement-fige');

    const dossiers = await api<(Analysis & { kind: string })[]>(page, 'analysis.list', { projectId });
    const saved = dossiers.find((d) => d.kind === 'opportunity')!;
    expect(saved.data.investment).toBe(2500);
    expect(saved.data.years).toEqual([{ gain: 0, cost: 200 }]);
    expect(saved.data.reconciliation).toMatchObject({ investment: 2500, costs: 200, planned: 3000, envelope: 11000, actual: 1200 });
    expect(saved.data.reconciliation!.frozenBy.trim()).not.toBe('');

    // Panne : le dossier est modifié ailleurs pendant une saisie ; l'enregistrement est refusé, le rapprochement figé reste.
    await rapprochement.getByRole('button', { name: 'Retirer le rapprochement figé' }).click();
    await api(page, 'analysis.update', { projectId, id: saved.id, rev: saved.rev, title: saved.title, data: { ...saved.data, recommendation: 'Retenir B.' } });
    await editor.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(editor.getByText('Cette analyse a été modifiée entre-temps')).toBeVisible();
    const after = (await api<Analysis[]>(page, 'analysis.list', { projectId })).find((d) => d.id === saved.id)!;
    expect(after.data.reconciliation).toEqual(saved.data.reconciliation);
    expect(after.data.investment).toBe(2500);
  } finally {
    await app.close();
  }
});
