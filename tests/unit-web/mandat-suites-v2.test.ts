/**
 * Mandat D-288, tranche suites-v2 — écrans.
 *
 * - EXT-C-a (suite) : l'onglet « Charge » sépare le retard de la charge sans date par la marque `late` de chaque élément, rendue par
 *   `finance.workload` ; il ne lit **jamais** la charge partagée du portefeuille (`portfolio.workload` compté 0, garde de source). La règle
 *   de somme reste : marques incohérentes (somme différente du retard rendu par ressource) → une seule liste au titre juste.
 * - EXT-F-3 (suite) : « Mon travail » dit, à part, l'échéance d'un jalon à surveiller (« dans N jours de travail »), avec la règle du noyau
 *   (`watchDue`) ; sans jours de travail lus, les jours du calendrier.
 * - S33 (ergonomie) : une fiche ouverte depuis « Mon travail » porte `returnTo: 'my-work'` ; à la fermeture de **cette** fiche, la page du
 *   projet revient à « Mon travail ». Les deux règles de `closeEditor` (`myWorkReturnOf`, `closesToMyWork`) sont essayées ici comme fonctions
 *   pures ; l'enchaînement à l'écran (fiche démontée puis navigation, une seule question « Quitter sans enregistrer ? », consommation du
 *   retour) n'est prouvé que par l'e2e `mandat-suites-v2.spec.ts` (rendu statique, sans DOM).
 * Rendu statique (`useQuery` simulé), comme `mandat-l4-1b-charge-retard.test.ts`.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin/simple-1.3.0';
import { computeMilestoneWatch } from '../../src/core/reminders/compute';
import type { Route } from '../../src/renderer/shell/navigation';

let workload: unknown = null;
/** Lectures de la charge partagée demandées par l'écran, par quelque voie que ce soit. */
let sharedAsked = 0;

vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    const q = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    if (src.includes('portfolio.workload')) {
      sharedAsked++;
      return q(null);
    }
    if (src.includes('readProjectRights')) return q({ can: () => true });
    if (src.includes('finance.workload')) return q(workload);
    if (src.includes('resources.capacities')) return q([]);
    return q(undefined);
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: async (method: string) => {
  if (method === 'portfolio.workload') sharedAsked++;
  return undefined;
} }));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { NavigationContext } = await import('../../src/renderer/shell/navigation');
const tab = await import('../../src/renderer/features/finance/WorkloadTab');
const { watchDue, watchMeta } = await import('../../src/renderer/features/my-work/data');
const { closesToMyWork, myWorkReturnOf, screenBehind } = await import('../../src/renderer/features/projects/ProjectPage');

const ctx = { project: { id: 'p1', name: 'Travaux', status: 'active', rev: 3, fields: {}, methodKey: 'builtin.phases', methodVersion: '1.0.0' }, method: { definition: phasesMethod }, items: [], openItem: () => undefined, showTab: () => undefined } as never;
const nav = { route: { kind: 'section', key: 'portfolio' }, navigate: () => undefined } as never;
const render = (el: ReactElement) => renderToStaticMarkup(createElement(ToastProvider, null, createElement(NavigationContext.Provider, { value: nav }, el)));
const block = (html: string, attr: string) => (html.includes(`data-finance="${attr}"`) ? html.split(`data-finance="${attr}"`)[1]!.split('</section>')[0]! : '');
const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as { readFileSync(p: URL, e: string): string };
const source = (path: string) => fs.readFileSync(new URL(`../../src/renderer/${path}`, import.meta.url), 'utf8');

const period = { key: '2026-12-07', label: 'Semaine du 07/12/2026', start: '2026-12-07', end: '2026-12-13' };
const item = (title: string, load: number, late?: true) => ({ itemId: `id-${title}`, ref: `A-${title.length}`, title, load, ...(late ? { late } : {}) });
/** Charge du projet rendue par le serveur : Claire 2 j en retard (« Migration », marquée) et 1 j sans date ; Dan 3 j sans date. */
function workloadOf(over: { claireLate?: number; unscheduled?: object[] } = {}) {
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
    resources: [res('Claire', 3, over.claireLate ?? 2), res('Dan', 3)],
    unscheduled: over.unscheduled ?? [item('Migration', 2, true), item('Bilan', 1), item('Recette', 3)],
    explanations: [],
    alerts: [],
    ignoredCapacities: [],
  };
}

beforeEach(() => {
  workload = workloadOf();
  sharedAsked = 0;
});

