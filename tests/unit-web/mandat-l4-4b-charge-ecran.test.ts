/**
 * Mandat D-288, tranche l4-4b (situation 10 ; S10-b, reste de l4-4) — la fenêtre « Simuler un glissement » montre la charge de chaque personne après
 * le glissement, sous la charge portée aujourd'hui : capacité, semaine en cours, périodes en surcharge, avant et après. L'écran ne compte rien : la
 * comparaison est celle du moteur de la simulation de charge (`simulateWorkloadScenario`, changement `slip`), rendue par le tableau `Comparison` de la
 * simulation de charge, colonnes « Aujourd'hui » et « Après glissement ». Rendu statique (ni jsdom ni testing-library dans le dépôt).
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SharedCapacity, SharedWorkload, WorkloadScenarioRequest } from '../../src/core/contracts/api/portfolio';
import type { Item, Link, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { withRecommendedFinance } from '../../src/core/finance';
// Base figée sans budget : la 1.12.0 en porte un, que l'exemple recommandé ne remplace pas (D-393).
import { simpleMethod_1_11_0 as simpleMethod } from '../../src/core/methods/builtin';
import { computeSharedWorkload } from '../../src/core/portfolio';
import { SLIP_RULES } from '../../src/core/portfolio/dependency-slip';
import { simulateWorkloadScenario, type WorkloadScenarioBase } from '../../src/core/portfolio/workload-scenario';

vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: undefined, error: null, loading: false, reload: () => undefined }) }));
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: async () => undefined }));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { SlipOutcomeView, SLIP_AFTER_NOT_COMPARED, SLIP_WORKLOAD_FAILED } = await import('../../src/renderer/features/portfolio/DependencySlipDialog');
const { loadDependencySlip } = await import('../../src/renderer/features/portfolio/slip-load');
type Reads = import('../../src/renderer/features/portfolio/slip-load').SlipReads;
type Outcome = import('../../src/renderer/features/portfolio/slip-load').SlipOutcome;

const render = (el: ReactElement) => renderToStaticMarkup(createElement(ToastProvider, null, el));

/* ------------------------------------------------------------------------------------------ Données fictives (octobre 2031) */

const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.l4-4b.ecran', version: '1.0.0' });
const defH: MethodDefinition = (() => {
  const d = structuredClone(def);
  d.key = 'test.l4-4b.ecran-h';
  (d.modules!.finance as { workload: { unit: string } }).workload.unit = 'h';
  return d;
})();
const project = (id: string, name: string) => ({ id, name, status: 'active' }) as Project;
const RESEAU = project('p-reseau', 'Réseau');
const FERRY = project('p-ferry', 'École Ferry');
const JAURES = project('p-jaures', 'École Jaurès');
const PASTEUR = project('p-pasteur', 'École Pasteur');
const action = (id: string, projectId: string, ref: string, title: string, fields: Record<string, string | number>): Item =>
  ({ id, projectId, typeKey: 'action', ref, title, state: 'a_faire', fields, phase: null, rev: 1, deletedAt: null }) as unknown as Item;
const fibre = action('fibre', RESEAU.id, 'R-1', 'Fibre', { responsable: 'Marc', charge: 5, debut: '2031-10-13', echeance: '2031-10-17' });
const baies = action('baies', FERRY.id, 'F-1', 'Baies', { responsable: 'Claire', charge: 5, debut: '2031-10-20', echeance: '2031-10-24' });
const cablage = action('cablage', JAURES.id, 'J-1', 'Câblage', { responsable: 'Claire', charge: 4, debut: '2031-10-27', echeance: '2031-10-30' });
const pose = action('pose', PASTEUR.id, 'P-1', 'Pose des prises', { responsable: 'Lucie', charge: 8, debut: '2031-10-20', echeance: '2031-10-20' });
const link = (id: string, succ: Item, pred: Item): Link =>
  ({ id, projectId: succ.projectId, fromId: succ.id, toId: pred.id, kind: 'depends_on', createdAt: '2031-10-02T09:30:00.000Z', createdBy: 'Camille Martin' }) as Link;
const team = calendarFor(null, { team: null, people: [], project: null });
const capacities: SharedCapacity[] = [{ resource: 'Claire', unit: 'j', period: 'week', capacity: 5, updatedAt: '', updatedBy: '' }];

