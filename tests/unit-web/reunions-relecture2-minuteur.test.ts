/**
 * Relecture des réunions : le minuteur du point mesure l'heure réelle, même si l'écran bat en retard (fenêtre réduite, poste occupé ou en
 * veille). Console réelle jouée sans navigateur (`helpers/ecran-joue.ts`), horloge simulée.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { playScreen } from '../helpers/ecran-joue';

vi.mock('react', async (orig) => (await import('../helpers/ecran-joue')).playedReact({ ...(await orig<typeof import('react')>()), useContext: () => null }));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: async () => ({}) }));
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: undefined, failed: false, error: null, loading: false, reload: () => undefined }) }));

const { readSeance, SessionConsole } = await import('../../src/renderer/features/meetings/SessionConsole');

const store = new Map<string, string>();
(globalThis as unknown as { window: object }).window = {
  addEventListener: () => undefined,
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
};

/** Dernier battement armé : un seul coup peut arriver après un long silence. */
let beat: () => void = () => undefined;
let now = 0;
beforeEach(() => {
  store.clear();
  now = Date.parse('2027-01-12T09:00:00.000Z');
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  vi.spyOn(globalThis, 'setInterval').mockImplementation(((fn: () => void) => {
    beat = fn;
    return 0;
  }) as never);
});
afterEach(() => vi.restoreAllMocks());

const point = (id: string, title: string) => ({ id, meetingId: 'm1', title, notes: '', uncertain: false });
const open = () => playScreen(SessionConsole, { points: [point('a', 'Budget'), point('b', 'Planning')], meetingId: 'm1', projectId: 'p1', editable: false, children: () => null }, []);
const shown = (s: ReturnType<typeof open>) => s.render().find((e) => e.type === 'output')!.props.children;
const wait = (s: ReturnType<typeof open>, seconds: number, beats = 1) => {
  s.render();
  now += seconds * 1000;
  for (let i = 0; i < beats; i++) beat();
};

it('un seul battement après 90 secondes : 1:30, et la position gardée le dit aussi', async () => {
  const s = open();
  await s.click('Démarrer');
  wait(s, 90);
  expect(shown(s)).toBe('1:30');
  expect(readSeance('m1')?.secondes).toBe(90);
});

it('des battements trop fréquents n’avancent pas le minuteur', async () => {
  const s = open();
  await s.click('Démarrer');
  wait(s, 2, 12);
  expect(shown(s)).toBe('0:02');
});

it('en pause, le temps ne compte pas ; la reprise continue, sans attendre de battement', async () => {
  const s = open();
  await s.click('Démarrer');
  now += 45_000;
  await s.click('Pause');
  expect(shown(s)).toBe('0:45');
  now += 600_000;
  await s.click('Reprendre');
  expect(shown(s)).toBe('0:45');
  wait(s, 15);
  expect(shown(s)).toBe('1:00');
});

it('chaque point garde son temps réel ; la remise à zéro repart de zéro', async () => {
  const s = open();
  await s.click('Démarrer');
  s.render();
  now += 70_000;
  await s.click('Suivant');
  expect(shown(s)).toBe('0:00');
  wait(s, 20);
  await s.click('Précédent');
  expect(shown(s)).toBe('1:10');
  wait(s, 5);
  expect(shown(s)).toBe('1:15');
  await s.click('Remettre à zéro');
  expect(shown(s)).toBe('0:00');
});