describe('suites-v2 — onglet « Charge » : la marque vient de `finance.workload`, jamais du portefeuille (EXT-C-a)', () => {
  it('règle pure : marques cohérentes → séparées ; aucune marque et aucun retard → tout « sans date » ; tout en retard → tout « en retard »', () => {
    expect(tab.splitUnscheduled(workloadOf() as never)).toEqual({ split: true, late: [item('Migration', 2, true)], undated: [item('Bilan', 1), item('Recette', 3)] });
    expect(tab.splitUnscheduled(workloadOf({ claireLate: 0, unscheduled: [item('Bilan', 1), item('Recette', 3)] }) as never)).toEqual({ split: true, late: [], undated: [item('Bilan', 1), item('Recette', 3)] });
  });

  it('séparé à l’écran, sans aucune lecture de la charge partagée (compté 0)', () => {
    const html = render(createElement(tab.WorkloadTab, { ctx }));
    const late = block(html, 'a-replanifier');
    expect(late).toContain('En retard, à replanifier');
    expect(late).toContain('Migration');
    expect(late).not.toContain('Bilan');
    const undated = block(html, 'non-planifiee');
    expect(undated).toContain('Bilan');
    expect(undated).toContain('Recette');
    expect(undated).not.toContain('Migration');
    expect(html).not.toContain('data-finance="non-planifiee-melee"');
    expect(sharedAsked).toBe(0);
  });

  it('marques incohérentes (manquantes, en trop, ou sans retard rendu) : une seule liste au titre juste, jamais « charge partagée »', () => {
    const cases = [
      { label: 'marque manquante', w: workloadOf({ unscheduled: [item('Migration', 2), item('Bilan', 1), item('Recette', 3)] }), late: 'dont 2 j en retard' },
      { label: 'marque en trop', w: workloadOf({ unscheduled: [item('Migration', 2, true), item('Bilan', 1, true), item('Recette', 3)] }), late: 'dont 2 j en retard' },
      { label: 'marque sans retard rendu', w: workloadOf({ claireLate: 0, unscheduled: [item('Migration', 2, true), item('Bilan', 1), item('Recette', 3)] }), late: null },
    ];
    for (const c of cases) {
      workload = c.w;
      expect(tab.splitUnscheduled(c.w as never), c.label).toMatchObject({ split: false });
      const html = render(createElement(tab.WorkloadTab, { ctx }));
      const mixed = block(html, 'non-planifiee-melee');
      expect(mixed, c.label).toContain('Charge non planifiée (en retard ou sans date)');
      if (c.late) expect(mixed, c.label).toContain(c.late);
      else expect(mixed, c.label).not.toContain('dont 0');
      expect(mixed, c.label).toContain('ne sont pas distingués ici');
      expect(mixed, c.label).toContain('listés dans la rubrique « Temps », section « À replanifier »');
      expect(mixed, c.label).not.toContain('charge partagée');
      for (const t of ['Migration', 'Bilan', 'Recette']) expect(mixed, c.label).toContain(t);
      expect(block(html, 'a-replanifier'), c.label).toBe('');
      expect(block(html, 'non-planifiee'), c.label).toBe('');
    }
    expect(sharedAsked).toBe(0);
  });

  it('garde de source : l’onglet ne nomme plus `portfolio.workload` ni la charge partagée ; il ne juge aucun retard', () => {
    const src = source('features/finance/WorkloadTab.tsx');
    expect(src).not.toContain('portfolio.workload');
    expect(src).not.toContain('SharedWorkload');
    expect(src).not.toContain('lateMarksOf');
    expect(src).toContain('u.late === true');
    for (const sign of ['asOf', 'lateItems(', 'echeance', 'new Date(']) expect(src, sign).not.toContain(sign);
  });
});

