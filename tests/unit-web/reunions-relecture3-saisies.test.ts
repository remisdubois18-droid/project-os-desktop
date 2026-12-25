/**
 * Dernière relecture des réunions : un ajout encore en route ou refusé, l'horaire et l'accès en cours de saisie, comptent comme une saisie à
 * perdre, au changement d'étape comme à la fermeture. Écrans réels joués sans navigateur (`helpers/ecran-joue.ts`), données fictives.
 */
import { beforeEach, expect, it, vi } from 'vitest';
import { playScreen } from '../helpers/ecran-joue';

const S = vi.hoisted(() => ({ asked: 0, leave: false, asks: '', closing: [] as (() => void)[], add: null as null | (() => Promise<unknown>) }));

/** L'écran joué ne se démonte pas : le retrait des gardes est gardé ici et fait entre deux essais. */
vi.mock('react', async (orig) => {
  const played = (await import('../helpers/ecran-joue')).playedReact({ ...(await orig<typeof import('react')>()), useContext: () => null });
  const useEffect = (effect: () => unknown, deps?: readonly unknown[]) =>
    (played.useEffect as (f: () => unknown, d?: readonly unknown[]) => void)(() => {
      const close = effect();
      if (typeof close === 'function') S.closing.push(close as () => void);
    }, deps);
  return { ...played, useEffect, useLayoutEffect: useEffect };
});
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/components/confirm-dialog', () => ({
  askConfirm: async () => {
    S.asked += 1;
    return S.leave;
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (method: string) => {
    S.asks = method;
    if (method === 'meetings.addAgendaPoint' && S.add) return S.add();
    return method === 'meetings.schedule' ? { meeting: { id: 'm9', ref: 'R-9' } } : {};
  },
}));
const meeting = (id: string, ref: string) => ({ id, projectId: 'p1', ref, title: `Réunion ${ref}`, typeKey: 'reunion', state: 'prevue', fields: {}, rev: 1 });
const summary = (id: string, ref: string) => ({
  item: meeting(id, ref),
  date: '2099-01-12',
  category: 'todo',
  hours: null,
  meetingTypeLabel: 'Point',
  pendingProposals: 0,
  minutesVersion: null,
  seriesId: null,
});
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => unknown) => {
    S.asks = '';
    void fetcher();
    const data =
      S.asks === 'meetings.list'
        ? [summary('m1', 'R-1'), summary('m2', 'R-2')]
        : S.asks === 'meetings.config'
          ? { config: { meetingTypes: [{ key: 'point', label: 'Point' }] }, issues: [] }
          : undefined;
    return { data, failed: false, error: null, loading: false, reload: () => undefined };
  },
}));

const { AgendaEditor } = await import('../../src/renderer/features/meetings/AgendaEditor');
const { BeforeSessionView } = await import('../../src/renderer/features/meetings/BeforeSession');
const { runBeforeClose } = await import('../../src/renderer/components/before-close');
const { dirtyGuards } = await import('../../src/renderer/components/leave-guard');
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined };

const point = (id: string, title: string, position: number) => ({ id, meetingId: 'm1', position, title, itemId: null, notes: '', uncertain: false });
const detail = {
  meeting: meeting('m1', 'R-1'),
  meetingType: { key: 'point', label: 'Point', sections: [] },
  date: '2099-01-12',
  category: 'todo',
  hours: null,
  modality: null,
  accessLink: null,
  editable: { agenda: true, content: true },
  participants: [],
  agenda: [point('a', 'Avancement', 1), point('b', 'Points bloquants', 2)],
  proposals: [],
  attachments: [],
  minutesVersions: [],
  minutesDraft: null,
  generalNotes: '',
};
const ctx = { project: { id: 'p1', status: 'active' }, items: [], method: { definition: { objectTypes: [], workflows: [], phases: [], views: [] } }, openItem: () => undefined };

beforeEach(() => {
  S.asked = 0;
  S.leave = false;
  S.add = null;
  for (const close of S.closing.splice(0)) close();
  expect(dirtyGuards()).toHaveLength(0);
});

const agenda = () => playScreen(AgendaEditor, { detail, ctx, carry: null }, ['PointForm']);
const dirty = () => dirtyGuards().some((g) => g.dirty());

it('un point en route est une saisie à garder ; la fermeture attend qu’il soit écrit', async () => {
  let done!: (v: unknown) => void;
  S.add = () => new Promise((r) => (done = r));
  const s = agenda();
  s.write('meetings-new-point', 'Budget');
  (s.render().find((e) => e.type === 'form')!.props.onSubmit as (e: object) => void)({ preventDefault: () => undefined });
  await s.settle();
  s.render();
  expect(s.value('meetings-new-point')).toBe('');
  expect(dirty()).toBe(true);
  let closed = false;
  const closing = runBeforeClose().then(() => (closed = true));
  await s.settle();
  expect(closed).toBe(false);
  done({});
  await closing;
  s.render();
  expect(dirty()).toBe(false);
});

it.each([
  ['HoursEditor', 'HoursFields', 'Modifier l’horaire', 'onStart', '14:00'],
  ['AccessEditor', 'AccessFields', 'Modifier la modalité', 'onLink', 'https://visio.exemple/a'],
])('%s : ouvert sans rien changer, rien à perdre ; modifié, la sortie demande', async (editor, fields, open, change, value) => {
  const s = playScreen(BeforeSessionView, { detail, source: null, panels: null }, [editor]);
  await s.click(open);
  const props = () => s.render().find((e) => typeof e.type === 'function' && (e.type as { name: string }).name === fields)!.props as Record<string, (v: string) => void>;
  expect(props()).toBeTruthy();
  expect(dirty()).toBe(false);
  props()[change]!(value);
  s.render();
  expect(dirty()).toBe(true);
});
