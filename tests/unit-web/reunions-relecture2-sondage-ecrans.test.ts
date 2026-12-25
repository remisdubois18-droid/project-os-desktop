/**
 * Relecture des réunions, écrans des sondages. « Ouvrir » ouvre le questionnaire qui est à l'écran, les autres sorties demandent
 * d'abord, et un brouillon changé par un collègue n'efface pas la saisie (G-reunions-2 et 8) ; gestes et phrases d'un sondage
 * ouvert (6, 18, 19) ; lire une réponse nominative (20) ; fermer une fenêtre de réponse (17).
 * Écrans réels joués sans navigateur (`helpers/ecran-joue.ts`) ; lectures et appels simulés, données fictives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Survey } from '../../src/core/contracts/api/surveys';
import { fromTemplate, SURVEY_TEMPLATES } from '../../src/core/surveys';
import { TEAM_RUBRICS } from '../../src/core/team/profiles';
import { playScreen } from '../helpers/ecran-joue';

type Props = Record<string, unknown>;
interface Guard {
  dirty: boolean;
  save: (() => Promise<boolean>) | undefined;
  onLock: string | undefined;
}
const S = vi.hoisted(() => ({
  surveys: [] as unknown[],
  /** Autres lectures, par méthode. */
  data: {} as Record<string, unknown>,
  asked: '',
  calls: [] as { method: string; params: Record<string, unknown> }[],
  questions: [] as { title: string; message: string }[],
  answers: [] as boolean[],
  guard: null as unknown,
  replies: {} as Record<string, (params: Record<string, unknown>) => unknown>,
}));

vi.mock('react', async (orig) => ({ ...(await import('../helpers/ecran-joue')).playedReact(await orig<typeof import('react')>()), useContext: () => null }));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/components/confirm-dialog', () => ({
  askConfirm: (q: { title: string; message: string }) => {
    S.questions.push(q);
    return Promise.resolve(S.answers.shift() ?? true);
  },
}));
vi.mock('../../src/renderer/components/leave-guard', async (orig) => ({
  ...(await orig<object>()),
  useDirtyGuard: (dirty: boolean, save?: () => Promise<boolean>, onLock?: string) => void (S.guard = { dirty, save, onLock }),
  afterLeaveGuards: (go: () => void) => {
    if (!(S.guard as Guard | null)?.dirty) return go();
    S.questions.push({ title: 'Quitter sans enregistrer ?', message: '' });
    if (S.answers.shift() ?? true) go();
  },
}));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => unknown) => {
    S.asked = '';
    void fetcher();
    return { data: S.asked === 'survey.list' ? S.surveys : S.asked === 'survey.get' ? S.surveys[0] : S.data[S.asked], error: null, loading: false, failed: false, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: (method: string, params: Props) => {
    S.asked = method;
    if (!S.replies[method]) return new Promise(() => undefined);
    S.calls.push({ method, params });
    return new Promise((resolve) => resolve(S.replies[method]!(params)));
  },
}));

const { SurveysTab } = await import('../../src/renderer/features/surveys/SurveysTab');
const { AnswerFileDialog } = await import('../../src/renderer/features/surveys/FileResponses');
const { MeetingSurveysPanel } = await import('../../src/renderer/features/surveys/MeetingSurveysPanel');

const Q = fromTemplate(SURVEY_TEMPLATES[0]!.key);
const survey = (over: Partial<Survey> = {}): Survey => ({
  id: 's1',
  projectId: 'p1',
  rev: 1,
  title: 'Retour sur la réunion',
  intro: Q.intro,
  info: Q.info,
  questions: Q.questions,
  layout: Q.layout ?? null,
  mode: 'named',
  threshold: 5,
  state: 'draft',
  urn: 'none',
  responses: 0,
  createdAt: '2031-02-03T09:00:00.000Z',
  createdBy: 'Ana',
  updatedAt: '2031-02-03T09:00:00.000Z',
  updatedBy: 'Ana',
  openedAt: null,
  closedAt: null,
  meetingId: null,
  ...over,
});

/** Ce que rend `survey.update` : le brouillon enregistré, une révision plus loin. */
const updated = (p: Props): Survey => {
  const q = p.questionnaire as typeof Q;
  return survey({ rev: (p.rev as number) + 1, title: q.title, intro: q.intro, info: q.info, questions: q.questions, layout: q.layout ?? null, mode: p.mode as Survey['mode'], threshold: p.threshold as number });
};

