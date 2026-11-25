/**
 * BAO-8, relance 1 de 4a (D-271 ; UC-18, UC-37) — rendu (`react-dom/server`) à partir du vrai calcul (`computeBudget`) :
 * - états de la ligne (« Dépassement à expliquer (500 €) », « Dépassement de 500 € », « Dépassement expliqué »,
 *   « Dépassement vu », « revenue : traitée pour 500 € »), ancienne cause montrée avec « à confirmer dans l'outil » ;
 * - boutons « Écrire la cause… » et « Marquer vu » selon la sorte et le droit ; boîte de dialogue préremplie (réponse 8) ;
 * - libellés de l'historique (CH-218) : jamais la clé technique ;
 * - Studio (CH-216) : case « Cause du dépassement obligatoire », lignes « lu en repli » et « (ignoré) », listes retirées.
 * Seuls `useQuery` (résumé calculé ici, droit `items.update` choisi par l'essai) et l'appel au serveur sont remplacés.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { BUDGET_LINE_TOOL_FIELDS } from '../../src/core/contracts/api/finance';
import type { FieldValues, HistoryEvent, Item, MethodVersionRecord } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { AuditEvent } from '../../src/core/contracts/api/backup';

let current: unknown = null;
let permission: 'yes' | 'no' | 'partial' = 'yes';
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => unknown) => ({ data: String(fn).includes('permissionFor') ? permission : current, error: null, loading: false, reload: () => undefined }),
}));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const T = BUDGET_LINE_TOOL_FIELDS;
const { computeBudget, resolveFinanceConfig, withRecommendedFinance } = await import('../../src/core/finance');
const { simpleMethod_1_3_0: simpleMethod } = await import('../../src/core/methods/builtin');
const { BudgetTab } = await import('../../src/renderer/features/finance/BudgetTab');
const { BudgetOverrunDialog } = await import('../../src/renderer/features/finance/BudgetOverrunDialog');
const { describeItemEvent, describeProjectEvent } = await import('../../src/renderer/features/projects/history-text');
const { changeLabel, changeValue } = await import('../../src/renderer/features/history/journal-labels');
const { ModulesEditor } = await import('../../src/renderer/features/studio/ModulesEditor');

function method(cfgOver: Record<string, unknown> = {}): MethodDefinition {
  const d = withRecommendedFinance({ ...simpleMethod, key: 'test.bao8.outil.ecran', version: '1.0.0' });
  const t = d.objectTypes.find((x) => x.key === 'ligne_budgetaire')!;
  t.fields.push({ key: 'cause_dep', label: 'Ancienne cause', type: 'longtext' }, { key: 'cout_dep', label: 'Ancien coût', type: 'number' });
  const cfg = (d.modules!.finance as { budget: { types: Record<string, unknown>[] } }).budget.types[0]!;
  Object.assign(cfg, cfgOver);
  return d;
}

function item(ref: string, fields: FieldValues, title = 'Licences', state = 'demande'): Item {
  return { id: `id-${ref}`, projectId: 'p', typeKey: 'ligne_budgetaire', ref, title, state, fields, rev: 1, createdAt: '', createdBy: 't', updatedAt: '', updatedBy: 't', deletedAt: null } as unknown as Item;
}

const F = { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 };
function render(d: MethodDefinition, items: Item[], perm: typeof permission = 'yes', status = 'active') {
  const s = computeBudget(d, resolveFinanceConfig(d), items, {});
  current = s;
  permission = perm;
  const ctx = { project: { id: 'p', status, methodKey: d.key }, method: { definition: d }, openItem: () => undefined, createItem: () => undefined } as never;
  return { html: renderToStaticMarkup(createElement(BudgetTab, { ctx })), s };
}
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;| | /g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ');
const row = (html: string, ref: string) => html.match(new RegExp(`<tr data-item-ref="${ref}"[^>]*>([\\s\\S]*?)</tr>`))?.[1] ?? '';

describe('relance 1 — états de la ligne', () => {
  it('cause obligatoire : « Dépassement à expliquer (500 €) », « Écrire la cause… », jamais « Marquer vu »', () => {
    const { html } = render(method({ overrunCauseRequired: true }), [item('B-1', F)]);
    const r = row(html, 'B-1');
    expect(plain(r)).toContain('Dépassement à expliquer (500 €)');
    expect(r).toContain('data-finance="ecrire-cause"');
    expect(r).not.toContain('data-finance="marquer-vu"');
  });

  it('cause facultative : « Dépassement de 500 € », « Écrire la cause… » et « Marquer vu »', () => {
    const r = row(render(method(), [item('B-1', F)]).html, 'B-1');
    expect(plain(r)).toContain('Dépassement de 500 €');
    expect(r).toContain('data-finance="ecrire-cause"');
    expect(r).toContain('data-finance="marquer-vu"');
  });

  it('« Dépassement vu » ; « Dépassement expliqué » ; « revenue : traitée pour 500 € »', () => {
    expect(plain(row(render(method(), [item('B-1', { ...F, [T.seen]: true, [T.treated]: 500 })]).html, 'B-1'))).toContain('Dépassement vu');
    const r = row(render(method(), [item('B-1', { ...F, [T.cause]: 'Licences ajoutées', [T.treated]: 500 })]).html, 'B-1');
    expect(plain(r)).toContain('Dépassement expliqué');
    expect(plain(r)).toContain('Cause : « Licences ajoutées »');
    expect(r).not.toContain('data-finance="marquer-vu"');
    expect(plain(row(render(method(), [item('B-1', { ...F, montant_realise: 6800, [T.seen]: true, [T.treated]: 500 })]).html, 'B-1'))).toContain('Dépassement de 800 € — revenue : traitée pour 500 €');
  });

  it('ancienne cause : montrée avec « à confirmer dans l’outil » (info-bulle), alerte gardée (réponse 8)', () => {
    const { html, s } = render(method({ overrunCauseField: 'cause_dep' }), [item('B-1', { ...F, cause_dep: 'Écrite pour 500 €' })]);
    const r = row(html, 'B-1');
    expect(r).toContain('title="cause d’un ancien champ, à confirmer dans l’outil"');
    expect(plain(r)).toContain('« Écrite pour 500 € »');
    expect(s.alerts.filter((a) => a.kind).length).toBe(1);
  });

  it('boutons cachés sans droit d’écriture ou sur un projet non modifiable ; ligne annulée : aucun bouton', () => {
    expect(row(render(method(), [item('B-1', F)], 'no').html, 'B-1')).not.toContain('data-finance="ecrire-cause"');
    expect(row(render(method(), [item('B-1', F)], 'yes', 'closed').html, 'B-1')).not.toContain('data-finance="ecrire-cause"');
    expect(row(render(method(), [item('B-1', F, 'Licences', 'annulee')]).html, 'B-1')).not.toContain('data-finance="ecrire-cause"');
  });

  it('titre piégé : aucune marque de dépassement sur une ligne sans dépassement', () => {
    const r = row(render(method(), [item('B-2', { montant_prevu: 100, montant_engage: 50 }, 'dépassement de 500 € — dépassement à expliquer (500 €)')]).html, 'B-2');
    expect(r).not.toContain('data-finance="depassement-commande"');
    expect(r).not.toContain('data-finance="ecrire-cause"');
  });

  it('aucun « Reste à engager » ni « Montant engagé » dans l’onglet', () => {
    const text = plain(render(method(), [item('B-1', F)]).html);
    expect(text).not.toContain('Reste à engager');
    expect(text).not.toContain('Montant engagé');
  });
});

describe('relance 1 — boîte de dialogue « Écrire la cause… »', () => {
  it('rappel du payé, du commandé, du reste à commander et du dépassement ; cause préremplie par l’ancienne cause', () => {
    const d = method({ overrunCauseField: 'cause_dep' });
    const s = computeBudget(d, resolveFinanceConfig(d), [item('B-1', { ...F, cause_dep: 'Écrite pour 500 €' })], {});
    const html = renderToStaticMarkup(
      createElement(BudgetOverrunDialog, { line: s.lines[0]!, currency: '€', deps: { def: d, cfgs: resolveFinanceConfig(d).config!.budget!.types }, onClose: () => undefined, onSaved: () => undefined }),
    );
    const text = plain(html);
    expect(text).toContain('Payé : 6 500 €');
    expect(text).toContain('Commandé : 6 000 €');
    expect(text).toContain('Reste à commander : 4 000 €');
    expect(text).toContain('Dépassement calculé (payé − commandé) : 500 €');
    expect(html).toContain('Écrite pour 500 €</textarea>');
    expect(text).toContain('confirmez-la');
  });
});

describe('relance 1 — historique (CH-218) : libellés, jamais la clé technique', () => {
  const d = method();
  const record = { definition: d } as unknown as MethodVersionRecord;
  const type = d.objectTypes.find((x) => x.key === 'ligne_budgetaire')!;
  const ev = {
    id: 'e',
    entityKind: 'item',
    entityId: 'id-B-1',
    action: 'updated',
    changes: [
      { field: `fields.${T.cause}`, before: null, after: 'Licences' },
      { field: `fields.${T.seen}`, before: null, after: true },
      { field: `fields.${T.treated}`, before: null, after: 500 },
      { field: `fields.${T.cost}`, before: null, after: 450 },
    ],
    data: null,
  } as unknown as HistoryEvent;

  it('fiche de la ligne et historique du projet', () => {
    const a = describeItemEvent(ev, type, record, 'ligne_budgetaire');
    const b = describeProjectEvent(ev, record, new Map([['id-B-1', { id: 'id-B-1', ref: 'B-1', title: 'Licences', typeKey: 'ligne_budgetaire' }]])).detail;
    for (const text of [a, b]) {
      expect(text).toContain('Cause du dépassement');
      expect(text).toContain('Dépassement vu : (vide) → Oui');
      expect(text).toContain('Dépassement traité pour');
      expect(text).toContain('Coût du dépassement');
      for (const k of Object.values(T)) expect(text, k).not.toContain(k);
    }
  });

  it('Journal : libellé et valeur', () => {
    const audit = { ...ev, subject: 'B-1', projectName: 'P', itemTypeKey: 'ligne_budgetaire' } as unknown as AuditEvent;
    expect(changeLabel(audit, `fields.${T.seen}`, { definition: d })).toBe('Dépassement vu');
    expect(changeLabel(audit, `fields.${T.cause}`, { definition: d })).toBe('Cause du dépassement');
    expect(changeValue(audit, `fields.${T.seen}`, true, { definition: d })).toBe('Oui');
  });
});

describe('relance 1 — Studio (CH-216)', () => {
  const studio = (d: MethodDefinition) => renderToStaticMarkup(createElement(ModulesEditor, { def: d, issues: [], onChange: () => undefined, onNavigate: () => undefined }));

  it('case « Cause du dépassement obligatoire » ; plus de listes de choix du coût et de la cause', () => {
    const html = studio(method({ overrunCauseRequired: true }));
    expect(plain(html)).toContain('Cause du dépassement obligatoire');
    expect(html).toMatch(/id="[^"]*overrunCauseRequired"[^>]*checked|checked=""[^>]*id="[^"]*overrunCauseRequired"/);
    expect(html).not.toMatch(/<select[^>]*id="[^"]*overrun(Cost|Cause)Field"/);
  });

  it('anciennes clés : « lu en repli » ; clé orpheline : « (ignoré) »', () => {
    const lu = plain(studio(method({ overrunCauseField: 'cause_dep', overrunCostField: 'cout_dep' })));
    expect(lu).toContain('Ancien champ de cause : « Ancienne cause » (lu en repli)');
    expect(lu).toContain('Ancien champ de coût : « Ancien coût » (lu en repli)');
    expect(plain(studio(method({ overrunCauseField: 'disparu' })))).toContain('Ancien champ de cause : « disparu » (ignoré)');
  });
});

describe('partie 11 — mots rendus (D-271, réponse 9) : onglet Budget, Studio, aide « Comprendre les champs »', () => {
  const FORBIDDEN = /(?<![\p{L}_])(engagé|engagée|engagés|engagées|reste à engager|réalisé|réalisés)(?![\p{L}_])/iu;
  const offending = (html: string) => plain(html).replace(/réalisés? valorisés?/giu, '').match(FORBIDDEN)?.[0] ?? null;

  it('aucun « engagé » ni « réalisé » pour un montant du budget', async () => {
    const { HelpPage } = await import('../../src/renderer/features/help/HelpPage');
    const d = method();
    const budget = render(d, [item('B-1', F), item('B-2', { montant_engage: 50 }), item('B-3', { montant_prevu: 10, montant_engage: 900, montant_realise: 950 })]).html;
    const studio = renderToStaticMarkup(createElement(ModulesEditor, { def: d, issues: [], onChange: () => undefined, onNavigate: () => undefined }));
    const help = renderToStaticMarkup(createElement(HelpPage, { initialPanel: 'champs' }));
    expect([offending(budget), offending(studio), offending(help)]).toEqual([null, null, null]);
    expect(plain(studio)).toContain('Montant commandé');
    expect(plain(help)).toContain('Montant payé');
  });
});

/* ------------------------------------------------------------------ Relance 2 de 4a (D-271, réponses 13 et 15 ; CH-232) */

