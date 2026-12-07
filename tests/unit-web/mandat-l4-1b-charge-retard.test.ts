/**
 * Mandat D-288, tranche l4-1b (EXT-C-a) — onglet « Charge » du projet et fiche ressource : le reste **en retard** est dit à part de la charge
 * **sans date**, et mène à l'onglet « Temps », section « À replanifier ». L'écran ne compte rien et ne juge aucun retard : il montre ce que le
 * serveur rend (`WorkloadResource.late`, total par ressource ; marque `late` des éléments de la charge partagée). Quand il ne peut pas séparer
 * les éléments sans se tromper, il le dit (liste « en retard ou sans date », part en retard du serveur), jamais un titre faux.
 * Rendu statique (`useQuery` simulé selon la lecture demandée), comme `cal-charge-ecrans.test.ts`.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { phasesMethod } from '../../src/core/methods/builtin/phases';

let workload: unknown = null;
let shared: unknown = null;
/** Charge partagée en cours de lecture (état de `useQuery` avant la réponse : `data` absente, `loading` vrai). */
let sharedLoading = false;
/** Appels réels de `callIfAllowed('portfolio.workload', …)` faits par la fonction de lecture de l'onglet. */
let sharedAsked = 0;
let card: unknown = null;
let cardWorkload: unknown = null;

vi.mock('../../src/renderer/components/permissions', async (orig) => ({
  ...(await orig<object>()),
  callIfAllowed: async (method: string) => {
    if (method === 'portfolio.workload') sharedAsked++;
    return null;
  },
}));

vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    const q = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    if (src.includes('readProjectRights')) return q({ can: () => true });
    if (src.includes('portfolio.workload')) {
      // La fonction de lecture est réellement exécutée : `callIfAllowed` (simulé) compte les lectures demandées.
      void fn();
      return sharedLoading ? { data: undefined, error: null, loading: true, reload: () => undefined } : q(shared);
    }
    if (src.includes('resources.person')) return q(card);
    if (src.includes('finance.workload') && src.includes('callIfAllowed')) return q(cardWorkload);
    if (src.includes('finance.workload')) return q(workload);
    if (src.includes('portfolio.capacities')) return q([]);
    return q(undefined);
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: async () => undefined }));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { NavigationContext } = await import('../../src/renderer/shell/navigation');
const tab = await import('../../src/renderer/features/finance/WorkloadTab');
const { WorkloadTab } = tab;
const { ResourceCardDialog } = await import('../../src/renderer/features/resources/ResourceCardDialog');

const ctx = { project: { id: 'p1', name: 'Travaux', status: 'active', rev: 3, fields: {}, methodKey: 'builtin.phases', methodVersion: '1.0.0' }, method: { definition: phasesMethod }, items: [], openItem: () => undefined, showTab: () => undefined } as never;
const nav = { route: { kind: 'section', key: 'portfolio' }, navigate: () => undefined } as never;
const render = (el: ReactElement) => renderToStaticMarkup(createElement(ToastProvider, null, createElement(NavigationContext.Provider, { value: nav }, el)));
const block = (html: string, attr: string) => (html.includes(`data-finance="${attr}"`) ? html.split(`data-finance="${attr}"`)[1]!.split('</section>')[0]! : '');
const rowOf = (html: string, name: string) => html.split(`data-resource="${name}"`)[1]!.split('</tr>')[0]!;