const openTab = async (teamRights?: object) => {
  const screen = playScreen(SurveysTab, { ctx: { project: { id: 'p1', status: 'active', teamRights } } }, ['SurveyDetail', 'DraftPanel', 'QuestionsEditor', 'EntryForm', 'ResponsesList', 'ResponseAnswers']);
  screen.render();
  await screen.click('Retour sur la réunion');
  screen.render();
  return screen;
};
const methods = () => S.calls.map((c) => c.method);

beforeEach(() => {
  S.surveys = [survey(), survey({ id: 's2', title: 'Un autre sondage' })];
  S.data = {};
  S.calls.length = 0;
  S.questions.length = 0;
  S.answers.length = 0;
  S.guard = null;
  S.replies = {
    'survey.update': updated,
    'survey.open': (p) => ({ ...survey(), rev: (p.rev as number) + 1, state: 'open' }),
    'survey.copy': () => survey({ id: 's3', title: 'Retour sur la réunion (copie)' }),
    'survey.create': () => survey({ id: 's4', title: 'Titre tapé' }),
  };
});

describe('G-reunions-2 : ouvrir, copier, changer de sondage avec une saisie non enregistrée', () => {
  it('« Ouvrir » enregistre d’abord la saisie, puis ouvre ce questionnaire-là', async () => {
    const screen = await openTab();
    screen.write('u-title', 'Titre tapé');
    await screen.click('Ouvrir le sondage');
    await screen.settle();
    expect(methods()).toEqual(['survey.update', 'survey.open']);
    expect(S.questions[0]!.message).toContain('Vos modifications seront enregistrées d’abord.');
    const opened = S.calls[1]!.params as { rev: number; definition: { questionnaire: { title: string } } };
    expect(opened.rev).toBe(2);
    expect(opened.definition.questionnaire.title).toBe('Titre tapé');
  });

  it('la question parle du mode qui est à l’écran, pas de l’ancien', async () => {
    const screen = await openTab();
    screen.write('u-mode', 'anonymous');
    await screen.click('Ouvrir le sondage');
    await screen.settle();
    expect(S.questions[0]!.message).toContain('Ce poste devient le poste de l’urne');
    expect((S.calls[1]!.params as { definition: { mode: string } }).definition.mode).toBe('anonymous');
  });

  it('refuser d’ouvrir n’enregistre rien et garde la saisie', async () => {
    const screen = await openTab();
    screen.write('u-title', 'Titre tapé');
    S.answers = [false];
    await screen.click('Ouvrir le sondage');
    await screen.settle();
    expect(S.calls).toEqual([]);
    expect(screen.value('u-title')).toBe('Titre tapé');
  });

  it('une saisie qui n’est pas valide ne s’ouvre pas, et le dit avant toute question', async () => {
    const screen = await openTab();
    screen.write('u-title', '');
    await screen.click('Ouvrir le sondage');
    await screen.settle();
    expect(S.calls).toEqual([]);
    expect(S.questions).toEqual([]);
    expect(screen.render().some((e) => e.props['data-survey'] === 'editeur-problemes')).toBe(true);
  });

  it('enregistrement refusé : rien ne s’ouvre, la saisie reste', async () => {
    const screen = await openTab();
    screen.write('u-title', 'Titre tapé');
    S.replies['survey.update'] = () => {
      throw Object.assign(new Error('Ce sondage a été modifié entre-temps.'), { code: 'CONFLICT' });
    };
    await screen.click('Ouvrir le sondage');
    await screen.settle();
    expect(methods()).toEqual(['survey.update']);
    expect(screen.value('u-title')).toBe('Titre tapé');
  });

  it('sans modification, « Ouvrir » n’enregistre rien', async () => {
    const screen = await openTab();
    await screen.click('Ouvrir le sondage');
    await screen.settle();
    expect(methods()).toEqual(['survey.open']);
    expect(S.questions[0]!.message).not.toContain('enregistrées d’abord');
  });

  it('« Copier », un autre sondage et « Nouveau sondage » demandent avant de quitter la saisie', async () => {
    const screen = await openTab();
    screen.write('u-title', 'Titre tapé');
    for (const gesture of ['Copier', 'Un autre sondage', 'Nouveau sondage', 'Retirer']) {
      screen.render();
      S.questions.length = 0;
      S.answers = [false];
      await screen.click(gesture);
      expect([gesture, S.questions.map((q) => q.title)]).toEqual([gesture, ['Quitter sans enregistrer ?']]);
      expect(S.calls).toEqual([]);
      expect(screen.value('u-title')).toBe('Titre tapé');
    }
  });

  it('ce qui est tapé pendant l’enregistrement reste à enregistrer', async () => {
    const screen = await openTab();
    screen.write('u-title', 'Titre tapé');
    screen.render();
    const saved = (S.guard as Guard).save!();
    screen.write('u-intro', 'Tapé pendant l’envoi');
    expect(await saved).toBe(true);
    screen.render();
    expect([screen.value('u-title'), screen.value('u-intro')]).toEqual(['Titre tapé', 'Tapé pendant l’envoi']);
    expect((S.guard as Guard).dirty).toBe(true);
  });
});

