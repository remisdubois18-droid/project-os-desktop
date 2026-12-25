/**
 * BAO-8, étape 4d (D-271, réponse 14 ; UC-18, UC-37, UC-08) — section « Payé au-delà du commandé » de l'onglet Budget, rendue
 * (`react-dom/server`) à partir du vrai calcul (`computeBudget`) et d'événements écrits à la main :
 * - repliée : l'état présent (lu sur le budget) et « Afficher les dépassements passés » ; **aucun appel** `history.list` ;
 * - ouverte, l'historique est lu ligne par ligne, sans `projectId` ;
 * - ouverte : chaque dépassement de chaque ligne du budget, par référence puis par date, avec ses gestes et leurs auteurs ;
 * - relance 1 (m4) : nombre d'appels du magasin de la section (`OverrunHistoryStore`) — ouverture, budget relu, ligne
 *   modifiée, « Actualiser » — et historique vidé quand l'espace change.
 * Seuls `useQuery` et l'appel au serveur sont remplacés.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { BUDGET_LINE_TOOL_FIELDS } from '../../src/core/contracts/api/finance';
import type { ChangeNotice, FieldValues, HistoryEvent, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';

let current: unknown = null;
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: () => ({ data: current, error: null, loading: false, reload: () => undefined }),
}));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const T = BUDGET_LINE_TOOL_FIELDS;
const { computeBudget, resolveFinanceConfig, withRecommendedFinance } = await import('../../src/core/finance');
const { simpleMethod_1_3_0: simpleMethod } = await import('../../src/core/methods/builtin');
const { BudgetTab } = await import('../../src/renderer/features/finance/BudgetTab');
const { BudgetOverrunView, OVERRUN_SHOW_PAST, OVERRUN_HIDE_PAST, OVERRUN_REFRESH, OverrunHistoryStore, overrunHistoryReset } = await import('../../src/renderer/features/finance/BudgetOverrunSection');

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
  renderToStaticMarkup(createElement(BudgetOverrunView, { summary: summary(), def, open: false, past: undefined, loading: false, error: null, onToggle: () => undefined, onOpenItem: () => undefined, ...over } as ViewProps));

describe('4d — lecture de l’historique seulement à l’ouverture', () => {
  const deps = () => {
    const calls: { params: Record<string, unknown> }[] = [];
    return {
      calls,
      d: {
        list: (async (params: Record<string, unknown>) => {
          calls.push({ params });
          return history().get(params.entityId as string) ?? [];
        }) as never,
      },
    };
  };
  const lines = [{ id: 'id-LB-3' }, { id: 'id-LB-10' }];

  it('(62) section fermée : aucun appel à history.list', async () => {
    const x = deps();
    const store = new OverrunHistoryStore(() => undefined, x.d);
    await store.setLines(lines);
    expect(store.state().past).toBeUndefined();
    expect(x.calls).toEqual([]);
  });

  it('(81) ouverte : un appel par ligne du budget, sans projectId, genre item, limite 1 000', async () => {
    const x = deps();
    const store = new OverrunHistoryStore(() => undefined, x.d);
    await store.setLines(lines);
    await store.setOpen(true);
    expect(x.calls).toEqual([
      { params: { entityId: 'id-LB-3', kinds: ['item'], limit: 1000 } },
      { params: { entityId: 'id-LB-10', kinds: ['item'], limit: 1000 } },
    ]);
    expect([...store.state().past!.keys()]).toEqual(['id-LB-3', 'id-LB-10']);
  });
});

describe('4d — section « Payé au-delà du commandé »', () => {
  it('repliée : état présent des lignes en dépassement, par référence ; bouton « Afficher les dépassements passés » ; ni geste ni date', () => {
    const html = view({});
    const text = plain(html);
    expect(html).toContain('data-finance="depassements"');
    expect(text).toContain('Payé au-delà du commandé (2)');
    expect(text.indexOf('LB-3')).toBeLessThan(text.indexOf('LB-10'));
    expect(text).toContain('LB-3 « Licences » — dépassement présent : expliqué');
    expect(text).toContain('LB-10 « Serveurs » — dépassement présent : de 500,00 €');
    expect(text).not.toContain('LB-2');
    expect(html).toContain('data-finance="depassements-passes"');
    expect(text).toContain(OVERRUN_SHOW_PAST);
    expect(OVERRUN_SHOW_PAST).toBe('Afficher les dépassements passés');
    expect(text).not.toContain('Compte A');
    expect(text).not.toContain('/2026');
  });

  it('(62) repliée : un historique déjà reçu (lecture d’avant) n’est pas montré — état présent seulement', () => {
    const text = plain(view({ open: false, past: history() }));
    expect(text).toContain('Payé au-delà du commandé (2)');
    expect(text).toContain('LB-3 « Licences » — dépassement présent : expliqué');
    expect(text).not.toContain('apparu le');
    expect(text).not.toContain('Compte A');
    expect(text).not.toContain('version actuelle de la méthode');
  });

  it('ouverte, historique lu : exemple de la réponse 14, ordre par référence puis par date, textes, limite dite', () => {
    const html = view({ open: true, past: history() });
    const text = plain(html);
    expect(text).toContain('Payé au-delà du commandé (3)');
    const a = 'LB-3 « Licences » — dépassement apparu le 01/03/2026 (payé 6 500,00 €, commandé 6 000,00 €), « vu » pour 500,00 € le 03/03/2026 par Compte A, disparu le 10/04/2026 (commande relevée)';
    const b = 'dépassement apparu le 02/05/2026 (payé 7 300,00 €, commandé 7 000,00 €), cause « Frais de port » le 05/05/2026 par Compte B, présent : expliqué';
    const c = 'LB-10 « Serveurs » — dépassement apparu le 01/02/2026 (payé 6 500,00 €, commandé 6 000,00 €), présent : de 500,00 €';
    for (const part of [a, b, c]) expect(text, part).toContain(part);
    expect(text.indexOf(a)).toBeLessThan(text.indexOf(b));
    expect(text.indexOf(b)).toBeLessThan(text.indexOf(c));
    expect(text).toContain(OVERRUN_HIDE_PAST);
    expect(text).toContain('version actuelle de la méthode');
    expect(text).not.toContain('LB-2');
  });

  it('ouverte, lecture en cours : état présent et « Lecture de l’historique… »', () => {
    const text = plain(view({ open: true, past: undefined, loading: true }));
    expect(text).toContain('Lecture de l’historique');
    expect(text).toContain('LB-3 « Licences » — dépassement présent : expliqué');
    expect(text).not.toContain('apparu le');
  });

  it('(51) un historique donné pour une ligne absente du budget n’est jamais montré', () => {
    const only = computeBudget(def, resolveFinanceConfig(def), [item('LB-10', F0, 'Serveurs')], {});
    const text = plain(view({ summary: only, open: true, past: history() }));
    expect(text).toContain('Payé au-delà du commandé (1)');
    expect(text).not.toContain('LB-3');
    expect(text).not.toContain('Frais de port');
  });

  it('aucun dépassement : « Aucun dépassement du payé au-delà du commandé. »', () => {
    const none = computeBudget(def, resolveFinanceConfig(def), [item('LB-2', { montant_prevu: 100, montant_engage: 100, montant_realise: 50 })], {});
    expect(plain(view({ summary: none }))).toContain('Payé au-delà du commandé (0) Aucun');
  });
});

describe('4d — dans l’onglet Budget', () => {
  it('la section est sous les alertes, repliée à l’ouverture de l’onglet', () => {
    current = summary();
    const ctx = { project: { id: 'p', status: 'active', methodKey: def.key }, method: { definition: def }, openItem: () => undefined, createItem: () => undefined } as never;
    const html = renderToStaticMarkup(createElement(BudgetTab, { ctx }));
    const at = (marker: string) => html.indexOf(`data-finance="${marker}"`);
    expect(at('alertes')).toBeGreaterThan(-1);
    expect(at('depassements')).toBeGreaterThan(at('alertes'));
    expect(at('depassements')).toBeLessThan(at('lignes'));
    expect(plain(html)).toContain(OVERRUN_SHOW_PAST);
    expect(plain(html)).not.toContain('apparu le');
  });

  it('source : la section lit history.list directement', async () => {
    const nodeFs = 'node:fs';
    const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string };
    const src = fs.readFileSync('src/renderer/features/finance/BudgetOverrunSection.tsx', 'utf8');
    expect(src).toContain('readOverrunHistory(');
    expect(src).toMatch(/\bcall\('history\.list'/);
    expect(src).not.toContain('localStorage');
    /* B1 : les règles de la section sont dans leur feuille, importée par la section. */
    expect(src).toContain("import './budget-overruns.css';");
    const css = fs.readFileSync('src/renderer/features/finance/budget-overruns.css', 'utf8');
    for (const cls of ['.finance-overrun-list', '.finance-overrun-past', '.finance-overrun-actions']) expect(css).toContain(cls);
    expect(fs.readFileSync('src/renderer/features/finance/finance.css', 'utf8')).not.toContain('finance-overrun-');
  });
});

