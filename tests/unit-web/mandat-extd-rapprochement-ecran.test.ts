/**
 * Mandat D-288, tranche x-d (EXT-D4) — écran du rapprochement du dossier d'opportunité (rendus réels `react-dom/server`), selon le mode
 * de l'espace et le droit « Lire le budget » (aperçu `permissionFor`, servi ici par la lecture simulée) :
 * - un compte qui ne lit pas le budget ne voit jamais les montants d'un rapprochement figé (date et auteur seulement), et ne peut ni
 *   rapprocher, ni figer, ni retirer ;
 * - en équipe, rien n'est offert (choix de la session, à confirmer : le serveur ne réserve pas encore le rapprochement aux lecteurs du
 *   budget, et ne dit pas qu'un compte lit tout le budget) ; aucun montant figé n'est montré, même à un lecteur du budget ;
 * - poste en mode individuel avec le droit : « Rapprocher du budget » offert, rapprochement figé montré avec ses montants.
 * Aucun appel n'est fait au rendu. Données fictives. Fichier `.test.ts` : la configuration des essais n'inclut pas `.test.tsx`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OpportunityData, OpportunityReconciliation } from '../../src/core/analyses/opportunity';
import { formatAmount } from '../../src/core/finance/format';

const calls: string[] = [];
vi.mock('../../src/renderer/api/client', async () =>
  (await import('../helpers/client-pin-mock')).withPinned({
    call: (method: string) => {
      calls.push(method);
      return Promise.reject(new Error(`appel inattendu : ${method}`));
    },
    toApiError: (e: unknown) => e,
  }),
);

/** Lectures servies sans attente : droit au budget (`budget-right`), personne de l'écran (`useCurrentPerson`, sans dépendance), matrices. */
const screen: { budget: 'yes' | 'no' | 'partial'; scope: { me: string | null; accountKey: string | null } } = { budget: 'no', scope: { me: null, accountKey: null } };
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (_f: unknown, deps: unknown[]) => ({
    data: deps.includes('budget-right') ? screen.budget : deps.includes('matrices') ? [] : deps.length === 0 ? screen.scope : undefined,
    error: null,
    loading: false,
    reload: () => undefined,
  }),
}));

const { OpportunityContent } = await import('../../src/renderer/features/analyses/OpportunityContent');

const FROZEN: OpportunityReconciliation = {
  frozenAt: '2026-12-07T10:15:00.000Z',
  frozenBy: 'Marc',
  currency: '€',
  investment: 2_500,
  costs: 400,
  budgetCurrency: '€',
  planned: 7_777,
  envelope: 8_888,
  committed: 6_666,
  actual: 5_555,
  forecast: 9_999,
};
const DATA: OpportunityData = {
  context: 'Médiathèque agrandie.',
  options: 'A ou B.',
  risks: 'Retard.',
  recommendation: 'B.',
  matrixId: null,
  currency: '€',
  investment: 2_500,
  years: [{ gain: 1_500, cost: 400 }],
  rate: null,
};
const INDIVIDUAL = { me: 'Marc', accountKey: 'local' };
const TEAM = { me: 'Marc', accountKey: 'account:acc-1' };
const render = (frozen: OpportunityReconciliation | null, editable = true) =>
  renderToStaticMarkup(
    createElement(OpportunityContent, { data: { ...DATA, reconciliation: frozen }, editable, onChange: () => undefined, ctx: { project: { id: 'p1', status: 'active' }, items: [] } as never }),
  );
const budgetAmounts = [7_777, 8_888, 6_666, 5_555, 9_999].map(formatAmount);
const section = (html: string) => /data-dossier="rapprochement"[\s\S]*<\/section>/.exec(html)?.[0] ?? '';

beforeEach(() => {
  calls.length = 0;
  screen.budget = 'no';
  screen.scope = INDIVIDUAL;
});

describe('compte qui ne lit pas le budget', () => {
  it('rapprochement figé : date et auteur seulement, aucun montant du budget ; ni rapprocher, ni figer, ni retirer', () => {
    for (const scope of [INDIVIDUAL, TEAM]) {
      for (const budget of ['no', 'partial'] as const) {
        screen.scope = scope;
        screen.budget = budget;
        const html = render(FROZEN);
        const s = section(html);
        expect(s).toContain('Rapprochement figé le 07/12/2026 par Marc : ses montants ne sont pas montrés ici');
        for (const n of budgetAmounts) expect(html).not.toContain(n);
        expect(s).not.toContain('data-dossier="rapprochement-table"');
        for (const b of ['Rapprocher du budget', 'Figer ce rapprochement', 'Retirer le rapprochement figé']) expect(html).not.toContain(b);
      }
    }
    expect(calls).toEqual([]);
  });

  it('sans rapprochement figé : aucune section', () => {
    screen.budget = 'no';
    expect(render(null)).not.toContain('data-dossier="rapprochement"');
  });
});

describe('espace en équipe, compte qui lit le budget', () => {
  it('rien n’est offert et aucun montant figé n’est montré ; la raison est dite ; retrait offert (il ne montre rien)', () => {
    screen.scope = TEAM;
    screen.budget = 'yes';
    const fresh = section(render(null));
    expect(fresh).toContain('n’est pas offert dans cet espace');
    expect(fresh).not.toContain('Rapprocher du budget');
    const html = render(FROZEN);
    for (const n of budgetAmounts) expect(html).not.toContain(n);
    expect(section(html)).not.toContain('data-dossier="rapprochement-table"');
    expect(section(html)).toContain('Retirer le rapprochement figé');
    expect(calls).toEqual([]);
  });

  it('mode de l’espace inconnu (statut non lu) : rien d’offert, aucun montant', () => {
    screen.scope = { me: null, accountKey: null };
    screen.budget = 'yes';
    expect(render(null)).not.toContain('Rapprocher du budget');
    const html = render(FROZEN);
    for (const n of budgetAmounts) expect(html).not.toContain(n);
  });
});

describe('poste en mode individuel, droit de lire le budget', () => {
  it('« Rapprocher du budget » offert ; rapprochement figé montré avec ses montants ; retrait offert si modifiable', () => {
    screen.budget = 'yes';
    expect(section(render(null))).toContain('Rapprocher du budget');
    const html = render(FROZEN);
    expect(section(html)).toContain('data-dossier="rapprochement-table"');
    for (const n of budgetAmounts) expect(html).toContain(n);
    expect(html).toContain('Retirer le rapprochement figé');
    expect(render(FROZEN, false)).not.toContain('Retirer le rapprochement figé');
    expect(calls).toEqual([]);
  });
});