describe('G-reunions-8 : un collègue enregistre le même brouillon', () => {
  const colleague = (over: Partial<Survey> = {}) => (S.surveys = [survey({ rev: 2, title: 'Titre du collègue', updatedBy: 'Bo', ...over }), ...S.surveys.slice(1)]);

  it('rien de tapé : la nouvelle version s’affiche seule, sans question', async () => {
    const screen = await openTab();
    colleague();
    expect(screen.value('u-title')).toBe('Titre du collègue');
    expect(screen.button('Garder ma saisie')).toBeUndefined();
  });

  it('une saisie en cours reste, l’écran le dit et retient l’enregistrement et l’ouverture', async () => {
    const screen = await openTab();
    screen.write('u-title', 'Titre tapé');
    colleague();
    expect(screen.value('u-title')).toBe('Titre tapé');
    const told = screen.render().find((e) => e.props['data-survey'] === 'brouillon-change');
    expect(JSON.stringify(told)).toContain('Bo');
    expect(await (S.guard as Guard).save!()).toBe(false);
    expect(screen.button('Ouvrir le sondage')!.props.disabled).toBe(true);
    expect(S.calls).toEqual([]);
  });

  it('« Garder ma saisie » : elle remplace l’autre version à l’enregistrement', async () => {
    const screen = await openTab();
    screen.write('u-title', 'Titre tapé');
    colleague();
    await screen.click('Garder ma saisie');
    expect(screen.value('u-title')).toBe('Titre tapé');
    expect(screen.button('Garder ma saisie')).toBeUndefined();
    expect(await (S.guard as Guard).save!()).toBe(true);
    expect(S.calls[0]!.params).toMatchObject({ rev: 2, questionnaire: { title: 'Titre tapé' } });
  });

  it('« Prendre la version à jour » : la saisie part, par ce geste seulement', async () => {
    const screen = await openTab();
    screen.write('u-title', 'Titre tapé');
    colleague();
    await screen.click('Prendre la version à jour');
    expect(screen.value('u-title')).toBe('Titre du collègue');
    expect((S.guard as Guard).dirty).toBe(false);
  });

  it('un autre changement après le choix redemande', async () => {
    const screen = await openTab();
    screen.write('u-title', 'Titre tapé');
    colleague();
    await screen.click('Garder ma saisie');
    screen.render();
    colleague({ rev: 3, title: 'Encore un titre' });
    expect(screen.button('Garder ma saisie')).toBeDefined();
  });

  it('même questionnaire, nouvelle révision : aucune question, et l’enregistrement part de la bonne révision', async () => {
    const screen = await openTab();
    screen.write('u-title', 'Titre tapé');
    colleague({ title: 'Retour sur la réunion' });
    screen.render();
    expect(screen.button('Garder ma saisie')).toBeUndefined();
    expect(await (S.guard as Guard).save!()).toBe(true);
    expect(S.calls[0]!.params).toMatchObject({ rev: 2 });
  });

  it('sondage ouvert par un collègue : la saisie reste, et peut partir dans un nouveau brouillon', async () => {
    const screen = await openTab();
    screen.write('u-title', 'Titre tapé');
    screen.render();
    colleague({ title: 'Retour sur la réunion', state: 'open' });
    expect(screen.value('u-title')).toBe('Titre tapé');
    await screen.click('Garder ma saisie dans un nouveau brouillon');
    expect(S.calls).toMatchObject([{ method: 'survey.create', params: { projectId: 'p1', mode: 'named', questionnaire: { title: 'Titre tapé' } } }]);
  });
});

