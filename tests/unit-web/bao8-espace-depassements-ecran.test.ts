/**
 * BAO-8, étape 4d (D-271, réponse 14 ; UC-18, UC-37, UC-08) — section « Dépassements » de l'onglet Budget, rendue
 * (`react-dom/server`) à partir du vrai calcul (`computeBudget`) et d'événements écrits à la main :
 * - repliée : l'état présent (lu sur le budget) et « Afficher les dépassements passés » ; **aucun appel** `history.list` ;
 * - l'historique n'est lu que si l'aperçu du droit `history.list` est `yes` (jamais `partial`, jamais `no`) : sinon aucun
 *   appel (donc aucun refus inscrit), l'état présent seulement et la phrase ;
 * - ouverte : chaque dépassement de chaque ligne du budget, par référence puis par date, avec ses gestes et leurs auteurs.
 * Seuls `useQuery` et l'appel au serveur sont remplacés.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { BUDGET_LINE_TOOL_FIELDS } from '../../src/core/contracts/api/finance';
import type { FieldValues, HistoryEvent, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';

let current: unknown = null;
let permission: 'yes' | 'no' | 'partial' = 'yes';
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => unknown) => ({ data: String(fn).includes('permissionFor') ? permission : current, error: null, loading: false, reload: () => undefined }),
}));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const T = BUDGET_LINE_TOOL_FIELDS;
const { BUDGET_OVERRUN_NO_HISTORY, computeBudget, resolveFinanceConfig, withRecommendedFinance } = await import('../../src/core/finance');
const { simpleMethod_1_3_0: simpleMethod } = await import('../../src/core/methods/builtin');
const { BudgetTab } = await import('../../src/renderer/features/finance/BudgetTab');
const { BudgetOverrunView, OVERRUN_SHOW_PAST, OVERRUN_HIDE_PAST, loadOverrunHistory } = await import('../../src/renderer/features/finance/BudgetOverrunSection');

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.bao8.espace.ecran', version: '1.0.0' });
function item(ref: string, fields: FieldValues, title = 'Licences', state = 'demande'): Item {
  return { id: `id-${ref}`, projectId: 'p', typeKey: 'ligne_budgetaire', ref, title, state, fields, rev: 1, createdAt: '', createdBy: 't', updatedAt: '', updatedBy: 't', deletedAt: null } as unknown as Item;
}
let seq = 0;
function ev(id: string, day: string, by: string, action: string, changes: Record<string, [unknown, unknown]>, data: Record<string, unknown> = {}): HistoryEvent {
  seq += 1;
  return { seq, id: `e${seq}`, at: `${day}T10:00:00.000Z`, actorId: by, actorName: by, projectId: 'p', entityKind: 'item', entityId: id, action, changes: Object.entries(changes).map(([k, [before, after]]) => ({ field: `fields.${k}`, before, after })), data, correlationId: null } as HistoryEvent;
}
const F0 = { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 };
/** Exemple de la réponse 14 sur LB-3 ; LB-10 en dépassement jamais traité ; LB-2 sans dépassement. */
const history = () =>
  new Map<string, HistoryEvent[]>([
    [
      'id-LB-3',
      [
        ev('id-LB-3', '2026-03-01', 'Compte A', 'created', {}, { state: 'demande', fields: F0 }),
        ev('id-LB-3', '2026-03-03', 'Compte A', 'updated', { [T.seen]: [null, true], [T.treated]: [null, 500], [T.committed]: [null, 6000] }),
        ev('id-LB-3', '2026-04-10', 'Compte C', 'updated', { montant_engage: [6000, 7000], [T.gone]: [null, true] }),
        ev('id-LB-3', '2026-05-02', 'Compte C', 'updated', { montant_realise: [6500, 7300] }),
        ev('id-LB-3', '2026-05-05', 'Compte B', 'updated', { [T.cause]: [null, 'Frais de port'], [T.treated]: [500, 300], [T.committed]: [6000, 7000], [T.gone]: [true, null], [T.seen]: [true, null] }),
      ],
    ],
    ['id-LB-10', [ev('id-LB-10', '2026-02-01', 'Compte A', 'created', {}, { state: 'demande', fields: F0 })]],
    ['id-LB-2', []],
  ]);
const items = () => [
  item('LB-10', F0, 'Serveurs'),
  item('LB-3', { montant_prevu: 10000, montant_engage: 7000, montant_realise: 7300, [T.cause]: 'Frais de port', [T.treated]: 300, [T.committed]: 7000 }),
  item('LB-2', { montant_prevu: 100, montant_engage: 100, montant_realise: 50 }, 'Sans dépassement'),
];
const summary = () => computeBudget(def, resolveFinanceConfig(def), items(), {});
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;| | /g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ');
type ViewProps = Parameters<typeof BudgetOverrunView>[0];
const view = (over: Partial<ViewProps>) =>
  renderToStaticMarkup(createElement(BudgetOverrunView, { summary: summary(), def, right: 'yes', open: false, past: undefined, loading: false, error: null, onToggle: () => undefined, onOpenItem: () => undefined, ...over } as ViewProps));

