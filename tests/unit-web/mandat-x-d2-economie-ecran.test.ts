/**
 * Mandat D-288, tranche x-d2 (EXT-D2, EXT-D5 ; décision D-290, Q10) — effet d'une économie approuvée à l'écran, rendus réels (lectures
 * simulées comme `changements-report-budget.test.ts`) : bouton « Choisir l’effet » seulement avec `items.update` et `links.create`, un projet
 * modifiable, des traces lues et une ligne qui peut porter l'économie, sinon une phrase (l'économie reste à constater plus tard) ; jamais
 * « Aperçu du report » pour une économie ; la phrase du refus de report gardée mot pour mot ; panneau : « Constater plus tard » coché par
 * défaut, sans bouton qui écrit ; « Libérer » inactif avec la phrase de son cas prudent ; « Réaffecter » inactif avec une seule ligne ;
 * aperçu de chaque montant avant toute écriture ; trace existante : aucun bouton ; textes des décisions ; aucun appel au rendu.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { computeChangeImpacts } from '../../src/core/changes/impacts';
import type { BudgetDecision } from '../../src/core/changes/report-budget';
import type { Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { formatAmount } from '../../src/core/finance/format';
import { phasesMethod } from '../../src/core/methods/builtin';

let reported: unknown = [];
let rights: unknown = { report: true, unlink: true, remove: true, envelope: true };
let savingLinks: unknown = [];
let savingRights: unknown = { effect: true, update: true, unlink: true, envelope: true };
const calls: string[] = [];
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (m: string) => {
    calls.push(m);
    return {};
  },
  callFor: async (_a: unknown, m: string) => {
    calls.push(m);
    return {};
  },
}));
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    const q = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    if (src.includes('loadSavingLinks')) return q(savingLinks);
    if (src.includes('loadSavingRights')) return q(savingRights);
    if (src.includes('loadReportedLinks')) return q(reported);
    if (src.includes('loadBudgetReportRights')) return q(rights);
    return q(undefined);
  },
}));

const S = await import('../../src/renderer/features/changes/BudgetReportSection');
const B = await import('../../src/renderer/features/changes/report-budget');
const P = await import('../../src/renderer/features/changes/SavingEffectPanel');

const eur = (n: number) => `${formatAmount(n)} €`;
const CONFIG = { types: [{ typeKey: 'changement', costField: 'impact_cout' }] };
const item = (id: string, typeKey: string, state: string, fields: Record<string, unknown> = {}) => ({ id, ref: id.toUpperCase(), title: `T ${id}`, typeKey, state, fields, rev: 1, deletedAt: null }) as unknown as Item;
const BASE = [
  item('c1', 'changement', 'approuvee', { impact_cout: 1000 }),
  item('c3', 'changement', 'approuvee', { impact_cout: -500 }),
  item('b1', 'ligne_budgetaire', 'demande', { montant_prevu: 2000 }),
  item('b2', 'ligne_budgetaire', 'demande', { montant_prevu: 1000 }),
];
const link = (id: string, fromId: string, toId: string, kind: string, createdAt = '2026-12-07T09:00:00.000Z') => ({ id, projectId: 'p1', fromId, toId, kind, createdAt, createdBy: '' }) as unknown as Link;
const DEF: MethodDefinition = withRecommendedFinance(phasesMethod);

const ctx = (items: Item[], status = 'active', envelope: unknown = 11000) =>
  ({ project: { id: 'p1', status, rev: 4, fields: { enveloppe_budgetaire: envelope } }, method: { definition: DEF }, items, openItem: () => undefined }) as never;
const render = (items = BASE, status?: string) => renderToStaticMarkup(createElement(S.BudgetReportSection, { ctx: ctx(items, status), rows: computeChangeImpacts(DEF, CONFIG, items).rows }));
const entry = (html: string, ref: string) => new RegExp(`data-budget-report="${ref}"[^]*?</li>`).exec(html)?.[0] ?? '';
const BUTTON = 'aria-label="Choisir l’effet de l’économie de C3"';
const reset = () => {
  reported = [];
  rights = { report: true, unlink: true, remove: true, envelope: true };
  savingLinks = [];
  savingRights = { effect: true, update: true, unlink: true, envelope: true };
};

describe('rangée d’une économie approuvée', () => {
  it('bouton « Choisir l’effet » avec les droits, un projet modifiable et des traces lues ; phrase du refus gardée ; jamais « Aperçu du report »', () => {
    reset();
    const html = render();
    expect(entry(html, 'C3')).toContain(S.BUDGET_REFUSAL.negative);
    expect(S.BUDGET_REFUSAL.negative).toBe('Impact sur le coût négatif (économie) : montré, jamais reporté.');
    expect(entry(html, 'C3')).toContain(BUTTON);
    expect(entry(html, 'C3')).toContain('Choisir l’effet</button>');
    expect(entry(html, 'C3')).not.toContain('Aperçu du report');
    // La hausse garde son bouton de report, sans bouton d'économie.
    expect(entry(html, 'C1')).toContain('Aperçu du report au budget de C1');
    expect(entry(html, 'C1')).not.toContain('Choisir l’effet');
  });

  it('sans items.update ou links.create (droit lu « non » ou partiel) : aucun bouton, phrase ; l’économie reste à constater plus tard', () => {
    reset();
    savingRights = { effect: false, update: true, unlink: true, envelope: true };
    const html = render();
    expect(entry(html, 'C3')).not.toContain(BUTTON);
    expect(entry(html, 'C3')).toContain(B.SAVING_NO_RIGHTS);
    expect(B.SAVING_NO_RIGHTS).toContain('l’économie reste à constater plus tard');
  });

  it('projet non modifiable : aucun bouton, phrase', () => {
    reset();
    const html = render(BASE, 'archived');
    expect(entry(html, 'C3')).not.toContain(BUTTON);
    expect(entry(html, 'C3')).toContain(B.SAVING_READONLY);
  });

  it('traces d’économie non lues : aucun bouton, phrase ; non encore chargées : rangée comme avant, ni bouton ni phrase', () => {
    reset();
    savingLinks = null;
    let html = render();
    expect(entry(html, 'C3')).not.toContain(BUTTON);
    expect(entry(html, 'C3')).toContain(B.SAVING_LINKS_UNREAD);
    savingLinks = undefined;
    html = render();
    expect(entry(html, 'C3')).not.toContain(BUTTON);
    for (const t of [B.SAVING_LINKS_UNREAD, B.SAVING_NO_RIGHTS, B.SAVING_READONLY, B.SAVING_NO_LINE]) expect(entry(html, 'C3')).not.toContain(t);
    expect(entry(html, 'C3')).toContain(S.BUDGET_REFUSAL.negative);
    savingLinks = [];
    savingRights = undefined;
    html = render();
    expect(entry(html, 'C3')).not.toContain(BUTTON);
  });

  it('aucune ligne qui porte l’économie (prévu < 500, ligne annulée, prévu vide) : aucun bouton, phrase', () => {
    reset();
    const items = [BASE[0]!, BASE[1]!, item('b1', 'ligne_budgetaire', 'demande', { montant_prevu: 300 }), item('b2', 'ligne_budgetaire', 'annulee', { montant_prevu: 9000 }), item('b4', 'ligne_budgetaire', 'demande', {})];
    const html = render(items);
    expect(entry(html, 'C3')).not.toContain(BUTTON);
    expect(entry(html, 'C3')).toContain(B.SAVING_NO_LINE);
  });

  it('trace d’un effet déjà posé : aucun bouton, la phrase le dit (second effet refusé)', () => {
    reset();
    savingLinks = [link('l1', 'c3', 'b1', 'changes.released')];
    let html = render();
    expect(entry(html, 'C3')).not.toContain(BUTTON);
    expect(entry(html, 'C3')).toContain('Effet déjà posé (économie libérée : B1) : un second effet est refusé tant que cette trace existe.');
    savingLinks = [link('l1', 'c3', 'b1', 'changes.reallocated'), link('l2', 'c3', 'b2', 'changes.reallocated_to')];
    html = render();
    expect(entry(html, 'C3')).not.toContain(BUTTON);
    expect(entry(html, 'C3')).toContain('Effet déjà posé (économie réaffectée : de B1 vers B2) : un second effet est refusé tant que cette trace existe.');
    // Une trace vers un élément non lu compte (prudence).
    savingLinks = [link('l1', 'c3', 'zz', 'changes.released')];
    expect(entry(render(), 'C3')).toContain('Effet déjà posé (économie libérée : (élément non lu))');
  });

  it('aucun appel au rendu (lectures simulées) ; la note de la règle garde ses fragments et dit les trois effets', () => {
    reset();
    calls.length = 0;
    const html = render();
    expect(calls).toEqual([]);
    expect(html).toContain('l’enveloppe du projet est relevée du même montant');
    expect(html).toContain('les autres lignes ne changent pas');
    expect(S.BUDGET_RULE_NOTE).toContain('« Choisir l’effet »');
    expect(S.BUDGET_RULE_NOTE).toContain('constater plus tard');
  });
});

describe('panneau « Effet de l’économie »', () => {
  const row = computeChangeImpacts(DEF, CONFIG, BASE).rows.find((r) => r.ref === 'C3')!;
  const preview = (items: Item[] = BASE, envelope: unknown = 11000, canRelease = true) => B.savingPreviewOf(DEF, row, items, { value: envelope as never, rev: 4, canRelease })!;
  const panel = (p: ReturnType<typeof preview>, choice: 'later' | 'release' | 'reallocate', sourceId = '', targetId = '') =>
    renderToStaticMarkup(
      createElement(P.SavingEffectPanel, { preview: p, choice, sourceId, targetId, busy: false, onChoice: () => undefined, onSource: () => undefined, onTarget: () => undefined, onConfirm: () => undefined, onClose: () => undefined }),
    );
  const radio = (html: string, label: string) => new RegExp(`<input[^>]*type="radio"[^>]*>[^<]*${label}`).exec(html)?.[0] ?? '';

  it('défaut « Constater plus tard » coché ; rien n’est écrit ; aucun bouton qui écrit ; aucun appel', () => {
    calls.length = 0;
    const html = panel(preview(), 'later');
    expect(html).toContain('aria-label="Effet de l’économie de C3"');
    expect(radio(html, 'Constater plus tard')).toContain('checked=""');
    expect(radio(html, 'Libérer')).not.toContain('checked=""');
    expect(radio(html, 'Réaffecter')).not.toContain('checked=""');
    expect(html).toContain('Rien n’est écrit : l’économie reste à constater plus tard.');
    expect(html).not.toContain('Confirmer');
    expect(html).toContain('Fermer');
    expect(B.savingWriteOf('p1', preview(), 'later', 'b1', 'b2')).toEqual({ ok: false, why: B.SAVING_LATER_NOTHING });
    expect(calls).toEqual([]);
  });

  it('« Libérer » inactif avec la phrase de chaque cas prudent', () => {
    const noField: MethodDefinition = structuredClone(DEF);
    delete (noField.modules!.finance as { budget: { envelopeField?: string } }).budget.envelopeField;
    const cases: [ReturnType<typeof preview>, string][] = [
      [B.savingPreviewOf(noField, row, BASE, { value: 11000, rev: 4, canRelease: true })!, 'Libérer n’est pas offert : pas d’enveloppe dans la méthode.'],
      [preview(BASE, null), 'Libérer n’est pas offert : enveloppe non saisie (elle n’est jamais comptée comme 0).'],
      [preview(BASE, 11000, false), 'Libérer n’est pas offert : votre compte ne peut pas modifier la fiche du projet.'],
      [preview(BASE, 300), `Libérer n’est pas offert : l’enveloppe (${eur(300)}) est inférieure à l’économie (${eur(500)}).`],
    ];
    for (const [p, phrase] of cases) {
      const html = panel(p, 'later');
      expect(radio(html, 'Libérer')).toContain('disabled=""');
      expect(html).toContain(phrase);
      expect(radio(html, 'Réaffecter')).not.toContain('disabled=""');
      expect(B.savingWriteOf('p1', p, 'release', 'b1', '').ok).toBe(false);
    }
  });

  it('« Réaffecter » inactif avec une seule ligne (phrase) ; la source et la cible doivent différer', () => {
    const one = [BASE[0]!, BASE[1]!, BASE[2]!];
    const html = panel(preview(one), 'later');
    expect(radio(html, 'Réaffecter')).toContain('disabled=""');
    expect(html).toContain(B.REALLOCATE_NEEDS_TWO);
    expect(radio(html, 'Libérer')).not.toContain('disabled=""');
    const same = B.savingWriteOf('p1', preview(), 'reallocate', 'b1', 'b1');
    expect(same.ok).toBe(false);
    expect(B.savingWriteOf('p1', preview(), 'reallocate', 'b1', '').ok).toBe(false);
  });

  it('aperçu de chaque montant avant toute écriture : libérer (enveloppe et prévu), réaffecter (deux prévus) ; seul « Confirmer l’effet » écrit', () => {
    calls.length = 0;
    let html = panel(preview(), 'release', 'b1');
    expect(html).toContain(`Enveloppe : ${eur(11000)} → ${eur(10500)}`);
    expect(html).toContain(`B1 T b1 : prévu ${eur(2000)} → ${eur(1500)}`);
    expect(html).toMatch(/<button[^>]*>Confirmer l’effet<\/button>/);
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Confirmer l’effet/);
    // Aucune ligne choisie (deux lignes possibles) : rien à confirmer, la phrase le demande.
    html = panel(preview(), 'release', '');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Confirmer l’effet/);
    expect(html).toContain('Choisissez la ligne qui porte l’économie.');
    html = panel(preview(), 'reallocate', 'b1', 'b2');
    expect(html).toContain(`B1 T b1 : prévu ${eur(2000)} → ${eur(1500)}`);
    expect(html).toContain(`B2 T b2 : prévu ${eur(1000)} → ${eur(1500)}`);
    expect(html).toContain('Enveloppe et prévu total inchangés.');
    expect(html).not.toContain(`Enveloppe : ${eur(11000)}`);
    expect(calls).toEqual([]);
  });
});

describe('textes des décisions', () => {
  const d = (effect: BudgetDecision['effect']): BudgetDecision => ({ id: 'c3', ref: 'C-3', title: 'Marché renégocié', amount: -500, effect });
  it('à constater plus tard (défaut) ; libérée ; réaffectée ; le préfixe de l’économie sans effet est gardé', () => {
    expect(S.DECISION_SAVING.startsWith('économie approuvée : aucun effet au budget')).toBe(true);
    expect(S.DECISION_SAVING).toContain('à constater plus tard (par défaut)');
    expect(S.decisionEffectText(d({ kind: 'saving' }))).toBe(S.DECISION_SAVING);
    expect(S.decisionEffectText(d({ kind: 'released', refs: ['B-1'], at: '2026-12-07T09:00:00.000Z' }))).toBe('économie libérée (B-1) le 07/12/2026.');
    expect(S.decisionEffectText(d({ kind: 'released', refs: ['B-1'], at: null }))).toBe('économie libérée (B-1).');
    expect(S.decisionEffectText(d({ kind: 'reallocated', from: ['B-1'], to: ['B-2'], at: '2026-12-07T09:00:00.000Z' }))).toBe('économie réaffectée de B-1 vers B-2 le 07/12/2026.');
  });
  it('aucun « (s) » ni « Aperçu du report » dans les phrases nouvelles', () => {
    const texts = [S.DECISION_SAVING, S.BUDGET_RULE_NOTE, B.SAVING_NO_RIGHTS, B.SAVING_READONLY, B.SAVING_LINKS_UNREAD, B.SAVING_NO_LINE, B.SAVING_LATER_NOTHING, B.REALLOCATE_NEEDS_TWO];
    for (const t of texts) {
      expect(t).not.toMatch(/\(s\)/);
      expect(t).not.toContain('Aperçu du report');
    }
  });
});
