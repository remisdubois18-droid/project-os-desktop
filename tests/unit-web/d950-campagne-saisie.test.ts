/**
 * D-950, D-951 — la fenêtre « Dérouler les tests » pendant qu'un collègue écrit : le test montré ne change pas seul, un constat changé ailleurs
 * n'est pas remplacé sans accord, la saisie de l'anomalie survit aux allers et retours. Écran réel joué sans navigateur (`helpers/ecran-joue.ts`).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { findWorkflow } from '../../src/core/domain/method-model';
import { phasesMethod } from '../../src/core/methods/builtin';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { elements, type ReactElement } from '../fixtures/tableau-blanc/crochets';
import { playScreen } from '../helpers/ecran-joue';

const calls: { method: string; params: { id: string; fields?: FieldValues; to?: string; title?: string } }[] = [];
let store: Item[] = [];
vi.mock('react', async (orig) => (await import('../helpers/ecran-joue')).playedReact({ ...(await orig<typeof import('react')>()), useContext: () => null }));
vi.mock('../../src/renderer/components/people-context', async (orig) => ({ ...(await orig<object>()), usePeople: () => [{ name: 'Camille', self: true }] }));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  withBatch: (fn: (call: unknown) => unknown) =>
    fn(async (method: string, params: { id: string; fields?: FieldValues; to?: string }) => {
      calls.push({ method, params });
      const was = store.find((i) => i.id === params.id) ?? store[0]!;
      const next = { ...was, rev: was.rev + 1, fields: { ...was.fields, ...params.fields }, state: params.to ?? was.state };
      if (method !== 'items.create') store = store.map((i) => (i.id === was.id ? next : i));
      return next;
    }),
}));
const { CampaignRun } = await import('../../src/renderer/features/quality/CampaignRun');

const item = (id: string, typeKey: string, state: string, fields: FieldValues = {}): Item =>
  ({ id, projectId: 'p', typeKey, ref: id.toUpperCase(), title: `Titre ${id}`, state, fields, phase: null, rev: 1, deletedAt: null, createdBy: 'Camille' }) as unknown as Item;

beforeEach(() => {
  calls.length = 0;
  store = [
    item('c1', 'campagne', 'preparee'),
    item('t1', 'cas_de_test', 'pret'),
    item('t2', 'cas_de_test', 'pret'),
    item('e1', 'execution', 'a_executer', { cas_de_test: 't1', campagne: 'c1' }),
    item('e2', 'execution', 'a_executer', { cas_de_test: 't2', campagne: 'c1' }),
  ];
});

function open(def: MethodDefinition = phasesMethod) {
  const ctx = { method: { definition: def }, items: store, project: { id: 'p', status: 'active' }, openItem: () => undefined };
  const props = { ctx, config: resolveQualityConfig(def).config!, request: { campaignId: 'c1' }, onClose: () => undefined };
  const s = playScreen(CampaignRun, props, ['RunField', 'FailureForm']);
  const all = (): ReactElement[] => s.render().flatMap((e) => ('footer' in e.props ? [e, ...elements(e.props.footer as never)] : [e]));
  const text = (n: unknown): string => (Array.isArray(n) ? n.map(text).join('') : typeof n === 'string' || typeof n === 'number' ? String(n) : n && typeof n === 'object' && 'props' in n ? text((n as ReactElement).props.children) : '');
  const button = (label: string) => all().find((e) => 'onClick' in e.props && text(e.props.children).trim() === label);
  const field = (id: string) => all().find((e) => e.props.id === id && 'onChange' in e.props);
  return {
    title: () => text(all().find((e) => e.type === 'h3')!.props.children),
    text: () => all().filter((e) => e.type === 'p' || e.type === 'span').map((e) => text(e.props.children)).join('\n'),
    error: () => (all().find((e) => 'error' in e.props && e.props.title)?.props.error as Error | null)?.message ?? null,
    button,
    field,
    fill: (id: string, v: unknown) => (field(id)!.props.onChange as (v: unknown) => void)(v),
    click: async (label: string) => {
      const b = button(label);
      if (!b) throw new Error(`Bouton introuvable : ${label}`);
      (b.props.onClick as (e: object) => void)({ detail: 1 });
      await s.settle();
    },
    send: async () => {
      (all().find((e) => e.type === 'form')!.props.onSubmit as (e: object) => void)({ preventDefault: () => undefined });
      await s.settle();
    },
    /** Un collègue écrit ; la page relit ses éléments. */
    elsewhere: (id: string, change: Partial<Item>) => {
      store = store.map((i) => (i.id === id ? { ...i, ...change, rev: i.rev + 1, fields: { ...i.fields, ...change.fields } } : i));
      ctx.items = store;
    },
  };
}
const edited = (change: (def: MethodDefinition) => void): MethodDefinition => {
  const def = structuredClone(phasesMethod) as MethodDefinition;
  change(def);
  return def;
};

