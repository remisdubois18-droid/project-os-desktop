/**
 * Mandat D-288, tranche l4-4 (situation 10 ; S10-b en partie, S10-a) — ce que montrent l'onglet « Dépendances » et la fenêtre « Simuler un
 * glissement ». L'écran ne compte rien : l'issue vient du noyau (`simulateDependencySlip`) par le lecteur (`slip-load.ts`, lectures injectées),
 * rendue telle quelle. Rendu statique (ni jsdom ni testing-library dans le dépôt), comme `mandat-l4-2-simulation-ecran.test.ts`.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { DependencyEdge, DependencyEnd, DependencyOverview, SharedWorkload } from '../../src/core/contracts/api/portfolio';
import type { Item, Link, Project } from '../../src/core/contracts/entities';
import { simpleMethod as def } from '../../src/core/methods/builtin';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { MASKED_ITEM_LABEL, MASKED_PROJECT_LABEL } from '../../src/core/access/masking';
import { SHIFT_MAX } from '../../src/core/domain/successor-shift';
import { SLIP_MAX_PROJECTS, SLIP_NOTHING_WRITTEN, SLIP_RULES, SLIP_UNREAD } from '../../src/core/portfolio/dependency-slip';

let overview: DependencyOverview | null = null;
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    const q = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    if (src.includes('portfolio.dependencies')) return q(overview);
    if (src.includes('links.list')) return q([]);
    if (src.includes('portfolio.targets')) return q([]);
    return q(undefined);
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: async () => undefined }));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { NavigationContext } = await import('../../src/renderer/shell/navigation');
const { DependenciesTab } = await import('../../src/renderer/features/portfolio/DependenciesTab');
const { DependencySlipDialog, SlipOutcomeView, slipAnnouncement } = await import('../../src/renderer/features/portfolio/DependencySlipDialog');
const { loadDependencySlip, parseSlipDays } = await import('../../src/renderer/features/portfolio/slip-load');
type Reads = import('../../src/renderer/features/portfolio/slip-load').SlipReads;

const nav = { route: { kind: 'section', key: 'projects' }, navigate: () => undefined } as never;
const render = (el: ReactElement) => renderToStaticMarkup(createElement(ToastProvider, null, createElement(NavigationContext.Provider, { value: nav }, el)));

/* ------------------------------------------------------------------------------------------ Données fictives (situation 10) */

const project = (id: string, name: string) => ({ id, name, status: 'active' }) as Project;
const RESEAU = project('p-reseau', 'Réseau');
const FERRY = project('p-ferry', 'École Ferry');
const JAURES = project('p-jaures', 'École Jaurès');
const action = (id: string, projectId: string, ref: string, title: string, debut: string, echeance: string, extra: Record<string, string | number> = {}, state = 'a_faire'): Item =>
  ({ id, projectId, typeKey: 'action', ref, title, state, fields: { debut, echeance, ...extra }, phase: null, rev: 1, deletedAt: null }) as unknown as Item;
const fibre = action('fibre', RESEAU.id, 'R-1', 'Fibre', '2026-12-14', '2026-12-18', { responsable: 'Marc' });
const baies = action('baies', FERRY.id, 'F-1', 'Baies', '2026-12-21', '2026-12-23', { responsable: 'Claire', charge: 3 });
const cablage = action('cablage', JAURES.id, 'J-1', 'Câblage', '2027-01-11', '2027-01-15', { responsable: 'Claire', charge: 3 });
const link = (id: string, succ: Item, pred: Item): Link =>
  ({ id, projectId: succ.projectId, fromId: succ.id, toId: pred.id, kind: 'depends_on', createdAt: '2026-12-02T09:30:00.000Z', createdBy: 'Camille Martin' }) as Link;
const LINKS = [link('lien-1', baies, fibre), link('lien-2', cablage, fibre)];
const team = calendarFor(null, { team: null, people: [], project: null });

type ReadOpts = { fail?: string[]; deny?: string[]; workload?: SharedWorkload | null };

