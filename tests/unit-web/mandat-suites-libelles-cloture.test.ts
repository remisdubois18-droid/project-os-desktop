/**
 * Mandat D-288, tranche suites-libelles, relance 1 (R3, R4) — section « Éléments reliés » branchée (`RelatedItemsSection`, `useQuery`
 * simulé) : la décision de clôture « avec réserves » d'une réserve reliée vient de `projects.closureOverview` (`phases.overview` ne la
 * rend pas) ; le lien mène à la « Fiche projet » (clôture), une décision d'étape à « Étapes et jalons ».
 * (Fichier `.test.ts` : la configuration des essais ne prend que ce suffixe dans `tests/unit-web`.)
 */
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MilestoneDecision } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { decisionOrigin } from '../../src/core/quality/reserve-follow';
import { item, link } from '../fixtures/bao14/items';

const state = vi.hoisted(() => ({ closure: [] as unknown[], phases: [] as unknown[], links: [] as unknown[], fetchers: [] as string[] }));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => unknown) => {
    const src = String(fetcher);
    state.fetchers.push(src);
    if (src.includes('closureOverview')) return { data: { decisions: state.closure }, error: null, loading: false };
    if (src.includes('phases.overview')) return { data: { decisions: state.phases }, error: null, loading: false };
    if (src.includes('links.list')) return { data: state.links, error: null, loading: false };
    return { data: undefined, error: null, loading: true };
  },
}));
const { RelatedItemsSection, RELATED_CLOSURE_HINT } = await import('../../src/renderer/features/projects/ItemEditor');

const def = phasesMethod as MethodDefinition;
const cloture: MilestoneDecision = {
  id: 'dc', projectId: 'p1', phaseKey: null, kind: 'approved_with_reserves', comment: 'Clôture', reserves: 'Archiver les dossiers',
  checks: [], decidedBy: 'Claire Martin', decidedAt: '2026-12-09T15:00:00.000Z', pointKey: null,
};
const rs = item('r1', 'reserve', 'ouverte', { description: `${decisionOrigin(cloture, 'clôture du projet')}\nTexte de la décision : « Archiver les dossiers ».` }, { ref: 'RS-1', title: 'Archiver les dossiers' });
const a1 = item('a1', 'action', 'a_faire', {}, { ref: 'A-1', title: 'Lever la réserve : Archiver les dossiers' });

/** Boutons du rendu (arbre React) : `onClick` appelés à la main. */
function buttons(node: ReactNode, out: ReactElement<{ onClick?: () => void; children?: ReactNode }>[] = []) {
  if (Array.isArray(node)) node.forEach((n) => buttons(n, out));
  else if (isValidElement<{ children?: ReactNode; onClick?: () => void }>(node)) {
    if (node.type === 'button') out.push(node);
    buttons(node.props.children, out);
  }
  return out;
}

describe('relance 1 — décision de clôture reliée', () => {
  it('fiche de l’action : la décision de clôture vient de `projects.closureOverview`, absente de `phases.overview`', () => {
    state.closure = [cloture];
    state.phases = [];
    state.links = [link('a1', 'r1', 'relates')];
    const html = renderToStaticMarkup(createElement(RelatedItemsSection, { item: a1, def, projectId: 'p1', items: [a1, rs] }));
    expect(state.fetchers.some((f) => f.includes('projects.closureOverview'))).toBe(true);
    expect(html).toContain('Réserve : RS-1 « Archiver les dossiers »');
    expect(html).toMatch(/Décision : « Validé avec réserves » du \d\d\/12\/2026 \(Claire Martin\), clôture du projet/);
    expect(html).toContain(`(${RELATED_CLOSURE_HINT})`);
  });

  it('avec le lien : un clic donne `closure` vrai pour la clôture', () => {
    state.closure = [cloture];
    state.links = [link('a1', 'r1', 'relates')];
    const seen: boolean[] = [];
    const tree = (RelatedItemsSection as (p: unknown) => ReactElement)({ item: a1, def, projectId: 'p1', items: [a1, rs], onShowDecisions: (c: boolean) => seen.push(c), onOpenItem: () => {} });
    const view = (tree.type as (p: unknown) => ReactNode)(tree.props);
    const decision = buttons(view).find((b) => String(renderToStaticMarkup(b)).includes('clôture du projet'))!;
    decision.props.onClick!();
    expect(seen).toEqual([true]);
  });

});
