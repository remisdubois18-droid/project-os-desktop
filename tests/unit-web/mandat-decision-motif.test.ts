/**
 * Mandat D-288, tranche decision-motif (Demande D4 de s05 ; UC-20) : la fenêtre de décision dit pourquoi « Validé » n'est pas proposé.
 * - Point bloqué par un document : la phrase écrite sous le point (`CheckList`) est reprise, par `missingTexts` (importée, jamais
 *   recopiée : l'appel est compté).
 * - Approbation réservée à un autre compte : la phrase du noyau (`approval.reason`).
 * - Jalon avec des points obligatoires non décidés : `missingPointsText`, par `missingTexts`.
 * - Clôture : prérequis et étapes non passées (`PHASES_FIRST_NOTE`).
 * - Aucun bloc quand « Validé » est proposé ; décisions proposées inchangées (`pointKinds`, `exitKinds`, `closureKinds`).
 * Rendu réel par `react-dom/server`. Le geste dans l'application assemblée : étape 6c de `tests/e2e/mandat-s05-methode-adaptable.spec.ts`.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CheckResult, MilestoneApprovalView, MilestoneDecisionKind, PhaseOverview, PointOverview } from '../../src/core/contracts/entities';

const calls = { missingTexts: 0 };
vi.mock('../../src/renderer/features/projects/DecisionRequestDialog', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/renderer/features/projects/DecisionRequestDialog')>();
  return {
    ...real,
    missingTexts: (...args: Parameters<typeof real.missingTexts>) => {
      calls.missingTexts += 1;
      return real.missingTexts(...args);
    },
  };
});

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { NavigationContext } = await import('../../src/renderer/shell/navigation');
const { ClosureEntryDialogs } = await import('../../src/renderer/features/projects/views/KanbanBoardMenu');
const { DecisionDialog, CheckList, pointKinds, exitKinds } = await import('../../src/renderer/features/projects/PhasesTab');
const { ClosureDialog, PHASES_FIRST_NOTE, closureKinds, closureWhy } = await import('../../src/renderer/features/projects/ClosurePanel');
const { decisionWhy, pointWhy, exitWhy, DECISION_WHY_TITLE } = await import('../../src/renderer/features/projects/decision-why');
const { missingPointsText } = await import('../../src/renderer/features/projects/DecisionRequestDialog');

const render = (el: ReactElement) => renderToStaticMarkup(createElement(ToastProvider, null, el));
const text = (html: string) =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;/g, '’')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
const dialog = (kinds: MilestoneDecisionKind[], why?: readonly string[]) =>
  render(createElement(DecisionDialog, { title: 'Point « Arbitrage budgétaire »', kinds, onSubmit: async () => {}, onClose: () => {}, ...(why ? { why } : {}) }));
/** Bloc du motif seul (rien d'autre de la fenêtre). */
const block = (html: string) => /<div id="decision-why"[^>]*>[\s\S]*?<\/div>/.exec(html)?.[0] ?? '';

const DETAIL = '0 sur 1 fourni. Manquant : « Délibération budgétaire » (visa de Marie Martin (« Responsable du budget ») manquant sur la version 1)';
const docCheck: CheckResult = { message: 'Documents obligatoires fournis', ok: false, detail: DETAIL, failing: [] };
const okCheck: CheckResult = { message: 'Fiche de demande validée', ok: true, detail: '1 sur 1 conforme', failing: [] };
const REASON = 'L’approbation de ce jalon est réservée à Marie Martin (rôle « Sponsor ») ou à un délégataire prévu par la méthode : Luc Petit (rôle « Suppléant »).';
const reserved = (canDecide: boolean): MilestoneApprovalView => ({
  mode: 'reserved',
  role: { key: 'sponsor', label: 'Sponsor', person: 'Marie Martin' },
  delegates: [{ key: 'suppleant', label: 'Suppléant', person: 'Luc Petit' }],
  canDecide,
  as: canDecide ? 'holder' : null,
  reason: canDecide ? null : REASON,
});

const point = (patch: Partial<PointOverview> = {}): PointOverview =>
  ({ key: 'pt_budget', label: 'Arbitrage budgétaire', level: 'required', state: 'undecided', canApprove: false, derogable: true, checks: [docCheck, okCheck], ...patch }) as PointOverview;

beforeEach(() => {
  calls.missingTexts = 0;
});