describe('suites-v2 — « Mon travail » : « dans N jours de travail » à part (EXT-F-3)', () => {
  const today = toIsoDate(new Date());
  const jalonsMethod: MethodDefinition = (() => {
    const d = structuredClone(simpleMethod_1_3_0) as MethodDefinition;
    d.key = 'exemple.jalons';
    d.version = '1.0.0';
    d.objectTypes.push({ key: 'jalon', label: 'Jalon', pluralLabel: 'Jalons', refPrefix: 'J', traits: ['milestone'], workflow: 'action', fields: [{ key: 'date_jalon', label: 'Date', type: 'date' }, { key: 'porteur', label: 'Responsable', type: 'person' }], roles: { date: 'date_jalon', assignee: 'porteur' } } as never);
    return d;
  })();
  const jalon = (id: string, date: string | null): Item =>
    ({ id, projectId: 'p1', typeKey: 'jalon', ref: id.toUpperCase(), title: `Jalon ${id}`, state: 'a_faire', fields: { ...(date ? { date_jalon: date } : {}), porteur: 'Bruno' }, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null }) as unknown as Item;
  const lines = (calendar: null | undefined, items: Item[]) =>
    computeMilestoneWatch([{ id: 'p1', name: 'Travaux', definition: jalonsMethod, items }], today, calendar).map((l) => ({ ...l, mine: true }));

  it('`watchDue` : la règle du noyau (`lineDueLabel`) ; jours de travail lus → « … jours de travail » ; non lus → jours du calendrier', async () => {
    const { lineDueLabel } = await import('../../src/core/reminders/due-label');
    const soon = jalon('j1', addDays(today, 2));
    const [worked] = lines(undefined, [soon]);
    expect(worked!.work).toBeDefined();
    expect(watchDue(worked!)).toBe(lineDueLabel(worked!));
    expect(watchDue(worked!)).toMatch(/jour de travail|jours de travail|demain|aujourd’hui|prochain jour de travail|non travaillé/);
    // Jours de travail non lus (`workcal.get` en échec : calendrier `null`) : jours du calendrier, jamais « de travail ».
    const [calendar] = lines(null, [soon]);
    expect(calendar!.work).toBeUndefined();
    expect(watchDue(calendar!)).toBe('dans 2 jours');
    // Dépassé : en retard, compté.
    const [late] = lines(null, [jalon('j2', addDays(today, -3))]);
    expect(watchDue(late!)).toBe('en retard de 3 jours');
  });

  it('`watchDue` : rien pour une ligne sans date (la ligne dit déjà « date non planifiée ») ; `watchMeta` inchangé', () => {
    const l = { ...lines(null, [jalon('j1', addDays(today, 2))])[0]!, date: null, days: null, reason: 'threatened' as const };
    expect(watchDue(l)).toBeNull();
    expect(watchMeta(l)).toBe('Travaux · responsable : Bruno · menacé par un prédécesseur en retard · date non planifiée');
  });

  it('garde de source : le libellé est rendu à part, après `watchMeta`, sans seconde règle', () => {
    const page = source('features/my-work/MyWorkPage.tsx');
    expect(page.indexOf('watchDue(l, lateUnit)')).toBeGreaterThan(page.indexOf('{watchMeta(l)}'));
    expect(page).toContain('data-milestone-due');
    const data = source('features/my-work/data.ts');
    expect(data).toContain("from '../../../core/reminders/due-label'");
    expect(data).not.toMatch(/jours? de travail`/);
  });
});

describe('suites-v2 — retour à « Mon travail » à la fermeture de la fiche (S33)', () => {
  it('route `project` : `returnTo` limité à « my-work »', () => {
    const route: Route = { kind: 'project', projectId: 'p1', itemId: 'i1', returnTo: 'my-work' };
    expect(route).toMatchObject({ returnTo: 'my-work' });
    // @ts-expect-error — aucun autre écran de retour n'est permis.
    const other: Route = { kind: 'project', projectId: 'p1', itemId: 'i1', returnTo: 'projects' };
    expect(other).toBeDefined();
  });

  it('une fiche ouverte depuis « À vérifier » ramène à cet onglet de la page Équipe', () => {
    const route: Route = { kind: 'project', projectId: 'p1', itemId: 'i1', returnTo: 'team-review' };
    expect(myWorkReturnOf(route, 'p1')).toBe('i1');
    expect(screenBehind(route)).toEqual({ kind: 'section', key: 'team', anchor: 'a-verifier' });
    expect(screenBehind({ ...route, returnTo: 'my-work' })).toEqual({ kind: 'my-work', anchor: 'i1' });
    // UXE-07 : une rubrique ou une vue du Portefeuille reprend à la ligne refermée.
    for (const returnTo of ['all-tasks', 'decisions', 'portfolio-releases'] as const) expect(screenBehind({ ...route, returnTo })).toEqual({ kind: 'section', key: returnTo, anchor: 'i1' });
  });

  it('règle pure `myWorkReturnOf` : l’élément de la route seulement si elle vient de « Mon travail », pour ce projet, avec un élément', () => {
    expect(myWorkReturnOf({ kind: 'project', projectId: 'p1', itemId: 'i1', returnTo: 'my-work' }, 'p1')).toBe('i1');
    // Autre projet que celui de la page : aucun retour.
    expect(myWorkReturnOf({ kind: 'project', projectId: 'p2', itemId: 'i1', returnTo: 'my-work' }, 'p1')).toBeNull();
    // Fiche ouverte depuis le projet, l'historique, un panneau… (aucun `returnTo`) : aucun retour.
    expect(myWorkReturnOf({ kind: 'project', projectId: 'p1', itemId: 'i1' }, 'p1')).toBeNull();
    expect(myWorkReturnOf({ kind: 'project', projectId: 'p1', itemId: 'i1', returnTo: undefined }, 'p1')).toBeNull();
    // Route sans élément (onglet seul) : rien à fermer, aucun retour.
    expect(myWorkReturnOf({ kind: 'project', projectId: 'p1', tab: 'phases', returnTo: 'my-work' }, 'p1')).toBeNull();
    // Autre écran.
    expect(myWorkReturnOf({ kind: 'my-work' } as Route, 'p1')).toBeNull();
  });

  it('règle pure `closesToMyWork` : seule la fermeture de la fiche retenue ramène ; autre fiche, création, retour consommé : non', () => {
    expect(closesToMyWork({ mode: 'edit', itemId: 'i1' }, 'i1')).toBe(true);
    // Passage à une autre fiche depuis la fiche venue de « Mon travail ».
    expect(closesToMyWork({ mode: 'edit', itemId: 'i2' }, 'i1')).toBe(false);
    // Fiche de création ouverte sur le projet.
    expect(closesToMyWork({ mode: 'create', typeKey: 'action' }, 'i1')).toBe(false);
    // Retour déjà consommé (première fermeture faite) ou route sans retour.
    expect(closesToMyWork({ mode: 'edit', itemId: 'i1' }, null)).toBe(false);
    // Aucune fiche ouverte.
    expect(closesToMyWork(null, 'i1')).toBe(false);
  });
  it('la fiche ramène à l’écran d’où elle vient', () => {
    expect(screenBehind({ kind: 'project', projectId: 'p1', itemId: 'i1', returnTo: 'my-work' })).toEqual({ kind: 'my-work', anchor: 'i1' });
    expect(screenBehind({ kind: 'project', projectId: 'p1', itemId: 'i1', returnTo: 'all-tasks' })).toEqual({ kind: 'section', key: 'all-tasks', anchor: 'i1' });
  });

  // Gardes de source (portée, non comportement) : la preuve du geste est l'e2e `mandat-suites-v2.spec.ts` (Échap, « Abandonner les
  // modifications », « Enregistrer et fermer », « Enregistrer », passage à une autre fiche, fiche ouverte depuis le projet).
  it('garde de source : « Mon travail » pose `returnTo` à l’ouverture d’une fiche, jamais sur une sortie d’étape', () => {
    const page = source('features/my-work/MyWorkPage.tsx');
    expect(page).toMatch(/const openItem = \(projectId: string, itemId: string\) => \{\s+keepPlace\(itemId\);\s+navigate\(\{ kind: 'project', projectId, itemId, returnTo: 'my-work' \}\);/);
    const projectRoutes = page.match(/navigate\(\{ kind: 'project'[^}]*\}\)/g) ?? [];
    expect(projectRoutes.length).toBeGreaterThan(3);
    for (const r of projectRoutes) if (r.includes("tab: 'phases'") || !r.includes('itemId')) expect(r).not.toContain('returnTo');
  });

  it('garde de source : `closeEditor` applique les deux règles pures, sans seconde copie ; aucune autre mention du retour dans la page', () => {
    const page = source('features/projects/ProjectPage.tsx');
    const close = page.slice(page.indexOf('// Fiche ouverte par un lien direct puis fermée'), page.indexOf('// Lien profond arrivé pendant'));
    expect(close).toContain('myWorkReturnOf(route, projectId)');
    expect(close).toContain('closesToMyWork(editor, returnOf.current.itemId)');
    expect(close).not.toContain('route.returnTo');
    expect(close).not.toMatch(/editor\??\.itemId ===/);
    const rules = page.slice(page.indexOf('/**\n * Retour à « Mon travail » (mandat D-288, suites-v2, S33)'));
    expect(rules).toContain('export function myWorkReturnOf(');
    // Hors de `closeEditor` et des règles pures, la page ne nomme pas le retour (EQUIPE-DROITS en pause sur ce fichier).
    expect(page.split('returnTo').length - 1).toBe(close.split('returnTo').length - 1 + rules.split('returnTo').length - 1);
  });
});
