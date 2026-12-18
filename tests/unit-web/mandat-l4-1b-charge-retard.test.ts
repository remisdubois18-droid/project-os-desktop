/**
 * Mandat D-288, tranche l4-1b (EXT-C-a) — onglet « Charge » du projet et fiche ressource : le reste **en retard** est dit à part de la charge
 * **sans date**, et mène à l'onglet « Temps », section « À replanifier ». L'écran ne compte rien et ne juge aucun retard : il montre ce que le
 * serveur rend (`WorkloadResource.late`, total par ressource ; depuis la tranche suites-v2, marque `late` de chaque élément de la liste « non
 * planifiée » de `finance.workload` — la charge partagée du portefeuille n'est plus jamais lue). Quand il ne peut pas séparer les éléments sans se
 * tromper (marques incohérentes), il le dit (liste « en retard ou sans date », part en retard du serveur), jamais un titre faux.
 * Rendu statique (`useQuery` simulé selon la lecture demandée), comme `cal-charge-ecrans.test.ts`.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { phasesMethod } from '../../src/core/methods/builtin/phases';

let workload: unknown = null;
/** Lectures de la charge partagée demandées par l'onglet (suites-v2 : toujours 0). */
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
      sharedAsked++;
      return q(null);
    }
    if (src.includes('resources.person')) return q(card);
    // Lecture de la fiche (`{ projectId }`) ; celle de l'onglet passe par `ctx.project.id`.
    if (src.includes('finance.workload') && !src.includes('ctx.project')) return q(cardWorkload);
    if (src.includes('finance.workload')) return q(workload);
    if (src.includes('resources.capacities')) return q([]);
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
const item = (title: string, load: number, late?: true) => ({ itemId: `id-${title}`, ref: `A-${title.length}`, title, load, ...(late ? { late } : {}) });
/** Charge du projet rendue par le serveur : Claire a 2 j en retard (« Migration », marqué) et 1 j sans date (« Bilan ») ; Dan 3 j sans date. */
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
    unscheduled: over.unscheduled ?? [item('Migration', 2, true), item('Bilan', 1), item('Recette', 3)],
    explanations: ['1 élément garde un reste à faire alors que sa fin (ou sa seule date) est avant le 07/12/2026 : ce reste est compté « non planifié », il n’est reporté sur aucune date. Voir la rubrique « Temps », section « À replanifier ».'],
    alerts: [],
    ignoredCapacities: [],
  };
}
beforeEach(() => {
  workload = workloadOf();
  sharedAsked = 0;
});

describe('mandat-l4-1b — partage de la liste « non planifiée » (règle d’écran, pure ; marque de `finance.workload`, suites-v2)', () => {
  it('aucun retard rendu par le serveur ni marque : tout est « sans date »', () => {
    const w = workloadOf({ claireLate: 0, unscheduled: [item('Migration', 2), item('Bilan', 1), item('Recette', 3)] }) as never;
    expect(tab.splitUnscheduled(w)).toEqual({ split: true, late: [], undated: [item('Migration', 2), item('Bilan', 1), item('Recette', 3)] });
  });
  it('tout le non planifié de chaque ressource est en retard : tout est « en retard » (marqué, ou totaux seuls)', () => {
    const over = { claireLate: 3, claireUnscheduled: 3, danUnscheduled: 0 };
    expect(tab.splitUnscheduled(workloadOf({ ...over, unscheduled: [item('Migration', 2, true), item('Ancien', 1, true)] }) as never)).toEqual({ split: true, late: [item('Migration', 2, true), item('Ancien', 1, true)], undated: [] });
    // Réponse sans marque : les totaux suffisent encore.
    expect(tab.splitUnscheduled(workloadOf({ ...over, unscheduled: [item('Migration', 2), item('Ancien', 1)] }) as never)).toEqual({ split: true, late: [item('Migration', 2), item('Ancien', 1)], undated: [] });
  });
  it('mélange : la marque du serveur sépare, si sa somme redonne le retard rendu par ressource', () => {
    expect(tab.splitUnscheduled(workloadOf() as never)).toEqual({ split: true, late: [item('Migration', 2, true)], undated: [item('Bilan', 1), item('Recette', 3)] });
  });
  it('mélange dont la marque ne redonne pas le total (manquante, en trop) : aucune séparation, le retard total est dit', () => {
    const missing = [item('Migration', 2), item('Bilan', 1), item('Recette', 3)];
    expect(tab.splitUnscheduled(workloadOf({ unscheduled: missing }) as never)).toEqual({ split: false, all: missing, late: 2 });
    const extra = [item('Migration', 2, true), item('Bilan', 1, true), item('Recette', 3)];
    expect(tab.splitUnscheduled(workloadOf({ unscheduled: extra }) as never)).toEqual({ split: false, all: extra, late: 2 });
  });
  it('un élément partagé entre deux personnes (deux parts) suit la même marque', () => {
    const w = workloadOf({ claireLate: 2, claireUnscheduled: 2.5, danUnscheduled: 1.5, unscheduled: [item('Migration', 1.2, true), item('Migration', 0.8, true), item('Bilan', 2)] }) as never;
    expect(tab.splitUnscheduled(w)).toEqual({ split: true, late: [item('Migration', 1.2, true), item('Migration', 0.8, true)], undated: [item('Bilan', 2)] });
  });
});