type Screen = ReturnType<typeof playScreen>;
const nameOf = (type: unknown) => (typeof type === 'function' ? (type as { name: string }).name : type);
const part = (screen: Screen, name: string) => screen.render().find((e) => nameOf(e.type) === name)!;
const words = (screen: Screen) => JSON.stringify(screen.render().map((e) => e.props.children));
/** Échap, la croix et le clic à côté : le `onClose` de la fenêtre. */
const dismiss = async (screen: Screen) => {
  (part(screen, 'Modal').props.onClose as () => void)();
  await screen.settle();
};

describe('sondage ouvert : clore, copier, retirer (G-reunions-6, 18, 19)', () => {
  const show = (over: Partial<Survey>) => {
    S.surveys = [survey({ state: 'open', openedAt: '2031-02-03T10:00:00.000Z', ...over }), survey({ id: 's2', title: 'Un autre sondage' })];
    S.replies['survey.close'] = () => survey({ rev: 2, state: 'closed' });
    S.replies['survey.remove'] = () => ({ id: 's1' });
    return openTab();
  };

  it('nominatif, anonyme ici, anonyme ailleurs : « Copier » et « Retirer » sont offerts', async () => {
    for (const over of [{}, { mode: 'anonymous', urn: 'here' }, { mode: 'anonymous', urn: 'elsewhere', responses: null }] as Partial<Survey>[]) {
      const screen = await show(over);
      expect([over, screen.button('Copier')?.props.disabled, screen.button('Retirer')?.props.disabled]).toEqual([over, false, false]);
      S.calls.length = 0;
      await screen.click('Copier');
      expect(methods()).toEqual(['survey.copy']);
    }
  });

  it('retirer un sondage anonyme ouvert dit où vont ses bulletins', async () => {
    const said: string[] = [];
    for (const urn of ['here', 'elsewhere'] as const) {
      const screen = await show({ mode: 'anonymous', urn });
      S.questions.length = 0;
      await screen.click('Retirer');
      said.push(S.questions[0]!.message);
    }
    expect(said[0]).toContain('Les bulletins déjà déposés le suivent dans la corbeille');
    expect(said[1]).toContain('Les bulletins déjà déposés restent sur le poste qui a ouvert le sondage');
    expect(methods()).toEqual(['survey.remove', 'survey.remove']);
  });

  it('anonyme ouvert ailleurs : clore sans résultat, après un avertissement clair', async () => {
    const screen = await show({ mode: 'anonymous', urn: 'elsewhere', responses: null });
    expect(screen.button('Clore le sondage')).toBeUndefined();
    S.answers = [false];
    await screen.click('Clore sans résultat');
    expect(S.calls).toEqual([]);
    expect(S.questions[0]!.title).toBe('Clore ce sondage sans résultat ?');
    for (const told of ['Aucune synthèse', 'supprimés sans être comptés', 'ne se rouvre pas']) expect(S.questions[0]!.message).toContain(told);
    await screen.click('Clore sans résultat');
    expect(S.calls).toMatchObject([{ method: 'survey.close', params: { id: 's1', rev: 1, withoutResults: true } }]);
  });

  it('là où est l’urne, et pour un nominatif, la clôture reste la clôture ordinaire', async () => {
    for (const over of [{}, { mode: 'anonymous', urn: 'here' }] as Partial<Survey>[]) {
      const screen = await show(over);
      expect(screen.button('Clore sans résultat')).toBeUndefined();
      S.calls.length = 0;
      await screen.click('Clore le sondage');
      expect(S.calls[0]!.params).not.toHaveProperty('withoutResults');
    }
  });

  it('la réponse par fichier n’est proposée que pour un nominatif', async () => {
    const note = 'par fichier de réponse';
    expect(words(await show({}))).toContain(note);
    for (const urn of ['here', 'elsewhere'] as const) expect(words(await show({ mode: 'anonymous', urn }))).not.toContain(note);
  });

  it('clore, copier ou retirer pendant la saisie d’une réponse demande d’abord', async () => {
    const screen = await show({});
    screen.write('u-name', 'Camille');
    for (const gesture of ['Clore le sondage', 'Copier', 'Retirer', 'Un autre sondage']) {
      screen.render();
      S.questions.length = 0;
      S.answers = [false];
      await screen.click(gesture);
      expect([gesture, S.questions.map((q) => q.title)]).toEqual([gesture, ['Quitter sans enregistrer ?']]);
    }
    expect(S.calls).toEqual([]);
  });
});

