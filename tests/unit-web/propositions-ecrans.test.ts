/**
 * Propositions d'un assistant, à l'écran (D-584) : la liste du bas de l'onglet « Assistant IA » montre un changement comme la rubrique
 * « Propositions », les champs obligatoires vides se remplissent sur place, une action répétée avance aussi depuis la rubrique
 * « Assistant IA », et « Envois » réunit tout ce qui est parti.
 *
 * Composants réels, client de l'API simulé, crochets simulés pour jouer les gestes (la suite n'a pas de navigateur).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item, Proposal } from '../../src/core/contracts/entities';
import type { ProjectContext } from '../../src/renderer/features/types';
import { elements, find, renderWith, type FakeHooks, type ReactElement } from '../fixtures/tableau-blanc/crochets';

const { fake, client, query, watched } = await vi.hoisted(async () => ({
  fake: (await import('../fixtures/tableau-blanc/crochets')).makeFakeHooks() as FakeHooks,
  client: { calls: [] as { method: string; params: unknown }[], answer: (_method: string, _params?: unknown): unknown => [] },
  query: { results: [] as unknown[], index: 0, pending: [] as Promise<void>[] },
  watched: [] as ((projectId: string) => unknown)[],
}));

vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  const either = <K extends 'useState' | 'useRef' | 'useMemo' | 'useEffect'>(name: K) =>
    ((...args: unknown[]) => (fake.on ? (fake[name] as (...a: unknown[]) => unknown)(...args) : (real[name] as (...a: unknown[]) => unknown)(...args))) as never;
  return { ...real, useState: either('useState'), useRef: either('useRef'), useMemo: either('useMemo'), useEffect: either('useEffect'), useSyncExternalStore: ((...args: unknown[]) => (fake.on ? (args[1] as () => unknown)() : (real.useSyncExternalStore as (...a: unknown[]) => unknown)(...args))) as never, useId: () => 'id' };
});
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (method: string, params?: unknown) => {
    client.calls.push({ method, params });
    return client.answer(method, params);
  },
}));
// Premier rendu : chaque lecture est lancée ; rendus suivants : chacune rend son résultat, dans le même ordre.
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => Promise<unknown>) => {
    const i = query.index++;
    if (i in query.results) return { data: query.results[i], error: null, loading: false, reload: () => undefined };
    query.pending.push(fn().then((r) => void (query.results[i] = r)));
    return { data: undefined, error: null, loading: true, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/components/toast', async (orig) => ({ ...(await orig<object>()), useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/shell/navigation', async (orig) => ({ ...(await orig<object>()), useNavigation: () => ({ navigate: () => undefined }) }));
vi.mock('../../src/renderer/features/providers/AssistantConversation', () => ({ AssistantConversation: () => null }));
vi.mock('../../src/renderer/features/projects/status-repeat/StatusRepeatWatcher', () => ({
  StatusRepeatWatcher: ({ defOf }: { defOf: (projectId: string) => unknown }) => {
    watched.push(defOf);
    return null;
  },
}));

const { ProposalRow } = await import('../../src/renderer/features/projects/ProposalsTab');
const { AssistantsTab, ProposalCard } = await import('../../src/renderer/features/providers/AssistantsTab');
const { AssistantPage } = await import('../../src/renderer/features/providers/AssistantPage');
const { AssistantCard } = await import('../../src/renderer/features/meetings/ReviewPanel');
const { MeetingProposalsPanel } = await import('../../src/renderer/features/providers/MeetingProposalsPanel');
const { subscribeStatusReached } = await import('../../src/renderer/features/projects/status-repeat/status-events');
const { appProposalExcerpt, ASK_PROPOSAL_EXCERPT_PREFIX } = await import('../../src/core/providers/ask-proposals');

const definition = {
  objectTypes: [
    { key: 'action', label: 'Action', titleLabel: 'Intitulé', traits: ['action'], workflow: 'w', fields: [{ key: 'responsable', label: 'Responsable', type: 'text', required: true }] },
    { key: 'reunion', label: 'Réunion', titleLabel: 'Intitulé', traits: ['meeting'], fields: [] },
  ],
  workflows: [{ key: 'w', initial: 'a_faire', states: [{ key: 'a_faire', label: 'À faire', category: 'todo' }, { key: 'terminee', label: 'Terminée', category: 'done' }], transitions: [{ from: ['a_faire'], to: 'terminee', label: 'Terminer' }] }],
  relationTypes: [],
  views: [],
};
const item = { id: 'i1', projectId: 'p', ref: 'A-1', typeKey: 'action', title: 'Relancer le fournisseur', state: 'a_faire', fields: { responsable: 'Dominique' }, deletedAt: null, rev: 4 } as unknown as Item;
const ctx = (over: Record<string, unknown> = {}) => ({ project: { id: 'p', name: 'Projet', status: 'active', ...over }, method: { definition }, items: [item], openItem: () => undefined }) as unknown as ProjectContext;
const proposal = (over: Record<string, unknown>): Proposal =>
  ({
    ...{ id: 'x', projectId: 'p', kind: 'create', status: 'pending', targetTypeKey: 'action', targetItemId: null, payload: { title: 'Relancer le fournisseur', fields: {} } },
    ...{ expected: null, stale: false, toState: null, sourceKind: 'ai', sourceId: null, sourceLabel: null, sourceExcerpt: null, createdBy: 'Camille', createdAt: '2031-01-20T10:00:00.000Z' },
    ...over,
  }) as unknown as Proposal;
const done = (over: Record<string, unknown> = {}) =>
  proposal({ kind: 'transition', targetItemId: 'i1', toState: 'terminee', expected: { state: 'a_faire' }, sourceExcerpt: `${ASK_PROPOSAL_EXCERPT_PREFIX} : le compte rendu le dit.`, ...over });
const noop = () => undefined;

const settle = async () => {
  await Promise.all(query.pending);
  await new Promise((r) => setTimeout(r, 0));
  query.index = 0;
};
/** Rendu, lectures faites, second rendu. */
const read = async (element: Parameters<typeof renderToStaticMarkup>[0]) => {
  renderToStaticMarkup(element);
  await settle();
  return renderToStaticMarkup(element);
};
/** Un composant joué avec ses gestes : `view()` le rend de nouveau. */
const playing = async <P,>(component: (p: P) => unknown, props: P): Promise<() => ReactElement> => {
  const view = () => {
    query.index = 0;
    return renderWith(fake, component as never, props);
  };
  view();
  await settle();
  return view;
};
const click = (el: ReactElement<never>) => (el.props as unknown as { onClick: () => void }).onClick();
const button = (view: ReactElement, label: string) => elements(view).find((e) => String(e.props.children) === label || e.props['aria-label'] === label)! as never;