describe('mandat-l4-1b — onglet « Charge » du projet', () => {
  it('séparé : « En retard, à replanifier » avec le lien vers « À replanifier », puis « Charge non planifiée (sans date) »', () => {
    const html = render(createElement(WorkloadTab, { ctx }));
    const late = block(html, 'a-replanifier');
    expect(late).toContain('En retard, à replanifier');
    expect(late).toContain('Migration');
    expect(late).toContain('2 j');
    expect(late).not.toContain('Bilan');
    expect(late).toContain('Ouvrir « À replanifier » (rubrique « Temps »)');
    // Chaque ligne en retard mène elle aussi à l'onglet « Temps ».
    expect(late).toContain('aria-label="A-9 Migration : 2 j en retard — ouvrir « À replanifier » (rubrique « Temps »)"');
    const undated = block(html, 'non-planifiee');
    expect(undated).toContain('Charge non planifiée (sans date)');
    expect(undated).toContain('Bilan');
    expect(undated).toContain('Recette');
    expect(undated).not.toContain('Migration');
    expect(html).not.toContain('éléments sans date');
    expect(html).not.toContain('data-finance="non-planifiee-melee"');
    // Le retard ne se place qu'avant la charge sans date.
    expect(html.indexOf('data-finance="a-replanifier"')).toBeLessThan(html.indexOf('data-finance="non-planifiee"'));
    // Suites-v2 : la marque vient de la charge du projet ; la charge partagée n'est jamais demandée.
    expect(sharedAsked).toBe(0);
  });
  it('colonne « Non planifiée » : la part en retard rendue par le serveur est dite sous la ressource qui l’a', () => {
    const html = render(createElement(WorkloadTab, { ctx }));
    expect(rowOf(html, 'Claire')).toContain('dont 2 j en retard');
    expect(rowOf(html, 'Dan')).not.toContain('en retard');
  });
  it('aucun retard : une seule liste « Charge non planifiée (sans date) », et la charge partagée n’est pas lue', () => {
    workload = workloadOf({ claireLate: 0, unscheduled: [item('Migration', 2), item('Bilan', 1), item('Recette', 3)] });
    const html = render(createElement(WorkloadTab, { ctx }));
    expect(block(html, 'a-replanifier')).toBe('');
    expect(block(html, 'non-planifiee')).toContain('Migration');
    expect(html).not.toContain('en retard');
    expect(sharedAsked).toBe(0);
  });
  it('tout en retard : une seule liste « En retard, à replanifier »', () => {
    workload = workloadOf({ claireLate: 3, claireUnscheduled: 3, danUnscheduled: 0, unscheduled: [item('Migration', 2, true), item('Ancien', 1, true)] });
    const html = render(createElement(WorkloadTab, { ctx }));
    expect(block(html, 'a-replanifier')).toContain('Ancien');
    expect(block(html, 'a-replanifier')).toContain('Migration');
    expect(block(html, 'non-planifiee')).toBe('');
    expect(sharedAsked).toBe(0);
  });
  it('panne (marques incohérentes : la somme des éléments marqués ne redonne pas le retard rendu) : une liste « en retard ou sans date » qui dit la part en retard, jamais un titre faux', () => {
    workload = workloadOf({ unscheduled: [item('Migration', 2), item('Bilan', 1), item('Recette', 3)] });
    const html = render(createElement(WorkloadTab, { ctx }));
    const mixed = block(html, 'non-planifiee-melee');
    expect(mixed).toContain('Charge non planifiée (en retard ou sans date)');
    expect(mixed).toContain('dont 2 j en retard');
    expect(mixed).toContain('Ouvrir « À replanifier » (rubrique « Temps »)');
    expect(mixed).toContain('Les éléments en retard ne sont pas distingués ici : ils sont listés dans la rubrique « Temps », section « À replanifier ».');
    for (const t of ['Migration', 'Bilan', 'Recette']) expect(mixed).toContain(t);
    expect(block(html, 'a-replanifier')).toBe('');
    expect(block(html, 'non-planifiee')).toBe('');
    expect(html).not.toContain('(sans date)</h2>');
    expect(mixed).not.toContain('charge partagée');
    expect(sharedAsked).toBe(0);
  });
  it('la charge partagée n’est jamais lue par l’onglet (suites-v2) ; l’écran ne juge aucun retard', async () => {
    const nodeFs = 'node:fs';
    const fs = (await import(nodeFs)) as { readFileSync(p: URL, e: string): string };
    const source = fs.readFileSync(new URL('../../src/renderer/features/finance/WorkloadTab.tsx', import.meta.url), 'utf8');
    expect(source).not.toContain('portfolio.workload');
    // L'écran ne juge aucun retard : aucune date, aucun jour du serveur, aucune règle du retard recopiée.
    for (const sign of ['asOf', 'lateItems(', 'echeance', 'new Date(']) expect(source, sign).not.toContain(sign);
  });
});

