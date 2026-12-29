/**
 * Demandes et arbitrages partagés entre administrateurs (D-543), à l'écran : le partage se dit en une ligne, et seulement à qui il concerne ; un
 * projet absent de cet ordinateur se lit sans s'ouvrir. Le chemin complet : `tests/integration/equipe-portefeuille-verifier.test.ts`.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ABSENT_PROJECT, type PortfolioArbitration, type PortfolioRequest, type PortfolioSharing } from '../../src/core/contracts/api/portfolio-demand';
import type { PortfolioSelections } from '../../src/core/contracts/api/portfolio-selection';
import { phasesMethod } from '../../src/core/methods/builtin/phases';

/** Ce que rend chaque lecture, par le nom de sa méthode. */
let lu: Record<string, unknown> = {};
const ECHEC = 'lecture en échec';
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => Promise<unknown>) => {
    const data = Object.entries(lu).find(([method]) => fn.toString().includes(method))?.[1];
    return data === ECHEC ? { data: undefined, failed: true, reload: () => undefined } : { data, error: null, loading: false, failed: false, status: 'ready', reload: () => undefined };
  },
}));
let assistant: { fromRequest: { fields: (of: unknown) => Record<string, unknown> } } | null = null;
vi.mock('../../src/renderer/components/lazy-screen', () => ({ lazyScreen: () => (props: never) => ((assistant = props), null) }));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { NavigationContext } = await import('../../src/renderer/shell/navigation');
const { RequestsPage } = await import('../../src/renderer/features/portfolio/requests/RequestsPage');
const { RequestDialog, RequestProjectWizard } = await import('../../src/renderer/features/portfolio/requests/RequestDialog');
const { ArbitrationsPanel } = await import('../../src/renderer/features/portfolio/arbitrations/ArbitrationsPanel');
const { SelectionPanel } = await import('../../src/renderer/features/portfolio/selection/SelectionPanel');

