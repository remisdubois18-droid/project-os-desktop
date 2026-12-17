/**
 * BAO-15, étape 4 — section « Report au budget » et son aperçu, rendus réels (lectures simulées, comme `changements-report.test.ts`) : bouton seulement
 * pour une demande approuvée à impact sur le coût positif, avec `items.create` **et** `links.create` sur un projet modifiable ; impact négatif ou nul
 * dit, sans bouton ; second report refusé tant que la trace existe ; budget sans prévu : phrase ; aperçu (titre, prévu = impact dans la devise du
 * budget, choix du type s'il y en a plusieurs, champs obligatoires demandés) ; l'aperçu ne lit pas le budget (D-267). Relance 1 (D-274, réponse 14) :
 * l'aperçu dit l'enveloppe relevée (« Enveloppe : 10 000 € → 11 000 € ») ou la phrase de son cas prudent, en lisant la seule valeur du champ
 * d'enveloppe du projet déjà chargé (aucun appel).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { computeChangeImpacts } from '../../src/core/changes/impacts';
import type { Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
// Base figée sans budget : la 1.10.0 en porte un, que l'exemple recommandé ne remplace pas (D-390).
import { phasesMethod_1_9_0 as phasesMethod } from '../../src/core/methods/builtin';

let reported: unknown = [];
let rights: unknown = { report: true, unlink: true, remove: true, envelope: true };
const calls: string[] = [];
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (m: string) => {
    calls.push(m);
    return {};
  },
  callFor: async () => ({}),
}));
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    const q = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    if (src.includes('loadReportedLinks')) return q(reported);
    if (src.includes('loadBudgetReportRights')) return q(rights);
    return q(undefined);
  },
}));

const S = await import('../../src/renderer/features/changes/BudgetReportSection');
const B = await import('../../src/renderer/features/changes/report-budget');

const CONFIG = { types: [{ typeKey: 'changement', costField: 'impact_cout' }] };
const item = (id: string, typeKey: string, state: string, fields: Record<string, unknown> = {}) => ({ id, ref: id.toUpperCase(), title: `T ${id}`, typeKey, state, fields, rev: 1 }) as unknown as Item;
const ITEMS = [
  item('c1', 'changement', 'approuvee', { impact_cout: 1000 }),
  item('c2', 'changement', 'approuvee', { impact_cout: 0 }),
  item('c3', 'changement', 'approuvee', { impact_cout: -500 }),
  item('c4', 'changement', 'demandee', { impact_cout: 700 }),
  item('c5', 'changement', 'approuvee', { impact_cout: 300 }),
  item('b1', 'ligne_budgetaire', 'prevue', { montant_prevu: 300 }),
];
const link = (id: string, fromId: string, toId: string, kind: string) => ({ id, projectId: 'p1', fromId, toId, kind, createdAt: '', createdBy: '' }) as unknown as Link;

/** Méthode « par phases » avec le budget recommandé ; devise et types réglables pour l'essai. */
function method(opts: { currency?: string; second?: boolean; required?: boolean; noPlanned?: boolean; noBudget?: boolean } = {}): MethodDefinition {
  if (opts.noBudget) return phasesMethod;
  const def: MethodDefinition = structuredClone(withRecommendedFinance(phasesMethod));
  const budget = (def.modules!.finance as { budget: { currency?: string; types: Record<string, unknown>[] } }).budget;
  if (opts.currency) budget.currency = opts.currency;
  const line = def.objectTypes.find((t) => t.key === 'ligne_budgetaire')!;
  if (opts.required) for (const f of line.fields) if (f.key === 'nature') f.required = true;
  if (opts.second) {
    def.objectTypes.push({ ...structuredClone(line), key: 'provision', label: 'Provision', pluralLabel: 'Provisions', refPrefix: 'V' });
    budget.types.push({ typeKey: 'provision', plannedField: 'montant_prevu' });
  }
  if (opts.noPlanned) delete budget.types[0]!.plannedField;
  return def;
}
const rowsOf = (def: MethodDefinition) => computeChangeImpacts(def, CONFIG, ITEMS).rows;
const ctx = (def: MethodDefinition, status = 'active') =>
  ({ project: { id: 'p1', status, rev: 4, fields: { enveloppe_budgetaire: 10000 } }, method: { definition: def }, items: ITEMS, openItem: () => undefined }) as never;