describe('mandat-l4-1b — fiche ressource', () => {
  const person = { id: 'pc', name: 'Claire', aliases: [], accountId: null };
  const cardOf = (p: { id: string; name: string } = person) => ({ person: { aliases: [], accountId: null, ...p }, rate: null, capacities: [], projects: [] });
  const open = () => render(createElement(ResourceCardDialog, { personId: 'pc', projectId: 'p1', projectName: 'Travaux', unit: 'j', currency: '€', onClose: () => undefined }));
  const dd = (html: string) => (html.includes('data-resources="reste-retard"') ? html.split('data-resources="reste-retard"')[1]!.split('</dd>')[0]! : '');
  it('dit le reste en retard de la personne dans le projet, et où l’arbitrer', () => {
    card = cardOf();
    cardWorkload = workloadOf();
    const html = open();
    expect(html).toContain('Reste en retard dans « Travaux »');
    expect(dd(html)).toContain('2 j à replanifier');
    expect(dd(html)).toContain('rubrique « Temps » du projet, section « À replanifier »');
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
    expect(guide).toContain('Il est listé à part, sous **« En retard, à replanifier »**, dont chaque ligne ouvre la rubrique « Temps », section « À replanifier »');
    expect(guide).toContain('« Charge non planifiée (en retard ou sans date) »');
    expect(guide).not.toContain('garde son titre « éléments sans date »');
    // Suites-v2 : la marque vient de la charge du projet ; la phrase sur la charge partagée « non permise » est retirée.
    expect(guide).toContain('l’onglet ne lit jamais la charge partagée du portefeuille');
    expect(guide).not.toContain('la charge partagée du portefeuille n’est pas permise à votre compte');
    // Suites-v2 (EXT-D4) : montants du rapprochement figé au PDF (application locale, D-313 : plus de mode équipe).
    expect(guide).toContain('Le PDF du dossier imprime aussi le rapprochement figé, avec ses montants');
    expect(guide).not.toContain('le PDF n’imprime que cette mention');
  });
});