describe('decision-motif : point bloqué par un document', () => {
  it('« Validé » non proposé : le bloc reprend le libellé et le détail écrits sous le point (liaison « : » de `missingTexts`)', () => {
    const p = point();
    const kinds = pointKinds(p);
    expect(kinds).toEqual(['rejected', 'derogation']);
    const why = pointWhy(p, kinds);
    expect(why).toEqual([`Documents obligatoires fournis : ${DETAIL}`]);
    expect(calls.missingTexts).toBe(1);

    const html = dialog(kinds, why);
    const b = text(block(html));
    expect(b).toContain(DECISION_WHY_TITLE);
    // Même texte que sous le point : le libellé du prérequis et son détail, tels que `CheckList` les écrit.
    const under = text(render(createElement(CheckList, { checks: p.checks, ctx: { openItem: () => {} } as never })));
    expect(under).toContain(docCheck.message);
    expect(under).toContain(DETAIL);
    expect(b).toContain(`${docCheck.message} : ${DETAIL}`);
    // Un prérequis rempli n'est pas un motif.
    expect(b).not.toContain(okCheck.message);
  });

  it('bloc relié au groupe « Décision » (aria-describedby), texte écrit (jamais la couleur seule)', () => {
    const p = point();
    const html = dialog(pointKinds(p), pointWhy(p, pointKinds(p)));
    expect(html).toMatch(/<fieldset class="decision-kinds" aria-describedby="decision-why">/);
    expect(html).toContain('id="decision-why"');
    expect(block(html)).toContain('role="note"');
    // Placé sous « Décision » : après le groupe, avant le motif à saisir.
    expect(html.indexOf('id="decision-why"')).toBeGreaterThan(html.indexOf('</fieldset>'));
    expect(html.indexOf('id="decision-why"')).toBeLessThan(html.indexOf('id="decision-comment"'));
  });
});

describe('decision-motif : approbation réservée à un autre compte', () => {
  it('seul « Refusé » est proposé ; le bloc dit la phrase du noyau', () => {
    const p = point({ level: 'info', canApprove: true, checks: [okCheck], approval: reserved(false) });
    const kinds = pointKinds(p);
    expect(kinds).toEqual(['rejected']);
    const why = pointWhy(p, kinds);
    expect(why).toEqual([REASON]);
    expect(text(block(dialog(kinds, why)))).toContain(REASON);
  });

  it('réservée et prérequis manquant : la phrase du noyau d’abord, puis ce qui manque', () => {
    const p = point({ approval: reserved(false) });
    expect(pointWhy(p, pointKinds(p))).toEqual([REASON, `Documents obligatoires fournis : ${DETAIL}`]);
  });

  it('point « pour information » réservé, prérequis non rempli : la phrase du noyau seule (le prérequis n’arrête pas ce point)', () => {
    const p = point({ level: 'info', canApprove: true, checks: [docCheck], approval: reserved(false) });
    expect(pointKinds(p)).toEqual(['rejected']);
    expect(pointWhy(p, pointKinds(p))).toEqual([REASON]);
  });

  it('compte qui peut décider : aucune phrase du noyau', () => {
    const p = point({ approval: reserved(true) });
    expect(pointWhy(p, pointKinds(p))).toEqual([`Documents obligatoires fournis : ${DETAIL}`]);
  });
});

describe('decision-motif : jalon avec des points obligatoires non décidés', () => {
  it('le bloc reprend la phrase écrite sous « Jalon » (`missingPointsText`) et les prérequis manquants', () => {
    const o = { canApprove: false, derogable: true, checks: [docCheck], missingPoints: [{ key: 'pt_budget', label: 'Arbitrage budgétaire' }] } as unknown as PhaseOverview;
    const kinds = exitKinds(o);
    expect(kinds).toEqual(['rejected']);
    const why = exitWhy(o, kinds);
    expect(why).toEqual([`Documents obligatoires fournis : ${DETAIL}`, missingPointsText([{ label: 'Arbitrage budgétaire' }])]);
    expect(calls.missingTexts).toBe(1);
    const b = text(block(dialog(kinds, why)));
    expect(b).toContain('Points obligatoires à décider avant le passage : « Arbitrage budgétaire ».');
  });

  it('jalon réservé à un autre compte : la phrase du noyau', () => {
    const o = { canApprove: true, derogable: false, checks: [], missingPoints: [], approval: reserved(false) } as unknown as PhaseOverview;
    expect(exitWhy(o, exitKinds(o))).toEqual([REASON]);
  });
});

