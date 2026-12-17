/**
 * Mandat D-288, tranche x-d2 (EXT-D2, EXT-D5 ; décision D-290, Q10) — effet d'une économie approuvée à l'écran, rendus réels (lectures
 * simulées comme `changements-report-budget.test.ts`) : bouton « Choisir l’effet » seulement avec `items.update` et `links.create`, un projet
 * modifiable, des traces lues et une ligne qui peut porter l'économie, sinon une phrase (l'économie reste à constater plus tard) ; jamais
 * « Aperçu du report » pour une économie ; la phrase du refus de report gardée mot pour mot ; panneau : « Constater plus tard » coché par
 * défaut, sans bouton qui écrit ; « Libérer » inactif avec la phrase de son cas prudent ; « Réaffecter » inactif avec une seule ligne ;
 * aperçu de chaque montant avant toute écriture ; trace existante : aucun bouton ; textes des décisions ; aucun appel au rendu.
 * Reprise (relecture indépendante) : « Libérer » baisse l'enveloppe seule par défaut, la baisse du prévu de la ligne est une case décochée
 * (aperçu des deux montants quand elle est cochée, signal de répartition annoncé) ; une trace d'effet d'économie refuse le report de la même
 * demande (R-B) ; gardes éprouvées : trace du report sur une économie (R2), bloc des écarts sans traces d'économie lues (R5), en-tête.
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
// Base figée sans budget : la 1.10.0 en porte un, que l'exemple recommandé ne remplace pas (D-390).
import { phasesMethod_1_9_0 as phasesMethod } from '../../src/core/methods/builtin';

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

  it('aucune ligne qui puisse porter la trace (ligne annulée, prévu vide) : aucun bouton, phrase ; une ligne au prévu inférieur à l’économie suffit pour « Libérer »', () => {
    reset();
    const items = [BASE[0]!, BASE[1]!, item('b2', 'ligne_budgetaire', 'annulee', { montant_prevu: 9000 }), item('b4', 'ligne_budgetaire', 'demande', {})];
    let html = render(items);
    expect(entry(html, 'C3')).not.toContain(BUTTON);
    expect(entry(html, 'C3')).toContain(B.SAVING_NO_LINE);
    html = render([...items, item('b1', 'ligne_budgetaire', 'demande', { montant_prevu: 300 })]);
    expect(entry(html, 'C3')).toContain(BUTTON);
  });

  it('R2 : une économie qui porte une trace du report (`changes.reported` vers une ligne) n’offre pas « Choisir l’effet »', () => {
    reset();
    reported = [link('r1', 'c3', 'b1', 'changes.reported')];
    const html = render();
    expect(entry(html, 'C3')).toContain('Déjà reportée au budget (B1)');
    expect(entry(html, 'C3')).not.toContain(BUTTON);
  });

  it('R-B : une trace d’effet d’économie refuse le report au budget de la même demande, avec une phrase', () => {
    reset();
    savingLinks = [link('l1', 'c1', 'b1', 'changes.released')];
    const html = render();
    expect(entry(html, 'C1')).not.toContain('Aperçu du report au budget de C1');
    expect(entry(html, 'C1')).toContain('Un effet d’économie est déjà posé pour cette demande (économie libérée : B1) : le report au budget est refusé tant que cette trace existe.');
    // Sans trace d'économie : le report reste offert.
    savingLinks = [];
    expect(entry(render(), 'C1')).toContain('Aperçu du report au budget de C1');
  });

  it('R5 : traces d’économie non lues : le bloc des écarts est absent (jamais « à constater » sans les avoir lues) ; lues : présent', () => {
    reset();
    savingLinks = null;
    expect(render()).not.toContain('data-changes="budget-ecarts"');
    savingLinks = undefined;
    expect(render()).not.toContain('data-changes="budget-ecarts"');
    savingLinks = [];
    expect(render()).toContain('data-changes="budget-ecarts"');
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
  const panel = (p: ReturnType<typeof preview>, choice: 'later' | 'release' | 'reallocate', sourceId = '', targetId = '', lowerPlanned = false) =>
    renderToStaticMarkup(
      createElement(P.SavingEffectPanel, {
        preview: p,
        choice,
        sourceId,
        targetId,
        lowerPlanned,
        busy: false,
        onChoice: () => undefined,
        onSource: () => undefined,
        onTarget: () => undefined,
        onLowerPlanned: () => undefined,
        onConfirm: () => undefined,
        onClose: () => undefined,
      }),
    );
  const radio = (html: string, label: string) => new RegExp(`<input[^>]*type="radio"[^>]*>[^<]*${label}`).exec(html)?.[0] ?? '';
  const box = (html: string) => /<input[^>]*type="checkbox"[^>]*>/.exec(html)?.[0] ?? '';
  const previewList = (html: string) => [...(/data-economie-apercu[^>]*>([^]*?)<\/ul>/.exec(html)?.[1] ?? '').matchAll(/<li>([^<]*)<\/li>/g)].map((m) => m[1]);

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
    expect(B.savingWriteOf('p1', preview(), 'later', 'b1', 'b2', true)).toEqual({ ok: false, why: B.SAVING_LATER_NOTHING });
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
      expect(B.savingWriteOf('p1', p, 'release', 'b1', '', false).ok).toBe(false);
    }
  });

  it('« Réaffecter » inactif avec une seule ligne (phrase) ; la source et la cible doivent différer', () => {
    const one = [BASE[0]!, BASE[1]!, BASE[2]!];
    const html = panel(preview(one), 'later');
    expect(radio(html, 'Réaffecter')).toContain('disabled=""');
    expect(html).toContain(B.REALLOCATE_NEEDS_TWO);
    expect(radio(html, 'Libérer')).not.toContain('disabled=""');
    expect(B.savingWriteOf('p1', preview(), 'reallocate', 'b1', 'b1', false)).toEqual({ ok: false, why: B.SAME_LINE });
    expect(B.savingWriteOf('p1', preview(), 'reallocate', 'b1', '', false)).toEqual({ ok: false, why: B.CHOOSE_TARGET });
  });

  it('« Libérer » (D-290) : l’enveloppe seule par défaut, case du prévu décochée ; cochée : les deux montants ; seul « Confirmer l’effet » écrit', () => {
    calls.length = 0;
    let html = panel(preview(), 'release', 'b1');
    expect(box(html)).not.toContain('checked=""');
    expect(box(html)).not.toContain('disabled=""');
    expect(html).toContain(`Baisser aussi le prévu de B1 de ${eur(500)}`);
    expect(previewList(html)).toEqual([`Enveloppe : ${eur(11000)} → ${eur(10500)}`, `B1 T b1 : prévu inchangé (${eur(2000)}) ; la ligne porte la trace de l’effet.`]);
    expect(html).toMatch(/<button[^>]*>Confirmer l’effet<\/button>/);
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Confirmer l’effet/);
    html = panel(preview(), 'release', 'b1', '', true);
    expect(box(html)).toContain('checked=""');
    expect(previewList(html)).toEqual([`Enveloppe : ${eur(11000)} → ${eur(10500)}`, `B1 T b1 : prévu ${eur(2000)} → ${eur(1500)}`]);
    // Aucune ligne choisie (deux lignes possibles) : rien à confirmer, la phrase le demande ; pas de case.
    html = panel(preview(), 'release', '');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Confirmer l’effet/);
    expect(html).toContain('Choisissez la ligne qui porte l’économie.');
    expect(box(html)).toBe('');
    expect(calls).toEqual([]);
  });

  it('« Libérer » sur une ligne au prévu inférieur à l’économie : enveloppe seule possible, case inactive avec sa phrase', () => {
    const items = [...BASE, item('b4', 'ligne_budgetaire', 'demande', { montant_prevu: 300 })];
    const html = panel(preview(items), 'release', 'b4');
    expect(box(html)).toContain('disabled=""');
    expect(html).toContain(`Le prévu de B4 (${eur(300)}) est inférieur à l’économie : il ne peut pas baisser.`);
    expect(previewList(html)).toEqual([`Enveloppe : ${eur(11000)} → ${eur(10500)}`, `B4 T b4 : prévu inchangé (${eur(300)}) ; la ligne porte la trace de l’effet.`]);
    expect(B.savingWriteOf('p1', preview(items), 'release', 'b4', '', false).ok).toBe(true);
    expect(B.savingWriteOf('p1', preview(items), 'release', 'b4', '', true).ok).toBe(false);
  });

  it('ligne répartie par année : la case cochée (ou la source d’une réaffectation) annonce le signal « Répartition supérieure au prévu »', () => {
    const items = [...BASE, item('b5', 'ligne_budgetaire', 'demande', { montant_prevu: 2000, repartition_prevue: '2026 : 1500 ; 2027 : 500' })];
    const signal = `Signal attendu sur B5 : « Répartition supérieure au prévu de ${eur(500)} » (la répartition par année n’est pas changée).`;
    expect(previewList(panel(preview(items), 'release', 'b5', '', true))).toContain(signal);
    expect(previewList(panel(preview(items), 'release', 'b5', '', false))).not.toContain(signal);
    expect(previewList(panel(preview(items), 'reallocate', 'b5', 'b2'))).toContain(signal);
    expect(previewList(panel(preview(items), 'release', 'b1', '', true)).some((t) => t!.startsWith('Signal attendu'))).toBe(false);
  });

  it('« Réaffecter » : aperçu des deux prévus, enveloppe inchangée', () => {
    const html = panel(preview(), 'reallocate', 'b1', 'b2');
    expect(previewList(html)).toEqual([`B1 T b1 : prévu ${eur(2000)} → ${eur(1500)}`, `B2 T b2 : prévu ${eur(1000)} → ${eur(1500)}`, 'Enveloppe et prévu total inchangés.']);
    expect(box(html)).toBe('');
  });
});

describe('bloc des écarts : en-tête et textes des décisions', () => {
  const d = (effect: BudgetDecision['effect']): BudgetDecision => ({ id: 'c3', ref: 'C-3', title: 'Marché renégocié', amount: -500, effect });
  it('en-tête « Dont décisions posées depuis » ; part des décisions : hausse reportée − économie libérée avec le prévu', () => {
    const snap = (planned: number, envelope: number) => ({ currency: '€', planned, committed: 0, actual: 0, envelope: { label: 'Enveloppe', value: envelope } });
    const comparison = {
      status: 'ok' as const,
      comparison: { baseline: { number: 1, label: 'Référence initiale', capturedAt: '2026-12-01T08:00:00.000Z' }, budgetCaptured: true, budget: { baseline: snap(2000, 10000), current: snap(2500, 10500), currencyChanged: false } },
    };
    const decisions: BudgetDecision[] = [
      { id: 'c1', ref: 'C-1', title: 'Mobilier en plus', amount: 1000, effect: { kind: 'reported', refs: ['B-2'], at: '2026-12-02T09:00:00.000Z' } },
      d({ kind: 'released', refs: ['B-1'], at: '2026-12-03T09:00:00.000Z', planned: true }),
    ];
    const html = renderToStaticMarkup(createElement(S.BudgetVarianceBlock, { comparison: comparison as never, decisions, currency: '€' }));
    expect(html).toContain('<th scope="col">Dont décisions posées depuis</th>');
    expect(html).not.toContain('Dont hausses reportées depuis');
    expect(/data-ecart="planned"[^]*?<\/tr>/.exec(html)?.[0]).toContain(`+${eur(500)}`);
    expect(html).toContain('économie libérée (B-1) le 03/12/2026 : enveloppe et prévu baissés.');
  });
  it('à constater plus tard (défaut) ; libérée (enveloppe seule ou avec le prévu) ; réaffectée ; interrompue ; le préfixe de l’économie sans effet est gardé', () => {
    expect(S.DECISION_SAVING.startsWith('économie approuvée : aucun effet au budget')).toBe(true);
    expect(S.DECISION_SAVING).toContain('à constater plus tard (par défaut)');
    expect(S.decisionEffectText(d({ kind: 'saving' }))).toBe(S.DECISION_SAVING);
    expect(S.decisionEffectText(d({ kind: 'released', refs: ['B-1'], at: '2026-12-07T09:00:00.000Z', planned: true }))).toBe('économie libérée (B-1) le 07/12/2026 : enveloppe et prévu baissés.');
    expect(S.decisionEffectText(d({ kind: 'released', refs: ['B-1'], at: '2026-12-07T09:00:00.000Z', planned: false }))).toBe('économie libérée (B-1) le 07/12/2026 : enveloppe baissée, prévu inchangé.');
    expect(S.decisionEffectText(d({ kind: 'released', refs: ['B-1'], at: null, planned: false }))).toBe('économie libérée (B-1) : enveloppe baissée, prévu inchangé.');
    expect(S.decisionEffectText(d({ kind: 'reallocated', from: ['B-1'], to: ['B-2'], at: '2026-12-07T09:00:00.000Z' }))).toBe('économie réaffectée de B-1 vers B-2 le 07/12/2026.');
    expect(S.decisionEffectText(d({ kind: 'reallocated', from: ['B-1'], to: [], at: '2026-12-07T09:00:00.000Z' }))).toBe(
      'économie réaffectée de B-1 le 07/12/2026 : écriture interrompue, aucune ligne ne l’a reçue.',
    );
  });
  it('aucun « (s) » ni « Aperçu du report » dans les phrases nouvelles', () => {
    const texts = [S.DECISION_SAVING, S.BUDGET_RULE_NOTE, B.SAVING_NO_RIGHTS, B.SAVING_READONLY, B.SAVING_LINKS_UNREAD, B.SAVING_NO_LINE, B.SAVING_LATER_NOTHING, B.REALLOCATE_NEEDS_TWO];
    for (const t of texts) {
      expect(t).not.toMatch(/\(s\)/);
      expect(t).not.toContain('Aperçu du report');
    }
  });
});