type Opts = { pasteur?: boolean; after?: 'core' | 'hidden' | 'fail' | 'none'; workload?: 'none' | 'fail'; start?: Item; noPerson?: boolean };
/** Lectures écrites à la main ; la charge (aujourd'hui et après) est celle du noyau sur les mêmes éléments. */
function reads(opts: Opts = {}): Reads & { asked: WorkloadScenarioRequest[] } {
  const start = opts.start ?? fibre;
  const held: [Project, MethodDefinition, Item[]][] = [
    [RESEAU, def, [start]],
    [FERRY, def, [baies]],
    [JAURES, def, [cablage]],
    ...(opts.pasteur ? ([[PASTEUR, defH, [pose]]] as [Project, MethodDefinition, Item[]][]) : []),
  ];
  const links = [link('lien-1', baies, start), ...(opts.pasteur ? [link('lien-2', pose, start)] : [])];
  const base: WorkloadScenarioBase = { projects: held.map(([project, d, items]) => ({ project, def: d, items })), period: 'week', capacities, includeClosed: false, asOf: '2031-10-08' };
  const today: SharedWorkload = computeSharedWorkload(base.projects, 'week', capacities, false, undefined, null, '2031-10-08');
  const asked: WorkloadScenarioRequest[] = [];
  const find = (id: string) => held.find(([p]) => p.id === id)!;
  return {
    asked,
    project: async (id) => ({ project: find(id)[0], def: find(id)[1] }),
    items: async (id) => find(id)[2],
    links: async (id) => links.filter((l) => l.projectId === id || find(id)[2].some((i) => i.id === l.toId)),
    team: async () => team,
    people: async () => null,
    workload: async () => {
      if (opts.workload === 'fail') throw new Error('lecture en échec');
      return opts.workload === 'none' ? null : today;
    },
    workloadAfter: async (request) => {
      asked.push(request);
      if (opts.after === 'fail') throw new Error('lecture en échec');
      if (opts.after === 'none') return null;
      if (opts.after === 'hidden') return today;
      return { ...today, scenario: simulateWorkloadScenario(base, request, today) };
    },
  };
}
const simulate = (r: Reads) => loadDependencySlip(r, { projectId: RESEAU.id, itemId: fibre.id, workdays: 2 });
const okOf = (o: Outcome) => {
  if (o.kind !== 'ok' || o.result.status !== 'ok') throw new Error('simulation attendue');
  return o;
};
const block = (html: string) => html.split('data-slip="charge-apres"')[1]!.split('data-slip="regles"')[0]!;

describe('mandat-l4-4b — fenêtre « Simuler un glissement » : charge de chaque personne après le glissement', () => {
  it('tableau rendu tel que le noyau le calcule : colonnes « Aujourd’hui » et « Après glissement », capacité, semaine en cours, ▲ surcharge', async () => {
    const r = reads();
    const o = okOf(await simulate(r));
    expect(r.asked).toHaveLength(1);
    expect(r.asked[0]).toMatchObject({ resource: 'Claire', unit: 'j' });
    expect(o.after).toHaveLength(1);
    if (!Array.isArray(o.after)) throw new Error('charge après attendue');
    const after = o.after[0]!;
    if (after.state !== 'ok') throw new Error('charge après attendue');
    const html = render(createElement(SlipOutcomeView, { outcome: o }));
    // La phrase « non simulée » a disparu.
    expect(html).not.toContain('non simulée');
    const part = block(html);
    expect(part).toContain('Charge de chaque personne après le glissement');
    expect(part).toContain('data-scenario="comparaison"');
    expect(part).toMatch(/<th scope="col" class="portfolio-num">Aujourd’hui<\/th><th scope="col" class="portfolio-num">Après glissement<\/th>/);
    expect(part).toContain('Claire — capacité 5 j par semaine');
    // Semaine du 27/10 : 4 j → 6 j, ▲ surcharge (cellules telles que le noyau les rend).
    const week = part.split('data-scenario-period="2031-10-27"')[1]!.split('</tr>')[0]!;
    expect(week).toContain('<td class="portfolio-num " data-scenario-col="0">4 j</td>');
    expect(week).toMatch(/<td class="portfolio-num portfolio-overload" data-scenario-col="1">6 j<span class="portfolio-overload-mark"> <svg.*?<\/svg> surcharge<\/span><\/td>/);
    const p27 = after.result.persons[0]!.periods.find((p) => p.period === '2031-10-27')!;
    expect(p27.loads).toEqual([4, 6]);
    // Semaine en cours (synthèse) et périodes en surcharge, avant et après.
    expect(part).toContain('cette semaine : 0 j prévus, 5 j disponible ; aucune surcharge.');
    expect(part).toContain('cette semaine : 0 j prévus, 5 j disponible ; 1 période en surcharge (1 j de dépassement).');
    // Toutes les personnes porteuses : Claire et Marc.
    expect(part).toContain('data-scenario-person="Claire"');
    expect(part).toContain('data-scenario-person="Marc"');
    // La charge portée aujourd'hui reste au-dessus.
    expect(html.indexOf('Claire : 5 j portés par les éléments déplacés')).toBeLessThan(html.indexOf('data-slip="charge-apres"'));
    for (const rule of SLIP_RULES) expect(html).toContain(rule.replace(/>/g, '&gt;'));
  });

  it('deux unités : deux demandes, deux tableaux', async () => {
    const r = reads({ pasteur: true });
    const o = okOf(await simulate(r));
    expect(r.asked.map((q) => [q.unit, q.resource])).toEqual([
      ['h', 'Lucie'],
      ['j', 'Claire'],
    ]);
    const part = block(render(createElement(SlipOutcomeView, { outcome: o })));
    expect(part.match(/data-scenario="comparaison"/g)).toHaveLength(2);
    expect(part).toContain('data-slip-after="h"');
    expect(part).toContain('data-scenario-person="Lucie"');
  });

  it('lecture en échec : dit, sans tableau ; lecture non rendue (lecteur partiel) : dite ; charge partagée non lue : dite', async () => {
    const failed = okOf(await simulate(reads({ after: 'fail' })));
    expect(failed.after).toEqual([{ unit: 'j', resource: 'Claire', state: 'failed' }]);
    const f = block(render(createElement(SlipOutcomeView, { outcome: failed })));
    expect(f).toContain('data-slip-after-state="failed"');
    expect(f).toContain('Charge après glissement (j) : la lecture a échoué. Rien n’est écrit ; réessayez.');
    expect(f).not.toContain('data-scenario="comparaison"');
    for (const mode of ['hidden', 'none'] as const) {
      const hidden = okOf(await simulate(reads({ after: mode })));
      expect(hidden.after, mode).toEqual([{ unit: 'j', resource: 'Claire', state: 'hidden' }]);
      const h = block(render(createElement(SlipOutcomeView, { outcome: hidden })));
      expect(h, mode).toContain('Charge après glissement (j) : non rendue pour votre compte, qui ne lit pas la charge partagée ou pas tous les éléments des projets concernés.');
      expect(h, mode).not.toContain('data-scenario="comparaison"');
    }
    const r = reads({ workload: 'none' });
    const unread = okOf(await simulate(r));
    expect(unread.after).toBeNull();
    expect(r.asked).toEqual([]);
    expect(block(render(createElement(SlipOutcomeView, { outcome: unread })))).toContain('Charge après glissement non calculée : la charge partagée n’est pas lue par votre compte.');
    // Lecture de la charge d'aujourd'hui en échec : dite comme un échec, pas comme un droit ; aucune demande.
    const r2 = reads({ workload: 'fail' });
    const broken = okOf(await simulate(r2));
    expect(broken.after).toBe('failed');
    expect(r2.asked).toEqual([]);
    // Relance 1 (N1) : la même phrase en haut (charge portée) et en bas (charge après glissement).
    const html = render(createElement(SlipOutcomeView, { outcome: broken }));
    expect(html.split('data-slip="charge"')[1]!.split('data-slip="charge-apres"')[0]).toContain(SLIP_WORKLOAD_FAILED);
    expect(block(html)).toContain(SLIP_WORKLOAD_FAILED);
    expect(html).not.toContain('Charge partagée non lue par votre compte');
  });
});

