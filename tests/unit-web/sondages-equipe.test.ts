/**
 * Sondages d'un projet partagé avec une équipe : l'écran dit où l'on vote, comment chacun répond et qui lit les réponses. Un projet non partagé garde
 * ses phrases. Ce que ces phrases promettent est éprouvé entre de vrais ordinateurs par `tests/integration/equipe-sondages.test.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Survey } from '../../src/core/contracts/api/surveys';
import type { ProjectTeamRights } from '../../src/core/contracts/entities';
import { isShared } from '../../src/core/domain/project-writable';
import { fromTemplate } from '../../src/core/surveys';
import { TEAM_RUBRICS } from '../../src/core/team/profiles';
import { bannedWordsIn, MAX_SENTENCE_WORDS, sentencesOf, wordCount } from '../../src/core/ui/lexique';
import { ToastProvider } from '../../src/renderer/components/toast';
import panelSource from '../../src/renderer/features/surveys/MeetingSurveysPanel.tsx?raw';
import tabSource from '../../src/renderer/features/surveys/SurveysTab.tsx?raw';

vi.mock('../../src/renderer/api/client', async (original) => ({
  ...(await original<object>()),
  call: (method: string) => Promise.reject(new Error(`appel inattendu : ${method}`)),
}));

const m = await import('../../src/renderer/features/surveys/messages');
const { AnonymityNotice } = await import('../../src/renderer/features/surveys/AnonymityNotice');
const { FilePanel } = await import('../../src/renderer/features/surveys/FileResponses');
const { MeetingNewSurveyDialog } = await import('../../src/renderer/features/surveys/MeetingSurveysPanel');
const { DraftPanel } = await import('../../src/renderer/features/surveys/QuestionsEditor');
const { NewSurveyDialog } = await import('../../src/renderer/features/surveys/SurveysTab');

const noop = () => undefined;
const draw = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(createElement(ToastProvider, null, node));
const survey = (over: Partial<Survey> = {}): Survey =>
  ({ id: 's1', projectId: 'p1', rev: 1, state: 'draft', mode: 'named', threshold: 5, urn: 'none', responses: 0, layout: null, updatedBy: 'Ana', ...fromTemplate('satisfaction'), ...over }) as unknown as Survey;

it('un projet est partagé dès que le service donne les droits de la personne, même en Lecture', () => {
  const lecture = { owner: false, rights: Object.fromEntries(TEAM_RUBRICS.map((r) => [r, 'read'])) } as unknown as ProjectTeamRights;
  expect(isShared({ teamRights: undefined })).toBe(false);
  expect(isShared({ teamRights: lecture })).toBe(true);
});

describe('avant l’ouverture', () => {
  it('sondage anonyme : la première phrase dit que l’on ne vote que sur un ordinateur, et quoi choisir sinon', () => {
    const shared = draw(createElement(AnonymityNotice, { shared: true }));
    expect(shared).toContain(m.SHARED_ANONYMOUS_NOTE);
    expect(shared.indexOf(m.SHARED_ANONYMOUS_NOTE)).toBeLessThan(shared.indexOf(m.ANONYMITY_GUARANTEES[0]!));
    // Le reste de l'avertissement ne change pas.
    expect(shared.replace(`<p data-survey="anonyme-partage"><strong>${m.SHARED_ANONYMOUS_NOTE}</strong></p>`, '')).toBe(draw(createElement(AnonymityNotice)));
  });

  it('nouveau sondage, depuis l’onglet ou depuis une réunion : qui lira les réponses est dit avant de créer', () => {
    const window = { projectId: 'p1', onClose: noop, onCreated: noop };
    for (const shared of [true, false]) {
      expect(draw(createElement(NewSurveyDialog, { ...window, shared })).includes(m.SHARED_NAMED_NOTE)).toBe(shared);
      expect(draw(createElement(MeetingNewSurveyDialog, { ...window, meetingId: 'm1', shared })).includes(m.SHARED_NAMED_NOTE)).toBe(shared);
    }
  });

  it('brouillon : la phrase suit le mode choisi', () => {
    const editor = (mode: Survey['mode'], shared: boolean) => draw(createElement(DraftPanel, { survey: survey({ mode }), shared, writable: true, busy: false, onSave: async () => null, onOpen: async () => null, onKeepAsNew: async () => null, onTyping: noop, children: null }));
    for (const shared of [true, false]) {
      expect(editor('named', shared).includes(m.SHARED_NAMED_NOTE)).toBe(shared);
      expect(editor('anonymous', shared).includes(m.SHARED_ANONYMOUS_NOTE)).toBe(shared);
    }
    expect(editor('anonymous', true)).not.toContain(m.SHARED_NAMED_NOTE);
    expect(editor('named', true)).not.toContain(m.SHARED_ANONYMOUS_NOTE);
  });

  it('les écrans regardent si le projet est partagé, et la confirmation d’ouverture aussi', () => {
    expect(tabSource).toMatch(/<NewSurveyDialog\s+projectId=\{projectId\}\s+shared=\{isShared\(ctx\.project\)\}/);
    expect(panelSource).toContain('shared={isShared(ctx.project.project)}');
    expect(tabSource).toMatch(/<DraftPanel [^>]*shared=\{shared\}/);
    expect(tabSource).toMatch(/<FilePanel [^>]*shared=\{shared\}/);
    expect(m.openSurveyMessage('anonymous', false, true)).toContain(m.SHARED_OPEN_ANONYMOUS);
    expect(m.openSurveyMessage('anonymous', false, false)).not.toContain(m.SHARED_OPEN_ANONYMOUS);
  });
});

describe('sondage ouvert : une phrase par cas', () => {
  const view = { mode: 'named', urn: 'none', shared: true, mayAnswer: true, reader: false, openedBy: 'Ana' } as const;

  it('projet non partagé : les phrases d’avant', () => {
    const alone = { ...view, shared: false };
    expect(m.openNotes(alone)).toEqual({ top: null, bottom: m.OTHER_STATION_NOTE });
    expect(m.openNotes({ ...alone, mode: 'anonymous', urn: 'here' })).toEqual({ top: null, bottom: m.OTHER_STATION_NOTE });
    expect(m.openNotes({ ...alone, mode: 'anonymous', urn: 'elsewhere' })).toEqual({ top: m.URN_ELSEWHERE_NOTE, bottom: m.OTHER_STATION_NOTE });
  });

  it('anonyme et partagé : ici, les collègues viennent voter ; ailleurs, l’écran nomme la personne qui l’a ouvert', () => {
    const anonymous = { ...view, mode: 'anonymous' } as const;
    expect(m.openNotes({ ...anonymous, urn: 'here' })).toEqual({ top: m.SHARED_URN_HERE_NOTE, bottom: null });
    // En Lecture aussi : le vote ne dépend pas du droit d'écrire dans le projet.
    for (const reader of [true, false]) expect(m.openNotes({ ...anonymous, urn: 'elsewhere', reader, mayAnswer: !reader })).toEqual({ top: m.sharedUrnElsewhere('Ana'), bottom: null });
    expect(m.sharedUrnElsewhere('Ana')).toMatch(/^Ana a ouvert ce sondage sur son ordinateur\./);
  });

  it('nominatif et partagé : qui peut répondre ici le sait, qui est en Lecture apprend comment faire, un projet clos ne promet rien', () => {
    expect(m.openNotes(view)).toEqual({ top: null, bottom: m.SHARED_ANSWER_NOTE });
    expect(m.openNotes({ ...view, mayAnswer: false, reader: true })).toEqual({ top: m.SHARED_READER_NOTE, bottom: null });
    expect(m.openNotes({ ...view, mayAnswer: false })).toEqual({ top: null, bottom: null });
  });

  it('réponse par fichier : dans un projet partagé, elle sert à qui ne peut pas répondre ici', () => {
    const file = (shared: boolean) => draw(createElement(FilePanel, { survey: survey({ state: 'open' }), shared }));
    expect(file(true)).toContain(m.SHARED_FILE_NOTE);
    expect(file(true)).not.toContain(m.FILE_NOTE);
    expect(file(false)).toContain(m.FILE_NOTE);
    expect(file(false)).not.toContain(m.SHARED_FILE_NOTE);
  });
});

it('phrases courtes, sans mot banni ; le bouton cité existe', () => {
  const texts = [m.SHARED_ANONYMOUS_NOTE, m.SHARED_NAMED_NOTE, m.SHARED_OPEN_ANONYMOUS, m.SHARED_URN_HERE_NOTE, m.sharedUrnElsewhere('Ana'), m.SHARED_ANSWER_NOTE, m.SHARED_READER_NOTE, m.SHARED_FILE_NOTE];
  for (const text of texts) {
    expect(bannedWordsIn(text), text).toEqual([]);
    for (const sentence of sentencesOf(text)) expect(wordCount(sentence), sentence).toBeLessThanOrEqual(MAX_SENTENCE_WORDS);
  }
  const quoted = 'Répondre à un questionnaire reçu';
  expect(m.SHARED_READER_NOTE).toContain(`« ${quoted} »`);
  expect(tabSource).toMatch(new RegExp(`<Button size="sm" onClick=\\{\\(\\) => setAnswering\\(true\\)\\}>\\s+${quoted}\\s+</Button>`));
});