beforeEach(() => {
  fake.reset();
  client.calls.length = 0;
  client.answer = () => [];
  watched.length = 0;
  Object.assign(query, { results: [], index: 0, pending: [] });
});

describe('liste du bas de l’onglet « Assistant IA » (assistant-1, assistant-22)', () => {
  const list = (p: Proposal[], c = ctx()) => {
    client.answer = (method) => (method === 'proposals.list' ? p : method === 'items.availableTransitions' ? [{ to: 'terminee', label: 'Terminer', allowed: true, reasons: [] }] : []);
    return read(createElement(AssistantsTab, { ctx: c }));
  };

  it('un changement de statut y est montré comme tel : statut de départ et visé, sans doublon avec l’élément lui-même', async () => {
    const html = await list([done({ payload: { title: item.title, fields: {} } })]);
    expect(html).toContain('data-testid="proposal-transition"');
    expect(html).toContain('<strong>À faire</strong> →');
    expect(html).toContain('Pourquoi, selon l’assistant : le compte rendu le dit.');
    expect(html).not.toContain('Doublon possible');
  });

  it('une modification y montre l’avant et l’après', async () => {
    const html = await list([done({ kind: 'update', toState: null, expected: { fields: { responsable: 'Dominique' } }, payload: { title: item.title, fields: { responsable: 'Camille' } } })]);
    expect(html).toContain('data-testid="proposal-changes"');
    expect(html).toContain('<td>Dominique</td><td>Camille</td>');
    expect(html).not.toContain('Doublon possible');
  });

  it('projet clos : ni « Accepter » ni « Rejeter », la raison à la place', async () => {
    const c = ctx({ status: 'closed' });
    const html = await list([proposal({ payload: { title: 'Réserver la salle', fields: { responsable: 'Camille' } } })], c);
    expect(html).toContain('data-testid="proposal-read-only"');
    expect(html).not.toMatch(/>(Accepter|Valider|Rejeter)</);
  });

  it('création née d’une conversation : le doublon d’un élément est signalé, et demande un second geste', async () => {
    const p = proposal({ sourceExcerpt: `${ASK_PROPOSAL_EXCERPT_PREFIX} : raison.`, payload: { title: item.title, fields: { responsable: 'Camille' } } });
    const view = await playing(ProposalRow, { p, ctx: ctx(), onDone: noop, pending: [p] });
    const accept = 'Accepter la proposition — Relancer le fournisseur';
    click(button(view(), accept));
    await settle();
    expect(client.calls.map((c) => c.method)).not.toContain('proposals.accept');
    client.answer = () => ({ item });
    click(button(view(), accept));
    await settle();
    expect(client.calls.at(-1)).toMatchObject({ method: 'proposals.accept', params: { id: 'x', note: 'Acceptée après vérification de 1 alerte' } });
  });
});

