/**
 * Recette du 26/12/2026 sur un poste Windows : gestes faits plus vite que la réponse de l'espace. Changer d'étape pendant qu'un point
 * s'ajoute ne demande rien et n'est pas perdu ; un document de séance tout juste choisi ne laisse pas joindre une version du précédent ;
 * « Me prévenir » ne revient pas en arrière. Écrans réels joués sans navigateur, données fictives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { playScreen } from '../helpers/ecran-joue';

interface Call {
  method: string;
  p: Record<string, unknown>;
  done: (r: unknown) => void;
  fail: (e: unknown) => void;
}
const S = vi.hoisted(() => ({
  calls: [] as Call[],
  asked: 0,
  reminders: { today: '2026-12-26', reminders: { groups: [], counts: { overdue: 0, milestones: 0, meetings: 0, soon: 0, decisions: 0, modules: 0 }, total: 0 }, skipped: { failed: 0, phases: 0 }, boardProjects: [], caseProjects: [], visas: [] },
}));

vi.mock('react', async (orig) => (await import('../helpers/ecran-joue')).playedReact({ ...(await orig<typeof import('react')>()), useContext: () => null }));
vi.mock('../../src/renderer/components/toast', async (orig) => ({ ...(await orig<object>()), useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/shell/navigation', async (orig) => ({ ...(await orig<object>()), useNavigation: () => ({ navigate: () => undefined }) }));
vi.mock('../../src/renderer/components/confirm-dialog', () => ({
  askConfirm: async () => {
    S.asked += 1;
    return false;
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  onAppEvent: () => () => undefined,
  call: (method: string, p: Record<string, unknown>) => new Promise((done, fail) => S.calls.push({ method, p, done, fail })),
}));

vi.mock('../../src/renderer/features/reminders/data', async (orig) => ({ ...(await orig<object>()), loadRemindersShared: async () => S.reminders }));
vi.mock('../../src/renderer/features/reminders/PersonalSection', async (orig) => ({ ...(await orig<object>()), useDueReminders: () => ({ list: [], due: [], now: '', read: { data: [], failed: false } }) }));

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };
(globalThis as unknown as { document: object }).document = { activeElement: null, body: null, addEventListener: () => undefined, removeEventListener: () => undefined, querySelector: () => null };
const { SENDS_WAIT_MS } = await import('../../src/renderer/components/leave-guard');
const { leaveStep } = await import('../../src/renderer/features/meetings/common');
const { AgendaEditor } = await import('../../src/renderer/features/meetings/AgendaEditor');
const { PreparationPanel } = await import('../../src/renderer/features/meetings/PreparationPanel');
const { ReminderCenter } = await import('../../src/renderer/features/reminders/ReminderCenter');

const detail = {
  meeting: { id: 'm1', projectId: 'p1', ref: 'R-1', title: 'Comité', typeKey: 'reunion', state: 'prevue', fields: {}, rev: 1 },
  date: '2099-01-12',
  hours: null,
  editable: { agenda: true, content: true },
  participants: [],
  agenda: [],
  attachments: [],
  proposals: [],
};
const ctx = { project: { id: 'p1', status: 'active' }, items: [], method: { definition: { objectTypes: [], workflows: [] } }, openItem: () => undefined };
type Screen = ReturnType<typeof playScreen>;
const last = (method: string): Call => S.calls.findLast((c) => c.method === method)!;
const settle = async (s: Screen) => {
  for (let i = 0; i < 4; i++) {
    s.render();
    await s.settle();
  }
};

beforeEach(() => {
  S.calls.length = 0;
  S.asked = 0;
});

// L'écran du dernier essai garde un texte refusé : cet ordre compte (les gardes sont communes à l'application).
describe('changer d’étape pendant qu’un point s’ajoute', () => {
  const typed = async () => {
    const s = playScreen(AgendaEditor, { detail, ctx, carry: null }, []);
    s.write('meetings-new-point', 'Alpha');
    const form = s.render().find((e) => e.props.className === 'agenda-add')!;
    void (form.props.onSubmit as (e: object) => void)({ preventDefault: () => undefined });
    await settle(s);
    const gone: string[] = [];
    leaveStep(() => gone.push('Tenue'));
    await settle(s);
    expect([gone, S.asked]).toEqual([[], 0]);
    return { s, gone };
  };

  it('point enregistré : l’étape change dès la réponse, sans question', async () => {
    const { s, gone } = await typed();
    last('meetings.addAgendaPoint').done({});
    await settle(s);
    expect([gone, S.asked]).toEqual([['Tenue'], 0]);
  });

  it('l’espace ne répond pas : la question vient après cinq secondes, pas dix', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { s, gone } = await typed();
      await vi.advanceTimersByTimeAsync(SENDS_WAIT_MS);
      expect([gone, S.asked]).toEqual([[], 1]);
      last('meetings.addAgendaPoint').done({});
      await settle(s);
    } finally {
      vi.useRealTimers();
    }
  });

  it('point refusé : le texte serait perdu, la question est posée', async () => {
    const { s, gone } = await typed();
    last('meetings.addAgendaPoint').fail({ code: 'VALIDATION', message: 'Refusé.' });
    await settle(s);
    expect([gone, S.asked]).toEqual([[], 1]);
  });
});

it('dossier de séance : autre document choisi, aucune version de l’ancien ne peut être jointe', async () => {
  const s = playScreen(PreparationPanel, { detail, ctx }, ['SeanceDossier']);
  await settle(s);
  const docs = ['d1', 'd2'].map((id) => ({ item: { id, title: id, ref: id, fields: {} }, currentVersion: 1, archived: false }));
  for (const c of S.calls.filter((x) => x.method.startsWith('documents.list'))) c.done(c.method === 'documents.list' ? docs : []);
  await settle(s);
  const choose = (id: string) => (s.render().find((e) => 'data-seance-document' in e.props)!.props.onChange as (e: object) => void)({ target: { value: id } });
  const offered = () => s.render().some((e) => 'data-seance-attach-version' in e.props);
  const answer = (id: string) => last('documents.get').done({ item: { id }, versions: [{ id: `v-${id}`, version: 1, createdAt: '2026-12-26T08:00:00Z', note: '', intact: true }] });
  choose('d1');
  await settle(s);
  answer('d1');
  await settle(s);
  expect(offered()).toBe(true);
  choose('d2');
  await settle(s);
  expect(last('documents.get').p).toEqual({ documentId: 'd2' });
  expect(offered()).toBe(false);
  answer('d2');
  await settle(s);
  expect(offered()).toBe(true);
});

it('« Me prévenir » changé deux fois de suite : la réponse au premier choix ne ramène pas l’ancien', async () => {
  const s = playScreen(ReminderCenter, {}, []);
  await settle(s);
  const panel = () => s.render().find((e) => 'onBoardLead' in e.props)!;
  (s.render().find((e) => e.props['data-testid'] === 'reminders-button')!.props.onClick as () => void)();
  await settle(s);
  const pick = (n: number) => (panel().props.onBoardLead as (n: number) => void)(n);
  const reading = S.calls.filter((c) => c.method === 'shell.getBoardReminderSettings');
  pick(1);
  pick(0);
  const [one, zero] = S.calls.filter((c) => c.method === 'shell.setBoardReminderSettings');
  one!.done({ enabled: true, leadDays: 1 });
  for (const r of reading) r.done({ enabled: true, leadDays: 3 });
  await settle(s);
  expect(panel().props.boardLead).toBe(0);
  zero!.done({ enabled: true, leadDays: 0 });
  await settle(s);
  expect(panel().props.boardLead).toBe(0);
});
