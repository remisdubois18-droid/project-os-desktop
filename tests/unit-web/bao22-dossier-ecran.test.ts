/**
 * BAO-22, étape 3 — écran du dossier d'opportunité (rendus réels `react-dom/server`). L'éditeur n'appelle **aucune méthode
 * `finance.*`** et n'offre aucun bouton « reprendre du budget » ; la définition du délai et l'exemple sont affichés ; le
 * bouton « Exporter en PDF… » est absent sans le droit (aperçu `permissionFor`, aucun appel « pour voir ») ; lecture seule
 * (projet clos, copie) sans champ. Fichier `.test.ts` : la configuration des essais n'inclut pas `.test.tsx`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnalysisRecord } from '../../src/core/contracts/api/analyses';
import type { OpportunityData } from '../../src/core/analyses/opportunity';

type Decision = 'granted' | 'denied' | 'partial';
const server: { caps: Record<string, Decision>; calls: string[]; records: AnalysisRecord[] } = { caps: {}, calls: [], records: [] };

vi.mock('../../src/renderer/api/client', async () =>
  (await import('../helpers/client-pin-mock')).withPinned({
    call: (method: string) => {
      server.calls.push(method);
      if (method === 'access.status') return Promise.resolve({ team: true, currentAccount: { id: 'acc-1' } });
      if (method === 'access.myPermissions')
        return Promise.resolve({ account: { id: 'acc-1' }, capabilities: Object.entries(server.caps).map(([m, decision]) => ({ method: m, decision })) });
      if (method === 'analysis.list') return Promise.resolve(server.records);
      return Promise.reject(new Error(`appel inattendu : ${method}`));
    },
    toApiError: (e: unknown) => e,
  }),
);

/** Lectures servies sans attente : la vue rendue dépend de la lecture demandée (étiquette dans les dépendances). */
const screen: { view: unknown; matrices: unknown; canExport: boolean } = { view: null, matrices: [], canExport: false };
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (_f: unknown, deps: unknown[]) => ({
    data: deps.includes('export') ? screen.canExport : deps.includes('matrices') ? screen.matrices : screen.view,
    error: null,
    loading: false,
    reload: () => undefined,
  }),
}));

const { AnalysisEditor } = await import('../../src/renderer/features/analyses/editors');
const { AnalysesTab } = await import('../../src/renderer/features/analyses/AnalysesTab');
const { canExportOpportunityPdf, loadAnalyses, loadCitableMatrices } = await import('../../src/renderer/features/analyses/data');
const { creatableKinds, parseAmountInput, parseRateInput } = await import('../../src/renderer/features/analyses/analyses-text');
const sources = [
  (await import('../../src/renderer/features/analyses/OpportunityContent.tsx?raw')).default,
  (await import('../../src/renderer/features/analyses/OpportunityExport.tsx?raw')).default,
  (await import('../../src/renderer/features/analyses/data.ts?raw')).default,
  (await import('../../src/renderer/features/analyses/editors.tsx?raw')).default,
];

const DATA: OpportunityData = {
  context: 'Portail attendu.',
  options: 'A ou B.',
  risks: 'Retard.',
  recommendation: 'B.',
  matrixId: 'm1',
  currency: '€',
  investment: 12_000,
  years: [
    { gain: 6_000, cost: 0 },
    { gain: 6_000, cost: 0 },
    { gain: 6_000, cost: 0 },
  ],
  rate: null,
};
const RECORD: AnalysisRecord = {
  id: 'd1',
  projectId: 'p1',
  kind: 'opportunity',
  title: 'Dossier du portail',
  data: DATA,
  archived: false,
  archivedAt: null,
  archivedBy: null,
  createdAt: '2026-11-27T08:00:00.000Z',
  createdBy: 'Rita',
  updatedAt: '2026-11-27T09:00:00.000Z',
  updatedBy: 'Rita',
  rev: 1,
};
const ctx = () => ({ project: { id: 'p1', status: 'active' }, items: [] }) as never;
const render = (canWrite: boolean, record: AnalysisRecord = RECORD) => renderToStaticMarkup(createElement(AnalysisEditor, { ctx: ctx(), record, canWrite }));

beforeEach(() => {
  server.caps = {};
  server.calls = [];
  server.records = [];
  screen.view = null;
  screen.matrices = [{ id: 'm1', title: 'Comparaison', archived: false }];
  screen.canExport = false;
});