const render = (def = method(), status?: string) => renderToStaticMarkup(createElement(S.BudgetReportSection, { ctx: ctx(def, status), rows: rowsOf(def) }));
const entry = (html: string, ref: string) => new RegExp(`data-budget-report="${ref}"[^]*?</li>`).exec(html)?.[0] ?? '';

describe('section « Report au budget »', () => {
  it('bouton pour l’approuvée à impact positif, montant dans la devise ; nul et négatif dits ; demande en attente absente', () => {
    reported = [];
    rights = { report: true, unlink: true, remove: true };
    const html = render(method({ currency: 'CHF' }));
    expect(entry(html, 'C1')).toContain('aria-label="Aperçu du report au budget de C1"');
    expect(entry(html, 'C1')).toContain('+1 000 CHF');
    expect(entry(html, 'C2')).toContain(S.BUDGET_REFUSAL.zero);
    expect(entry(html, 'C3')).toContain(S.BUDGET_REFUSAL.negative);
    for (const r of ['C2', 'C3']) expect(entry(html, r)).not.toContain('Aperçu du report');
    expect(html).not.toContain('data-budget-report="C4"');
    expect(html).toContain('l’enveloppe du projet est relevée du même montant');
    expect(html).toContain('les autres lignes ne changent pas');
  });

  it('sans items.create ou links.create : aucun bouton, phrase ; projet non modifiable : aucun bouton', () => {
    reported = [];
    rights = { report: false, unlink: true, remove: true };
    let html = render();
    expect(html).toContain(S.BUDGET_NO_RIGHTS);
    expect(html).not.toContain('Aperçu du report au budget de');
    rights = { report: true, unlink: true, remove: true };
    html = render(method(), 'archived');
    expect(html).not.toContain('Aperçu du report au budget de');
  });

  it('budget non configuré ou sans prévu : phrase, aucun bouton', () => {
    rights = { report: true, unlink: true, remove: true };
    for (const def of [method({ noBudget: true }), method({ noPlanned: true })]) {
      const html = render(def);
      expect(html).toContain('Le budget de la méthode ne suit pas le prévu : rien à reporter.');
      expect(html).not.toContain('Aperçu du report au budget de');
    }
  });

  it('second report refusé tant que la trace vers une ligne existe ; une trace du planning ne le bloque pas', () => {
    rights = { report: true, unlink: true, remove: true };
    reported = [link('r1', 'c5', 'b1', 'changes.reported'), link('r2', 'c1', 'a9', 'changes.reported')];
    const html = render();
    expect(entry(html, 'C5')).toContain('Déjà reportée au budget (B1)');
    expect(entry(html, 'C5')).not.toContain('Aperçu du report');
    // `a9` n'est pas lu : par prudence, il compte comme une trace possible (refus).
    expect(entry(html, 'C1')).toContain('Déjà reportée au budget');
    const known = [...ITEMS, item('a9', 'action', 'a_faire')];
    expect(B.budgetTraces(reported as Link[], 'c1', known, B.budgetReportSetup(method()).lineTypeKeys)).toEqual([]);
    expect(B.planningTraces(reported as Link[], 'c5', known, B.budgetReportSetup(method()).lineTypeKeys)).toEqual([]);
  });
});

