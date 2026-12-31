/**
 * Mandat D-288, tranche l4-1 (EXT-C-a, L4.9-e) — ce que dit l'écran « Charge partagée » de la dette de charge. L'écran ne compte rien : il montre
 * ce que le serveur rend (`current`, `late`, `available`, marque `late` des éléments non planifiés). Rendu statique (`useQuery` simulé), comme
 * `cal-charge-ecrans.test.ts`.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { currentPeriodText, lateRemainingText } from '../../src/core/portfolio/workload';

let shared: unknown = null;

vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    const q = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    if (src.includes('portfolio.workload')) return q(shared);
    return q(undefined);
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: async () => undefined }));

// Modules Node chargés par une variable (tsconfig.web.json n'a que les types `vite/client`), comme `bao-16-graphique.test.ts`.
const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as { readFileSync(p: URL, e: string): string };

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { NavigationContext } = await import('../../src/renderer/shell/navigation');
const { WorkloadPanel } = await import('../../src/renderer/features/portfolio/WorkloadPanel');

const nav = { route: { kind: 'section', key: 'portfolio' }, navigate: () => undefined } as never;
const render = (el: ReactElement) => renderToStaticMarkup(createElement(ToastProvider, null, createElement(NavigationContext.Provider, { value: nav }, el)));
const rowOf = (html: string, name: string) => html.split(`data-resource="${name}"`)[1]!.split('</tr>')[0]!;
const block = (html: string, attr: string) => (html.includes(`data-portfolio="${attr}"`) ? html.split(`data-portfolio="${attr}"`)[1]!.split('</div>')[0]! : '');

const period = { key: '2026-12-07', label: 'Semaine du 07/12/2026', start: '2026-12-07', end: '2026-12-13' };
const contribution = (title: string, load: number, late: boolean) => ({ projectId: 'pa', projectName: 'Alpha', itemId: `id-${title}`, ref: `A-${title.length}`, title, load, ...(late ? { late: true } : {}) });
function sharedOf(over: { current?: object | null; late?: number; available?: number | null; unscheduled?: object[]; cells?: object[]; resource?: string | null } = {}) {
  const current = over.current === undefined ? { label: period.label, load: 3, capacity: 4, available: 1 } : over.current;
  return {
    period: 'week',
    includeClosed: false,
    groups: [
      {
        unit: 'j',
        periods: [period],
        resources: [
          {
            resource: over.resource === undefined ? 'Claire' : over.resource,
            label: over.resource === null ? 'Sans ressource' : 'Claire',
            capacity: over.resource === null ? null : 4,
            cells: over.cells ?? [{ period: period.key, load: 3, overload: false, contributions: [], ...(over.available === null ? {} : { available: over.available ?? 1 }) }],
            total: 6,
            unscheduled: 3,
            ...(over.late === 0 ? {} : { late: over.late ?? 2 }),
            ...(current ? { current } : {}),
            overloadedPeriods: 0,
            byProject: [{ projectId: 'pa', projectName: 'Alpha', total: 6 }],
          },
        ],
        unscheduled: over.unscheduled ?? [contribution('Ancien', 2, true), contribution('Sans date', 1, false)],
      },
    ],
    projects: [{ projectId: 'pa', projectName: 'Alpha', configured: true, unit: 'j', reason: null }],
    alerts: [],
    nameWarnings: [],
    explanations: [],
  };
}

describe('mandat-l4-1 — phrases (une seule source, le calcul)', () => {
  it('disponible, surcharge, capacité absente ; semaine ou mois', () => {
    expect(currentPeriodText({ label: 'x', load: 3, capacity: 4, available: 1 }, 'j', 'week')).toBe('Cette semaine : 1 j disponible sur le plan (capacité 4 j, charge prévue 3 j).');
    expect(currentPeriodText({ label: 'x', load: 5, capacity: 4, available: -1 }, 'j', 'week')).toBe('Cette semaine : aucun disponible sur le plan, surcharge de 1 j (capacité 4 j, charge prévue 5 j).');
    expect(currentPeriodText({ label: 'x', load: 3, capacity: null, available: null }, 'j', 'month')).toBe('Ce mois-ci : charge prévue 3 j ; disponible non calculé, faute de capacité saisie.');
    expect(currentPeriodText({ label: 'x', load: 4, capacity: 4, available: 0 }, 'h', 'week')).toBe('Cette semaine : 0 h disponible sur le plan (capacité 4 h, charge prévue 4 h).');
    expect(lateRemainingText(2, 'j')).toBe('2 j à replanifier : reste en retard (fin passée), compté « non planifié », non inclus dans le disponible.');
    expect(lateRemainingText(undefined, 'j')).toBeNull();
    expect(lateRemainingText(0, 'j')).toBeNull();
  });
});

describe('mandat-l4-1 — écran « Charge partagée »', () => {
  it('recette : « 1 j disponible sur le plan » ET « 2 j à replanifier » sur la ligne de Claire ; « dont 2 j en retard » dans « Non planifiée »', () => {
    shared = sharedOf();
    const row = rowOf(render(createElement(WorkloadPanel, { includeClosed: false })), 'Claire');
    expect(row).toContain('Cette semaine : 1 j disponible sur le plan (capacité 4 j, charge prévue 3 j).');
    expect(row).toContain('2 j à replanifier : reste en retard');
    expect(row).toContain('dont 2 j en retard');
    expect(row).toContain('disponible 1 j');
  });

  it('listes séparées : « En retard, à replanifier » (lien vers « À replanifier ») et « Charge non planifiée (sans date) »', () => {
    shared = sharedOf();
    const html = render(createElement(WorkloadPanel, { includeClosed: false }));
    const late = block(html, 'a-replanifier');
    const undated = block(html, 'non-planifiee');
    expect(late).toContain('En retard, à replanifier');
    expect(late).toContain('Ancien');
    expect(late).not.toContain('Sans date');
    expect(late).toContain('ouvrir « À replanifier » (rubrique « Temps » du projet)');
    expect(undated).toContain('Sans date');
    expect(undated).not.toContain('Ancien');
    expect(undated).toContain('ouvrir la charge du projet');
  });

  it('sans retard ni période du jour (serveur sans jour) : rien de nouveau n’est dit ; la liste sans date garde son titre', () => {
    shared = sharedOf({ current: null, late: 0, available: null, unscheduled: [contribution('Sans date', 1, false)] });
    const html = render(createElement(WorkloadPanel, { includeClosed: false }));
    expect(html).not.toContain('data-portfolio="dette"');
    expect(html).not.toContain('data-portfolio="a-replanifier"');
    expect(html).not.toContain('en retard');
    expect(html).not.toContain('data-portfolio="disponible-periode"');
    expect(block(html, 'non-planifiee')).toContain('Charge non planifiée (sans date)');
  });

  it('cellule en surcharge : « ▲ surcharge » seul, jamais « disponible -1 j » (le dépassement est déjà dit)', () => {
    shared = sharedOf({
      current: { label: period.label, load: 5, capacity: 4, available: -1 },
      cells: [{ period: period.key, load: 5, overload: true, contributions: [], available: -1 }],
    });
    const row = rowOf(render(createElement(WorkloadPanel, { includeClosed: false })), 'Claire');
    expect(row).toMatch(/<\/svg> surcharge/);
    expect(row).not.toContain('data-portfolio="disponible-periode"');
    expect(row).not.toContain('disponible -1');
    expect(row).toContain('aucun disponible sur le plan, surcharge de 1 j');
  });

  it('ligne « Sans ressource » (capacité sans objet) : aucune phrase de disponible de la période ; le retard reste dit', () => {
    shared = sharedOf({ resource: null, current: { label: period.label, load: 3, capacity: null, available: null }, available: null });
    const row = rowOf(render(createElement(WorkloadPanel, { includeClosed: false })), 'Sans ressource');
    expect(row).toContain('sans objet');
    expect(row).not.toContain('data-portfolio="disponible-courant"');
    expect(row).not.toContain('disponible non calculé');
    expect(row).not.toContain('capacité saisie');
    expect(row).toContain('2 j à replanifier : reste en retard');
  });

  it('D-328 : plus d’« enveloppe » de projet ni de capacités « dans les projets » : une seule capacité, celle de la personne', () => {
    shared = sharedOf();
    const row = rowOf(render(createElement(WorkloadPanel, { includeClosed: false })), 'Claire');
    expect(row).not.toContain('Dans les projets (non appliquées ici)');
    expect(row).not.toContain('Enveloppe de chaque projet');
  });
});

describe('mandat-l4-1 — guide 07 corrigé (L4-guide07)', () => {
  const guide = fs.readFileSync(new URL('../../docs/guide/07-portefeuille.md', import.meta.url), 'utf8').replace(/\s+/g, ' ');
  it('les temps passés et les restes à faire sont repris dans la charge partagée ; le retard est listé à part', () => {
    expect(guide).not.toContain('ne sont **pas repris** ici');
    expect(guide).toContain('les **temps passés** et les **restes à faire** saisis dans la rubrique « Temps » sont **repris** ici');
    expect(guide).toContain('« En retard, à replanifier »');
    expect(guide).toContain('4 j de capacité, 3 j prévus cette semaine et 2 j en retard. L’écran dit « 1 j disponible sur le plan » et « 2 j à replanifier »');
  });
});

describe('D-1508 : les noms à vérifier de « Charge partagée »', () => {
  const several = { unit: 'j', kind: 'several_projects', names: ['Claire'], message: '« Claire » apparaît dans 2 projets.' };
  const variants = { unit: 'j', kind: 'variants', names: ['Claire', 'claire'], message: 'Écritures voisines.' };
  const two = (warnings: object[]) => {
    const s = sharedOf();
    s.groups[0]!.resources[0]!.byProject = [{ projectId: 'pa', projectName: 'Alpha', total: 3 }, { projectId: 'pb', projectName: 'Bêta', total: 3 }];
    shared = { ...s, nameWarnings: warnings };
    return render(createElement(WorkloadPanel, { includeClosed: false }));
  };

  it('rien au-dessus du tableau pour une personne connue : son nombre de projets, sans alerte', () => {
    const html = two([]);
    expect(html).not.toContain('data-portfolio="noms"');
    expect(rowOf(html, 'Claire')).toContain('2 projets');
    expect(rowOf(html, 'Claire')).not.toContain('homonymie');
  });

  it('un doute tient en une ligne repliée, qui compte les noms et non les remarques', () => {
    const html = two([several, variants]);
    expect(html).toMatch(/<details[^>]*data-portfolio="noms"><summary>2 noms à vérifier<\/summary>/);
    expect(rowOf(html, 'Claire')).toContain('2 projets : homonymie possible');
    expect(two([several])).toContain('1 nom à vérifier');
  });
});