describe('4d — lecture de l’historique seulement à l’ouverture et sous un droit acquis', () => {
  const deps = (p: 'yes' | 'no' | 'partial') => {
    const asked: string[] = [];
    const calls: { account: unknown; method: string; params: Record<string, unknown> }[] = [];
    return {
      asked,
      calls,
      d: {
        decisionFor: async (method: string) => {
          asked.push(method);
          return { permission: p, account: 'compte-1' };
        },
        callFor: (async (account: unknown, method: string, params: Record<string, unknown>) => {
          calls.push({ account, method, params });
          return history().get(params.entityId as string) ?? [];
        }) as never,
      },
    };
  };
  const lines = [{ id: 'id-LB-3' }, { id: 'id-LB-10' }];

  it('(62) section fermée : aucun appel, ni à l’aperçu des droits ni à history.list', async () => {
    const x = deps('yes');
    expect(await loadOverrunHistory(false, 'p', lines, x.d)).toBeNull();
    expect([x.asked, x.calls]).toEqual([[], []]);
  });

  it('(52, 53) ouverte, aperçu « no » ou « partial » : aucun appel history.list, rien de lu', async () => {
    for (const p of ['no', 'partial'] as const) {
      const x = deps(p);
      expect(await loadOverrunHistory(true, 'p', lines, x.d)).toBeNull();
      expect(x.asked).toEqual(['history.list']);
      expect(x.calls).toEqual([]);
    }
  });

  it('ouverte, aperçu « yes » : un appel par ligne du budget, pour le compte de l’aperçu, genre item, limite 1 000', async () => {
    const x = deps('yes');
    const out = await loadOverrunHistory(true, 'p', lines, x.d);
    expect(x.calls).toEqual([
      { account: 'compte-1', method: 'history.list', params: { projectId: 'p', entityId: 'id-LB-3', kinds: ['item'], limit: 1000 } },
      { account: 'compte-1', method: 'history.list', params: { projectId: 'p', entityId: 'id-LB-10', kinds: ['item'], limit: 1000 } },
    ]);
    expect([...out!.keys()]).toEqual(['id-LB-3', 'id-LB-10']);
  });
});