/** Lectures de la situation 10 écrites à la main. */
const reads = (opts: ReadOpts = {}) =>
  readsOf(
    [
      [RESEAU, [fibre]],
      [FERRY, [baies]],
      [JAURES, [cablage]],
    ],
    LINKS,
    opts,
  );

/** Lectures écrites à la main : chaque projet, ses éléments, ses liens (avec les entrants) ; `fail` : projets dont la lecture échoue. */
function readsOf(held: [Project, Item[]][], allLinks: Link[], opts: ReadOpts = {}): Reads & { calls: string[] } {
  const calls: string[] = [];
  const projects = new Map(held.map(([p]) => [p.id, p]));
  const items = new Map(held.map(([p, list]) => [p.id, list]));
  const guard = (id: string) => {
    calls.push(id);
    if (opts.fail?.includes(id)) throw new Error('lecture en échec');
    return !opts.deny?.includes(id);
  };
  return {
    calls,
    project: async (id) => (guard(id) ? { project: projects.get(id)!, def } : null),
    items: async (id) => items.get(id) ?? [],
    links: async (id) => allLinks.filter((l) => l.projectId === id || items.get(id)!.some((i) => i.id === l.toId)),
    team: async () => team,
    people: async () => null,
    workload: async () => opts.workload ?? null,
    workloadAfter: async () => null,
  };
}

const end = (i: Item, p: Project): DependencyEnd => ({
  itemId: i.id,
  ref: i.ref,
  title: i.title,
  deleted: false,
  typeLabel: 'Action',
  stateLabel: 'À faire',
  category: 'todo',
  start: String(i.fields.debut),
  due: String(i.fields.echeance),
  projectId: p.id,
  projectName: p.name,
  projectStatus: 'active',
  nature: 'real',
});
const edge = (linkId: string, down: DependencyEnd, up: DependencyEnd): DependencyEdge => ({
  linkId,
  linkProjectId: down.projectId,
  downstream: down,
  upstream: up,
  crossProject: down.projectId !== up.projectId,
  conflicts: [],
  createdAt: '2026-12-02T09:30:00.000Z',
  createdBy: 'Camille Martin',
});
const ctxOf = (p: Project, items: Item[]) =>
  ({ project: p, method: { definition: def }, items, moduleData: {}, openItem: () => undefined, createItem: () => undefined, showTab: () => undefined, showView: () => undefined }) as never;