describe('champs obligatoires vides (assistant-6)', () => {
  const p = proposal({ payload: { title: 'Réserver la salle', fields: {} } });

  it.each([
    ['conversation et « Propositions »', ProposalRow, proposal({ sourceExcerpt: `${ASK_PROPOSAL_EXCERPT_PREFIX} : raison.`, payload: p.payload })],
    ['carte de « Réunion — actions »', ProposalCard, p],
  ])('%s : le champ est demandé, « Accepter » attend la réponse', (_where, component, shown) => {
    const html = renderToStaticMarkup(createElement(component as typeof ProposalCard, { p: shown, ctx: ctx(), onDone: noop }));
    expect(html).toContain('À remplir avant d’accepter');
    expect(html).toContain('Responsable');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Accepter</);
  });

  it('la réponse part avec l’acceptation', async () => {
    client.answer = () => ({ item });
    const view = await playing(ProposalCard, { p, ctx: ctx(), onDone: noop });
    const asked = elements(view()).find((e) => 'answers' in e.props)!.props.answers as { set: (k: string, v: string) => void };
    asked.set('responsable', 'Dominique');
    const controls = elements(view()).find((e) => 'onConfirm' in e.props)!.props as unknown as { incomplete: boolean; onConfirm: () => void };
    expect(controls.incomplete).toBe(false);
    controls.onConfirm();
    await settle();
    expect(client.calls.at(-1)).toEqual({ method: 'proposals.accept', params: { id: 'x', overrides: { fields: { responsable: 'Dominique' } } } });
  });

  it('une proposition complète ne demande rien et n’envoie aucune correction', async () => {
    client.answer = () => ({ item });
    const view = await playing(ProposalCard, { p: proposal({ payload: { title: 'Réserver la salle', fields: { responsable: 'Camille' } } }), ctx: ctx(), onDone: noop });
    (elements(view()).find((e) => 'onConfirm' in e.props)!.props as unknown as { onConfirm: () => void }).onConfirm();
    await settle();
    expect(client.calls.at(-1)).toEqual({ method: 'proposals.accept', params: { id: 'x' } });
  });
});

describe('action répétée (assistant-13)', () => {
  it('accepter un changement de statut l’annonce comme les autres écrans', async () => {
    const seen: unknown[] = [];
    const stop = subscribeStatusReached((e) => void seen.push(e));
    client.answer = (method) => (method === 'items.availableTransitions' ? [{ to: 'terminee', label: 'Terminer', allowed: true, reasons: [] }] : { item: { ...item, state: 'terminee' } });
    const view = await playing(ProposalRow, { p: done({ payload: { title: item.title, fields: {} } }), ctx: ctx(), onDone: noop });
    click(button(view(), 'Accepter la proposition — A-1 « Relancer le fournisseur »'));
    await settle();
    stop();
    expect(seen).toEqual([expect.objectContaining({ projectId: 'p', itemId: 'i1', state: 'terminee' })]);
  });

  it('rubrique « Assistant IA », « Un projet » : la suite d’une action répétée y est créée aussi', async () => {
    const connection = { id: 'c', label: 'Assistant', provider: 'openai', capability: 'llm', enabled: true, consent: { assistants: ['project'] } };
    client.answer = (method) => (method === 'providers.list' ? [connection] : method === 'projects.list' ? [{ id: 'p', name: 'Projet', status: 'active' }] : method === 'projects.get' ? { project: { id: 'p' }, method: { definition } } : []);
    const page = await playing(AssistantPage, {});
    const chooser = elements(page()).find((e) => typeof e.type === 'function' && 'onConsentChanged' in e.props)!;
    fake.reset();
    const ask = () => renderWith(fake, chooser.type as never, chooser.props as never);
    const radio = elements(ask()).filter((e) => e.props.type === 'radio')[1]!;
    (radio.props.onChange as () => void)();
    const project = elements(ask()).find((e) => typeof e.type === 'function' && 'connections' in e.props)!;
    Object.assign(query, { results: [], index: 0, pending: [] });
    const element = createElement(project.type as never, project.props as never);
    renderToStaticMarkup(element);
    await settle();
    renderToStaticMarkup(element);
    await settle();
    expect(watched.length).toBeGreaterThan(0);
    // La seconde lecture (détail du projet choisi) dépend de la première : une fois lue, la méthode du projet est rendue.
    Object.assign(query, { results: [[{ id: 'p', name: 'Projet', status: 'active' }], { project: { id: 'p' }, method: { definition } }, { projectId: 'p', rows: [] }], index: 0 });
    renderToStaticMarkup(element);
    expect(watched.at(-1)!('p')).toBe(definition);
    expect(watched.at(-1)!('autre')).toBeNull();
  });
});