describe('4d — section « Dépassements »', () => {
  it('repliée, droit acquis : état présent des lignes en dépassement, par référence ; bouton « Afficher les dépassements passés » ; ni geste ni date', () => {
    const html = view({});
    const text = plain(html);
    expect(html).toContain('data-finance="depassements"');
    expect(text).toContain('Dépassements (2)');
    expect(text.indexOf('LB-3')).toBeLessThan(text.indexOf('LB-10'));
    expect(text).toContain('LB-3 « Licences » — dépassement présent : expliqué');
    expect(text).toContain('LB-10 « Serveurs » — dépassement présent : de 500 €');
    expect(text).not.toContain('LB-2');
    expect(html).toContain('data-finance="depassements-passes"');
    expect(text).toContain(OVERRUN_SHOW_PAST);
    expect(OVERRUN_SHOW_PAST).toBe('Afficher les dépassements passés');
    expect(text).not.toContain(BUDGET_OVERRUN_NO_HISTORY);
    expect(text).not.toContain('Compte A');
    expect(text).not.toContain('/2026');
  });

  it('(62) repliée : un historique déjà reçu (lecture d’avant) n’est pas montré — état présent seulement', () => {
    const text = plain(view({ open: false, past: history() }));
    expect(text).toContain('Dépassements (2)');
    expect(text).toContain('LB-3 « Licences » — dépassement présent : expliqué');
    expect(text).not.toContain('apparu le');
    expect(text).not.toContain('Compte A');
    expect(text).not.toContain('version actuelle de la méthode');
  });

  it('(54) compte sans historique (« no ») ou sous condition (« partial ») : état présent seulement, la phrase, aucun bouton — même si des événements étaient donnés', () => {
    for (const right of ['no', 'partial'] as const) {
      for (const open of [false, true]) {
        const html = view({ right, open, past: history() });
        const text = plain(html);
        expect(text).toContain(BUDGET_OVERRUN_NO_HISTORY);
        expect(html).not.toContain('data-finance="depassements-passes"');
        expect(text).toContain('LB-3 « Licences » — dépassement présent : expliqué');
        expect(text).not.toContain('Compte A');
        expect(text).not.toContain('apparu le');
        expect(text).not.toContain('commande relevée');
      }
    }
  });

  it('aperçu du droit pas encore lu : état présent, ni bouton ni phrase', () => {
    const html = view({ right: undefined });
    expect(html).not.toContain('data-finance="depassements-passes"');
    expect(plain(html)).not.toContain(BUDGET_OVERRUN_NO_HISTORY);
    expect(plain(html)).toContain('Dépassements (2)');
  });

  it('ouverte, historique lu : exemple de la réponse 14, ordre par référence puis par date, textes, limite dite', () => {
    const html = view({ open: true, past: history() });
    const text = plain(html);
    expect(text).toContain('Dépassements (3)');
    const a = 'LB-3 « Licences » — dépassement apparu le 01/03/2026 (payé 6 500 €, commandé 6 000 €), « vu » pour 500 € le 03/03/2026 par Compte A, disparu le 10/04/2026 (commande relevée)';
    const b = 'dépassement apparu le 02/05/2026 (payé 7 300 €, commandé 7 000 €), cause « Frais de port » le 05/05/2026 par Compte B, présent : expliqué';
    const c = 'LB-10 « Serveurs » — dépassement apparu le 01/02/2026 (payé 6 500 €, commandé 6 000 €), présent : de 500 €';
    for (const part of [a, b, c]) expect(text, part).toContain(part);
    expect(text.indexOf(a)).toBeLessThan(text.indexOf(b));
    expect(text.indexOf(b)).toBeLessThan(text.indexOf(c));
    expect(text).toContain(OVERRUN_HIDE_PAST);
    expect(text).toContain('version actuelle de la méthode');
    expect(text).not.toContain(BUDGET_OVERRUN_NO_HISTORY);
    expect(text).not.toContain('LB-2');
  });

  it('ouverte, lecture en cours : état présent et « Lecture de l’historique… » ; lecture rendue vide de droit (droit retiré entre-temps) : la phrase', () => {
    expect(plain(view({ open: true, past: undefined, loading: true }))).toContain('Lecture de l’historique');
    const gone = plain(view({ open: true, past: null }));
    expect(gone).toContain(BUDGET_OVERRUN_NO_HISTORY);
    expect(gone).not.toContain('apparu le');
  });

  it('(51) un historique donné pour une ligne absente du budget n’est jamais montré', () => {
    const only = computeBudget(def, resolveFinanceConfig(def), [item('LB-10', F0, 'Serveurs')], {});
    const text = plain(view({ summary: only, open: true, past: history() }));
    expect(text).toContain('Dépassements (1)');
    expect(text).not.toContain('LB-3');
    expect(text).not.toContain('Frais de port');
  });

  it('aucun dépassement : « Aucun dépassement du payé au-delà du commandé. »', () => {
    const none = computeBudget(def, resolveFinanceConfig(def), [item('LB-2', { montant_prevu: 100, montant_engage: 100, montant_realise: 50 })], {});
    expect(plain(view({ summary: none }))).toContain('Dépassements (0) Aucun dépassement du payé au-delà du commandé');
  });
});

describe('4d — dans l’onglet Budget', () => {
  it('la section est sous les alertes, repliée à l’ouverture de l’onglet ; le droit lu est celui de history.list', () => {
    current = summary();
    permission = 'yes';
    const ctx = { project: { id: 'p', status: 'active', methodKey: def.key }, method: { definition: def }, openItem: () => undefined, createItem: () => undefined } as never;
    const html = renderToStaticMarkup(createElement(BudgetTab, { ctx }));
    const at = (marker: string) => html.indexOf(`data-finance="${marker}"`);
    expect(at('alertes')).toBeGreaterThan(-1);
    expect(at('depassements')).toBeGreaterThan(at('alertes'));
    expect(at('depassements')).toBeLessThan(at('lignes'));
    expect(plain(html)).toContain(OVERRUN_SHOW_PAST);
    expect(plain(html)).not.toContain('apparu le');
    permission = 'partial';
    expect(plain(renderToStaticMarkup(createElement(BudgetTab, { ctx })))).toContain(BUDGET_OVERRUN_NO_HISTORY);
  });

  it('source : le droit lu par la section est history.list, par l’aperçu (permissionFor, decisionFor), jamais par un appel d’essai', async () => {
    const nodeFs = 'node:fs';
    const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string };
    const src = fs.readFileSync('src/renderer/features/finance/BudgetOverrunSection.tsx', 'utf8');
    expect(src).toContain("permissionFor('history.list', projectId)");
    expect(src).toContain("decisionFor('history.list', projectId)");
    expect(src).toContain('gatedOverrunHistory(');
    expect(src).not.toMatch(/\bcall\('history\.list'/);
    expect(src).not.toContain('localStorage');
  });
});