const period = { key: '2026-12-07', label: 'Semaine du 07/12/2026', start: '2026-12-07', end: '2026-12-13' };
const item = (title: string, load: number) => ({ itemId: `id-${title}`, ref: `A-${title.length}`, title, load });
/** Charge du projet rendue par le serveur : Claire a 2 j en retard (« Migration ») et 1 j sans date (« Bilan ») ; Dan 3 j sans date. */
function workloadOf(over: { claireLate?: number; claireUnscheduled?: number; danUnscheduled?: number; unscheduled?: object[] } = {}) {
  const res = (name: string, unscheduled: number, late?: number) => ({
    resource: name,
    label: name,
    capacity: 4,
    cells: [{ period: period.key, load: 1, overload: false, contributions: [] }],
    total: unscheduled + 1,
    unscheduled,
    ...(late ? { late } : {}),
    overloadedPeriods: 0,
  });
  return {
    configured: true,
    issues: [],
    unit: 'j',
    period: 'week',
    periods: [period],
    resources: [res('Claire', over.claireUnscheduled ?? 3, over.claireLate ?? 2), res('Dan', over.danUnscheduled ?? 3)],
    unscheduled: over.unscheduled ?? [item('Migration', 2), item('Bilan', 1), item('Recette', 3)],
    explanations: ['1 élément garde un reste à faire alors que sa fin (ou sa seule date) est avant le 07/12/2026 : ce reste est compté « non planifié », il n’est reporté sur aucune date. Voir l’onglet « Temps », section « À replanifier ».'],
    alerts: [],
    ignoredCapacities: [],
  };
}
/** Charge partagée : la marque `late` des éléments non planifiés, par projet (seule source de la marque, calculée par le serveur). */
function sharedOf(marked: { projectId: string; title: string; load: number; late?: boolean }[]) {
  return {
    period: 'week',
    includeClosed: true,
    groups: [{ unit: 'j', periods: [period], resources: [], unscheduled: marked.map((m) => ({ projectId: m.projectId, projectName: m.projectId, ...item(m.title, m.load), ...(m.late ? { late: true } : {}) })) }],
    projects: [],
    alerts: [],
    nameWarnings: [],
    explanations: [],
  };
}

beforeEach(() => {
  workload = workloadOf();
  shared = null;
  sharedLoading = false;
  sharedAsked = 0;
});

describe('mandat-l4-1b — partage de la liste « non planifiée » (règle d’écran, pure)', () => {
  it('aucun retard rendu par le serveur : tout est « sans date », sans autre lecture', () => {
    const w = workloadOf({ claireLate: 0 }) as never;
    expect(tab.needsLateMarks(w)).toBe(false);
    const s = tab.splitUnscheduled(w, null);
    expect(s).toEqual({ split: true, late: [], undated: [item('Migration', 2), item('Bilan', 1), item('Recette', 3)] });
  });
  it('tout le non planifié de chaque ressource est en retard : tout est « en retard », sans autre lecture', () => {
    const w = workloadOf({ claireLate: 3, claireUnscheduled: 3, danUnscheduled: 0, unscheduled: [item('Migration', 2), item('Ancien', 1)] }) as never;
    expect(tab.needsLateMarks(w)).toBe(false);
    expect(tab.splitUnscheduled(w, null)).toEqual({ split: true, late: [item('Migration', 2), item('Ancien', 1)], undated: [] });
  });
  it('mélange : la marque du serveur sépare, si sa somme redonne le retard rendu par ressource', () => {
    const w = workloadOf() as never;
    expect(tab.needsLateMarks(w)).toBe(true);
    const marks = tab.lateMarksOf(sharedOf([{ projectId: 'p1', title: 'Migration', load: 2, late: true }, { projectId: 'p1', title: 'Bilan', load: 1 }, { projectId: 'p2', title: 'Recette', load: 3, late: true }]) as never, 'p1');
    // La marque d'un autre projet ne compte pas (même identifiant d'élément impossible, mais le projet est vérifié).
    expect([...marks!]).toEqual(['id-Migration']);
    expect(tab.splitUnscheduled(w, marks)).toEqual({ split: true, late: [item('Migration', 2)], undated: [item('Bilan', 1), item('Recette', 3)] });
  });
  it('mélange sans marque lisible, ou marque qui ne redonne pas le total : aucune séparation, le retard total est dit', () => {
    const w = workloadOf() as never;
    const all = [item('Migration', 2), item('Bilan', 1), item('Recette', 3)];
    expect(tab.splitUnscheduled(w, null)).toEqual({ split: false, all, late: 2 });
    // Marque incomplète (projet non retenu par la charge partagée, élément non lu…) : somme 0 au lieu de 2.
    expect(tab.splitUnscheduled(w, new Set())).toEqual({ split: false, all, late: 2 });
    // Marque en trop (lecture d'un autre moment) : somme 3 au lieu de 2.
    expect(tab.splitUnscheduled(w, new Set(['id-Migration', 'id-Bilan']))).toEqual({ split: false, all, late: 2 });
    expect(tab.lateMarksOf(null, 'p1')).toBeNull();
    expect(tab.lateMarksOf(undefined, 'p1')).toBeNull();
  });
  it('un élément partagé entre deux personnes (deux parts) suit la même marque', () => {
    const w = workloadOf({ claireLate: 2, claireUnscheduled: 2.5, danUnscheduled: 1.5, unscheduled: [item('Migration', 1.2), item('Migration', 0.8), item('Bilan', 2)] }) as never;
    expect(tab.splitUnscheduled(w, new Set(['id-Migration']))).toEqual({ split: true, late: [item('Migration', 1.2), item('Migration', 0.8)], undated: [item('Bilan', 2)] });
  });
});

