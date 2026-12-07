/**
 * Mandat D-288, lot 1, tranche L1-B — réunion de lancement créée une seule fois, au niveau de l'assistant de création.
 *
 * Faux client (sans jsdom) : `createStarterItems` est la boucle d'envoi de l'étape « Éléments de départ » de
 * `NewProjectWizard.tsx`. Une réunion prévue dans une autre étape que l'étape courante part en **un** appel
 * (`meetings.schedule` avec `phase`) ; aucune modification après coup. Panne simulée de la création de la réunion : rien
 * n'est créé, « Réessayer » ne renvoie que la réunion, une fois ; les éléments déjà créés ne sont pas renvoyés. Double clic
 * (deux lancements dans le même instant) : un seul envoi. Le parcours d'écran réel est `tests/e2e/mandat-l1-reunion-unique.spec.ts`.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STARTER_MODULE_ID, type MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod_1_0_0 } from '../../src/core/methods/builtin';
import { starterItems, starterRequest } from '../../src/core/studio/starter-items';
import wizardSource from '../../src/renderer/features/projects/NewProjectWizard.tsx?raw';

/** Appels reçus par le faux client ; `failNext` : méthodes dont le prochain appel échoue (panne simulée). */
const S = vi.hoisted(() => ({ calls: [] as { method: string; params: Record<string, unknown> }[], failNext: new Set<string>(), gate: null as Promise<void> | null }));

vi.mock('../../src/renderer/api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/renderer/api/client')>();
  return (await import('../helpers/client-pin-mock')).withPinned({
    ...real,
    call: async (method: string, params: Record<string, unknown>) => {
      S.calls.push({ method, params });
      if (S.gate) await S.gate;
      if (S.failNext.delete(method)) throw new real.ApiError('INTERNAL', 'Panne simulée.');
      // Tranche L1-B2 : une panne INTERNAL est incertaine (le service relit la réunion après l'écriture) ; le nouvel essai relit la
      // liste avant de planifier de nouveau (retouche de la coordination à l'intégration).
      if (method === 'meetings.list') return [];
      return method === 'meetings.schedule' ? { meeting: { id: `m-${S.calls.length}`, rev: 1, phase: params.phase ?? 'cadrage' } } : { id: `i-${S.calls.length}` };
    },
  });
});

const { createStarterItems } = await import('../../src/renderer/features/projects/NewProjectWizard');

const def: MethodDefinition = {
  ...structuredClone(phasesMethod_1_0_0),
  key: 'user.lancement',
  version: '1.0.0',
  name: 'Lancement fictif',
  modules: {
    ...(phasesMethod_1_0_0.modules ?? {}),
    [STARTER_MODULE_ID]: {
      items: [
        { key: 'note', typeKey: 'livrable', title: 'Note de cadrage', phase: 'cadrage' },
        { key: 'lancement', typeKey: 'reunion', title: 'Réunion de lancement', phase: 'realisation' },
      ],
    },
  },
};
const items = starterItems(def);
const asked = { lancement: { date_reunion: '2026-12-15' } };
const schedules = () => S.calls.filter((c) => c.method === 'meetings.schedule');

beforeEach(() => {
  S.calls = [];
  S.failNext = new Set();
  S.gate = null;
});

describe('L1-B : l’assistant crée la réunion de départ en un seul appel, dans son étape', () => {
  it('`starterRequest` donne l’étape à `meetings.schedule` (plus de rattachement à faire après coup)', () => {
    const req = starterRequest(def, items[1]!, 'p1', asked.lancement);
    expect(req.method).toBe('meetings.schedule');
    expect(req.params).toMatchObject({ phase: 'realisation', date: '2026-12-15', title: 'Réunion de lancement' });
  });

  it('un seul appel par élément : la réunion part avec son étape, jamais de `items.update`', async () => {
    const out = await createStarterItems({ def, projectId: 'p1', pending: items, asked, outcomes: {}, running: { current: false } });
    expect(out).toEqual({ note: { ok: true }, lancement: { ok: true } });
    expect(S.calls.map((c) => c.method)).toEqual(['items.create', 'meetings.schedule']);
    expect(schedules()[0]!.params).toMatchObject({ projectId: 'p1', phase: 'realisation' });
  });

  it('panne simulée de la création de la réunion, puis « Réessayer » : la réunion est envoyée une seule fois de plus, la note jamais renvoyée', async () => {
    S.failNext.add('meetings.schedule');
    const progress: Record<string, unknown>[] = [];
    const first = await createStarterItems({ def, projectId: 'p1', pending: items, asked, outcomes: {}, running: { current: false }, onProgress: (o) => progress.push(o) });
    expect(first).toMatchObject({ note: { ok: true }, lancement: { ok: false, message: 'Panne simulée.' } });
    expect(progress).toHaveLength(2);
    // « Réessayer les éléments en échec » : mêmes éléments cochés, résultats gardés.
    const retry = await createStarterItems({ def, projectId: 'p1', pending: items, asked, outcomes: first!, running: { current: false } });
    expect(retry).toEqual({ note: { ok: true }, lancement: { ok: true } });
    expect(S.calls.map((c) => c.method)).toEqual(['items.create', 'meetings.schedule', 'meetings.list', 'meetings.schedule']);
    expect(S.calls.filter((c) => c.method === 'items.create')).toHaveLength(1);
    expect(S.calls.some((c) => c.method === 'items.update')).toBe(false);
  });

  it('double clic (deux lancements dans le même instant) : le second est ignoré, un seul envoi', async () => {
    let open!: () => void;
    S.gate = new Promise<void>((r) => (open = r));
    const running = { current: false };
    const a = createStarterItems({ def, projectId: 'p1', pending: [items[1]!], asked, outcomes: {}, running });
    const b = createStarterItems({ def, projectId: 'p1', pending: [items[1]!], asked, outcomes: {}, running });
    // Le second lancement doit rendre la main sans attendre la porte (`null` dès les microtâches). On ne l'attend donc pas
    // seul : course contre un minuteur nul, puis la porte est ouverte avant toute assertion. Sans garde, `b` envoie lui
    // aussi et reste bloqué à la porte : échec d'assertion net (« en attente » au lieu de `null`), pas un dépassement de délai.
    const second = await Promise.race([b, new Promise((r) => setTimeout(r, 0, 'en attente'))]);
    open();
    const [first] = await Promise.all([a, b]);
    expect(second).toBeNull();
    expect(first).toEqual({ lancement: { ok: true } });
    expect(schedules()).toHaveLength(1);
    expect(running.current).toBe(false);
    // Garde relâchée après un échec aussi : l'essai suivant part.
    S.failNext.add('meetings.schedule');
    await createStarterItems({ def, projectId: 'p1', pending: [items[1]!], asked, outcomes: {}, running });
    expect(running.current).toBe(false);
  });

  it('l’étape de l’assistant passe par cette boucle et par sa garde ; aucun rattachement par `items.update`', () => {
    const code = wizardSource.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(code).not.toContain("'items.update'");
    expect(code).toContain('await createStarterItems({ def, projectId, pending, asked, outcomes, running, onProgress: setOutcomes })');
    expect(code).toMatch(/const createChecked = async \(\) => \{\s*if \(running\.current\) return;/);
  });
});
