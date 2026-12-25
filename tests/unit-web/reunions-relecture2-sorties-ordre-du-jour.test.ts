/**
 * Relecture des réunions, coupures-7 : une saisie de l'ordre du jour n'est plus effacée sans question quand on modifie un autre point,
 * qu'on change d'étape ou de réunion ; aucune question quand rien n'est à perdre. Écrans réels joués sans navigateur
 * (`helpers/ecran-joue.ts`), données fictives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { playScreen } from '../helpers/ecran-joue';

const S = vi.hoisted(() => ({ asked: 0, leave: false, asks: '', closing: [] as (() => void)[] }));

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
const { MeetingContent } = await import('../../src/renderer/features/meetings/MeetingView');
const { MeetingsTab } = await import('../../src/renderer/features/meetings/MeetingsTab');
const { registerDirtyGuard, dirtyGuards } = await import('../../src/renderer/components/leave-guard');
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
  for (const close of S.closing.splice(0)) close();
  expect(dirtyGuards()).toHaveLength(0);
});

const agenda = () => playScreen(AgendaEditor, { detail, ctx, carry: null }, ['PointForm']);
const edit = (title: string) => `Modifier le point « ${title} »`;
/** Bouton nommé par son étiquette (« Modifier » est répété pour chaque point). */
const press = async (s: ReturnType<typeof playScreen>, label: string) => {
  const b = s.render().find((e) => e.props['aria-label'] === label);
  if (!b) throw new Error(`Bouton introuvable : ${label}`);
  (b.props.onClick as () => void)();
  await s.settle();
};
const editing = (s: ReturnType<typeof playScreen>, id: string) => s.render().some((e) => e.props.id === `agenda-${id}-title`);

describe('modifier un autre point (coupures-7)', () => {
  it('le point ouvert est modifié : question ; « Continuer la saisie » le laisse ouvert avec son texte', async () => {
    const s = agenda();
    await press(s, edit('Avancement'));
    s.write('agenda-a-title', 'Avancement du chantier');
    await press(s, edit('Points bloquants'));
    expect(S.asked).toBe(1);
    expect(editing(s, 'a')).toBe(true);
    expect(s.value('agenda-a-title')).toBe('Avancement du chantier');
    S.leave = true;
    await press(s, edit('Points bloquants'));
    expect(editing(s, 'b')).toBe(true);
  });

  it('rien de modifié dans le point ouvert : aucune question, même avec un nouveau point commencé, qui reste', async () => {
    const s = agenda();
    s.write('meetings-new-point', 'Budget');
    await press(s, edit('Avancement'));
    await press(s, edit('Points bloquants'));
    expect(S.asked).toBe(0);
    expect(editing(s, 'b')).toBe(true);
    expect(s.value('meetings-new-point')).toBe('Budget');
  });
});

describe("changer d'étape (coupures-7)", () => {
  const content = () => playScreen(MeetingContent, { detail, ctx, types: [detail.meetingType], reload: () => undefined }, ['PreparationPanel', 'AgendaEditor', 'PointForm']);
  const tabs = (s: ReturnType<typeof playScreen>) => s.render().find((e) => 'groups' in e.props)!.props as { active: string; onChange: (step: string) => void };
  const go = async (s: ReturnType<typeof playScreen>, step: string) => {
    tabs(s).onChange(step);
    await s.settle();
    return tabs(s).active;
  };

  it('un nouveau point est tapé et pas ajouté : question avant de quitter la préparation', async () => {
    const s = content();
    s.write('meetings-new-point', 'Budget');
    s.render();
    expect(await go(s, 'session')).toBe('preparation');
    expect(S.asked).toBe(1);
    expect(s.value('meetings-new-point')).toBe('Budget');
    S.leave = true;
    expect(await go(s, 'session')).toBe('session');
  });

  it("rien de tapé, ou retour à l'étape affichée : aucune question", async () => {
    const s = content();
    expect(await go(s, 'session')).toBe('session');
    expect(await go(s, 'preparation')).toBe('preparation');
    s.write('meetings-new-point', 'Budget');
    s.render();
    expect(await go(s, 'preparation')).toBe('preparation');
    expect(S.asked).toBe(0);
  });

  it("une saisie des outils de la réunion, qui restent affichés, ne fait pas poser la question au changement d'étape", async () => {
    const s = content();
    S.closing.push(registerDirtyGuard({ dirty: () => true }));
    expect(await go(s, 'session')).toBe('session');
    expect(S.asked).toBe(0);
  });
});

describe('changer de réunion (coupures-7)', () => {
  const list = () => playScreen(MeetingsTab, { ctx }, ['RegisterTabs', 'MeetingsScreen', 'MeetingRow']);
  const opened = (s: ReturnType<typeof playScreen>) =>
    s.render().find((e) => 'onOpenMeeting' in e.props && 'meetingId' in e.props)?.props as { meetingId: string; onOpenMeeting: (id: string) => void } | undefined;
  const row = async (s: ReturnType<typeof playScreen>, id: string) => {
    const e = s.render().find((x) => x.type === 'button' && x.props['data-item-ref'] === `R-${id.slice(1)}`);
    if (!e) throw new Error(`Réunion introuvable : ${id}`);
    (e.props.onClick as () => void)();
    await s.settle();
    return opened(s)?.meetingId;
  };

  it("une saisie n'est pas enregistrée : question depuis la liste, la série et « Suites des réunions »", async () => {
    const s = list();
    expect(await row(s, 'm1')).toBe('m1');
    S.closing.push(registerDirtyGuard({ dirty: () => true }));
    expect(await row(s, 'm2')).toBe('m1');
    expect(S.asked).toBe(1);
    opened(s)!.onOpenMeeting('m2');
    await s.settle();
    expect(opened(s)?.meetingId).toBe('m1');
    expect(S.asked).toBe(2);
    await s.click('Suites des réunions');
    expect(opened(s)?.meetingId).toBe('m1');
    expect(S.asked).toBe(3);
    S.leave = true;
    expect(await row(s, 'm2')).toBe('m2');
  });

  it('la réunion déjà ouverte, ou rien à perdre : aucune question', async () => {
    const s = list();
    expect(await row(s, 'm1')).toBe('m1');
    expect(await row(s, 'm2')).toBe('m2');
    S.closing.push(registerDirtyGuard({ dirty: () => true }));
    expect(await row(s, 'm2')).toBe('m2');
    expect(S.asked).toBe(0);
  });
});