describe('mandat-l4-4b, relance 1 — élément de départ en retard (C1) ; unité dans le titre de chaque comparaison (N8)', () => {
  /** La Fibre de Marc finissait le 03/10/2031 : au 08/10, son reste est en retard, « non planifié », sans personne dans la charge partagée. */
  const lateFibre = action('fibre', RESEAU.id, 'R-1', 'Fibre', { responsable: 'Marc', charge: 5, debut: '2031-10-01', echeance: '2031-10-03' });

  it('la fenêtre compare la charge de Marc, sa personne nommée : 0 → 5 j la semaine du 06/10 ; jamais « rien à comparer »', async () => {
    const r = reads({ start: lateFibre });
    const o = okOf(await loadDependencySlip(r, { projectId: RESEAU.id, itemId: lateFibre.id, workdays: 3 }));
    expect(o.load!.map((c) => c.text)).toEqual(['Charge non planifiée : 5 j portés par les éléments déplacés']);
    expect(r.asked.map((q) => [q.unit, q.resource])).toEqual([['j', 'Marc']]);
    const part = block(render(createElement(SlipOutcomeView, { outcome: o })));
    expect(part).not.toContain('rien à comparer');
    const marc = part.split('data-scenario-person="Marc"')[1]!;
    const week = marc.split('data-scenario-period="2031-10-06"')[1]!.split('</tr>')[0]!;
    expect(week).toContain('data-scenario-col="0"><span class="muted">—</span></td>');
    expect(week).toContain('data-scenario-col="1">5 j</td>');
  });

  it('charge en retard sans personne nommée : la vérité est dite (non comparée, et pourquoi), jamais « rien à comparer »', async () => {
    const anonymous = action('fibre', RESEAU.id, 'R-1', 'Fibre', { charge: 5, debut: '2031-10-01', echeance: '2031-10-03' });
    const r = reads({ start: anonymous });
    const o = okOf(await loadDependencySlip(r, { projectId: RESEAU.id, itemId: anonymous.id, workdays: 3 }));
    expect(o.after).toEqual([]);
    const part = block(render(createElement(SlipOutcomeView, { outcome: o })));
    expect(part).toContain(SLIP_AFTER_NOT_COMPARED);
    expect(part).not.toContain('rien à comparer');
  });

  it('deux unités : chaque comparaison a son titre et son nom accessible avec l’unité', async () => {
    const o = okOf(await simulate(reads({ pasteur: true })));
    const part = block(render(createElement(SlipOutcomeView, { outcome: o })));
    for (const unit of ['h', 'j']) {
      expect(part, unit).toContain(`aria-labelledby="slip-apres-${unit}"`);
      expect(part, unit).toContain(`<h5 id="slip-apres-${unit}">Comparaison — unité « ${unit} »</h5>`);
    }
  });
});