const nav = { route: { kind: 'section', key: 'requests' }, navigate: () => undefined } as never;
const rendre = (el: ReactElement): string => renderToStaticMarkup(createElement(ToastProvider, null, createElement(NavigationContext.Provider, { value: nav }, el))).replaceAll('&#x27;', '’');
const texte = (html: string): string => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
const boutons = (html: string): string[] => [...html.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((m) => texte(m[1]!).trim());

const demande = (over: Partial<PortfolioRequest> = {}): PortfolioRequest => ({
  id: 'd1', ref: 'DEM-001', title: 'Refaire le portail', requester: '', direction: '', sponsor: '', need: 'Les clients attendent.', expectedResult: '', constraints: '', desiredDate: null, urgency: 'normal', estimate: '',
  cost: null, currency: '€', loadDays: null, owner: '', answerBy: null, programId: null, status: 'converted', projectId: 'p1', projectHere: true, convertedAt: '2027-03-01T09:00:00.000Z', scores: {}, score: null, rated: 0, total: 0,
  decisions: [], createdAt: '2027-02-01T09:00:00.000Z', createdBy: 'Ana', updatedAt: '2027-03-01T09:00:00.000Z', updatedBy: 'Ana', rev: 1, ...over,
});
const arbitrage: PortfolioArbitration = {
  id: 'a1', ref: 'ARB-001', title: 'Budget', decidedOn: '2027-03-01', decision: 'On garde.', rationale: '', createdAt: '2027-03-01T09:00:00.000Z', createdBy: 'Ana',
  inputs: { at: '2027-03-01T09:00:00.000Z', criteria: [], priorities: [], workload: null },
  projects: [
    { projectId: 'p1', name: 'Site public', note: 'prioritaire', here: true },
    { projectId: 'p2', name: 'Refonte interne', note: 'reporté', here: false },
    { projectId: 'p3', name: ABSENT_PROJECT, note: '', here: false },
  ],
};
const NOTES: Record<PortfolioSharing, string | null> = {
  none: null,
  admins: 'Partagé avec les administrateurs de l’équipe.',
  stopped: 'Vous n’êtes plus administrateur de l’équipe : cette liste ne reçoit plus les changements des autres.',
};

beforeEach(() => {
  lu = { 'portfolio.requests': { requests: [demande()], criteria: [], rules: [] }, 'portfolio.programs': { programs: [], classifications: [], directions: [] }, 'portfolio.arbitrations': [arbitrage], 'team.overview': { kind: 'none' } };
  assistant = null;
});

describe('le partage se dit en une ligne', () => {
  for (const [sharing, note] of Object.entries(NOTES) as [PortfolioSharing, string | null][]) {
    it(`${sharing} : la même phrase dans Demandes et dans Arbitrages`, () => {
      lu['portfolio.sharing'] = sharing;
      for (const html of [rendre(createElement(RequestsPage)), rendre(createElement(ArbitrationsPanel))]) {
        expect(/data-partage="(\w+)"/.exec(html)?.[1] ?? 'none').toBe(sharing);
        if (note === null) expect(texte(html)).not.toMatch(/équipe|administrateur|partag/i);
        else expect(texte(html)).toContain(note);
      }
    });
  }

  it('liste vide : la phrase reste, rien d’autre n’en parle', () => {
    lu['portfolio.requests'] = { requests: [], criteria: [], rules: [] };
    lu['portfolio.sharing'] = 'stopped';
    expect(texte(rendre(createElement(RequestsPage)))).toContain(NOTES.stopped);
    lu['portfolio.sharing'] = undefined;
    expect(texte(rendre(createElement(RequestsPage)))).not.toMatch(/équipe|administrateur/i);
  });
});

describe('un projet absent de cet ordinateur ne s’ouvre pas', () => {
  it('arbitrage : son nom et la raison, sans lien', () => {
    const html = rendre(createElement(ArbitrationsPanel));
    expect(boutons(html)).toEqual(['Enregistrer un arbitrage', 'Site public', 'Voir les données d’entrée']);
    expect(texte(html)).toContain('Refonte interne (absent de cet ordinateur) : reporté');
    expect(texte(html).match(/absent de cet ordinateur/gi)).toHaveLength(2);
  });

  const fiche = (r: PortfolioRequest): string => rendre(createElement(RequestDialog, { request: r, others: [r], criteria: [], programs: null, onClose: () => undefined }));
  it('demande devenue projet : « Ouvrir le projet » seulement s’il est là', () => {
    expect(boutons(fiche(demande()))).toContain('Ouvrir le projet');
    expect(texte(fiche(demande()))).not.toContain('absent');
    const ailleurs = fiche(demande({ projectHere: false }));
    expect(boutons(ailleurs)).not.toContain('Ouvrir le projet');
    expect(texte(ailleurs)).toMatch(/Projet Créé le .+, absent de cet ordinateur/);
    // Pas encore de projet : rien à dire.
    expect(texte(fiche(demande({ status: 'accepted', projectId: null, projectHere: false, convertedAt: null })))).not.toContain('absent');
  });
});

describe('essai de choix', () => {
  const essai = (sharing: PortfolioSharing): string => {
    lu['portfolio.sharing'] = sharing;
    lu['portfolio.selections'] = {
      selections: [
        {
          id: 's1', name: 'Essai 1', budget: null, currency: '€', loadDays: null, note: '', archivedAt: null, updatedAt: '', updatedBy: '', rev: 1,
          entries: [{ kind: 'project', id: 'p2', mode: 'in', cost: null, loadDays: null }, { kind: 'project', id: 'p1', mode: 'in', cost: null, loadDays: null }, { kind: 'request', id: 'd9', mode: 'out', cost: null, loadDays: null }],
        },
      ],
      candidates: [{ kind: 'project', id: 'p1', ref: null, name: 'Site public', program: null, direction: null, score: 80, scores: {}, cost: 10, currency: '€', loadDays: null }],
      criteria: [],
      rules: [],
    } as PortfolioSelections;
    return texte(rendre(createElement(SelectionPanel, { today: '2027-03-01', onRecorded: () => undefined, onShowPriorities: () => undefined })));
  };
  it('partagé : les projets qui ne comptent pas ici sont dits ; hors partage, rien ne change', () => {
    expect(essai('admins')).toContain('1 projet de cet essai ne compte pas : il est clos, ou absent de cet ordinateur.');
    expect(essai('none')).not.toContain('ne compte pas');
  });
});

describe('projet créé depuis une demande', () => {
  const contexte = (team: unknown): unknown => {
    lu['team.overview'] = team;
    rendre(createElement(RequestProjectWizard, { request: demande({ status: 'accepted' }), onClose: () => undefined, onCreated: () => undefined }));
    return assistant?.fromRequest.fields(phasesMethod).contexte ?? null;
  };
  it('sans équipe, la fiche du projet dit d’où il vient', () => {
    expect(contexte({ kind: 'none' })).toContain('DEM-001');
  });
  it('dans une équipe, ou si rien ne dit qu’il n’y en a pas, elle tait la demande', () => {
    for (const team of [{ kind: 'active' }, { kind: 'removed' }, { kind: 'joining' }, ECHEC]) expect(contexte(team), JSON.stringify(team)).toBeNull();
  });
  it('le coût prévu remplit l’enveloppe du budget (D-867), sauf dans une équipe', () => {
    const enveloppe = (team: unknown) => {
      lu['team.overview'] = team;
      rendre(createElement(RequestProjectWizard, { request: demande({ status: 'accepted', cost: 12500, currency: '€' }), onClose: () => undefined, onCreated: () => undefined }));
      return assistant?.fromRequest.fields(phasesMethod).enveloppe_budgetaire ?? null;
    };
    expect([enveloppe({ kind: 'none' }), enveloppe({ kind: 'active' })]).toEqual([12500, null]);
  });
  it('l’assistant attend de le savoir', () => {
    expect(contexte(undefined)).toBeNull();
  });
});