describe('texte d’un courriel dans une proposition (D-1398)', () => {
  it('long : son début, le reste à la demande ; court : montré tel quel', () => {
    const shown = (value: string) => renderToStaticMarkup(createElement(ProposalRow, { p: proposal({ sourceKind: 'mail', payload: { title: 'Devis', fields: { responsable: value } } }), ctx: ctx(), onDone: noop }));
    expect(shown('Camille')).not.toContain('proposal-long');
    const long = `Courriel de Camille\n\n${'Le devis révisé. '.repeat(40)}Fin.`;
    const html = shown(long);
    expect(html).toMatch(/<details class="proposal-long"><summary>Courriel de Camille[^<]*… <span class="proposal-long-act">Tout lire<\/span><\/summary>/);
    expect(html).toContain('Le devis révisé. Fin.</p></details>');
    expect(html).not.toContain('<details class="proposal-long" open');
  });
});

describe('phrases d’une proposition (assistant-17, assistant-24, assistant-25, G-assistant-3)', () => {
  it('raisons d’un blocage : un point à la fin, jamais deux de suite', async () => {
    client.answer = () => [{ to: 'terminee', label: 'Terminer', allowed: false, reasons: ['Le champ « Date » est vide.', 'Il manque un accord.'] }];
    const view = await playing(ProposalRow, { p: done({ payload: { title: item.title, fields: {} } }), ctx: ctx(), onDone: noop });
    const text = renderToStaticMarkup(find(view(), 'data-testid', 'proposal-blocked') as never);
    expect(text).toContain('Changement de statut actuellement bloqué : Le champ « Date » est vide ; Il manque un accord. La proposition ne peut');
  });

  const trace = (quote: string) => `Partie 1 — Passage retrouvé dans la partie 1 envoyée (caractères 12 à 60, SHA-256 ${'a'.repeat(64)}), à interpréter : « ${quote} »`;

  it.each([
    ['onglet « Assistant IA »', (p: Proposal) => createElement(ProposalCard, { p, ctx: ctx(), onDone: noop })],
    ['rubrique « Propositions »', (p: Proposal) => createElement(ProposalRow, { p, ctx: ctx(), onDone: noop })],
    ['écran de la réunion', (p: Proposal) => createElement(AssistantCard, { p, ctx: ctx(), pending: [] })],
  ])('%s : le passage cité d’abord, l’empreinte sous « Détails »', (_where, card) => {
    const html = renderToStaticMarkup(card(proposal({ payload: { title: 'Réserver la salle', fields: {} }, sourceExcerpt: trace('Camille réserve la salle.') })));
    expect(html).toContain('Passage du compte rendu : « Camille réserve la salle. »');
    const [before, after] = html.split('<summary>Détails</summary>');
    expect(before).not.toContain('SHA-256');
    expect(after).toContain('SHA-256');
  });

  it('déposée par l’application Claude (D-1141) : qui propose, pourquoi, et rien sans vous', () => {
    const p = proposal({ payload: { title: 'Réserver la salle', fields: {} }, onlyHere: true, sourceLabel: 'Application Claude', sourceExcerpt: appProposalExcerpt('claude', 'La réunion approche.') });
    const html = renderToStaticMarkup(createElement(ProposalRow, { p, ctx: ctx(), onDone: noop }));
    expect(html).toContain('Pourquoi, selon Claude : La réunion approche.');
    expect(html).toContain('Proposé depuis l’application Claude. Vérifiez avant de valider : rien n’est appliqué sans vous.');
    expect(html).toContain('Déposée par Claude le');
    expect(html).not.toContain('Proposée par Camille');
    // Projet clôturé : elle se refuse encore, sans pouvoir s'accepter.
    const clos = renderToStaticMarkup(createElement(ProposalRow, { p, ctx: ctx({ status: 'closed' }), onDone: noop }));
    expect(clos).toMatch(/>Rejeter</);
    expect(clos).not.toMatch(/>Accepter</);
  });

  it('les mêmes mots pour décider : « Accepter » et « Rejeter », avec l’endroit exact du rejet', async () => {
    const p = proposal({ sourceId: 'r1', payload: { title: 'Réserver la salle', fields: { responsable: 'Camille' } } });
    const review = renderToStaticMarkup(createElement(AssistantCard, { p, ctx: ctx(), pending: [] }));
    expect(review).toMatch(/>Accepter</);
    expect(review).toMatch(/>Rejeter</);
    expect(review).not.toMatch(/[ÉEée]cart/);
    expect(renderToStaticMarkup(createElement(AssistantCard, { p: { ...p, status: 'rejected' } as Proposal, ctx: ctx(), pending: [] }))).toContain('Rejetée par');
    client.answer = (method) => (method === 'proposals.list' ? [p] : []);
    const panel = await playing(MeetingProposalsPanel, { ctx: { project: ctx(), meetingId: 'r1', category: null, editable: true } } as never);
    const card = elements(panel()).find((e) => e.type === ProposalCard)!;
    fake.reset();
    const controls = elements(renderWith(fake, ProposalCard as never, card.props as never)).find((e) => 'onReject' in e.props)!.props as unknown as { onReject: () => void };
    controls.onReject();
    await settle();
    expect(client.calls.at(-1)).toEqual({ method: 'proposals.reject', params: { id: 'x', note: 'Rejetée depuis l’écran de la réunion' } });
  });

  it('rejet depuis l’onglet : la note nomme l’onglet « Assistant IA » (G-assistant-11)', async () => {
    const view = await playing(ProposalCard, { p: proposal({}), ctx: ctx(), onDone: noop });
    (elements(view()).find((e) => 'onReject' in e.props)!.props as unknown as { onReject: () => void }).onReject();
    await settle();
    expect(client.calls.at(-1)).toEqual({ method: 'proposals.reject', params: { id: 'x', note: 'Rejetée depuis l’onglet « Assistant IA »' } });
  });
});

