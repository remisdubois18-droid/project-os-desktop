/**
 * Mandat D-288, tranche l4-2 (L4.9-b, c, d, f, EXT-C-b) — ce que montrent la charge partagée et la fenêtre « Simuler un arbitrage ». L'écran ne compte
 * rien : la comparaison vient du moteur (`simulateWorkloadScenario`), rendue telle quelle. Rendu statique, comme `mandat-l4-1-dette-ecran.test.ts`.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { FieldValues, Item, Project } from '../../src/core/contracts/entities';
import { withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { SCENARIO_NOTHING_WRITTEN, simulateWorkloadScenario } from '../../src/core/portfolio/workload-scenario';

let shared: unknown = null;
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    const q = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    if (src.includes('portfolio.setCapacity')) return q('yes');
    if (src.includes('portfolio.workload')) return q(shared);
    return q(undefined);
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: async () => undefined }));

const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as { readFileSync(p: URL, e: string): string };
const { ToastProvider } = await import('../../src/renderer/components/toast');
const { NavigationContext } = await import('../../src/renderer/shell/navigation');
const { WorkloadPanel } = await import('../../src/renderer/features/portfolio/WorkloadPanel');
const dialogModule = (await import('../../src/renderer/features/portfolio/WorkloadScenarioDialog')) as Record<string, unknown>;
const { Comparison, OptionOutcome } = dialogModule as unknown as typeof import('../../src/renderer/features/portfolio/WorkloadScenarioDialog');

const nav = { route: { kind: 'section', key: 'portfolio' }, navigate: () => undefined } as never;
const render = (el: ReactElement) => renderToStaticMarkup(createElement(ToastProvider, null, createElement(NavigationContext.Provider, { value: nav }, el)));
const rowOf = (html: string, name: string) => html.split(`data-resource="${name}"`)[1]!.split('</tr>')[0]!;

const period = { key: '2026-12-07', label: 'Semaine du 07/12/2026', start: '2026-12-07', end: '2026-12-13' };
const resource = (name: string | null, total: number) => ({
  resource: name,
  label: name ?? 'Sans ressource',
  capacity: name ? 4 : null,
  cells: [{ period: period.key, load: total, overload: false, contributions: [] }],
  total,
  unscheduled: 0,
  overloadedPeriods: 0,
  byProject: [],
});
const sharedOf = (resources: object[]) => ({
  period: 'week',
  includeClosed: false,
  groups: [{ unit: 'j', periods: [period], resources, unscheduled: [] }],
  projects: [{ projectId: 'pa', projectName: 'Alpha', configured: true, unit: 'j', reason: null }],
  alerts: [],
  nameWarnings: [],
  explanations: [],
});

describe('mandat-l4-2 — « Simuler un arbitrage » dans la charge partagée', () => {
  it('bouton sous une personne chargée ; jamais pour « Sans ressource » ni pour une personne sans charge', () => {
    shared = sharedOf([resource('Claire', 6), resource('Paul', 0), resource(null, 2)]);
    const html = render(createElement(WorkloadPanel, { includeClosed: false }));
    expect(rowOf(html, 'Claire')).toContain('Simuler un arbitrage');
    expect(rowOf(html, 'Claire')).toContain('aria-label="Simuler un arbitrage pour Claire (j)"');
    expect(rowOf(html, 'Paul')).not.toContain('Simuler un arbitrage');
    expect(rowOf(html, 'Sans ressource')).not.toContain('Simuler un arbitrage');
  });

  it('EXT-C-b : « Simuler la reprise cette semaine » à côté du reste en retard d’une personne ; jamais sans retard ni pour « Sans ressource »', () => {
    const current = { period: period.key, label: period.label, load: 3, capacity: 4, available: 1 };
    shared = sharedOf([
      { ...resource('Claire', 3), unscheduled: 2, late: 2, current },
      { ...resource('Paul', 3), current },
      { ...resource(null, 0), unscheduled: 1, late: 1, current },
    ]);
    const html = render(createElement(WorkloadPanel, { includeClosed: false }));
    expect(rowOf(html, 'Claire')).toContain('data-portfolio="simuler-reprise"');
    expect(rowOf(html, 'Claire')).toContain('Simuler la reprise cette semaine');
    expect(rowOf(html, 'Claire')).toContain('aria-label="Simuler la reprise du retard de Claire cette semaine (j)"');
    expect(rowOf(html, 'Paul')).not.toContain('simuler-reprise');
    expect(rowOf(html, 'Sans ressource')).not.toContain('simuler-reprise');
  });
});

describe('mandat-l4-2 — L4.9-c : la personne d’une réaffectation se choisit dans la liste de l’unité', () => {
  type Choice = { name: string; accountId: string | null };
  const reassignChoices = dialogModule.reassignChoices as ((people: readonly string[], focus: string) => Choice[]) | undefined;
  const personOutsideUnit = dialogModule.personOutsideUnit as ((typed: string, focus: string, choices: readonly Choice[]) => string | null) | undefined;

  it('personnes proposées : celles de l’unité, sans la personne visée, sans doublon, triées', () => {
    expect(reassignChoices).toBeTypeOf('function');
    expect(reassignChoices!(['Paul', 'Claire', 'Amélie', 'Paul'], 'Claire').map((c) => c.name)).toEqual(['Amélie', 'Paul']);
  });

  it('une faute de frappe (« Pual ») est signalée ; un nom de la liste, une écriture voisine ou la personne visée ne le sont pas', () => {
    expect(personOutsideUnit).toBeTypeOf('function');
    const choices = reassignChoices!(['Paul', 'Claire'], 'Claire');
    expect(personOutsideUnit!('Pual', 'Claire', choices)).toBe('Pual');
    expect(personOutsideUnit!(' Paul ', 'Claire', choices)).toBeNull();
    expect(personOutsideUnit!('paul', 'Claire', choices)).toBeNull();
    expect(personOutsideUnit!('Claire', 'Claire', choices)).toBeNull();
    expect(personOutsideUnit!('', 'Claire', choices)).toBeNull();
  });
});

describe('mandat-l4-2 — fenêtre de simulation : comparaison rendue telle que le moteur la calcule', () => {
  const def = withRecommendedFinance({ ...simpleMethod, key: 'test.l4-2.ecran', version: '1.0.0' });
  let n = 0;
  const item = (title: string, fields: FieldValues) => ({ id: `i${++n}`, projectId: 'pf', typeKey: 'action', ref: `A-${n}`, title, state: 'a_faire', fields, deletedAt: null }) as unknown as Item;
  const baies = item('Baies', { responsable: 'Claire', charge: 3, debut: '2026-12-07', echeance: '2026-12-11' });
  const cablage = item('Câblage', { responsable: 'Claire', charge: 3, debut: '2026-12-07', echeance: '2026-12-11' });
  const result = simulateWorkloadScenario(
    {
      projects: [{ project: { id: 'pf', name: 'École Ferry' } as unknown as Project, def, items: [baies, cablage] }],
      period: 'week',
      capacities: [{ resource: 'Claire', unit: 'j', period: 'week', capacity: 4, updatedAt: '', updatedBy: '' }],
      includeClosed: false,
      asOf: '2026-12-09',
    },
    { resource: 'Claire', unit: 'j', options: [{ changes: [{ kind: 'postpone', itemId: baies.id, workdays: 5 }] }, { changes: [{ kind: 'postpone', itemId: 'absent', workdays: 1 }] }] },
  );

  it('colonnes « État actuel », « Scénario A », « Scénario B » ; surcharge marquée par un texte, jamais la seule couleur', () => {
    const html = renderToStaticMarkup(createElement(Comparison, { result, columns: ['État actuel', 'Scénario A', 'Scénario B'], period: 'week' }));
    expect(html).toContain('État actuel');
    expect(html).toContain('Scénario B');
    const row = html.split('data-scenario-period="2026-12-07"')[1]!.split('</tr>')[0]!;
    expect(row).toContain('6 j');
    expect(row).toContain('▲ surcharge');
    expect(row).toContain('3 j');
    expect(html).toContain('cette semaine : 6 j prévus, surcharge de 2 j');
    expect(html).toContain('cette semaine : 3 j prévus, 1 j disponible');
  });

  it('ce que chaque scénario a simulé, refusé, et l’effet sur la fin du projet', () => {
    const a = renderToStaticMarkup(createElement(OptionOutcome, { option: result.options[0]!, letter: 'A' }));
    expect(a).toContain('École Ferry · A-1 Baies : repoussé de 5 jours de travail');
    expect(a).toContain('fin du projet 11/12/2026 → 18/12/2026');
    const b = renderToStaticMarkup(createElement(OptionOutcome, { option: result.options[1]!, letter: 'B' }));
    expect(b).toContain('Changement 1 non simulé : élément introuvable ou non lu par votre compte.');
  });

  it('guide 07 : la simulation est dite, et « rien n’est écrit »', () => {
    const guide = fs.readFileSync(new URL('../../docs/guide/07-portefeuille.md', import.meta.url), 'utf8');
    expect(guide).toContain('Simuler un arbitrage');
    expect(guide).toContain(SCENARIO_NOTHING_WRITTEN);
  });
});