describe('mandat-l4-4 — bouton « Simuler un glissement » dans l’onglet « Dépendances »', () => {
  it('présent sur chaque ligne « Nécessaire à » (un aval dans un autre projet), jamais sous « Dépend de » ; absent sans aval ailleurs', () => {
    const local = action('local', RESEAU.id, 'R-2', 'Soudure', '2026-12-21', '2026-12-22');
    overview = {
      edges: [edge('lien-1', end(baies, FERRY), end(fibre, RESEAU)), edge('lien-2', end(cablage, JAURES), end(fibre, RESEAU)), edge('lien-3', end(local, RESEAU), end(fibre, RESEAU))],
      rules: [],
    } as unknown as DependencyOverview;
    const html = render(createElement(DependenciesTab, { ctx: ctxOf(RESEAU, [fibre, local]) }));
    const incoming = html.split('data-portfolio="necessaire-a"')[1]!.split('</table>')[0]!;
    const outgoing = html.split('data-portfolio="depend-de"')[1]!.split('</table>')[0]!;
    expect(incoming.match(/data-portfolio="simuler-glissement"/g)).toHaveLength(2);
    expect(incoming).toContain('aria-label="Simuler un glissement de R-1 Fibre"');
    expect(outgoing).not.toContain('Simuler un glissement');
    // Aucun aval dans un autre projet : aucun bouton.
    overview = { edges: [edge('lien-3', end(local, RESEAU), end(fibre, RESEAU))], rules: [] } as unknown as DependencyOverview;
    expect(render(createElement(DependenciesTab, { ctx: ctxOf(RESEAU, [fibre, local]) }))).not.toContain('Simuler un glissement');
  });

  it('amont de remplacement ou masqué : pas de bouton (l’élément n’est pas consultable ici)', () => {
    const replaced = { ...end(fibre, RESEAU), nature: 'replacement' } as DependencyEnd;
    overview = { edges: [edge('lien-1', end(baies, FERRY), replaced)], rules: [] } as unknown as DependencyOverview;
    expect(render(createElement(DependenciesTab, { ctx: ctxOf(RESEAU, [fibre]) }))).not.toContain('Simuler un glissement');
    // Amont masqué, sous ses deux formes (`isMaskedEnd`) : la marque `nature: 'masked'`, ou le triplet neutre (réf. « — », titre et projet
    // masqués) sur une extrémité `nature: 'real'`. Une ligne en clair à côté : la table est bien rendue, seul son bouton paraît.
    const soudure = action('soudure', RESEAU.id, 'R-2', 'Soudure', '2026-12-15', '2026-12-16');
    const neutral = { ...end(soudure, RESEAU), ref: '—', title: MASKED_ITEM_LABEL, projectName: MASKED_PROJECT_LABEL } as DependencyEnd;
    for (const masked of [{ ...neutral, nature: 'real' }, { ...neutral, nature: 'masked' }] as DependencyEnd[]) {
      overview = { edges: [edge('lien-2', end(cablage, JAURES), end(fibre, RESEAU)), edge('lien-9', end(baies, FERRY), masked)], rules: [] } as unknown as DependencyOverview;
      const incoming = render(createElement(DependenciesTab, { ctx: ctxOf(RESEAU, [fibre, soudure]) })).split('data-portfolio="necessaire-a"')[1]!.split('</table>')[0]!;
      expect(incoming, masked.nature).toContain(MASKED_ITEM_LABEL);
      expect(incoming.match(/data-portfolio="simuler-glissement"/g), masked.nature).toHaveLength(1);
      expect(incoming, masked.nature).toContain('aria-label="Simuler un glissement de R-1 Fibre"');
    }
  });
});