describe('relance 2 — dépassement nouveau après la marque « dépassement disparu »', () => {
  const LAPSED = { ...F, montant_engage: 7000, montant_realise: 7300, [T.cause]: 'Ancienne cause', [T.cost]: 450, [T.seen]: true, [T.treated]: 500, [T.gone]: true };

  it('ligne : « Dépassement de 300 € — nouveau : le précédent, traité pour 500 €, a disparu » ; ni cause ni « vu » montrés ; boutons présents', () => {
    const r = row(render(method(), [item('B-1', LAPSED)]).html, 'B-1');
    const text = plain(r);
    expect(text).toContain('Dépassement de 300 € — nouveau : le précédent, traité pour 500 €, a disparu ; sa trace reste dans l’historique de la ligne');
    expect(text).not.toContain('Ancienne cause');
    expect(text).not.toContain('Dépassement vu');
    expect(text).toContain('coût 300 € (calculé)');
    expect(r).toContain('data-finance="ecrire-cause"');
    expect(r).toContain('data-finance="marquer-vu"');
  });

  it('boîte : ouverte vide (cause et coût), avec la phrase du dépassement nouveau', () => {
    const d = method();
    const s = computeBudget(d, resolveFinanceConfig(d), [item('B-1', LAPSED)], {});
    const html = renderToStaticMarkup(
      createElement(BudgetOverrunDialog, { line: s.lines[0]!, currency: '€', deps: { def: d, cfgs: resolveFinanceConfig(d).config!.budget!.types }, onClose: () => undefined, onSaved: () => undefined }),
    );
    expect(html).toContain('></textarea>');
    expect(html).not.toContain('Ancienne cause');
    expect(html).toMatch(/id="finance-overrun-cost"[^>]*value=""/);
    expect(html).toContain('data-finance="boite-depassement-nouveau"');
    expect(plain(html)).toContain('Nouveau dépassement : le précédent, traité pour 500 €, a disparu.');
  });
});