describe('4d, relance 1 — vue : geste sans dépassement, « Actualiser »', () => {
  it('(79) geste sans dépassement : listé sous sa ligne, avec son auteur', () => {
    const only = computeBudget(def, resolveFinanceConfig(def), [item('LB-2', { montant_prevu: 100, montant_engage: 100, montant_realise: 50, [T.cause]: 'Port', [T.treated]: 10, [T.committed]: 100 }, 'Sans dépassement')], {});
    const past = new Map<string, HistoryEvent[]>([
      ['id-LB-2', [ev('id-LB-2', '2026-03-01', 'A', 'created', {}, { state: 'demande', fields: { montant_prevu: 100, montant_engage: 100, montant_realise: 50 } }), ev('id-LB-2', '2026-03-02', 'Compte B', 'updated', { [T.cause]: [null, 'Port'], [T.treated]: [null, 10], [T.committed]: [null, 100] })]],
    ]);
    const text = plain(view({ summary: only, open: true, past }));
    expect(text).toContain('LB-2 « Sans dépassement » — geste sans dépassement : cause « Port » le 02/03/2026 par Compte B');
    expect(text).toContain('Payé au-delà du commandé (0)');
  });

  it('« Actualiser » : montré section ouverte seulement', () => {
    expect(OVERRUN_REFRESH).toBe('Actualiser');
    expect(view({ open: true, past: history(), onRefresh: () => undefined })).toContain('data-finance="depassements-actualiser"');
    expect(view({ open: false, onRefresh: () => undefined })).not.toContain('data-finance="depassements-actualiser"');
  });
});