describe('un collègue écrit pendant la saisie', () => {
  it('noté ailleurs, le test montré reste le même : « Réussi » ne tombe pas sur le suivant', () => {
    const s = open();
    expect(s.title()).toBe('T1 — Titre t1');
    s.elsewhere('e1', { state: 'reussie' });
    expect(s.title()).toBe('T1 — Titre t1');
    expect(s.button('Réussi et suivant')).toBeUndefined();
  });

  it('constat changé ailleurs : rien n’est écrit sans choix ; chaque choix est respecté', async () => {
    for (const [choice, kept] of [['Garder ma saisie', 'Page blanche'], ['Prendre la version à jour', 'Erreur 500']] as const) {
      const s = open();
      calls.length = 0;
      s.fill('run-resultat_obtenu', 'Page blanche');
      s.elsewhere('e1', { fields: { resultat_obtenu: 'Erreur 500' } });
      await s.click('Réussi et suivant');
      expect(s.error()).toBe('Choisissez d’abord la valeur à garder.');
      expect(calls).toEqual([]);
      expect(s.text()).toContain('version à jour « Erreur 500 », votre saisie « Page blanche »');
      await s.click(choice);
      expect(s.field('run-resultat_obtenu')!.props.value).toBe(kept);
      await s.click('Réussi et suivant');
      expect(store.find((i) => i.id === 'e1')).toMatchObject({ state: 'reussie', fields: { resultat_obtenu: kept } });
      store = store.map((i) => (i.id === 'e1' ? { ...i, state: 'a_executer', fields: { cas_de_test: 't1', campagne: 'c1' } } : i));
    }
  });

  it('noté ailleurs pendant « En échec… » : refus dit, saisie gardée', async () => {
    const s = open();
    await s.click('En échec…');
    s.fill('run-resultat_obtenu', 'Page blanche');
    s.elsewhere('e1', { state: 'reussie' });
    await s.send();
    expect(s.error()).toContain('a changé depuis');
    expect(calls).toEqual([]);
    expect(s.field('run-resultat_obtenu')!.props.value).toBe('Page blanche');
  });
});

describe('saisie', () => {
  it('l’anomalie corrigée survit à « Revenir au résultat » et à un autre test', async () => {
    const s = open();
    await s.click('En échec…');
    s.fill('run-resultat_obtenu', 'Page blanche');
    (s.field('run-anomaly-title')!.props.onChange as (e: object) => void)({ target: { value: 'Accueil vide' } });
    s.fill('run-anomaly-gravite', 'majeure');
    await s.click('Revenir au résultat');
    await s.click('Passer ce test');
    expect(s.title()).toBe('T2 — Titre t2');
    await s.click('Passer ce test');
    await s.click('En échec…');
    expect(s.field('run-anomaly-title')!.props.value).toBe('Accueil vide');
    expect(s.field('run-anomaly-gravite')!.props.value).toBe('majeure');
    await s.send();
    expect(calls.map((c) => c.method)).toEqual(['items.update', 'items.transition', 'items.create']);
    expect(calls[2]!.params).toMatchObject({ title: 'Accueil vide', fields: { gravite: 'majeure', execution: 'e1' } });
  });

  it('testeur proposé, puis vidé : il reste vide, et rien n’est écrit à sa place', async () => {
    const s = open();
    expect(s.field('run-testeur')!.props.value).toBe('Camille');
    s.fill('run-testeur', '');
    expect(s.field('run-testeur')!.props.value ?? '').toBe('');
    await s.click('Réussi et suivant');
    expect(calls.map((c) => c.method)).toEqual(['items.transition']);
  });

  it('le testeur d’un test relu n’est pas proposé pour les suivants', async () => {
    store = store.map((i) => (i.id === 'e1' ? { ...i, fields: { ...i.fields, testeur: 'Bruno' } } : i));
    const s = open();
    await s.click('Réussi et suivant');
    expect(s.title()).toBe('T2 — Titre t2');
    expect(s.field('run-testeur')!.props.value).toBe('Camille');
  });

  it('commentaire exigé pour l’échec : demandé dans l’écran d’échec', async () => {
    const def = edited((d) => {
      for (const t of findWorkflow(d, 'execution')!.transitions ?? []) if (t.to === 'en_echec') t.commentRequired = true;
    });
    const s = open(def);
    await s.click('En échec…');
    s.fill('run-resultat_obtenu', 'Page blanche');
    (s.field('run-comment')!.props.onChange as (e: object) => void)({ target: { value: 'Vu deux fois' } });
    await s.send();
    expect(calls.find((c) => c.method === 'items.transition')!.params).toMatchObject({ to: 'en_echec', comment: 'Vu deux fois' });
  });

  it('état intermédiaire : le passage est offert avec les champs du test, et la saisie part avec lui', async () => {
    const def = edited((d) => {
      const w = findWorkflow(d, 'execution')!;
      w.states.push({ key: 'en_cours', label: 'En cours', category: 'active' });
      w.transitions = [
        { from: ['a_executer'], to: 'en_cours', conditions: [{ op: 'filled', field: 'testeur' }] },
        { from: ['en_cours'], to: 'reussie' },
      ];
    });
    const s = open(def);
    expect(s.text()).toContain('La méthode demande d’abord « En cours ».');
    expect(s.field('run-testeur')!.props.value).toBe('Camille');
    await s.click('En cours');
    expect(calls.map((c) => c.params.fields ?? c.params.to)).toEqual([{ testeur: 'Camille' }, 'en_cours']);
    expect(s.title()).toBe('T1 — Titre t1');
    expect(s.button('Réussi et suivant')).toBeDefined();
  });
});
