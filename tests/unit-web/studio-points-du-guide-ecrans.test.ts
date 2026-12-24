/** Relecture d'ensemble de la version 2, points du guide sur le Studio (G-studio) : ce que montrent les écrans. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import type { PhaseOverview } from '../../src/core/contracts/entities';
import { PhaseStepper } from '../../src/renderer/features/projects/PhasesTab';
import { presenceWord, whereWords } from '../../src/renderer/features/studio/trial-view';
import { transitionLine } from '../../src/renderer/features/studio/WorkflowsEditor';

const cycleV = () => structuredClone(METHOD_LIBRARY.find((e) => e.definition.key === 'pret.cycle_v' && e.definition.version === '2.4.0')!.definition);

describe('points du guide, à l’écran', () => {
  it('G-studio-32 : la couleur d’une étape est une pastille à côté de son nom ; rien sans couleur', () => {
    const def = cycleV();
    const [first, second] = def.phases;
    first!.color = '#2563eb';
    delete second!.color;
    const overview = { phases: [first!, second!].map((p) => ({ key: p.key, label: p.label, status: 'pending', plannedEnd: null })) } as unknown as PhaseOverview;
    const html = renderToStaticMarkup(createElement(PhaseStepper, { overview, phases: def.phases }));
    expect(html.match(/step-dot/g)).toHaveLength(1);
    expect(html).toContain('background:#2563eb');
    expect(html).toContain(first!.label);
    expect(renderToStaticMarkup(createElement(PhaseStepper, { overview }))).not.toContain('step-dot');
  });
  it('G-studio-34 : une réunion s’accorde au féminin, un document au masculin', () => {
    expect(['optional', 'absent'].map((p) => presenceWord(p as never, 'meeting' as never))).toEqual(['facultative', 'absente']);
    expect(['optional', 'absent'].map((p) => presenceWord(p as never))).toEqual(['facultatif', 'absent']);
    expect(whereWords({ kind: 'uncontrolled', label: null } as never, 'meeting')).toContain('non contrôlée');
  });
  it('G-studio-3 : un passage dont les conditions n’arrêtent personne le dit', () => {
    const def = cycleV();
    const w = def.workflows[0]!;
    const [a, b] = w.states;
    w.transitions = [{ from: [a!.key], to: b!.key, conditions: [{ op: 'filled', field: 'title' }] }, { from: '*', to: b!.key }];
    expect(transitionLine(w.transitions[0]!, w).detail).toContain('condition sans effet');
    expect(transitionLine(w.transitions[1]!, w).detail ?? '').not.toContain('sans effet');
    w.transitions.pop();
    expect(transitionLine(w.transitions[0]!, w).detail).not.toContain('sans effet');
  });
});
