/**
 * Mandat D-288, tranche x-d2 (EXT-D2, EXT-D5, S19, EXT-D3 ; décision D-290, Q10) — produit construit, données fictives écrites à la main.
 * Référence initiale (Licences prévu 2 000 €, enveloppe 10 000 €) ; hausse C-1 de +1 000 € reportée par le geste à l'écran (ligne B-2,
 * enveloppe 11 000 €) ; économie C-2 de −500 € approuvée. Le chef de projet ouvre « Choisir l’effet » sur l'économie :
 * - « Constater plus tard » (défaut) : rien n'est écrit, les montants restent ;
 * - panne : la fiche du projet change entre l'aperçu et la confirmation : « La fiche du projet a changé : rouvrez l’aperçu. », rien d'écrit ;
 * - « Libérer » sur Licences : par défaut l'enveloppe seule (« Enveloppe : 11 000 € → 10 500 € », prévu inchangé) ; la case « Baisser aussi
 *   le prévu de B-1 de 500 € » cochée, l'aperçu dit aussi « prévu 2 000 € → 1 500 € » ; confirmé ; la décision dit « économie libérée (B-1)
 *   le … » ; écart du prévu +500 € dont décisions +500 € ; enveloppe 10 500 € relue par l'API ;
 * - « Annuler » : 11 000 € et 2 000 € remis, trace retirée, retour à « à constater plus tard » ;
 * - « Réaffecter » de Licences vers B-2 : 1 500 € et 1 500 €, enveloppe 11 000 € ;
 * - relance de l'application : la trace est gardée, un second effet est refusé.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { formatAmount } from '../../src/core/finance/format';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { launch, sandbox, shot } from './app';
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

const eur = (n: number) => `${formatAmount(n)} €`;
type Budget = { envelope: { value: number | null } | null; totals: { planned: number }; lines: { ref: string; title: string; planned: number | null }[] };
const SAVING_KINDS = ['changes.released', 'changes.released_planned', 'changes.reallocated', 'changes.reallocated_to'];

test('économie approuvée : constater plus tard, libérer, annuler, réaffecter ; trace gardée après relance', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  let projectId = '';
  const savingLinks = async () => {
    const out: { kind: string; toId: string }[] = [];
    for (const kind of SAVING_KINDS) out.push(...(await api<{ kind: string; toId: string }[]>(page, 'links.list', { projectId, kind })));
    return out;
  };
  const amounts = async () => {
    const b = await api<Budget>(page, 'finance.budget', { projectId });
    return { envelope: b.envelope?.value ?? null, lines: b.lines.map((l) => [l.ref, l.planned]) };
  };
  try {
    await page.getByLabel('Nom de l’espace').fill('Économies');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Économies'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Économies');

    // Méthode : copie de la méthode par phases, budget recommandé et impacts des changements.
    const phases = (await api<{ key: string; version: string }[]>(page, 'methods.list')).find((m) => m.key === 'builtin.phases')!;
    const draft = await api<{ key: string; version: string }>(page, 'methods.createDraft', { from: { key: phases.key, version: phases.version } });
    const stored = await api<{ definition: MethodDefinition }>(page, 'methods.get', { key: draft.key, version: draft.version });
    const fin = withRecommendedFinance(stored.definition);
    const definition = { ...fin, modules: { ...(fin.modules ?? {}), changes: { types: [{ typeKey: 'changement', costField: 'impact_cout' }] } } };
    await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition });
    await api(page, 'methods.publish', { key: draft.key, version: draft.version });

    const created = await api<{ id: string; rev: number }>(page, 'projects.create', { name: 'Médiathèque', methodKey: draft.key, methodVersion: draft.version });
    projectId = created.id;
    await api(page, 'projects.update', { id: projectId, rev: created.rev, fields: { enveloppe_budgetaire: 10000 } });
    await api(page, 'items.create', { projectId, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 2000 } });
    await api(page, 'baselines.capture', { projectId, label: 'Référence initiale' });
    // Approbations par la transition existante (le geste d'approbation à l'écran est couvert par `changements-report-budget.spec.ts`).
    const approve = async (title: string, impact: number) => {
      let c = await api<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey: 'changement', title, fields: { impact_cout: impact } });
      c = await api(page, 'items.transition', { id: c.id, rev: c.rev, to: 'en_instruction' });
      return api<{ id: string; rev: number }>(page, 'items.transition', { id: c.id, rev: c.rev, to: 'approuvee', comment: 'Accord du comité' });
    };
    await approve('Mobilier en plus', 1000);
    await approve('Marché renégocié', -500);

    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Médiathèque' }).first().click();
    await ongletProjet(page, 'Impacts et fins réelles', { exact: true });

    const section = page.locator('[data-changes="budget"]');
    const ecarts = section.locator('[data-changes="budget-ecarts"]');
    const cells = (measure: string) => ecarts.locator(`[data-ecart="${measure}"] > *`);
    const decisionC2 = ecarts.locator('[data-decision="C-2"]');
    const rowC2 = section.locator('[data-budget-report="C-2"]');
    const choose = section.getByRole('button', { name: 'Choisir l’effet de l’économie de C-2' });
    const panel = section.locator('[data-changes="economie-panneau"]');
    const message = section.locator('[data-changes="economie-message"]');

    // Geste : report de la hausse C-1 (ligne B-2 et enveloppe 11 000 €).
    await section.getByRole('button', { name: 'Aperçu du report au budget de C-1' }).click();
    await section.locator('[data-changes="budget-apercu"]').getByRole('button', { name: 'Confirmer le report au budget' }).click();
    await expect(section.locator('[data-changes="budget-message"]')).toContainText(`enveloppe relevée à ${eur(11000)}`);

    // La décision de l'économie dit « à constater plus tard » ; la rangée garde le refus du report et offre « Choisir l’effet ».
    await expect(decisionC2).toContainText(`−${eur(500)} : économie approuvée : aucun effet au budget, à constater plus tard (par défaut).`);
    await expect(rowC2).toContainText('Impact sur le coût négatif (économie) : montré, jamais reporté.');
    await expect(section.getByRole('button', { name: 'Aperçu du report au budget de C-2' })).toHaveCount(0);

    // Constater plus tard (défaut) : panneau ouvert, rien n'est écrit, aucun bouton qui écrit.
    const before = await amounts();
    expect(before).toEqual({ envelope: 11000, lines: [['B-1', 2000], ['B-2', 1000]] });
    await choose.click();
    await expect(panel.getByRole('radio', { name: 'Constater plus tard' })).toBeChecked();
    await expect(panel.locator('[data-economie-rien]')).toHaveText('Rien n’est écrit : l’économie reste à constater plus tard.');
    await expect(panel.getByRole('button', { name: 'Confirmer l’effet' })).toHaveCount(0);
    await panel.getByRole('button', { name: 'Fermer' }).click();
    await expect(panel).toHaveCount(0);
    expect(await amounts()).toEqual(before);
    expect(await savingLinks()).toEqual([]);

    // Libérer sur Licences : aperçu des montants avant toute écriture.
    const openRelease = async () => {
      await choose.click();
      await panel.getByRole('radio', { name: 'Libérer' }).check();
      await panel.getByLabel('Ligne qui porte l’économie').selectOption({ label: `B-1 Licences (prévu ${eur(2000)})` });
      // Par défaut (D-290) : l'enveloppe seule ; la baisse du prévu est une case décochée.
      const lower = panel.getByLabel(`Baisser aussi le prévu de B-1 de ${eur(500)}`);
      await expect(lower).not.toBeChecked();
      await expect(panel.locator('[data-economie-apercu] li')).toHaveText([
        `Enveloppe : ${eur(11000)} → ${eur(10500)}`,
        `B-1 Licences : prévu inchangé (${eur(2000)}) ; la ligne porte la trace de l’effet.`,
      ]);
      await lower.check();
      await expect(panel.locator('[data-economie-apercu] li')).toHaveText([`Enveloppe : ${eur(11000)} → ${eur(10500)}`, `B-1 Licences : prévu ${eur(2000)} → ${eur(1500)}`]);
    };
    await openRelease();
    await panel.locator('[data-economie-apercu]').scrollIntoViewIfNeeded();
    await shot(page, 'mandat-x-d2-01-apercu-liberer');

    // Panne : la fiche du projet change par l'API entre l'aperçu et la confirmation : rien n'est écrit.
    const p = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId });
    await api(page, 'projects.update', { id: projectId, rev: p.project.rev, description: 'Fiche modifiée ailleurs' });
    await panel.getByRole('button', { name: 'Confirmer l’effet' }).click();
    await expect(message).toHaveText('La fiche du projet a changé : rouvrez l’aperçu.');
    expect(await amounts()).toEqual(before);
    expect(await savingLinks()).toEqual([]);

    // Rouvert, confirmé : enveloppe 10 500 €, Licences 1 500 €, décision et écarts.
    await openRelease();
    await panel.getByRole('button', { name: 'Confirmer l’effet' }).click();
    await expect(message).toContainText(`Économie libérée : enveloppe baissée à ${eur(10500)} ; prévu de B-1 baissé à ${eur(1500)}.`);
    await expect(decisionC2).toContainText(`−${eur(500)} : économie libérée (B-1) le `);
    await expect(decisionC2).toContainText(': enveloppe et prévu baissés.');
    await expect(cells('planned')).toHaveText(['Prévu', eur(2000), eur(2500), `+${eur(500)}`, `+${eur(500)}`, eur(0)]);
    await expect(cells('envelope')).toHaveText(['Enveloppe', eur(10000), eur(10500), `+${eur(500)}`, '—', '—']);
    await expect(rowC2).toContainText('Effet déjà posé (économie libérée : B-1) : un second effet est refusé tant que cette trace existe.');
    await expect(choose).toHaveCount(0);
    expect(await amounts()).toEqual({ envelope: 10500, lines: [['B-1', 1500], ['B-2', 1000]] });
    expect((await savingLinks()).map((l) => l.kind)).toEqual(['changes.released', 'changes.released_planned']);
    await message.scrollIntoViewIfNeeded();
    await shot(page, 'mandat-x-d2-02-economie-liberee');

    // Annuler : tout est remis, la trace retirée ; retour à « à constater plus tard ».
    await section.getByTestId('changes-saving-undo').click();
    await expect(message).toContainText(`Effet de l’économie annulé : prévu de B-1 remis à ${eur(2000)}. Traces retirées. Enveloppe remise à ${eur(11000)}.`);
    expect(await amounts()).toEqual(before);
    expect(await savingLinks()).toEqual([]);
    await expect(decisionC2).toContainText('à constater plus tard (par défaut)');

    // Réaffecter de Licences vers la ligne de C-1 : 1 500 € et 1 500 €, enveloppe inchangée.
    await choose.click();
    await panel.getByRole('radio', { name: 'Réaffecter' }).check();
    await panel.getByLabel('Ligne qui porte l’économie').selectOption({ label: `B-1 Licences (prévu ${eur(2000)})` });
    await panel.getByLabel('Ligne qui reçoit l’économie').selectOption({ label: `B-2 Changement C-1 : Mobilier en plus (prévu ${eur(1000)})` });
    await expect(panel.locator('[data-economie-apercu] li')).toHaveText([
      `B-1 Licences : prévu ${eur(2000)} → ${eur(1500)}`,
      `B-2 Changement C-1 : Mobilier en plus : prévu ${eur(1000)} → ${eur(1500)}`,
      'Enveloppe et prévu total inchangés.',
    ]);
    await panel.getByRole('button', { name: 'Confirmer l’effet' }).click();
    await expect(message).toContainText(`Économie réaffectée : prévu de B-1 baissé à ${eur(1500)} ; prévu de B-2 porté à ${eur(1500)}.`);
    await expect(decisionC2).toContainText('économie réaffectée de B-1 vers B-2 le ');
    await expect(cells('planned')).toHaveText(['Prévu', eur(2000), eur(3000), `+${eur(1000)}`, `+${eur(1000)}`, eur(0)]);
    expect(await amounts()).toEqual({ envelope: 11000, lines: [['B-1', 1500], ['B-2', 1500]] });
    await message.scrollIntoViewIfNeeded();
    await shot(page, 'mandat-x-d2-03-economie-reaffectee');
    await app.close();

    // Relance : la trace est gardée, un second effet est refusé.
    ({ app, page } = await launch(s));
    await page.getByRole('button', { name: 'Médiathèque' }).first().click();
    await ongletProjet(page, 'Impacts et fins réelles', { exact: true });
    const again = page.locator('[data-changes="budget"] [data-budget-report="C-2"]');
    await expect(again).toContainText('Effet déjà posé (économie réaffectée : de B-1 vers B-2) : un second effet est refusé tant que cette trace existe.');
    await expect(page.getByRole('button', { name: 'Choisir l’effet de l’économie de C-2' })).toHaveCount(0);
    await expect(page.locator('[data-changes="budget-ecarts"] [data-decision="C-2"]')).toContainText('économie réaffectée de B-1 vers B-2 le ');
    expect((await savingLinks()).map((l) => l.kind).sort()).toEqual(['changes.reallocated', 'changes.reallocated_to']);
  } finally {
    await app.close();
  }
});
