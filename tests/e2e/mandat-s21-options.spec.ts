/**
 * Mandat D-288, tranche s21-options (S21 ; UC-15, UC-16) — produit construit, situation 21, données fictives écrites à la main.
 * Une demande urgente arrive ; Claire décrit deux options : A « Décaler la recette de deux semaines » (+10 jours de travail, recette liée, jalon
 * « Mise en service » à la suite) et B « Renfort externe » (+8 000 €). Dans « Demandes de changement », « Comparer deux options » les montre côte
 * à côte (planning, jalon, fin du projet, budget, enveloppe, Marie Martin qui approuve, ce qui manque) ; rien n'est écrit (relu par l'API).
 * Panne : une option C « à chiffrer » (aucun impact, personne qui approuve) : les manques sont dits. Décision : A approuvée sur sa fiche
 * (ouverte au clavier depuis la comparaison), B rejetée avec son motif ; la comparaison dit « C-1 retenue ; C-2 non retenue » ; le report
 * existant de A (aperçu puis confirmation) écrit exactement les dates annoncées.
 *
 * Jours de l'équipe du lundi au vendredi (octobre 2031 : 13 lu, 17 ve, 20 lu, 27 lu, 31 ve ; aucun jour férié).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { formatAmount } from '../../src/core/finance/format';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { withRecommendedStakeholders } from '../../src/core/stakeholders/recommended';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { effetsDesChangements } from './helpers/demandes-changement';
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

const eur = (n: number) => `${formatAmount(n)} €`;
type It = { id: string; rev: number; fields: Record<string, unknown>; state: string };

test('situation 21 : deux options côte à côte, rien écrit avant la décision ; option retenue reportée, l’autre tracée non retenue', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Options');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Options'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Options');

    // Méthode : copie de la méthode par phases, budget et parties prenantes recommandés, matrice RACI qui couvre les demandes, impacts réglés.
    const phases = (await api<{ key: string; version: string }[]>(page, 'methods.list')).find((m) => m.key === 'builtin.phases')!;
    const draft = await api<{ key: string; version: string }>(page, 'methods.createDraft', { from: { key: phases.key, version: phases.version } });
    const stored = await api<{ definition: MethodDefinition }>(page, 'methods.get', { key: draft.key, version: draft.version });
    const base = withRecommendedStakeholders(withRecommendedFinance(stored.definition));
    const modules = { ...(base.modules ?? {}) } as Record<string, unknown>;
    // Relance 1 (R1) : l'exemple recommandé met lui-même les demandes de changement dans la matrice RACI (aucune réécriture ici).
    modules.changes = { types: [{ typeKey: 'changement', delayField: 'impact_delai', costField: 'impact_cout' }] };
    await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: { ...base, modules } });
    await api(page, 'methods.publish', { key: draft.key, version: draft.version });

    const created = await api<{ id: string; rev: number }>(page, 'projects.create', { name: 'Gymnase', methodKey: draft.key, methodVersion: draft.version });
    const projectId = created.id;
    await api(page, 'projects.update', { id: projectId, rev: created.rev, fields: { enveloppe_budgetaire: 50000 } });
    const item = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<It>(page, 'items.create', { projectId, typeKey, title, fields });
    const recette = await item('action', 'Recette', { debut: '2031-10-13', echeance: '2031-10-17' });
    const mes = await item('decision', 'Mise en service', { date_decision: '2031-10-20' });
    await api(page, 'links.create', { projectId, fromId: mes.id, toId: recette.id, kind: 'depends_on' });
    const marie = await item('partie_prenante', 'Marie Martin', { personne: 'Marie Martin' });
    const option = async (title: string, fields: Record<string, unknown>) => {
      const c = await item('changement', title, fields);
      return api<It>(page, 'items.transition', { id: c.id, rev: c.rev, to: 'en_instruction' });
    };
    const a = await option('Décaler la recette de deux semaines', { impact_delai: 10, impact_cout: 0, justification: 'Recette urgente' });
    const b = await option('Renfort externe', { impact_delai: 0, impact_cout: 8000, justification: 'Recette urgente' });
    await option('Option à chiffrer', {});
    await api(page, 'links.create', { projectId, fromId: a.id, toId: recette.id, kind: 'changes.affects' });

    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await rubrique(nav, 'Projets');
    await ouvrirProjet(page, 'Gymnase');

    // Qui approuve : la lettre « A » posée par Claire dans la matrice RACI du projet (relance 1, R1), à l'écran.
    await ongletProjet(page, 'Parties prenantes', { exact: true });
    await page.getByRole('tab', { name: 'Qui fait quoi', exact: true }).click();
    const raci = page.locator('[data-stk="raci"]');
    for (const titre of ['Décaler la recette de deux semaines', 'Renfort externe']) await raci.getByRole('combobox', { name: `${titre} — Marie Martin` }).selectOption('A');
    await expect.poll(async () => (await api<{ kind: string; fromId: string }[]>(page, 'links.list', { projectId, kind: 'stakeholders.raci_a' })).filter((l) => l.fromId === marie.id).length).toBe(2);
    await effetsDesChangements(page);

    // État du projet avant la comparaison (relu à la fin : rien n'est écrit).
    const snapshot = async () => ({
      items: (await api<It[]>(page, 'items.list', { projectId })).map((i) => [i.id, i.rev]),
      history: (await api<unknown[]>(page, 'history.list', { projectId, limit: 1000 })).length,
      links: (await api<unknown[]>(page, 'links.list', { projectId })).length,
    });
    const before = await snapshot();

    const section = page.locator('[data-changes="options"]');
    await expect(section.getByRole('heading', { name: 'Comparer deux options' })).toBeVisible();
    await section.getByLabel('Option A').selectOption({ label: 'C-1 — Décaler la recette de deux semaines (En instruction)' });
    await section.getByLabel('Option B').selectOption({ label: 'C-2 — Renfort externe (En instruction)' });
    const view = section.locator('[data-changes="options-comparaison"]');
    const cell = (row: string, ref: string) => view.locator(`tr[data-option-row="${row}"] td[data-option-cell="${ref}"]`);
    await expect(view.locator('[data-option="C-1"]')).toContainText('Option A');
    await expect(cell('planning', 'C-1')).toHaveText('2 éléments repoussés : A-1 (+ 10 j), D-1 (+ 9 j).');
    await expect(cell('jalons', 'C-1')).toHaveText('D-1 au 31/10/2031 (+9 jours de travail).');
    await expect(cell('fin', 'C-1')).toHaveText('20/10/2031 → 31/10/2031 (+9 jours de travail).');
    await expect(cell('budget', 'C-1')).toHaveText('Aucun effet sur le budget.');
    await expect(cell('fin', 'C-2')).toHaveText('Inchangée : 20/10/2031.');
    await expect(cell('budget', 'C-2')).toHaveText(`+${eur(8000)} : ligne nouvelle « Changement C-2 : Renfort externe ».`);
    await expect(cell('ecart', 'C-2')).toHaveText(`Prévu du projet : +${eur(8000)}. Enveloppe : ${eur(50000)} → ${eur(58000)}`);
    await expect(cell('approuve', 'C-1')).toHaveText('Marie Martin (« A » du tableau « Qui fait quoi »)');
    await expect(cell('approuve', 'C-2')).toHaveText('Marie Martin (« A » du tableau « Qui fait quoi »)');
    await expect(cell('manque', 'C-2')).toHaveText('Rien : l’option peut être décidée.');
    await expect(view.locator('[data-options-decision="open"]')).toContainText('Rien n’est écrit tant qu’aucune option n’est approuvée.');
    await view.scrollIntoViewIfNeeded();
    await shot(page, 's21-options-01-cote-a-cote');

    // Panne (donnée manquante) : l'option C n'est pas chiffrée et personne n'est désigné pour l'approuver.
    await section.getByLabel('Option B').selectOption({ label: 'C-3 — Option à chiffrer (En instruction)' });
    await expect(cell('manque', 'C-3')).toContainText('impact sur le délai non chiffré');
    await expect(cell('manque', 'C-3')).toContainText('impact sur le coût non chiffré');
    await expect(cell('manque', 'C-3')).toContainText('personne qui approuve non désignée');
    await expect(cell('fin', 'C-3')).toHaveText('20/10/2031 aujourd’hui ; après l’option : non calculée.');
    await section.getByLabel('Option B').selectOption({ label: 'C-2 — Renfort externe (En instruction)' });

    // Rien n'a été écrit par la comparaison.
    expect(await snapshot()).toEqual(before);

    // Décision existante : A approuvée sur sa fiche, ouverte au clavier depuis la comparaison.
    const dialog = page.getByRole('dialog');
    await cell('decision', 'C-1').getByRole('button', { name: 'Ouvrir C-1 pour décider' }).focus();
    await page.keyboard.press('Enter');
    await dialog.getByRole('button', { name: 'Approuver' }).click();
    await dialog.getByLabel('Commentaire pour « Approuver »').fill('Option A retenue en comité');
    await dialog.getByRole('button', { name: 'Confirmer' }).click();
    await expect(dialog.getByRole('button', { name: 'Approuver' })).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Annuler' }).click();
    await expect(view.locator('[data-options-decision="retained"]')).toContainText(
      'C-1 est approuvée ; C-2 reste « En instruction ». Si C-2 était une autre option de la même demande, rejetez-la sur sa fiche',
    );

    // B rejetée sur sa fiche, avec son motif : la trace « non retenue ».
    await cell('decision', 'C-2').getByRole('button', { name: 'Ouvrir C-2 pour décider' }).click();
    await dialog.getByRole('button', { name: 'Rejeter' }).click();
    await dialog.getByLabel('Commentaire pour « Rejeter »').fill('Option B non retenue : coût');
    await dialog.getByRole('button', { name: 'Confirmer' }).click();
    await expect(dialog.getByRole('button', { name: 'Rejeter' })).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Annuler' }).click();
    await expect(view.locator('[data-options-decision="retained"]')).toHaveText('C-1 retenue ; C-2 non retenue (trace : son statut « Rejetée »).');
    await expect(cell('decision', 'C-2')).toHaveText('Non retenue (« Rejetée »).');
    expect((await api<It>(page, 'items.get', { id: b.id })).state).toBe('rejetee');
    expect(JSON.stringify(await api<unknown[]>(page, 'history.list', { entityId: b.id }))).toContain('Option B non retenue : coût');
    // La décision seule n'a déplacé aucune date.
    expect((await api<It>(page, 'items.get', { id: recette.id })).fields.echeance).toBe('2031-10-17');
    await view.scrollIntoViewIfNeeded();
    await shot(page, 's21-options-02-decision');

    // Chemin existant : aperçu du report de A, mêmes dates que la comparaison, puis confirmation.
    const report = page.locator('[data-changes="report"]');
    await report.getByRole('button', { name: 'Aperçu du report de C-1' }).click();
    const preview = report.locator('[data-changes="report-apercu"]');
    await expect(preview.locator('[data-report-step="A-1"] [data-col="dates"]')).toHaveText('du 27/10/2031 au 31/10/2031');
    await expect(preview.locator('[data-report-step="D-1"] [data-col="dates"]')).toHaveText('31/10/2031');
    await preview.getByRole('button', { name: 'Confirmer le report' }).click();
    await expect(report.locator('[data-changes="report-message"]')).toContainText('2 éléments repoussés.');
    // La comparaison ne recalcule pas un report déjà posé : elle le dit.
    await expect(cell('planning', 'C-1')).toHaveText('Déjà reportée au planning (A-1, D-1) : la comparaison ne recalcule pas ce report.');
    const f = (await api<It>(page, 'items.get', { id: recette.id })).fields;
    expect([f.debut, f.echeance]).toEqual(['2031-10-27', '2031-10-31']);
    expect((await api<It>(page, 'items.get', { id: mes.id })).fields.date_decision).toBe('2031-10-31');
    // B n'est pas reportée au budget : aucune ligne créée, enveloppe inchangée.
    expect((await api<{ fields: Record<string, unknown> }>(page, 'projects.get', { id: projectId }).then((p) => (p as unknown as { project: { fields: Record<string, unknown> } }).project.fields)).enveloppe_budgetaire).toBe(50000);
    expect((await api<It[]>(page, 'items.list', { projectId })).filter((i) => (i as unknown as { typeKey: string }).typeKey === 'ligne_budgetaire')).toEqual([]);
  } finally {
    await app.close();
  }
});
