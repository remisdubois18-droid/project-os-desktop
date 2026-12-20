/**
 * Chantier C7 de l'audit du 18/12/2026 — rangement des pages (REG-04, REG-07, REG-14, PIL-05), rendus réels (lectures simulées) :
 * - une seule page « Demandes de changement » (la liste « Changements » de la méthode y devient un onglet, effets repliés dessous) ;
 * - « Dates réelles de fin » rangée dans « Planning » ;
 * - le registre des décisions montre le « pourquoi » manquant et la réunion, avec « Lier à une réunion » (gestes venus du RAID) ;
 * - « Étapes et jalons » dit en tête ce qu'il reste pour passer l'étape ; le bouton bleu ouvre l'élément qui bloque.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CheckResult, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { raidMethod } from '../fixtures/raid/projet';

let links: unknown = [];
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: async () => ({}) }));
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    const q = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    if (src.includes('loadAffectsLinks')) return q([]);
    if (src.includes('loadChangeRights')) return q({ link: true, unlink: true });
    if (src.includes('loadDecisionLinks')) return q(links);
    return q(undefined);
  },
}));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { ChangesTab, EFFECTS_SUMMARY } = await import('../../src/renderer/features/changes/ChangesTab');
const { changesFeature, CHANGES_TAB_LABEL, ACTUAL_ENDS_TAB_LABEL } = await import('../../src/renderer/features/changes/index');
const { projectNavGroups } = await import('../../src/renderer/features/projects/projectNavAdapter');
const { projectTabs } = await import('../../src/renderer/features/registry');
const { DecisionRegisterTable } = await import('../../src/renderer/features/decisions/DecisionRegister');
const { decisionItemCells } = await import('../../src/renderer/features/decisions/DecisionMeetings');
const { computeDecisions, resolveRaidConfig } = await import('../../src/core/raid');
const { MilestoneTodo, firstToOpen, todoLead } = await import('../../src/renderer/features/projects/MilestoneTodo');
const { CheckList } = await import('../../src/renderer/features/projects/PhasesTab');

const item = (id: string, ref: string, typeKey: string, state: string, fields: Record<string, unknown> = {}) => ({ id, ref, title: `T ${ref}`, typeKey, state, fields }) as unknown as Item;

const ctxOf = (def: MethodDefinition, items: Item[] = []) =>
  ({
    project: { id: 'p1', name: 'P', status: 'active', rev: 1, fields: {}, methodKey: def.key, methodVersion: def.version },
    method: { key: def.key, version: def.version, definition: def },
    items,
    moduleData: {},
    openItem: () => undefined,
    createItem: () => undefined,
    showTab: () => undefined,
    showView: () => undefined,
  }) as never;

const menuOf = (def: MethodDefinition) => {
  const ctx = ctxOf(def);
  const moduleTabs = projectTabs().filter((t) => t.isAvailable(ctx));
  const groups = projectNavGroups({ def, items: [], moduleTabs, baselines: true, proposals: false, copy: false });
  return Object.fromEntries(groups.map((g) => [g.label, g.tabs.map((t) => t.label)]));
};

describe('C7 — REG-07 et REG-14 : une seule page des demandes de changement, dates réelles de fin dans Planning', () => {
  it('menu de la méthode par phases : « Demandes de changement » seule dans Risques et décisions ; « Dates réelles de fin » dans Planning', () => {
    const menu = menuOf(phasesMethod);
    const risques = menu['Risques et décisions']!;
    expect(risques).toContain(CHANGES_TAB_LABEL);
    expect(risques).not.toContain('Changements');
    expect(risques).not.toContain('Impacts et fins réelles');
    expect(risques).not.toContain(ACTUAL_ENDS_TAB_LABEL);
    expect(menu.Planning).toContain(ACTUAL_ENDS_TAB_LABEL);
    expect(Object.values(menu).flat().filter((l) => l === ACTUAL_ENDS_TAB_LABEL)).toHaveLength(1);
  });

  it('le module « changes » déclare la page (avec son bouton de création) et la rubrique des dates réelles de fin (sans bouton)', () => {
    const [page, ends] = changesFeature.projectTabs!;
    expect([page!.key, page!.label, ends!.key, ends!.label]).toEqual(['changes', 'Demandes de changement', 'actual-ends', 'Dates réelles de fin']);
    expect(page!.createTypes?.(ctxOf(phasesMethod))).toEqual(['changement']);
    expect(ends!.createTypes).toBeUndefined();
  });

  it('page : onglets « Suivi des demandes » et « Changements », effets repliés, plus de « Dates réelles de fin »', () => {
    const items = [item('c1', 'C-1', 'changement', 'demandee', { impact_delai: 3 })];
    const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(ChangesTab, { ctx: ctxOf(phasesMethod, items) })));
    expect(html).toContain('data-register-tabs="changes"');
    expect(html).toContain('Suivi des demandes');
    expect(html).toContain('>Changements<');
    expect(html).toMatch(/<details class="changes-effects" data-changes="effets"><summary>/);
    expect(html).not.toMatch(/<details[^>]*open/);
    expect(html).toContain(EFFECTS_SUMMARY);
    expect(html).not.toContain('Dates réelles de fin');
    expect(html).not.toContain('data-changes="fins"');
  });
});

describe('C7 — REG-04 : le registre des décisions, seule liste, porte le « pourquoi » manquant et la réunion', () => {
  const def = raidMethod({ decisions: [{ typeKey: 'decision', reasonField: 'pourquoi' }] }) as MethodDefinition;
  const items = [item('d1', 'D-1', 'decision', 'a_instruire'), item('r1', 'R-1', 'reunion', 'prevue', { date_reunion: '2026-11-27' })];
  const entry = { key: 'item:d1', source: 'item', sourceLabel: 'Décision', ref: 'D-1', title: 'T D-1', date: null, outcome: 'pending', outcomeLabel: 'À instruire', decidedBy: null, reason: null, reserves: null, meetings: [], projectIds: ['p1'], target: { kind: 'item', itemId: 'd1' } };
  const register = { entries: [entry], projects: [{ id: 'p1', name: 'P' }] };
  const render = (writable: boolean) => {
    const d = computeDecisions(def, resolveRaidConfig(def).config, items, links as never);
    return renderToStaticMarkup(
      createElement(DecisionRegisterTable, { register: register as never, workspace: false, onOpen: () => undefined, itemCells: decisionItemCells(ctxOf(def, items), d, { create: writable, remove: writable }) }),
    );
  };

  it('« pourquoi » manquant signalé et « Lier à une réunion » proposé sur un projet modifiable', () => {
    links = [];
    const html = render(true);
    expect(html).toContain('data-decision-cell="pourquoi-manquant"');
    expect(html).toContain('« Pourquoi » manquant');
    expect(html).toContain('Aucune réunion liée');
    expect(html).toContain('Lier à une réunion');
  });

  it('réunion liée montrée avec « Délier » ; projet en lecture seule : aucun geste', () => {
    links = [{ id: 'l1', projectId: 'p1', fromId: 'd1', toId: 'r1', kind: 'decided_in', createdAt: '', createdBy: '' }];
    expect(render(true)).toContain('Délier D-1 de R-1');
    const ro = render(false);
    expect(ro).toContain('R-1');
    expect(ro).not.toContain('Délier');
    expect(ro).not.toContain('Lier à une réunion');
  });

  it('sans cellules propres (vue de l’espace) : le texte du registre', () => {
    const html = renderToStaticMarkup(createElement(DecisionRegisterTable, { register: register as never, workspace: true, onOpen: () => undefined }));
    expect(html).not.toContain('data-decision-cell');
  });
});

describe('C7 — PIL-05 : « Étapes et jalons » dit ce qu’il reste, sans « impossible »', () => {
  const failing: CheckResult = { message: 'Cahier des charges validé', ok: false, detail: 'Avancement : 0 sur 1.', failing: [{ id: 'l1', ref: 'L-1', title: 'Cahier des charges' }] };
  const minimum: CheckResult = { message: 'Au moins une note de cadrage', ok: false, detail: '0 élément pour 1 attendu.', failing: [] };
  const done: CheckResult = { message: 'Fiche remplie', ok: true, detail: 'Conforme.', failing: [] };
  const todo = (overview: { canApprove: boolean; checks: CheckResult[]; missingPoints?: { key: string; label: string }[] }, canAct = true) =>
    renderToStaticMarkup(createElement(MilestoneTodo, { def: phasesMethod, phaseKey: phasesMethod.phases[0]!.key, overview, openItem: () => undefined, canAct }));

  it('phrase de tête vers l’étape suivante ; dernière étape : « Pour terminer… »', () => {
    expect(todoLead(phasesMethod, phasesMethod.phases[0]!.key)).toBe(`Pour passer à l’étape « ${phasesMethod.phases[1]!.label} », il reste :`);
    const last = phasesMethod.phases.at(-1)!;
    expect(todoLead(phasesMethod, last.key)).toBe(`Pour terminer l’étape « ${last.label} », il reste :`);
  });

  it('ce qui reste, l’élément en lien, et le bouton bleu « Ouvrir L-1 »', () => {
    const html = todo({ canApprove: false, checks: [failing, minimum, done], missingPoints: [{ key: 'p', label: 'Revue d’architecture' }] });
    expect(html).toContain('il reste :');
    expect(html).toContain('décider le point « Revue d’architecture »');
    expect(html).toContain('Cahier des charges validé');
    expect(html).toContain('Cahier des charges (L-1)');
    expect(html).toContain('<li>Au moins une note de cadrage</li>');
    expect(html).not.toContain('0 élément pour 1 attendu'); // le détail reste dans la liste des conditions
    expect(html).not.toContain('Fiche remplie');
    expect(html).toMatch(/class="btn btn-primary[^"]*">Ouvrir L-1</);
    expect(html).not.toContain('impossible');
    expect(firstToOpen({ canApprove: false, checks: [minimum, failing] })?.ref).toBe('L-1');
  });

  it('rien ne bloque : pas de bouton « Ouvrir », la phrase invite à décider', () => {
    const html = todo({ canApprove: true, checks: [done] });
    expect(html).toContain('Tout est fait pour passer cette étape');
    expect(html).not.toContain('Ouvrir');
    expect(firstToOpen({ canApprove: true, checks: [failing] })).toBeUndefined();
  });

  it('projet clos : la liste sans bouton « Ouvrir » ; rien ne reste sans approbation possible : aucune invitation à décider', () => {
    const closed = todo({ canApprove: false, checks: [failing] }, false);
    expect(closed).toContain('Cahier des charges (L-1)');
    expect(closed).not.toContain('Ouvrir L-1');
    expect(todo({ canApprove: false, checks: [done] }, false)).toBe('');
  });

  it('les conditions disent « Fait » et « À faire »', () => {
    const html = renderToStaticMarkup(createElement(CheckList, { checks: [failing, done], ctx: ctxOf(phasesMethod) }));
    expect(html).toContain('À faire — Avancement : 0 sur 1.');
    expect(html).toContain('Fait — Conforme.');
    expect(html).not.toContain('Non rempli');
    expect(renderToStaticMarkup(createElement(CheckList, { checks: [], ctx: ctxOf(phasesMethod) }))).toContain('Aucune condition fixée');
  });
});