describe('éditeur du dossier : aucune lecture du budget', () => {
  it('garde de source : aucune méthode `finance.*`, aucun bouton « reprendre du budget »', () => {
    for (const src of sources) {
      // Mandat D-288, tranche x-d (EXT-D4) : seuls la lecture du droit sans trace et l'appel gardé de « Rapprocher du budget »
      // (bouton, jamais au rendu) sont permis ; toute autre méthode `finance.*` reste interdite (retouche de la coordination).
      expect(src.replace(/(permissionFor|callIfAllowed)\('finance\.budget'/g, '')).not.toMatch(/['"`]finance\.[a-zA-Z]/);
      expect(src).not.toMatch(/reprendre du budget|repris du budget le/i);
    }
  });

  it('rendu modifiable : sections, montants, définition du délai et exemple ; aucun appel fait au rendu', () => {
    const html = render(true);
    for (const s of ['Contexte et enjeux', 'Options étudiées', 'Risques principaux', 'Recommandation', 'Devise', 'Investissement de départ', 'Ajouter une année'])
      expect(html).toContain(s);
    expect(html).toContain('<textarea');
    expect(html).toContain('Délai de retour = premier mois où le cumul atteint ou dépasse zéro');
    expect(html).toContain('Exemple : dépense 12 000 €, gain 6 000 € par an → remboursé au 24ᵉ mois.');
    expect(html).toContain('remboursé au 24ᵉ mois');
    expect(html).toContain('non calculée : aucun taux saisi');
    expect(html).toContain('rien n’est repris du budget');
    expect(html).toContain('>Comparaison</option>');
    expect(server.calls).toEqual([]);
  });

  it('le dossier est offert à la création', () => {
    expect(creatableKinds().map((k) => k.kind)).toContain('opportunity');
  });
});

describe('bouton « Exporter en PDF… »', () => {
  it('absent sans le droit', () => {
    screen.canExport = false;
    expect(render(true)).not.toContain('Exporter en PDF');
  });

  it('présent avec le droit, aussi en lecture seule (c’est une lecture)', () => {
    screen.canExport = true;
    expect(render(true)).toContain('Exporter en PDF…');
    expect(render(false)).toContain('Exporter en PDF…');
  });

  it('droit lu par l’aperçu, sans appel `analysis.exportPdf` pour voir', async () => {
    server.caps = { 'analysis.exportPdf': 'denied' };
    expect(await canExportOpportunityPdf('p1')).toBe(false);
    server.caps = { 'analysis.exportPdf': 'granted' };
    expect(await canExportOpportunityPdf('p1')).toBe(true);
    expect(server.calls).not.toContain('analysis.exportPdf');
  });
});

describe('lecture seule : projet clos, copie, compte lecteur', () => {
  it('projet clos ou copie : pas d’écriture offerte', async () => {
    server.caps = { 'analysis.list': 'granted', 'analysis.create': 'granted' };
    server.records = [RECORD];
    expect(await loadAnalyses({ id: 'p1', status: 'closed' }, false)).toEqual({ records: [RECORD], canWrite: false });
    expect(await loadAnalyses({ id: 'p1', status: 'active', copy: true }, false)).toEqual({ records: [RECORD], canWrite: false });
  });

  it('rendu en lecture : contenu lisible, aucun champ, aucune liste, aucun bouton (sans le droit d’exporter)', () => {
    const html = render(false);
    for (const t of ['Portail attendu.', 'Comparaison', 'Investissement de départ', 'remboursé au 24ᵉ mois']) expect(html).toContain(t);
    for (const tag of ['<textarea', '<input', '<select', '<button']) expect(html).not.toContain(tag);
  });

  it('onglet : « Nouvelle analyse » offre le dossier quand l’écriture est permise', () => {
    screen.view = { records: [], canWrite: true };
    expect(renderToStaticMarkup(createElement(AnalysesTab, { ctx: ctx() }))).toContain('<option value="opportunity"');
  });
});

describe('matrices citables et saisies', () => {
  it('lues par `callIfAllowed` : sans le droit, aucun appel ; avec, les matrices seulement', async () => {
    server.caps = { 'analysis.list': 'denied' };
    expect(await loadCitableMatrices('p1')).toBeNull();
    expect(server.calls).not.toContain('analysis.list');
    server.caps = { 'analysis.list': 'granted' };
    server.records = [RECORD, { ...RECORD, id: 'm1', kind: 'decision_matrix', title: 'Comparaison', archived: true }];
    expect(await loadCitableMatrices('p1')).toEqual([{ id: 'm1', title: 'Comparaison', archived: true }]);
  });

  it('montants et taux saisis : virgule acceptée ; vide → 0 (montant) ou aucun taux', () => {
    expect(parseAmountInput('12 000,50')).toBe(12_000.5);
    expect(parseAmountInput('')).toBe(0);
    expect(parseAmountInput('abc')).toBeNull();
    expect(parseRateInput('4,5')).toBe(4.5);
    expect(parseRateInput('')).toBeNull();
    expect(parseRateInput('x')).toBeUndefined();
  });
});