describe('mandat-l4-4 — fenêtre « Simuler un glissement »', () => {
  it('à l’ouverture : rien d’écrit dit, champ étiqueté borné de 1 à 130 avec le focus, bouton « Simuler », zone annoncée (`aria-live`) ; aucun résultat calculé', () => {
    const html = render(createElement(DependencySlipDialog, { projectId: RESEAU.id, item: { itemId: fibre.id, ref: 'R-1', title: 'Fibre' }, onClose: () => undefined, reads: reads() }));
    expect(html).toContain('role="dialog"');
    expect(html).toContain('Simuler un glissement — R-1 Fibre');
    expect(html).toContain(SLIP_NOTHING_WRITTEN);
    expect(html).toContain('<label for="slip-days">Glissement de R-1 (jours de travail, de 1 à 130)</label>');
    const input = html.split('<input id="slip-days"')[1]!.split('/>')[0]!;
    for (const attr of ['type="number"', 'inputMode="numeric"', 'min="1"', 'max="130"', 'step="1"', 'aria-invalid="false"', 'data-autofocus=""', 'value="5"']) expect(input, attr).toContain(attr);
    expect(html).toMatch(/<button type="submit" class="btn btn-primary">Simuler<\/button>/);
    expect(html).toMatch(/role="status" aria-live="polite" data-slip="annonce"><\/p>/);
    expect(html).not.toContain('data-slip="resultat"');
  });

  it('bornes : un entier de 1 à 130 seulement', () => {
    expect(['1', '3', '130', ' 42 '].map(parseSlipDays)).toEqual([1, 3, 130, 42]);
    for (const t of ['0', '131', '2.5', '-3', '', 'trois', '1e2']) expect(parseSlipDays(t), t).toBeNull();
  });

  it('issue rendue telle que le noyau la calcule : déplacements, fin de chaque projet, sources des liens, charge portée, charge après glissement (plus « non simulée ici »)', async () => {
    const workload = {
      groups: [
        {
          unit: 'j',
          periods: [],
          resources: [{ resource: 'Claire', label: 'Claire', cells: [{ period: 'x', load: 3, overload: false, contributions: [{ projectId: FERRY.id, projectName: FERRY.name, itemId: 'baies', ref: 'F-1', title: 'Baies', load: 3 }] }] }],
          unscheduled: [],
        },
      ],
    } as unknown as SharedWorkload;
    const outcome = await loadDependencySlip(reads({ workload }), { projectId: RESEAU.id, itemId: fibre.id, workdays: 3 });
    if (outcome.kind !== 'ok' || outcome.result.status !== 'ok') throw new Error('simulation attendue');
    const r = outcome.result;
    const html = render(createElement(SlipOutcomeView, { outcome }));
    expect(html).toContain(r.summary);
    const ferry = html.split('data-slip-project="École Ferry"')[1]!.split('</section>')[0]!;
    expect(ferry).toContain('fin du projet : 23/12/2026 → 29/12/2026');
    expect(ferry).toContain(`F-1 Baies : ${r.projects[1]!.moves[0]!.text}`);
    expect(html).not.toContain('data-slip-project="École Jaurès"');
    expect(html).toContain('lien posé dans le projet École Jaurès le 02/12/2026 par Camille Martin (fin → début, 0 j)');
    expect(html).toContain('data-slip-link="lien-2" data-slip-outcome="margin"');
    expect(html).toContain('Claire : 3 j portés par les éléments déplacés');
    // Tranche l4-4b : la charge après glissement est simulée (essais `mandat-l4-4b-charge-ecran.test.ts`) ; la phrase « non simulée ici » a disparu.
    expect(html).toContain('data-slip="charge-apres"');
    expect(html).not.toContain('non simulée');
    for (const rule of SLIP_RULES) expect(html).toContain(rule.replace(/>/g, '&gt;'));
    expect(slipAnnouncement(false, outcome)).toBe(r.summary);
    expect(slipAnnouncement(true, outcome)).toBe('Simulation…');
  });

  it('projet lié non lu : jamais nommé, son lien dit « non consultable ici, à vérifier » ; lecture d’un projet lié en échec comptée', async () => {
    const denied = await loadDependencySlip(reads({ deny: [JAURES.id] }), { projectId: RESEAU.id, itemId: fibre.id, workdays: 3 });
    const html = render(createElement(SlipOutcomeView, { outcome: denied }));
    expect(html).toContain(`Élément ${SLIP_UNREAD}`);
    for (const hidden of ['Jaurès', 'Câblage', 'J-1', 'cablage']) expect(html, hidden).not.toContain(hidden);
    const failed = await loadDependencySlip(reads({ fail: [JAURES.id] }), { projectId: RESEAU.id, itemId: fibre.id, workdays: 3 });
    expect(render(createElement(SlipOutcomeView, { outcome: failed }))).toContain('Un projet lié n’a pas pu être lu : ses éléments ne sont pas simulés, à vérifier.');
  });

  it('lecture du projet de départ en échec : la fenêtre le dit, rien n’est simulé ; refus du noyau rendu tel quel', async () => {
    const r = reads({ fail: [RESEAU.id] });
    const outcome = await loadDependencySlip(r, { projectId: RESEAU.id, itemId: fibre.id, workdays: 3 });
    expect(outcome).toEqual({ kind: 'failed' });
    expect(r.calls).toEqual([RESEAU.id]);
    expect(render(createElement(SlipOutcomeView, { outcome }))).toContain('Simulation impossible : le projet de départ n’a pas pu être lu.');
    expect(slipAnnouncement(false, outcome)).toBe('Simulation impossible : le projet de départ n’a pas pu être lu.');
    const refused = await loadDependencySlip(reads(), { projectId: RESEAU.id, itemId: fibre.id, workdays: 131 });
    expect(render(createElement(SlipOutcomeView, { outcome: refused }))).toContain('data-slip="refus">Glissement non simulé : le nombre de jours de travail va de 1 à 130.</p>');
  });

  it('de proche en proche : seuls les projets qui tiennent un lien vers un élément atteint sont lus', async () => {
    const r = reads();
    await loadDependencySlip(r, { projectId: RESEAU.id, itemId: fibre.id, workdays: 3 });
    expect(r.calls).toEqual([RESEAU.id, FERRY.id, JAURES.id]);
  });

  it(`plafond des projets : sur une chaîne de ${SLIP_MAX_PROJECTS + 1} projets, ${SLIP_MAX_PROJECTS} sont lus, le dernier jamais appelé ni nommé ; c’est dit`, async () => {
    // Chaîne P-0 ← P-1 ← … ← P-30 : l'élément de chaque projet dépend de celui du projet précédent.
    const held: [Project, Item[]][] = Array.from({ length: SLIP_MAX_PROJECTS + 1 }, (_, k) => {
      const p = project(`p-${k}`, `Projet ${k}`);
      return [p, [action(`e-${k}`, p.id, `C${k}-1`, `Étape ${k}`, '2027-03-01', '2027-03-01')]];
    });
    const chain = held.slice(1).map(([, [succ]], k) => link(`lien-${k + 1}`, succ!, held[k]![1][0]!));
    const r = readsOf(held, chain);
    const outcome = await loadDependencySlip(r, { projectId: 'p-0', itemId: 'e-0', workdays: 1 });
    if (outcome.kind !== 'ok' || outcome.result.status !== 'ok') throw new Error(`simulation attendue : ${JSON.stringify(outcome)}`);
    expect(r.calls).toEqual(held.slice(0, SLIP_MAX_PROJECTS).map(([p]) => p.id));
    expect(outcome.projectsRead).toBe(SLIP_MAX_PROJECTS);
    const note = `Plus de ${SLIP_MAX_PROJECTS} projets liés : les projets au-delà ne sont pas lus ici ; leurs liens sont dits « ${SLIP_UNREAD} ».`;
    expect(outcome.result.notes).toContain(note);
    expect(outcome.result.links.find((l) => l.linkId === `lien-${SLIP_MAX_PROJECTS}`)).toMatchObject({ outcome: 'unread', succ: null, text: SLIP_UNREAD });
    const html = render(createElement(SlipOutcomeView, { outcome }));
    expect(html).toContain(note);
    for (const hidden of [`Projet ${SLIP_MAX_PROJECTS}`, `Étape ${SLIP_MAX_PROJECTS}`, `p-${SLIP_MAX_PROJECTS}`, `e-${SLIP_MAX_PROJECTS}`]) expect(JSON.stringify(outcome) + html, hidden).not.toContain(hidden);
  });

  it(`plafond des éléments : plus de ${SHIFT_MAX} éléments atteints, aucun projet nouveau n’est lu ; c’est dit, rien n’est nommé`, async () => {
    const start = project('p-depart', 'Départ');
    const wide = project('p-large', 'Projet large');
    const src = action('depart', start.id, 'D-1', 'Fondations', '2027-03-01', '2027-03-01');
    const many = Array.from({ length: SHIFT_MAX + 1 }, (_, k) => action(`aval-${k}`, wide.id, `L-${k}`, `Aval ${k}`, '2027-03-08', '2027-03-08'));
    const r = readsOf(
      [
        [start, [src]],
        [wide, many],
      ],
      many.map((m, k) => link(`lien-${k}`, m, src)),
    );
    const outcome = await loadDependencySlip(r, { projectId: start.id, itemId: src.id, workdays: 1 });
    if (outcome.kind !== 'ok' || outcome.result.status !== 'ok') throw new Error(`simulation attendue : ${JSON.stringify(outcome)}`);
    expect(r.calls).toEqual([start.id]);
    expect(outcome.projectsRead).toBe(1);
    expect(outcome.result.notes).toContain(`Plus de ${SHIFT_MAX} éléments atteints par les liens : les projets au-delà ne sont pas lus ici ; leurs liens sont dits « ${SLIP_UNREAD} ».`);
    expect(outcome.result.links.every((l) => l.outcome === 'unread' && l.succ === null)).toBe(true);
    for (const hidden of ['Projet large', 'Aval ', 'L-0']) expect(JSON.stringify(outcome), hidden).not.toContain(hidden);
  });
});
