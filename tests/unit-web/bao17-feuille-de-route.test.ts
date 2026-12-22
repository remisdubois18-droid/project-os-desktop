/**
 * BAO-17 (D-259), étape 1 — onglet « Feuille de route » rendu par `react-dom/server` : états chargement, erreur, droit
 * refusé, vide, données. Une ligne par projet (bouton qui ouvre le projet), barre seulement pour un projet daté, « Aucune
 * date » sinon, marques de forme distincte (▲ fin prévue, ◆ jalon), repère « aujourd'hui », « Étapes non lues », phrase
 * du lecteur d'écran qui dit la même chose ; placement en pour cent sur l'échelle commune.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { PortfolioRoadmap, PortfolioRoadmapRow } from '../../src/core/contracts/api/portfolio';
import { ApiError } from '../../src/renderer/api/client';
import { RoadmapBody, type RoadmapState } from '../../src/renderer/features/portfolio/roadmap/RoadmapPanel';
import { barOf, markOf, rowSentence, scaleOf } from '../../src/renderer/features/portfolio/roadmap/layout';
import { NavigationContext } from '../../src/renderer/shell/navigation';

const row = (over: Partial<PortfolioRoadmapRow>): PortfolioRoadmapRow => ({
  projectId: 'p-1',
  code: 'TRV',
  name: 'Travaux',
  status: 'active',
  span: { start: '2026-03-02', end: '2026-10-15' },
  datedItems: 3,
  phases: {
    applicable: true,
    value: [
      { key: 'cadrage', label: 'Cadrage', plannedEnd: '2026-03-31', state: 'current', milestoneLabel: 'Validation du cadrage', late: true },
      { key: 'realisation', label: 'Réalisation', plannedEnd: null, state: 'upcoming', milestoneLabel: 'Fin de réalisation', late: false },
    ],
  },
  milestones: [{ itemId: 'i-j1', ref: 'J-3', title: 'Réception', date: '2026-10-15' }],
  dependencyConflicts: 1,
  ...over,
});
const data = (rows: PortfolioRoadmapRow[]): PortfolioRoadmap => ({
  today: '2026-06-15',
  includeClosed: false,
  rows,
  range: { start: '2026-03-02', end: '2026-10-15' },
  excluded: { count: 0 },
  rules: ['Règle de la feuille de route.'],
});
const render = (state: RoadmapState) =>
  renderToStaticMarkup(
    createElement(NavigationContext.Provider, { value: { route: { kind: 'projects' }, navigate: () => undefined } }, createElement(RoadmapBody, { state, onOpen: () => undefined, onConflicts: () => undefined })),
  );

describe('BAO-17 — onglet « Feuille de route » : états', () => {
  it('chargement', () => {
    expect(render({ kind: 'loading' })).toContain('role="status"');
  });
  it('erreur', () => {
    const html = render({ kind: 'error', error: new ApiError('INTERNAL', 'Lecture impossible du portefeuille.') });
    expect(html).toContain('Lecture impossible du portefeuille.');
  });
  it('droit refusé : dit, sans tableau', () => {
    const html = render({ kind: 'refused' });
    expect(html).toContain('Votre rôle ne permet pas de lire la feuille de route');
    expect(html).not.toContain('roadmap-row');
  });
  it('vide : explique quoi faire', () => {
    const html = render({ kind: 'data', data: data([]) });
    expect(html).toContain('data-roadmap="vide"');
    expect(html).toContain('Inclure les projets clôturés et archivés');
  });
});

describe('BAO-17 — onglet « Feuille de route » : lignes', () => {
  it('projet daté : bouton du projet, barre, ▲ fin prévue dépassée, ◆ jalon, aujourd’hui, conflit, phrase du lecteur d’écran', () => {
    const html = render({ kind: 'data', data: data([row({}), row({ projectId: 'p-2', code: null, name: 'Voirie', span: null, datedItems: 0, milestones: [], dependencyConflicts: 0, phases: { applicable: false, reason: 'Étapes non lues' } })]) });
    expect(html.match(/data-roadmap-row=/g)).toHaveLength(2);
    expect(html).toContain('<button type="button" class="link-button roadmap-name"');
    expect(html).toContain('TRV — Travaux');
    expect(html.match(/data-roadmap-bar=/g)).toHaveLength(1); // Voirie : aucune barre
    expect(html).toContain('Aucune date');
    expect(html).toContain('data-roadmap-step="cadrage"');
    expect(html).toContain('▲!');
    expect(html).not.toContain('data-roadmap-step="realisation"'); // fin non planifiée : aucune marque
    expect(html).toContain('data-roadmap-milestone="J-3"');
    expect(html).toContain('roadmap-today');
    expect(html).toContain('1 dépendance en conflit');
    expect(html).toContain('Étapes non lues');
    expect(html).toContain('ne change rien aux projets');
    expect(html).toContain('Du 02/03/2026 au 15/10/2026');
  });

  it('phrase du lecteur d’écran : période, étape en cours, fin prévue dépassée, jalons, conflits', () => {
    expect(rowSentence(row({}))).toBe(
      'Du 02/03/2026 au 15/10/2026 (3 éléments datés). Étape en cours : Cadrage. Fin prévue de l’étape Cadrage : 31/03/2026, dépassée. 1 jalon : TRV\u00a0·\u00a0J-3 Réception le 15/10/2026. 1 dépendance en conflit.',
    );
    expect(rowSentence(row({ span: null, datedItems: 0, milestones: [], dependencyConflicts: 0, phases: { applicable: false, reason: 'Étapes non lues' } }))).toBe(
      'Aucune date. Étapes non lues. Aucun jalon daté. Aucune dépendance en conflit.',
    );
  });

  it('placement : en pour cent de l’échelle commune, jours de début et de fin compris', () => {
    const scale = scaleOf({ start: '2026-01-01', end: '2026-01-10' });
    expect(scale.days).toBe(10);
    expect(barOf(scale, { start: '2026-01-01', end: '2026-01-10' })).toEqual({ left: 0, width: 100 });
    expect(barOf(scale, { start: '2026-01-03', end: '2026-01-04' })).toEqual({ left: 20, width: 20 });
    expect(markOf(scale, '2026-01-01')).toBe(5);
  });
});