describe('« Envois » (assistant-9)', () => {
  const ask = (over: Record<string, unknown>) => ({
    ...{ id: 'q', configId: 'c', configLabel: 'Ma connexion', projectId: 'p', assistant: 'project', task: 'project.question', at: '2031-01-22T10:00:00.000Z', by: 'Dominique' },
    ...{ destination: 'api.exemple.invalid', model: 'modele-b', outcome: 'answered', errorKind: null, counts: { sentChars: 1200, warnings: 0, proposals: 0 }, ...over },
  });
  const meeting = { id: 'm', at: '2031-01-21T10:00:00.000Z', by: 'Camille', configLabel: 'Ma connexion', model: 'modele-a', destination: 'api.exemple.invalid', sentChars: 400, outcome: 'completed', proposalIds: ['x', 'y'], warnings: [] };

  it('les questions posées sur le projet y sont, avec auteur, modèle et destination, la plus récente d’abord', async () => {
    client.answer = (method) => (method === 'providers.runs' ? [meeting] : method === 'providers.askRuns' ? [ask({}), ask({ id: 'q2', outcome: 'failed', errorKind: 'cancelled', at: '2031-01-20T10:00:00.000Z' })] : []);
    const html = await read(createElement(AssistantsTab, { ctx: ctx() }));
    const rows = [...html.slice(html.indexOf('<h2>Envois</h2>')).matchAll(/<tr><td>.*?<\/tr>/g)].map((m) => m[0]);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain('Dominique');
    expect(rows[0]).toContain('Question sur le projet');
    expect(rows[0]).toContain('(modele-b)');
    expect(rows[0]).toContain('api.exemple.invalid');
    expect(rows[0]).toContain('1200 caractères');
    expect(rows[1]).toContain('2 propositions');
    expect(rows[2]).not.toContain('Réponse reçue');
    expect(client.calls.find((c) => c.method === 'providers.askRuns')!.params).toEqual({ projectId: 'p' });
  });

  it('« Tous mes projets » : ses envois se lisent dans la rubrique, même sans connexion prête ; rien tant que rien n’est parti', async () => {
    client.answer = (method) => (method === 'providers.askRuns' ? [ask({ projectId: null, assistant: 'portfolio', task: 'portfolio.question' })] : []);
    const html = await read(createElement(AssistantPage));
    expect(html).toContain('<h2>Envois de « Tous mes projets »</h2>');
    expect(html).toContain('Question sur tous les projets');
    expect(client.calls.find((c) => c.method === 'providers.askRuns')!.params).toEqual({ assistant: 'portfolio' });
    client.answer = () => [];
    Object.assign(query, { results: [], index: 0, pending: [] });
    expect(await read(createElement(AssistantPage))).not.toContain('Envois de');
  });
});