describe('mandat-l4-1b — onglet « Charge » du projet', () => {
  it('séparé : « En retard, à replanifier » avec le lien vers « À replanifier », puis « Charge non planifiée (sans date) »', () => {
    shared = sharedOf([{ projectId: 'p1', title: 'Migration', load: 2, late: true }, { projectId: 'p1', title: 'Bilan', load: 1 }, { projectId: 'p1', title: 'Recette', load: 3 }]);
    const html = render(createElement(WorkloadTab, { ctx }));
    const late = block(html, 'a-replanifier');
    expect(late).toContain('En retard, à replanifier');
    expect(late).toContain('Migration');
    expect(late).toContain('2 j');
    expect(late).not.toContain('Bilan');
    expect(late).toContain('Ouvrir « À replanifier » (onglet « Temps »)');
    // Chaque ligne en retard mène elle aussi à l'onglet « Temps ».
    expect(late).toContain('aria-label="A-9 Migration : 2 j en retard — ouvrir « À replanifier » (onglet « Temps »)"');
    const undated = block(html, 'non-planifiee');
    expect(undated).toContain('Charge non planifiée (sans date)');
    expect(undated).toContain('Bilan');
    expect(undated).toContain('Recette');
    expect(undated).not.toContain('Migration');
    expect(html).not.toContain('éléments sans date');
    expect(html).not.toContain('data-finance="non-planifiee-melee"');
    // Le retard ne se place qu'avant la charge sans date.
    expect(html.indexOf('data-finance="a-replanifier"')).toBeLessThan(html.indexOf('data-finance="non-planifiee"'));
    // Mélange : la charge partagée est demandée, une fois, par `callIfAllowed`.
    expect(sharedAsked).toBe(1);
  });
  it('colonne « Non planifiée » : la part en retard rendue par le serveur est dite sous la ressource qui l’a', () => {
    const html = render(createElement(WorkloadTab, { ctx }));
    expect(rowOf(html, 'Claire')).toContain('dont 2 j en retard');
    expect(rowOf(html, 'Dan')).not.toContain('en retard');
  });
  it('aucun retard : une seule liste « Charge non planifiée (sans date) », et la charge partagée n’est pas lue', () => {
    workload = workloadOf({ claireLate: 0 });
    shared = sharedOf([{ projectId: 'p1', title: 'Migration', load: 2, late: true }]);
    const html = render(createElement(WorkloadTab, { ctx }));
    expect(block(html, 'a-replanifier')).toBe('');
    expect(block(html, 'non-planifiee')).toContain('Migration');
    expect(html).not.toContain('en retard');
    // Les totaux suffisent : aucune lecture de la charge partagée n'est demandée.
    expect(sharedAsked).toBe(0);
  });
  it('tout en retard : une seule liste « En retard, à replanifier »', () => {
    workload = workloadOf({ claireLate: 3, claireUnscheduled: 3, danUnscheduled: 0, unscheduled: [item('Migration', 2), item('Ancien', 1)] });
    const html = render(createElement(WorkloadTab, { ctx }));
    expect(block(html, 'a-replanifier')).toContain('Ancien');
    expect(block(html, 'a-replanifier')).toContain('Migration');
    expect(block(html, 'non-planifiee')).toBe('');
    expect(sharedAsked).toBe(0);
  });
  it('lecture de la charge partagée en cours : la liste unique au titre juste, sans dire « non lue »', () => {
    sharedLoading = true;
    const html = render(createElement(WorkloadTab, { ctx }));
    const mixed = block(html, 'non-planifiee-melee');
    expect(mixed).toContain('Charge non planifiée (en retard ou sans date)');
    expect(mixed).toContain('dont 2 j en retard');
    expect(mixed).toContain('listés dans l’onglet « Temps », section « À replanifier »');
    expect(mixed).not.toContain('non lue');
    expect(mixed).not.toContain('ne sont pas distingués');
    expect(sharedAsked).toBe(1);
  });
  it('panne (charge partagée non lue : droit absent, erreur) : une liste « en retard ou sans date » qui dit la part en retard, jamais un titre faux', () => {
    shared = null;
    const html = render(createElement(WorkloadTab, { ctx }));
    const mixed = block(html, 'non-planifiee-melee');
    expect(mixed).toContain('Charge non planifiée (en retard ou sans date)');
    expect(mixed).toContain('dont 2 j en retard');
    expect(mixed).toContain('Ouvrir « À replanifier » (onglet « Temps »)');
    for (const t of ['Migration', 'Bilan', 'Recette']) expect(mixed).toContain(t);
    expect(block(html, 'a-replanifier')).toBe('');
    expect(block(html, 'non-planifiee')).toBe('');
    expect(html).not.toContain('(sans date)</h2>');
    // La lecture a répondu sans rien (droit absent) : c'est seulement alors que l'écran dit « non lue ».
    expect(block(html, 'non-planifiee-melee')).toContain('charge partagée non lue');
  });
  it('la charge partagée n’est lue que par `callIfAllowed` (jamais un appel « pour voir ») et seulement pour un mélange', async () => {
    const nodeFs = 'node:fs';
    const fs = (await import(nodeFs)) as { readFileSync(p: URL, e: string): string };
    const source = fs.readFileSync(new URL('../../src/renderer/features/finance/WorkloadTab.tsx', import.meta.url), 'utf8');
    expect(source).toContain("callIfAllowed('portfolio.workload'");
    expect(source).not.toMatch(/[^A-Za-z]call\('portfolio\.workload'/);
    // L'écran ne juge aucun retard : aucune date, aucun jour du serveur, aucune règle du retard recopiée.
    for (const sign of ['asOf', 'lateItems(', 'echeance', 'new Date(']) expect(source, sign).not.toContain(sign);
  });
});

describe('mandat-l4-1b — fiche ressource', () => {
  const person = { id: 'pc', name: 'Claire', aliases: [], accountId: null };
  const cardOf = (p: { id: string; name: string } = person) => ({ person: { aliases: [], accountId: null, ...p }, rateAccess: false, rate: null, projects: [] });
  const open = () => render(createElement(ResourceCardDialog, { personId: 'pc', projectId: 'p1', projectName: 'Travaux', unit: 'j', currency: '€', onClose: () => undefined }));
  const dd = (html: string) => (html.includes('data-resources="reste-retard"') ? html.split('data-resources="reste-retard"')[1]!.split('</dd>')[0]! : '');
  it('dit le reste en retard de la personne dans le projet, et où l’arbitrer', () => {
    card = cardOf();
    cardWorkload = workloadOf();
    const html = open();
    expect(html).toContain('Reste en retard dans « Travaux »');
    expect(dd(html)).toContain('2 j à replanifier');
    expect(dd(html)).toContain('onglet « Temps » du projet, section « À replanifier »');
  });
  it('aucun retard : « aucun reste en retard » ; charge non lue : « non lu »', () => {
    card = cardOf();
    cardWorkload = workloadOf({ claireLate: 0 });
    expect(dd(open())).toContain('aucun reste en retard dans ce projet');
    cardWorkload = null;
    expect(dd(open())).toContain('non lu');
  });
  it('le retard dit est celui de la personne, pas celui du projet : Dan n’a rien en retard alors que Claire en a', () => {
    card = cardOf({ id: 'pd', name: 'Dan' });
    cardWorkload = workloadOf();
    const html = open();
    expect(dd(html)).toContain('aucun reste en retard dans ce projet');
    expect(dd(html)).not.toContain('à replanifier');
  });
  it('accès limité : sans droit de lire la fiche, rien du retard n’est dit', () => {
    card = null;
    cardWorkload = workloadOf();
    const html = open();
    expect(html).toContain('Vous n’avez pas le droit de lire la fiche d’une ressource.');
    expect(html).not.toContain('en retard');
  });
});

describe('mandat-l4-1b — guide 06', () => {
  it('dit la liste « En retard, à replanifier » de l’onglet « Charge » et ne dit plus la limite levée', async () => {
    const nodeFs = 'node:fs';
    const fs = (await import(nodeFs)) as { readFileSync(p: URL, e: string): string };
    const guide = fs.readFileSync(new URL('../../docs/guide/06-risques-budget.md', import.meta.url), 'utf8').replace(/\s+/g, ' ');
    expect(guide).toContain('Il est listé à part, sous **« En retard, à replanifier »**, dont chaque ligne ouvre l’onglet « Temps », section « À replanifier »');
    expect(guide).toContain('« Charge non planifiée (en retard ou sans date) »');
    expect(guide).not.toContain('garde son titre « éléments sans date »');
  });
});