describe('4d, relance 1 — relectures bornées de l’historique (m4)', () => {
  const LINES = [{ id: 'id-LB-3' }, { id: 'id-LB-10' }, { id: 'id-LB-2' }];
  const notice = (entityKind: string, entityId = 'x', action = 'updated'): ChangeNotice => ({ entityKind, entityId, projectId: 'p', action }) as ChangeNotice;
  /** Poste d'essai : les appels à `history.list` sont comptés. */
  function post() {
    const x = {
      calls: [] as { id: string }[],
      redraws: 0,
      store: null as unknown as InstanceType<typeof OverrunHistoryStore>,
      ids: () => x.calls.splice(0).map((c) => c.id),
    };
    x.store = new OverrunHistoryStore(() => void (x.redraws += 1), {
      list: (async (params: { entityId: string }) => {
        x.calls.push({ id: params.entityId });
        return history().get(params.entityId) ?? [];
      }) as never,
    });
    return x;
  }

  it('(80) nombre d’appels : ouverture → un par ligne ; budget relu sans changement → zéro ; une ligne modifiée → elle seule ; « Actualiser » → un par ligne ; fermer puis rouvrir → un par ligne', async () => {
    const x = post();
    await x.store.setLines(LINES);
    expect(x.ids()).toEqual([]);
    await x.store.setOpen(true);
    expect(x.ids()).toEqual(['id-LB-3', 'id-LB-10', 'id-LB-2']);
    /* Budget relu sans changement de ligne (mêmes lignes, objets nouveaux) : rien. */
    await x.store.setLines(LINES.map((l) => ({ ...l })));
    await x.store.setLines(LINES.map((l) => ({ ...l })));
    expect(x.ids()).toEqual([]);
    /* Avis d'un élément hors budget, d'un autre genre : rien. */
    await x.store.notices([notice('item', 'id-AUTRE'), notice('project', 'p'), notice('document', 'id-LB-3')]);
    expect(x.ids()).toEqual([]);
    /* Une ligne modifiée : les seuls appels de cette ligne, puis le budget relu : rien de plus. */
    await x.store.notices([notice('item', 'id-LB-10'), notice('item', 'id-LB-10')]);
    await x.store.setLines(LINES.map((l) => ({ ...l })));
    expect(x.ids()).toEqual(['id-LB-10']);
    /* « Actualiser » : tout. */
    await x.store.refresh();
    expect(x.ids()).toEqual(['id-LB-3', 'id-LB-10', 'id-LB-2']);
    /* Fermer : aucun appel, rien de gardé ; rouvrir : tout. */
    await x.store.setOpen(false);
    expect(x.ids()).toEqual([]);
    expect(x.store.state()).toMatchObject({ open: false, past: undefined });
    await x.store.notices([notice('item', 'id-LB-10')]);
    await x.store.setLines(LINES.map((l) => ({ ...l })));
    expect(x.ids()).toEqual([]);
    await x.store.setOpen(true);
    expect(x.ids()).toEqual(['id-LB-3', 'id-LB-10', 'id-LB-2']);
    expect([...(x.store.state().past as Map<string, unknown>).keys()]).toEqual(['id-LB-3', 'id-LB-10', 'id-LB-2']);
  });

  it('ligne nouvelle au budget : elle seule est lue ; ligne sortie du budget : tout est vidé puis relu, et elle n’est plus gardée', async () => {
    const x = post();
    await x.store.setLines(LINES.slice(0, 2));
    await x.store.setOpen(true);
    expect(x.ids()).toEqual(['id-LB-3', 'id-LB-10']);
    await x.store.setLines(LINES);
    expect(x.ids()).toEqual(['id-LB-2']);
    await x.store.setLines(LINES.slice(1));
    expect(x.ids()).toEqual(['id-LB-10', 'id-LB-2']);
    expect([...(x.store.state().past as Map<string, unknown>).keys()]).toEqual(['id-LB-10', 'id-LB-2']);
  });

  it('(87) avis d’espace section ouverte : l’historique gardé est vidé aussitôt, puis relu', async () => {
    const x = post();
    await x.store.setLines(LINES);
    await x.store.setOpen(true);
    x.ids();
    expect(overrunHistoryReset([notice('workspace')])).toBe(true);
    expect(overrunHistoryReset([notice('item')])).toBe(false);
    const reset = x.store.notices([notice('workspace')]);
    expect(x.store.state().past).toBeUndefined();
    await reset;
    expect(x.ids()).toEqual(['id-LB-3', 'id-LB-10', 'id-LB-2']);
    expect(x.store.state().error).toBeNull();
    expect([...(x.store.state().past as Map<string, unknown>).keys()]).toEqual(['id-LB-3', 'id-LB-10', 'id-LB-2']);
  });

  it('(86) une lecture en échec est montrée, jamais prise pour un historique vide', async () => {
    const store = new OverrunHistoryStore(() => undefined, {
      list: (async () => {
        throw Object.assign(new Error('panne'), { code: 'INTERNAL' });
      }) as never,
    });
    await store.setLines(LINES);
    await store.setOpen(true);
    expect(store.state().error).not.toBeNull();
    expect(store.state().past).toBeUndefined();
  });
});