describe('lire une réponse nominative (G-reunions-20)', () => {
  const answers = { note: 4, commentaire: 'Réunion utile' };
  const rights = (right: string) => ({ owner: false, rights: Object.fromEntries(TEAM_RUBRICS.map((r) => [r, right])) });
  const show = (teamRights?: object) => {
    S.surveys = [survey({ state: 'open', responses: 1 })];
    S.data['survey.responses'] = [{ id: 'r1', surveyId: 's1', respondentName: 'Camille', answers, updatedAt: '2031-02-04T09:00:00.000Z' }];
    return openTab(teamRights);
  };

  it('chaque réponse s’ouvre dans la liste, question par question', async () => {
    const said = words(await show());
    for (const told of ['Voir la réponse', 'Réunion utile', 'Sans réponse']) expect(said).toContain(told);
    expect(words(await show(rights('edit')))).toContain('Réunion utile');
  });

  it('qui ne peut que lire le projet voit la liste, pas les réponses, et sait pourquoi', async () => {
    const said = words(await show(rights('read')));
    expect(said).toContain('Camille');
    expect(said).not.toContain('Réunion utile');
    expect(said).toContain('Lire une réponse demande de pouvoir modifier ce projet.');
  });
});

describe('fermer une fenêtre de réponse (G-reunions-17)', () => {
  const closed = vi.fn();
  beforeEach(() => closed.mockClear());
  const answer = (screen: Screen) => (part(screen, 'AnswerForm').props.onChange as (v: object) => void)({ note: 4 });

  it('questionnaire reçu : rien de saisi, la fenêtre se ferme ; sinon elle demande', async () => {
    S.replies['shell.chooseFile'] = () => '/tmp/questionnaire';
    S.replies['survey.readForm'] = () => ({ questionnaire: { title: 'Retour', intro: '', info: '', questions: Q.questions } });
    const screen = playScreen(AnswerFileDialog, { onClose: closed }, []);
    await dismiss(screen);
    expect(closed).toHaveBeenCalledTimes(1);
    await screen.click('Ouvrir un fichier de questionnaire');
    await screen.settle();
    answer(screen);
    S.answers = [false, true];
    await dismiss(screen);
    expect(S.questions).toHaveLength(1);
    expect(closed).toHaveBeenCalledTimes(1);
    expect(part(screen, 'AnswerForm').props.values).toEqual({ note: 4 });
    await dismiss(screen);
    expect(closed).toHaveBeenCalledTimes(2);
    // Le geste nommé ne redemande pas.
    await screen.click('Fermer sans enregistrer');
    expect([closed.mock.calls.length, S.questions.length]).toEqual([3, 2]);
  });

  it('réponse saisie depuis une réunion : même garde', async () => {
    S.surveys = [survey({ state: 'open', meetingId: 'm1' })];
    S.data['meetings.get'] = { participants: [], minutesDraft: null };
    const ctx = { project: { project: { id: 'p1', status: 'active' }, method: { definition: { objectTypes: [], phases: [] } } }, meetingId: 'm1', editable: true };
    const screen = playScreen(MeetingSurveysPanel, { ctx }, ['LoadedCard', 'MeetingSurveyCard', 'MeetingEntryDialog', 'MeetingEntryBody', 'EntryForm']);
    await screen.click('Saisir une réponse sous un autre nom');
    answer(screen);
    screen.render();
    S.answers = [false];
    await dismiss(screen);
    expect(S.questions).toHaveLength(1);
    expect(part(screen, 'AnswerForm').props.values).toEqual({ note: 4 });
    await dismiss(screen);
    expect(part(screen, 'Modal')).toBeUndefined();
  });

  it('un bulletin anonyme en cours de recopie n’est jamais mis en copie de secours au verrouillage', async () => {
    S.surveys = [survey({ state: 'open', mode: 'anonymous', urn: 'here' })];
    const screen = await openTab();
    answer(screen);
    screen.render();
    expect(S.guard).toMatchObject({ dirty: true, onLock: 'refuse' });
  });
});
