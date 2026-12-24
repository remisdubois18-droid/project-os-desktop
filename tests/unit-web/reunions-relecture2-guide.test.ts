/**
 * Relecture des réunions, constats du guide : choix habituel du compte rendu, nombre de propositions en attente, noms et phrases qui disent ce
 * que l'écran fait. Écrans réels joués sans navigateur (`helpers/ecran-joue.ts`), données fictives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { playScreen } from '../helpers/ecran-joue';

const S = vi.hoisted(() => ({ source: {} as Record<string, unknown>, assistant: [] as object[], sent: [] as object[], asks: { method: '', params: {} as Record<string, unknown> } }));

vi.mock('react', async (orig) => (await import('../helpers/ecran-joue')).playedReact({ ...(await orig<typeof import('react')>()), useContext: () => null }));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (method: string, params: Record<string, unknown>) => {
    S.asks = { method, params };
    if (method === 'meetings.setMinutesMode') {
      S.sent.push(params);
      S.source = { ...S.source, chosenMode: params.mode, effectiveMode: params.mode, isDefault: params.asDefault === true };
    }
    return {};
  },
}));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => unknown) => {
    S.asks = { method: '', params: {} };
    void fetcher();
    const { method, params } = S.asks;
    const data = method === 'meetings.minutesSource' ? S.source : method === 'proposals.list' && params.sourceKind === 'ai' ? S.assistant : undefined;
    return { data, failed: false, error: null, loading: false, reload: () => undefined };
  },
}));

const { MinutesMode } = await import('../../src/renderer/features/meetings/MinutesMode');
const { ONLINE_ONLY_NOTE, TRANSCRIBER_MISSING } = await import('../../src/renderer/features/meetings/MinutesProcessing');
const { MeetingContent } = await import('../../src/renderer/features/meetings/MeetingView');
const { ReviewPanel } = await import('../../src/renderer/features/meetings/ReviewPanel');
const { starterExistsWords } = await import('../../src/renderer/features/meetings/MeetingsTab');
const { stopSeriesWords } = await import('../../src/renderer/features/meetings/SeriesPanel');
const { BEFORE_SESSION_TEXTS } = await import('../../src/renderer/features/meetings/BeforeSession');

const pending = (id: string, status = 'pending') => ({ id, status, createdAt: '2027-01-12T10:00:00.000Z', payload: { title: id, fields: {} }, targetTypeKey: 'action' });
const detail = (proposals: object[] = []) => ({
  meeting: { id: 'm1', projectId: 'p1', ref: 'R-1', title: 'Comité', typeKey: 'reunion', state: 'prevue', fields: {}, rev: 1 },
  meetingType: { key: 'point', label: 'Point', sections: [] },
  date: '2099-01-12',
  category: 'todo',
  hours: null,
  editable: { agenda: true, content: true },
  participants: [],
  agenda: [],
  proposals: proposals.map((proposal) => ({ proposal, agendaId: null })),
  attachments: [],
  produced: [],
  minutesVersions: [],
  minutesDraft: null,
  generalNotes: '',
});
const ctx = { project: { id: 'p1', status: 'active' }, items: [], method: { definition: { objectTypes: [], workflows: [], phases: [], views: [] } }, openItem: () => undefined };
const words = (list: { props: { children?: unknown } }[], id: string) => ([] as unknown[]).concat(list.find((e) => (e.props as { id?: string }).id === id)!.props.children).join('');

beforeEach(() => {
  S.sent = [];
  S.assistant = [];
  S.source = {
    meetingId: 'm1',
    chosenMode: 'notes',
    defaultMode: null,
    effectiveMode: 'notes',
    fallbackReason: null,
    isDefault: false,
    recordings: [],
    selectedRecordingId: null,
    marks: [],
    effect: null,
    draftBase: null,
  };
});

describe('« Utiliser ce choix pour mes prochaines réunions » (G-reunions-3)', () => {
  const open = () => playScreen(MinutesMode, { detail: detail(), onChanged: () => undefined }, []);
  const tick = async (s: ReturnType<typeof open>, checked: boolean) => {
    (s.box('Utiliser')!.props.onChange as (e: object) => void)({ target: { checked } });
    await s.settle();
  };

  it('la case s’applique dès qu’elle change, dans les deux sens', async () => {
    const s = open();
    s.render();
    await tick(s, true);
    expect(S.sent).toEqual([{ meetingId: 'm1', mode: 'notes', asDefault: true }]);
    expect(s.box('Utiliser')!.props.checked).toBe(true);
    await tick(s, false);
    expect(S.sent.at(-1)).toEqual({ meetingId: 'm1', mode: 'notes', asDefault: false });
    expect(s.box('Utiliser')!.props.checked).toBe(false);
  });

  it('changer de choix, case cochée : le nouveau choix devient l’habituel ; case vide : il ne vaut que pour cette réunion', async () => {
    S.source = { ...S.source, recordings: [{ recordingId: 'r1' }], isDefault: true };
    const choose = async (s: ReturnType<typeof open>) => {
      (s.render().find((e) => e.props.id === 'meetings-mode-transcription')!.props.onChange as () => void)();
      await s.settle();
    };
    await choose(open());
    expect(S.sent.at(-1)).toMatchObject({ mode: 'transcription', asDefault: true });
    S.source = { ...S.source, isDefault: false };
    await choose(open());
    expect(S.sent.at(-1)).toMatchObject({ mode: 'transcription', asDefault: false });
  });
});

describe('propositions en attente, celles de l’assistant comprises (G-reunions-10)', () => {
  it('l’onglet et le titre comptent les deux ; une proposition examinée n’est plus en attente', () => {
    S.assistant = [pending('ia1'), pending('ia2'), pending('ia3', 'accepted')];
    const d = detail([pending('p1'), pending('p2', 'rejected')]);
    const tabs = playScreen(MeetingContent, { detail: d, ctx, types: [], reload: () => undefined }, [])
      .render()
      .find((e) => 'groups' in e.props)!.props.groups as { tabs: { key: string; label: string }[] }[];
    expect(tabs.flatMap((g) => g.tabs).find((t) => t.key === 'review')?.label).toBe('Propositions (3 en attente)');
    expect(words(playScreen(ReviewPanel, { detail: d, ctx }, []).render(), 'meetings-pending-h')).toBe('Propositions en attente (3)');
  });

  it('« Aucune proposition en attente » seulement s’il n’y en a aucune', () => {
    const empty = () =>
      playScreen(ReviewPanel, { detail: detail(), ctx }, [])
        .render()
        .some((e) => e.props.title === 'Aucune proposition en attente');
    expect(empty()).toBe(true);
    S.assistant = [pending('ia1')];
    expect(empty()).toBe(false);
  });
});

describe('noms et phrases', () => {
  it('le panneau « Transcription » est plus bas que la préparation du compte rendu (G-reunions-9)', () => {
    for (const text of [TRANSCRIBER_MISSING, ONLINE_ONLY_NOTE]) {
      expect(text).toContain('panneau « Transcription », plus bas');
      expect(text).not.toContain('ci-dessus');
    }
  });

  it('réunion prévue déjà créée : le renvoi cite le bloc par son nom', () => {
    expect(starterExistsWords('Comité de lancement', 'R-1', true)).toBe(
      '« Comité de lancement » existe déjà (R-1) : rien n’a été recréé. Modalité et lien non posés : changez-les dans son bloc « Horaire et lieu ».',
    );
    expect(BEFORE_SESSION_TEXTS.title).toBe('Horaire et lieu');
    expect(starterExistsWords('Comité de lancement', 'R-1', false)).toBe('« Comité de lancement » existe déjà (R-1) : rien n’a été recréé.');
  });

  it('« Arrêter la série ? » cite tout ce qui fait garder une réunion, en phrases courtes', () => {
    const text = stopSeriesWords(3);
    expect(text).toContain('3 réunions suivantes partent à la corbeille');
    for (const kept of ['notes, même privées', 'pièce jointe', 'proposition', 'enregistrement', 'compte rendu', 'traité', 'reporté', 'incertain', 'repris d’une autre réunion', 'lié à un élément'])
      expect(text, kept).toContain(kept);
    for (const sentence of text.split('\n')) expect(sentence.split(/[\s’]+/).length, sentence).toBeLessThanOrEqual(25);
    expect(stopSeriesWords(1)).toContain('1 réunion suivante part à la corbeille, sauf si elle a');
  });
});
