/**
 * CORR-AUDIT-47 (point 8) — la date de l'essai « Essayer ma méthode » est la date locale, comme le vrai tableau de bord
 * (`toIsoDate`). Le fuseau est forcé dans CET essai seulement (variable TZ du processus d'essai), jamais dans le produit.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { toIsoDate } from '../../src/core/domain/dates';
import { simpleMethod_1_6_0 } from '../../src/core/methods/builtin';
import { addTrialCard, newTrialProject, trialSummary } from '../../src/core/studio/trial';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };
// L'essai garde la vraie fonction, mais on lit la date qu'il lui passe.
vi.mock('../../src/renderer/features/studio/trial-view', async (original) => {
  const real = await original<typeof import('../../src/renderer/features/studio/trial-view')>();
  return { ...real, summaryLines: vi.fn(real.summaryLines) };
});

const view = await import('../../src/renderer/features/studio/trial-view');
const { TrialPanel } = await import('../../src/renderer/features/studio/TrialPanel');

const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
const savedTz = env.TZ;
afterEach(() => {
  vi.useRealTimers();
  if (savedTz === undefined) delete env.TZ;
  else env.TZ = savedTz;
});
beforeAll(() => {
  if (typeof Intl === 'undefined') throw new Error('Intl requis');
});

describe('point 8 — date de l’essai', () => {
  it('à Paris, 00 h 30 le 16 janvier (23 h 30 UTC le 15) : l’essai compte avec le 16, comme le tableau de bord', () => {
    env.TZ = 'Europe/Paris';
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-15T23:30:00Z'));
    expect(toIsoDate(new Date())).toBe('2026-01-16'); // le jour local du vrai tableau de bord
    vi.mocked(view.summaryLines).mockClear();
    renderToStaticMarkup(createElement(TrialPanel, { def: simpleMethod_1_6_0, canAbandon: false, onClose: () => undefined, onPublish: () => undefined, onAbandon: () => undefined }));
    const dates = vi.mocked(view.summaryLines).mock.calls.map((c) => c[1]);
    expect(dates.length).toBeGreaterThan(0);
    for (const d of dates) expect(d).toBe('2026-01-16');
  });
  it('une carte d’échéance le 15 est en retard dans l’essai comme dans le tableau de bord, à la même date', () => {
    const type = simpleMethod_1_6_0.objectTypes.find((t) => t.roles?.due)!;
    const added = addTrialCard(newTrialProject(simpleMethod_1_6_0), { typeKey: type.key, title: 'Carte', fields: { [type.roles!.due!]: '2026-01-15' } });
    if (!added.ok) throw new Error(JSON.stringify(added));
    const local = '2026-01-16';
    const trial = trialSummary(added.project, local).overdue.map((e) => e.ref);
    const real = computeCockpit(added.project.def, added.project.cards.map((c) => ({ ...c, projectId: 'p', typeKey: c.typeKey }) as never), local).overdue.map((e) => e.ref);
    expect(trial).toEqual(real);
    expect(trial.length).toBe(1);
  });
});