describe('aperçu du report au budget', () => {
  const row = rowsOf(method()).find((r) => r.ref === 'C1')!;
  const preview = (def: MethodDefinition, answers = {}, envelope: { value: unknown; canRaise: boolean } = { value: 10000, canRaise: true }) => {
    const p = B.budgetPreviewOf(def, row, { value: envelope.value as never, rev: 4, canRaise: envelope.canRaise });
    return renderToStaticMarkup(createElement(S.BudgetPreview, { preview: p!, typeKey: p!.types[0]!.typeKey, answers, busy: false, onType: () => undefined, onAnswer: () => undefined, onConfirm: () => undefined, onClose: () => undefined }));
  };

  it('titre, prévu = impact, devise ; aucun autre montant ; un seul type : pas de choix', () => {
    calls.length = 0;
    const html = preview(method({ currency: 'CHF' }));
    expect(html).toContain('Changement C1 : T c1');
    expect(html).toContain('Montant prévu : 1 000 CHF');
    expect(html).toContain('aucun autre montant');
    expect(html).not.toContain('<select');
    expect(html).toContain('Confirmer le report au budget');
    expect(html).toContain('Enveloppe : 10 000 CHF → 11 000 CHF');
    // L'aperçu ne lit rien (ni le budget ni la fiche du projet) : aucun appel.
    expect(calls).toEqual([]);
  });

  it('enveloppe : vide, sans droit, absente de la méthode : la ligne seule, phrase dite ; aucun appel', () => {
    calls.length = 0;
    expect(preview(method(), {}, { value: null, canRaise: true })).toContain('Enveloppe non saisie : rien à relever.');
    expect(preview(method(), {}, { value: 10000, canRaise: false })).toContain('L’enveloppe n’est pas relevée : votre compte ne peut pas modifier la fiche du projet.');
    const noField = method();
    delete (noField.modules!.finance as { budget: { envelopeField?: string } }).budget.envelopeField;
    const html = preview(noField, {}, { value: 10000, canRaise: true });
    expect(html).toContain('Pas d’enveloppe dans la méthode : seule la ligne est créée.');
    expect(html).not.toContain('→');
    expect(calls).toEqual([]);
  });

  it('l’aperçu garde le rev du projet lu au moment de l’ouverture', () => {
    expect(B.budgetPreviewOf(method(), row, { value: 10000, rev: 4, canRaise: true })!.projectRev).toBe(4);
  });

  it('plusieurs types : la personne choisit ; champ obligatoire demandé, confirmation fermée tant qu’il manque', () => {
    let html = preview(method({ second: true }));
    expect(html).toContain('Type de ligne');
    expect(html).toContain('>Ligne budgétaire</option>');
    expect(html).toContain('>Provision</option>');
    html = preview(method({ required: true }));
    expect(html).toContain('Nature');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Confirmer le report au budget/);
    html = preview(method({ required: true }), { nature: 'investissement' });
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Confirmer le report au budget/);
  });
});

describe('envelopeValueOf : seule valeur du champ d’enveloppe, dans la fiche déjà chargée (relance 2, D-274)', () => {
  const setup = (envelopeField: string | null) => ({ envelopeField }) as never;
  const project = (fields: Record<string, unknown>) => ({ fields }) as never;

  it('champ désigné et présent : sa valeur, telle quelle (0 compris)', () => {
    expect(B.envelopeValueOf(setup('enveloppe_budgetaire'), project({ enveloppe_budgetaire: 10000 }))).toBe(10000);
    expect(B.envelopeValueOf(setup('enveloppe_budgetaire'), project({ enveloppe_budgetaire: 0 }))).toBe(0);
  });
  it('champ désigné et absent de la fiche : undefined', () => {
    expect(B.envelopeValueOf(setup('enveloppe_budgetaire'), project({ autre: 5 }))).toBeUndefined();
  });
  it('aucun champ désigné : undefined, même si la fiche porte une enveloppe', () => {
    expect(B.envelopeValueOf(setup(null), project({ enveloppe_budgetaire: 10000 }))).toBeUndefined();
  });
  it('une autre clé de la fiche n’est jamais lue', () => {
    expect(B.envelopeValueOf(setup('enveloppe_budgetaire'), project({ enveloppe_budgetaire: 10000, budget: 7, enveloppe: 9 }))).toBe(10000);
    expect(B.envelopeValueOf(setup('budget'), project({ enveloppe_budgetaire: 10000 }))).toBeUndefined();
  });
});
