/**
 * Mandat D-288, tranche atelier-exigence (suite de S16) — écrans : la fenêtre « Proposer » des réunions et la synthèse d'un
 * sondage offrent l'**exigence** quand la méthode déclare le rôle « Exigences » (Recette et qualité). Sans ce rôle, rendu et
 * libellés d'avant (« Proposer une action »). Rendu statique ; le parcours réel est dans `tests/e2e/mandat-atelier-exigence.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SurveyListEntry } from '../../src/core/contracts/api/surveys';
import { cycleV_2_2_0, cycleV_2_3_0 } from '../../src/core/methods/library';
import { INSUFFICIENT_MESSAGE, type SurveySummary } from '../../src/core/surveys';
import panelSource from '../../src/renderer/features/surveys/MeetingSurveysPanel.tsx?raw';
import { methodeRecette } from '../fixtures/bao14/methode';

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: (method: string) => Promise.reject(new Error(`appel inattendu : ${method}`)),
}));

const panel = await import('../../src/renderer/features/surveys/MeetingSurveysPanel');
const view = await import('../../src/renderer/features/surveys/SummaryView');
const { ProposalDialog } = await import('../../src/renderer/features/meetings/ProposalDialog');
const { ToastProvider } = await import('../../src/renderer/components/toast');

const noop = () => undefined;
const stripComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const summary = {
  status: 'ok',
  responses: 6,
  message: null,
  questions: [
    { key: 'avis', label: 'Avis', type: 'longtext', kind: 'texts', answered: 1, texts: ['Exporter le registre en CSV'] },
    { key: 'duree', label: 'Durée', type: 'boolean', kind: 'withheld', message: INSUFFICIENT_MESSAGE },
  ],
} as SurveySummary;

describe('atelier-exigence — fenêtre « Proposer » des réunions', () => {
  const render = (definition: unknown, over: Partial<Parameters<typeof ProposalDialog>[0]> = {}) =>
    renderToStaticMarkup(
      createElement(
        ToastProvider,
        null,
        createElement(ProposalDialog, {
          ctx: { method: { definition }, items: [] } as unknown as Parameters<typeof ProposalDialog>[0]['ctx'],
          meetingId: 'm1',
          sourceLabel: 'Note',
          excerpt: 'EXTRAIT',
          onClose: noop,
          ...over,
        }),
      ),
    );

  it('note de réunion, rôle « Exigences » déclaré : action, décision et exigence', () => {
    const html = render(methodeRecette());
    expect(html).toMatch(/<option value="action"[^>]*>Action<\/option>/);
    expect(html).toMatch(/<option value="decision"[^>]*>Décision<\/option>/);
    expect(html).toMatch(/<option value="exigence"[^>]*>Exigence<\/option>/);
    expect(html).not.toContain('value="cas_test"');
  });

  it('Cycle en V 2.3.0 (rôle déclaré) : l’action reste présélectionnée, bien que « Exigence » soit le premier type de la méthode', () => {
    const html = render(cycleV_2_3_0);
    expect(html).toMatch(/<option value="action" selected="">Action<\/option><option value="decision">Décision<\/option><option value="exigence">Exigence<\/option>/);
  });

  it('note de réunion, sans rôle déclaré : actions et décisions seulement (Cycle en V 2.2.0)', () => {
    const html = render(cycleV_2_2_0);
    expect(html).not.toContain('value="exigence"');
    expect(html).toMatch(/<option value="decision"[^>]*>Décision<\/option>/);
  });

  it('depuis une synthèse (natures action et exigence) : jamais de décision', () => {
    const html = render(methodeRecette(), { origin: { excerptLabel: 'Extrait source (synthèse du sondage)', natures: ['action', 'requirement'] } });
    expect(html).toMatch(/<option value="action"[^>]*>Action<\/option>/);
    expect(html).toMatch(/<option value="exigence"[^>]*>Exigence<\/option>/);
    expect(html).not.toContain('value="decision"');
  });

  it('depuis une synthèse, sans rôle déclaré : l’action seule', () => {
    const html = render(cycleV_2_2_0, { origin: { excerptLabel: 'Extrait source (synthèse du sondage)', natures: ['action', 'requirement'] } });
    expect(html).toMatch(/<option value="action"[^>]*>Action<\/option>/);
    expect(html).not.toContain('value="exigence"');
    expect(html).not.toContain('value="decision"');
  });
});

describe('atelier-exigence — synthèse d’un sondage', () => {
  it('la source remise à la fenêtre propose une action ou une exigence (jamais une décision : un vote n’en est pas une)', () => {
    const pick = view.summaryPicks(summary.questions[0]!)[0]!;
    expect(panel.proposalSource('Atelier', pick).natures).toEqual(['action', 'requirement']);
  });

  it('libellés des boutons selon les natures offertes', () => {
    const both = renderToStaticMarkup(createElement(view.SummaryView, { summary, onPropose: noop, proposeWords: 'une action ou une exigence' }));
    expect(both).toContain('>Proposer une action ou une exigence<');
    const plain = renderToStaticMarkup(createElement(view.SummaryView, { summary, onPropose: noop }));
    expect(plain).toContain('>Proposer une action<');
    expect(plain).not.toContain('exigence');
  });

  it('carte d’un sondage clos : « Proposer une action ou une exigence depuis la synthèse »', () => {
    const survey: SurveyListEntry = {
      id: 's1',
      projectId: 'p1',
      rev: 2,
      title: 'Atelier',
      mode: 'anonymous',
      state: 'closed',
      updatedAt: '2026-11-26T10:00:00.000Z',
      openedAt: '2026-11-26T09:00:00.000Z',
      closedAt: '2026-11-26T11:00:00.000Z',
      meetingId: 'm1',
      questionCount: 1,
    };
    const card = (proposeWords?: string) =>
      renderToStaticMarkup(
        createElement(panel.MeetingSurveyCard, { survey, presents: null, canWrite: true, canReadResponses: true, minutes: 'hidden', onEnter: noop, onAdd: noop, onPropose: noop, ...(proposeWords ? { proposeWords } : {}) }),
      );
    expect(card('une action ou une exigence')).toContain('Proposer une action ou une exigence depuis la synthèse');
    expect(card()).toContain('Proposer une action depuis la synthèse');
  });

  it('natures offertes depuis une synthèse, selon la méthode du projet ; aucune : aucun geste', () => {
    expect(panel.surveyNatures(methodeRecette())).toEqual(['action', 'requirement']);
    expect(panel.surveyNatures(cycleV_2_3_0)).toEqual(['action', 'requirement']);
    expect(panel.surveyNatures(cycleV_2_2_0)).toEqual(['action']);
    const vide = methodeRecette();
    vide.objectTypes = vide.objectTypes.map((t) => (t.key === 'action' ? { ...t, traits: [] } : t));
    vide.modules = { ...vide.modules, quality: { reserves: { typeKey: 'reserve' } } };
    expect(panel.surveyNatures(vide)).toEqual([]);
    // Le panneau relie ces natures au geste : aucune nature, aucun `propose` (relu dans le source, le rendu du panneau demande l'API).
    expect(stripComments(panelSource)).toMatch(/const natures = surveyNatures\(ctx\.project\.method\.definition\);[\s\S]*const propose = natures\.length > 0 \? ctx\.propose : undefined;[\s\S]*offered: !!propose/);
  });
});