describe('relance 2 — historique (CH-232) : « Dépassement disparu », et libellés gardés quand le type n’est plus budgétaire', () => {
  const ev = {
    id: 'e',
    entityKind: 'item',
    entityId: 'id-B-1',
    action: 'updated',
    changes: [
      { field: 'fields.montant_engage', before: 6000, after: 7000 },
      { field: `fields.${T.gone}`, before: null, after: true },
      { field: `fields.${T.cause}`, before: 'A', after: 'B' },
      { field: `fields.${T.seen}`, before: true, after: null },
    ],
    data: null,
  } as unknown as HistoryEvent;
  /** Version de la méthode où la ligne n'est plus un type budgétaire (bloc Finance sans elle). */
  const notBudget = (): MethodDefinition => {
    const d = method();
    (d.modules!.finance as { budget: { types: unknown[] } }).budget.types = [];
    return d;
  };

  for (const [name, d] of [['type budgétaire', method()], ['type qui n’est plus budgétaire', notBudget()]] as const) {
    it(`${name} : fiche, projet et Journal disent les libellés, jamais la clé technique`, () => {
      const record = { definition: d } as unknown as MethodVersionRecord;
      const type = d.objectTypes.find((x) => x.key === 'ligne_budgetaire')!;
      const a = describeItemEvent(ev, type, record, 'ligne_budgetaire');
      const b = describeProjectEvent(ev, record, new Map([['id-B-1', { id: 'id-B-1', ref: 'B-1', title: 'Licences', typeKey: 'ligne_budgetaire' }]])).detail;
      for (const text of [a, b]) {
        expect(text).toContain('Dépassement disparu : (vide) → Oui');
        expect(text).toContain('Cause du dépassement : A → B');
        expect(text).toContain('Dépassement vu : Oui → (vide)');
        for (const k of Object.values(T)) expect(text, k).not.toContain(k);
      }
      const audit = { ...ev, subject: 'B-1', projectName: 'P', itemTypeKey: 'ligne_budgetaire' } as unknown as AuditEvent;
      expect(changeLabel(audit, `fields.${T.gone}`, { definition: d })).toBe('Dépassement disparu');
      expect(changeLabel(audit, `fields.${T.cause}`, { definition: d })).toBe('Cause du dépassement');
      expect(changeValue(audit, `fields.${T.gone}`, true, { definition: d })).toBe('Oui');
    });
  }
});