describe('decision-motif : clôture', () => {
  it('prérequis manquant et étapes non passées : passage par exception seul, le bloc dit les deux', () => {
    const o = { canClose: false, derogable: true, checks: [docCheck], phasesComplete: false };
    const kinds = closureKinds(o);
    expect(kinds).toEqual(['derogation']);
    const why = closureWhy(o, kinds);
    expect(why).toEqual([`Documents obligatoires fournis : ${DETAIL}`, PHASES_FIRST_NOTE]);
    const html = render(createElement(ClosureDialog, { project: { id: 'p1', rev: 1 } as never, kinds, why, onClose: () => {} }));
    const b = text(block(html));
    expect(b).toContain(DECISION_WHY_TITLE);
    expect(b).toContain(PHASES_FIRST_NOTE);
    expect(b).toContain(DETAIL);
  });

  it('clôture possible : aucun bloc', () => {
    const o = { canClose: true, derogable: false, checks: [okCheck], phasesComplete: true };
    const kinds = closureKinds(o);
    expect(closureWhy(o, kinds)).toEqual([]);
    const html = render(createElement(ClosureDialog, { project: { id: 'p1', rev: 1 } as never, kinds, why: closureWhy(o, kinds), onClose: () => {} }));
    expect(html).not.toContain('decision-why');
    expect(text(html)).not.toContain(DECISION_WHY_TITLE);
  });
});

describe('decision-motif : aucun bloc quand « Validé » est proposé', () => {
  it('point « pour information » avec un prérequis non rempli : « Validé » proposé, aucun motif', () => {
    const p = point({ level: 'info', checks: [docCheck] });
    const kinds = pointKinds(p);
    expect(kinds).toContain('approved');
    expect(pointWhy(p, kinds)).toEqual([]);
    const html = dialog(kinds, pointWhy(p, kinds));
    expect(html).not.toContain('decision-why');
    expect(html).not.toContain('aria-describedby="decision-why"');
  });

  it('jalon validable : aucun motif ; fenêtre sans `why` : identique à avant', () => {
    const o = { canApprove: true, derogable: false, checks: [okCheck], missingPoints: [] } as unknown as PhaseOverview;
    expect(exitWhy(o, exitKinds(o))).toEqual([]);
    expect(dialog(['rejected'])).not.toContain('decision-why');
    expect(dialog(['approved', 'rejected'], [])).toBe(dialog(['approved', 'rejected']));
  });

  it('decisionWhy : « Validé » dans les décisions, rien même avec une raison du noyau', () => {
    expect(decisionWhy({ kinds: ['approved', 'rejected'], checks: [docCheck], approval: reserved(false) })).toEqual([]);
  });
});

describe('decision-motif : clôture depuis le menu du tableau (seconde porte, mêmes textes que la fiche)', () => {
  const nav = { route: { kind: 'section', key: 'portfolio' }, navigate: () => undefined } as never;
  const ctx = { project: { id: 'p1', rev: 1, status: 'active' }, method: { definition: {} }, items: [], openItem: () => undefined, openTab: () => undefined, showTab: () => undefined } as never;
  const entry = (o: unknown) => ({ shown: { kind: 'close' as const, overview: o as never }, start: () => undefined, close: () => undefined });
  const menu = (o: unknown) =>
    renderToStaticMarkup(createElement(ToastProvider, null, createElement(NavigationContext.Provider, { value: nav }, createElement(ClosureEntryDialogs, { ctx, entry: entry(o) }))));

  it('étapes non passées, exception possible : le menu dit le même motif que la fiche', () => {
    const o = { canClose: false, derogable: true, checks: [docCheck], phasesComplete: false, decisions: [] };
    const html = menu(o);
    expect(html).toContain('aria-describedby="decision-why"');
    const b = text(block(html));
    expect(b).toContain(DECISION_WHY_TITLE);
    expect(b).toContain(PHASES_FIRST_NOTE);
    expect(b).toContain(`${docCheck.message} : ${DETAIL}`);
    expect(block(html)).toBe(block(render(createElement(ClosureDialog, { project: { id: 'p1', rev: 1 } as never, kinds: closureKinds(o), why: closureWhy(o, closureKinds(o)), onClose: () => {} }))));
  });

  it('clôture possible : aucun motif depuis le menu', () => {
    const html = menu({ canClose: true, derogable: false, checks: [okCheck], phasesComplete: true, decisions: [] });
    expect(html).toContain('Clôturer le projet');
    expect(html).not.toContain('decision-why');
  });
});

describe('audit du 18/12/2026 (C3, GES-06) : ponctuation du motif', () => {
  it('un prérequis dont le message finit par un point : jamais « . : » devant le détail', async () => {
    const { missingTexts: texts } = await vi.importActual<typeof import('../../src/renderer/features/projects/DecisionRequestDialog')>('../../src/renderer/features/projects/DecisionRequestDialog');
    const out = texts({ checks: [{ ok: false, message: 'Le cahier des charges est validé.', detail: '0 élément pour 1 attendu.' }] as never, missingPoints: [], extraMissing: [] });
    expect(out).toEqual(['Le cahier des charges est validé : 0 élément pour 1 attendu.']);
  });
});
