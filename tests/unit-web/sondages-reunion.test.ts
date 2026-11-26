/**
 * SONDAGES-REUNIONS, étapes 3 et 4 — panneau « Sondages de la réunion ». Rendu statique (les effets ne s'exécutent pas),
 * aides pures de l'écran et gardes de source ; le parcours réel est dans `tests/e2e/sondages-reunion.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Survey, SurveyListEntry } from '../../src/core/contracts/api/surveys';
import { INSUFFICIENT_MESSAGE, anonymousSummary, answersByQuestion, fromTemplate, summarize, validateQuestionnaire } from '../../src/core/surveys';
import panelSource from '../../src/renderer/features/surveys/MeetingSurveysPanel.tsx?raw';
import indexSource from '../../src/renderer/features/surveys/index.tsx?raw';
import tabSource from '../../src/renderer/features/surveys/SurveysTab.tsx?raw';

const calls: string[] = [];
vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: (method: string) => {
    calls.push(method);
    return Promise.reject(new Error(`appel inattendu : ${method}`));
  },
}));

const panel = await import('../../src/renderer/features/surveys/MeetingSurveysPanel');
const tab = await import('../../src/renderer/features/surveys/SurveysTab');
const messages = await import('../../src/renderer/features/surveys/messages');
const { ToastProvider } = await import('../../src/renderer/components/toast');
const { surveysFeature } = await import('../../src/renderer/features/surveys');
const { meetingPanels } = await import('../../src/renderer/features/registry');

const stripComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const code = stripComments(panelSource);

const entry = (over: Partial<SurveyListEntry>): SurveyListEntry => ({
  id: 's1',
  projectId: 'p1',
  rev: 2,
  title: 'Satisfaction du comité',
  mode: 'named',
  state: 'open',
  updatedAt: '2026-11-26T10:00:00.000Z',
  openedAt: '2026-11-26T09:00:00.000Z',
  closedAt: null,
  meetingId: 'm1',
  questionCount: 3,
  ...over,
});
const PRESENTS = [
  { name: 'Ana Présente', accountId: null, answered: true },
  { name: 'Bo Présent', accountId: 'acc-bo', answered: false },
];
const noop = () => undefined;
const card = (over: Partial<Parameters<typeof panel.MeetingSurveyCard>[0]>) =>
  renderToStaticMarkup(
    createElement(panel.MeetingSurveyCard, { survey: entry({}), presents: PRESENTS, canWrite: true, canReadResponses: true, minutes: 'hidden', onEnter: noop, onAdd: noop, ...over }),
  );

describe('SONDAGES-REUNIONS — panneau inscrit', () => {
  it('une entrée `meetingPanels` d’ordre 40, après les panneaux existants ; l’onglet « Sondages » est inchangé', () => {
    expect(surveysFeature.meetingPanels).toHaveLength(1);
    expect(surveysFeature.meetingPanels![0]).toMatchObject({ key: 'surveys-meeting', order: 40 });
    expect(surveysFeature.projectTabs!.map((t) => [t.key, t.label, t.order])).toEqual([['surveys', 'Sondages', 50]]);
    const keys = meetingPanels().map((p) => p.key);
    expect(keys.at(-1)).toBe('surveys-meeting');
    expect(indexSource).toContain('MeetingSurveysPanel');
  });
});

describe('SONDAGES-REUNIONS — présents proposés (sondage nominatif seulement)', () => {
  it('nominatif, avec le droit de lire les réponses : chaque présent, « a répondu » ou « pas encore », et la saisie proposée', () => {
    const html = card({});
    expect(html).toContain('Ana Présente');
    expect(html).toContain('Bo Présent');
    expect(html).toMatch(/Ana Présente[\s\S]*?a répondu[\s\S]*?Bo Présent[\s\S]*?pas encore/);
    expect((html.match(/data-survey-present=/g) ?? []).length).toBe(2);
    expect(html).toContain('Saisir sa réponse');
  });

  it('nominatif, sans le droit de lire les réponses une à une : aucune liste, aucun nom', () => {
    const html = card({ canReadResponses: false, canWrite: false });
    for (const needle of ['Ana Présente', 'Bo Présent', 'a répondu', 'pas encore', 'data-survey-present']) expect(html, needle).not.toContain(needle);
    // Même si le droit d'écrire était dit acquis par erreur : la liste suit le droit de lire les réponses.
    expect(card({ canReadResponses: false, canWrite: true })).not.toMatch(/Ana Présente|Bo Présent|a répondu|pas encore/);
  });

  it('nominatif clos ou en brouillon : la liste reste lisible, la saisie n’est plus proposée', () => {
    for (const state of ['closed', 'draft'] as const) {
      const html = card({ survey: entry({ state }) });
      expect(html, state).not.toContain('Saisir sa réponse');
    }
    expect(card({ survey: entry({ state: 'closed' }) })).toContain('a répondu');
    expect(card({ survey: entry({ state: 'draft' }) })).not.toContain('a répondu');
  });

  it('anonyme : aucun nom de participant, aucun rapprochement, aucun décompte — même si des présents sont transmis par erreur', () => {
    for (const state of ['draft', 'open', 'closed'] as const) {
      const html = card({ survey: entry({ mode: 'anonymous', state }) });
      for (const needle of ['Ana Présente', 'Bo Présent', 'a répondu', 'pas encore', 'data-survey-present', 'Saisir sa réponse', 'présents ont répondu']) expect(html, `${state} ${needle}`).not.toContain(needle);
      // Aucun nombre dans la carte d'un sondage anonyme (ni bulletins, ni présents).
      expect(html.replace(/<[^>]+>/g, '').replace('Satisfaction du comité', ''), state).not.toMatch(/\d/);
      expect(html).toContain(panel.ANONYMOUS_NOTE);
    }
  });
});

describe('SONDAGES-REUNIONS — bouton « Ajouter la synthèse au compte rendu »', () => {
  const gate = (over: Partial<Parameters<typeof panel.minutesGate>[0]>) =>
    panel.minutesGate({ survey: entry({ state: 'closed' }), hasDraft: true, canSaveDraft: true, canReadResponses: true, editable: true, ...over });

  it('sondage clos seulement ; droit d’enregistrer le brouillon ; nominatif : droit de lire les réponses ; réunion modifiable', () => {
    expect(gate({})).toBe('ready');
    expect(gate({ survey: entry({ state: 'open' }) })).toBe('hidden');
    expect(gate({ survey: entry({ state: 'draft' }) })).toBe('hidden');
    expect(gate({ canSaveDraft: false })).toBe('hidden');
    expect(gate({ editable: false })).toBe('hidden');
    expect(gate({ canReadResponses: false })).toBe('hidden');
    // Anonyme : la synthèse figée suffit, le droit de lire des réponses nominatives n'entre pas en jeu.
    expect(gate({ survey: entry({ state: 'closed', mode: 'anonymous' }), canReadResponses: false })).toBe('ready');
    expect(gate({ survey: entry({ state: 'open', mode: 'anonymous' }) })).toBe('hidden');
    expect(gate({ hasDraft: false })).toBe('no-draft');
  });

  it('la carte montre le bouton quand il est prêt, une consigne sans brouillon, rien sinon ; jamais « Proposer comme décision »', () => {
    const ready = card({ survey: entry({ state: 'closed' }), minutes: 'ready' });
    expect(ready).toContain('Ajouter la synthèse au compte rendu');
    const noDraft = card({ survey: entry({ state: 'closed' }), minutes: 'no-draft' });
    expect(noDraft).not.toContain('<button type="button" class="btn btn-secondary" data-survey-add');
    expect(noDraft).toContain(panel.NO_DRAFT_NOTE);
    expect(card({ survey: entry({ state: 'closed' }), minutes: 'hidden' })).not.toContain('Ajouter la synthèse');
    for (const html of [ready, noDraft]) expect(html).not.toMatch(/Proposer comme décision|décision/i);
  });

  it('avertissement de l’aperçu (relance 1, point 8) : rien aux invités avant la publication ; Word, page web, courriel, textes des commentaires ; nom de l’auteur pour un nominatif', () => {
    for (const mode of ['named', 'anonymous'] as const) {
      const text = panel.minutesWarning(mode);
      expect(text.startsWith('Ce texte entrera dans le compte rendu de la réunion. Tant que la section « Sondages » est dans le brouillon, les invités de la réunion ne reçoivent pas le brouillon ; ils reçoivent le compte rendu une fois publié, qui sort aussi en Word, en page web et par courriel.'), mode).toBe(true);
      for (const needle of ['commentaires', 'corriger']) expect(text, `${mode} ${needle}`).toContain(needle);
      // L'ancienne règle (« remis tel quel aux invités dès le brouillon ») n'est plus dite.
      expect(text, mode).not.toContain('dès le brouillon');
      expect(text, mode).not.toContain('remis tel quel');
    }
    expect(panel.minutesWarning('named')).toContain('avec le nom de leur auteur');
    expect(panel.minutesWarning('anonymous')).toContain('sans nom');
    expect(panel.minutesWarning('anonymous')).not.toContain('avec le nom de leur auteur');
  });
});

describe('SONDAGES-REUNIONS — texte ajouté au compte rendu (aides de l’écran)', () => {
  const q = validateQuestionnaire(fromTemplate('satisfaction'));
  if (!q.ok) throw new Error('modèle invalide');
  const questions = q.questionnaire.questions;
  const survey = (over: Partial<Survey>): Survey =>
    ({ ...entry({ state: 'closed', closedAt: '2026-11-26T12:00:00.000Z' }), intro: '', info: '', questions, layout: null, threshold: 5, urn: 'none', responses: null, uncounted: null, uncountedRaw: false, closingUndone: false, station: null, createdAt: '', createdBy: '', updatedBy: '', ...over }) as Survey;
  const responses = [
    { respondentName: 'Ana Présente', answers: { note: 4, duree: true, commentaire: 'TEXTE-ANA' } },
    { respondentName: 'Bo Présent', answers: { note: 2, duree: false, commentaire: 'TEXTE-BO' } },
  ];
  const identity = <T,>(list: readonly T[]): T[] => [...list];

  it('nominatif : textes avec le nom de l’auteur ; sans les réponses lues : aucun texte n’est produit', () => {
    const summary = summarize(questions, answersByQuestion(questions, responses.map((r) => r.answers)), 2);
    const text = panel.minutesTextFor({ survey: survey({}), summary, responses, asOf: '2026-11-27' });
    expect(text).toContain('- Ana Présente : TEXTE-ANA');
    expect(text).toContain('Réponses reçues : 2');
    expect(panel.minutesTextFor({ survey: survey({}), summary, responses: null, asOf: '2026-11-27' })).toBeNull();
  });

  it('anonyme : seule la synthèse entre — des réponses transmises par erreur n’y changent rien, aucun nom', () => {
    const summary = anonymousSummary({ questions, answers: { note: [1, 2, 3, 4, 5], duree: [true, true, false, true, true], commentaire: ['a', 'b', 'c', 'REPERE-ANONYME', 'e'] }, ballots: 5, threshold: 5, closed: true, shuffle: identity });
    const anonymous = survey({ mode: 'anonymous' });
    const text = panel.minutesTextFor({ survey: anonymous, summary, responses, asOf: '2026-11-27' })!;
    expect(text).toBe(panel.minutesTextFor({ survey: anonymous, summary, responses: null, asOf: '2026-11-27' }));
    expect(text).toContain('- REPERE-ANONYME');
    expect(text).not.toMatch(/Ana|Bo |TEXTE-/);
    const low = panel.minutesTextFor({ survey: anonymous, summary: { status: 'insufficient', responses: null, message: INSUFFICIENT_MESSAGE, questions: [] }, responses: null, asOf: '2026-11-27' })!;
    expect(low).toBe(`Sondage « Satisfaction du comité » (anonyme)\n${INSUFFICIENT_MESSAGE}`);
  });

  it('section : le texte s’ajoute à la suite de ce que la section porte déjà, sans rien en retirer', () => {
    expect(panel.joinSectionBody('', 'Nouveau')).toBe('Nouveau');
    expect(panel.joinSectionBody('  \n', 'Nouveau')).toBe('Nouveau');
    expect(panel.joinSectionBody('Déjà là\n', 'Nouveau')).toBe('Déjà là\n\nNouveau');
  });

  it('brouillon modifié entre-temps : le geste est refait une fois après relecture ; tout autre refus remonte ; un second conflit aussi', async () => {
    const conflict = Object.assign(new Error('Rechargez'), { code: 'CONFLICT' });
    let n = 0;
    expect(await panel.sendWithOneReload(async () => (++n === 1 ? Promise.reject(conflict) : 'ok'))).toBe('ok');
    expect(n).toBe(2);
    n = 0;
    await expect(panel.sendWithOneReload(async () => (++n, Promise.reject(Object.assign(new Error('non'), { code: 'FORBIDDEN' }))))).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(n).toBe(1);
    n = 0;
    await expect(panel.sendWithOneReload(async () => (++n, Promise.reject(conflict)))).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(n).toBe(2);
  });
});

describe('SONDAGES-REUNIONS — gardes de source du panneau', () => {
  it('toute lecture passe par `callIfAllowed` : aucun appel « pour voir »', () => {
    for (const method of ['survey.list', 'survey.get', 'survey.results', 'survey.responses', 'meetings.get']) {
      expect(code, method).toContain(`callIfAllowed('${method}'`);
      expect(code, method).not.toMatch(new RegExp(`(?<!callIfAllowed)\\bcall\\('${method.replace('.', '\\.')}'`));
    }
    // La seule écriture du panneau lui-même : enregistrer le brouillon. Créer un sondage et poser une réponse passent par les
    // formes de l'onglet « Sondages » (relance 1, B2).
    const direct = [...code.matchAll(/(?<![A-Za-z])call\('([a-zA-Z.]+)'/g)].map((m) => m[1]).sort();
    expect([...new Set(direct)]).toEqual(['meetings.saveMinutesDraft']);
    // Le rendu statique n'a déclenché aucun appel.
    expect(calls).toEqual([]);
  });

  it('les réponses nominatives ne sont lues que pour un sondage nominatif ; rien ne touche un bulletin ni une proposition', () => {
    for (const m of code.matchAll(/callIfAllowed\('survey\.responses'/g)) {
      const before = code.slice(Math.max(0, m.index! - 160), m.index!);
      expect(before).toMatch(/mode === 'named'/);
    }
    for (const forbidden of ['castBallot', 'checkUrn', 'recordClosing', 'checkProposal', 'createProposal', 'Proposer comme décision', 'process.env', 'localStorage']) expect(code, forbidden).not.toContain(forbidden);
  });

  it('le bouton vers l’onglet « Sondages » emploie la clé d’un onglet de module (`tab:surveys`)', () => {
    expect(code).toContain("navigate({ kind: 'project', projectId, tab: 'tab:surveys' })");
    expect(surveysFeature.projectTabs![0]!.key).toBe('surveys');
  });

  it('réemploi : formulaire, doublon de nom, avertissement d’anonymat, texte du noyau, aide des présents', () => {
    for (const needle of ['NewSurveyDialog', 'EntryForm', 'surveyMinutesText', 'presentRespondents', 'SURVEYS_SECTION_KEY']) expect(code, needle).toContain(needle);
  });
});

describe('SONDAGES-REUNIONS, relance 1 (B2) — une seule forme des fenêtres', () => {
  const q = validateQuestionnaire(fromTemplate('satisfaction'));
  if (!q.ok) throw new Error('modèle invalide');
  const loaded = { ...entry({}), intro: '', info: '', questions: q.questionnaire.questions, layout: null, threshold: 5, urn: 'none', responses: null, uncounted: null, uncountedRaw: false, closingUndone: false, station: null, createdAt: '', createdBy: '', updatedBy: '' } as unknown as Survey;
  const FROZEN = 'Le mode est figé à l’ouverture du sondage.';

  it('« Nouveau sondage pour cette réunion » est la fenêtre de l’onglet « Sondages » : même contenu, plus le titre et la note', () => {
    const own = renderToStaticMarkup(createElement(panel.MeetingNewSurveyDialog, { projectId: 'p1', meetingId: 'm1', onClose: noop, onCreated: noop }));
    const shared = renderToStaticMarkup(createElement(tab.NewSurveyDialog, { projectId: 'p1', onClose: noop, onCreated: noop }));
    expect(shared).toContain(FROZEN);
    expect(own).toContain(FROZEN);
    expect(own).toContain('Nouveau sondage pour cette réunion');
    expect(own).toContain(panel.TAB_NOTE);
    // Sans les propriétés facultatives : la fenêtre de l'onglet, sans note, sous son titre.
    expect(shared).not.toContain(panel.TAB_NOTE);
    expect(shared).not.toContain('pour cette réunion');
    // Aux identifiants générés près, la fenêtre du panneau est celle de l'onglet avec son titre et sa note.
    const flat = (html: string) => html.replace(/(id|for|name|aria-labelledby|aria-describedby)="[^"]*"/g, '$1').replace(/style="[^"]*"/g, '');
    const withoutExtras = flat(own).replace('Nouveau sondage pour cette réunion', 'Nouveau sondage').replace(`<p class="small muted" role="note">${panel.TAB_NOTE}</p>`, '');
    expect(withoutExtras).toBe(flat(shared));
  });

  it('« Saisir une réponse » est le formulaire de l’onglet « Sondages », avec le nom du présent au départ', () => {
    const within = (node: ReturnType<typeof createElement>) => renderToStaticMarkup(createElement(ToastProvider, null, node));
    const own = within(createElement(panel.MeetingEntryBody, { survey: loaded, present: PRESENTS[1]!, onRecorded: noop }));
    const shared = within(createElement(tab.EntryForm, { survey: loaded, onRecorded: noop }));
    expect(own).toContain('value="Bo Présent"');
    expect(shared).toContain('value=""');
    expect(shared).not.toContain('Bo Présent');
    for (const html of [own, shared]) {
      expect(html).toContain('data-survey="saisie"');
      expect(html).toContain(messages.NAMED_ENTRY_NOTE);
      expect(html).toContain('Enregistrer cette réponse');
    }
    // Sous un autre nom : formulaire vide, exactement celui de l'onglet.
    const flat = (html: string) => html.replace(/(id|for|name|aria-labelledby|aria-describedby)="[^"]*"/g, '$1');
    expect(flat(within(createElement(panel.MeetingEntryBody, { survey: loaded, present: null, onRecorded: noop })))).toBe(flat(shared));
  });

  it('gardes de source : le panneau n’a plus ses copies ; l’onglet n’a gagné que deux `export` et des propriétés facultatives', () => {
    for (const gone of ['NewMeetingSurveyDialog', 'PresentEntryDialog', 'SURVEY_TEMPLATES', 'fromTemplate', 'checkAnswers', 'sendWithDuplicateChoice', "call('survey.create'", "call('survey.answer'", 'AnswerForm']) expect(code, gone).not.toContain(gone);
    expect(code).toMatch(/import \{[^}]*\bEntryForm\b[^}]*\bNewSurveyDialog\b[^}]*\} from '\.\/SurveysTab'/);
    const tabCode = stripComments(tabSource);
    expect(tabCode).toContain('export function NewSurveyDialog(');
    expect(tabCode).toContain('export function EntryForm(');
    // Le compte relié du présent n'est transmis que par l'aide pure du noyau, sur le nom saisi.
    expect(tabCode).toContain('respondentAccountFor(start, name)');
    expect(tabCode).toMatch(/call\('survey\.answer', \{ surveyId: survey\.id, respondentName: name, \.\.\.\(accountId \? \{ respondentAccountId: accountId \} : \{\}\), answers: checked\.values/);
    // `reset()` remet le nom de départ (vide dans l'onglet).
    expect(tabCode).toContain("setName(start?.name ?? '');");
    // La création rattachée ne part que si une réunion est donnée.
    expect(tabCode).toContain('...(meetingId ? { meetingId } : {})');
    // L'onglet lui-même n'emploie aucune des propriétés facultatives.
    expect(tabCode).toContain('<EntryForm survey={survey} onRecorded={() => detail.reload()} />');
    expect(tabCode).not.toMatch(/<NewSurveyDialog[^>]*(meetingId|title|note)=/);
  });
});
