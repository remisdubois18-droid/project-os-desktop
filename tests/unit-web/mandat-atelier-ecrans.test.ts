/**
 * Mandat D-288, tranche atelier (vague 9, ligne S16) — « Proposer une action » depuis la synthèse d'un sondage de réunion.
 * Rendu statique (les effets ne s'exécutent pas), aides pures de l'écran et gardes de source ; le parcours réel est dans
 * `tests/e2e/mandat-atelier.spec.ts`.
 *
 * - la synthèse montre un bouton « Proposer une action » par réponse ou conclusion, seulement quand l'écran le demande ;
 * - l'extrait porte le sondage, la question et la réponse choisie (point d'origine), sans recopie à la main, et jamais un nom ;
 * - la carte d'un sondage clos montre le geste seulement si l'hôte (l'écran de la réunion) l'offre : sans droit de créer, rien ;
 * - la fenêtre est celle des réunions (`ProposalDialog`), restreinte aux actions, avec le libellé de l'extrait de la synthèse.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SurveyListEntry } from '../../src/core/contracts/api/surveys';
import { cycleV_2_3_0 } from '../../src/core/methods/library';
import { INSUFFICIENT_MESSAGE, anonymousSummary, answersByQuestion, fromTemplate, summarize, validateQuestionnaire, type SurveySummary } from '../../src/core/surveys';
import panelSource from '../../src/renderer/features/surveys/MeetingSurveysPanel.tsx?raw';
import summarySource from '../../src/renderer/features/surveys/SummaryView.tsx?raw';
import dialogSource from '../../src/renderer/features/meetings/ProposalDialog.tsx?raw';
import { withoutTags } from '../helpers/texte-html';

const calls: string[] = [];
vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: (method: string) => {
    calls.push(method);
    return Promise.reject(new Error(`appel inattendu : ${method}`));
  },
}));

const panel = await import('../../src/renderer/features/surveys/MeetingSurveysPanel');
const view = await import('../../src/renderer/features/surveys/SummaryView');
const { ProposalDialog } = await import('../../src/renderer/features/meetings/ProposalDialog');
const { ToastProvider } = await import('../../src/renderer/components/toast');

const stripComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const noop = () => undefined;

const summary: SurveySummary = {
  status: 'ok',
  responses: 6,
  message: null,
  questions: [
    { key: 'choix', label: 'Option retenue', type: 'enum', kind: 'choice', answered: 6, options: [{ key: 'c1', label: 'Atelier en mars', count: 4, share: 0.67 }, { key: 'c2', label: 'Atelier en avril', count: 1, share: 0.17 }], top: ['c1'] },
    { key: 'note', label: 'Note', type: 'integer', kind: 'number', answered: 6, mean: 3.5, median: 4, min: 1, max: 5, distribution: [{ value: 4, count: 6 }] },
    { key: 'quand', label: 'Date du prochain atelier', type: 'date', kind: 'dates', answered: 3, values: [{ value: '2027-03-12', count: 3 }] },
    { key: 'duree', label: 'Durée', type: 'boolean', kind: 'withheld', message: INSUFFICIENT_MESSAGE },
    { key: 'avis', label: 'Avis', type: 'longtext', kind: 'texts', answered: 2, texts: ['Former les agents avant la bascule', 'Un <b>texte</b>'] },
  ],
} as SurveySummary;

describe('atelier — synthèse : un bouton par réponse ou conclusion, seulement sur demande', () => {
  it('sans `onPropose` (onglet « Sondages ») : aucun bouton, rendu inchangé', () => {
    const html = renderToStaticMarkup(createElement(view.SummaryView, { summary }));
    expect(html).not.toContain('Proposer une action');
    expect(html).not.toContain('data-survey-propose');
  });

  it('avec `onPropose` : option, statistiques, date et texte ont chacun leur bouton ; rien pour une question retenue sous le seuil', () => {
    const html = renderToStaticMarkup(createElement(view.SummaryView, { summary, onPropose: noop }));
    expect((html.match(/data-survey-propose=/g) ?? []).length).toBe(2 + 1 + 1 + 2);
    expect(html).toContain('Proposer une action');
    const withheld = html.slice(html.indexOf('data-survey-result="duree"'), html.indexOf('data-survey-result="avis"'));
    expect(withheld).not.toContain('data-survey-propose');
    // Le nom accessible dit d'où part la proposition.
    expect(html).toContain('aria-label="Proposer une action depuis « Atelier en mars »"');
    // Options et dates : boutons hors des cellules du tableau (en-têtes de ligne inchangés).
    expect(html).toMatch(/<th scope="row">Atelier en mars<span class="badge badge-info survey-top-badge">le plus choisi<\/span><\/th>/);
    expect(html).toContain('<th scope="row">12/03/2027</th>');
  });

  it('option ou date que personne n’a choisie : aucun bouton', () => {
    const zero = { ...summary.questions[0]!, options: [{ key: 'c1', label: 'Atelier en mars', count: 4, share: 1 }, { key: 'c3', label: 'Jamais', count: 0, share: 0 }] } as SurveySummary['questions'][number];
    expect(view.summaryPicks(zero).map((p) => p.name)).toEqual(['Atelier en mars']);
  });

  it('synthèse absente (sous le seuil) : la phrase seule, aucun bouton', () => {
    const none = renderToStaticMarkup(createElement(view.SummaryView, { summary: { status: 'insufficient', responses: null, message: INSUFFICIENT_MESSAGE, questions: [] }, onPropose: noop }));
    expect(withoutTags(none)).toBe(INSUFFICIENT_MESSAGE);
  });

  it('l’écran ne recalcule rien et n’écrit rien : aucun appel au serveur dans la synthèse', () => {
    expect(summarySource).not.toMatch(/summarize|anonymousSummary|answersByQuestion/);
    expect(stripComments(summarySource)).not.toMatch(/\bcall\(|callIfAllowed\(/);
  });
});

describe('atelier — choix d’une réponse : extrait et point d’origine', () => {
  const choice = summary.questions[0]!;
  it('option : sondage, question, option, effectif et part ; accord du pluriel sans « (s) »', () => {
    const picks = view.summaryPicks(choice);
    expect(picks.map((p) => p.answer)).toEqual(['« Atelier en mars » : 4 réponses sur 6 (67 %)', '« Atelier en avril » : 1 réponse sur 6 (17 %)']);
    const excerpt = view.summaryExcerpt('Atelier de lancement', picks[1]!);
    expect(excerpt).toBe('Sondage « Atelier de lancement », question « Option retenue » : « Atelier en avril » : 1 réponse sur 6 (17 %)');
    expect(excerpt).not.toContain('(s)');
  });

  it('nombre, dates et textes', () => {
    expect(view.summaryPicks(summary.questions[1]!).map((p) => p.answer)).toEqual(['moyenne 3,5 ; médiane 4 ; minimum 1 ; maximum 5 (6 réponses)']);
    expect(view.summaryPicks(summary.questions[2]!).map((p) => p.answer)).toEqual(['« 12/03/2027 » : 3 réponses']);
    expect(view.summaryPicks(summary.questions[4]!).map((p) => p.answer)).toEqual(['« Former les agents avant la bascule »', '« Un <b>texte</b> »']);
    expect(view.summaryPicks(summary.questions[3]!)).toEqual([]);
  });

  it('extrait borné à la taille du contrat (10 000 caractères), même pour un long commentaire', () => {
    const long = { key: 'avis', label: 'Avis', type: 'longtext', kind: 'texts', answered: 1, texts: ['x'.repeat(50_000)] } as SurveySummary['questions'][number];
    const excerpt = view.summaryExcerpt('Atelier', view.summaryPicks(long)[0]!);
    expect(excerpt.length).toBeLessThanOrEqual(10_000);
    expect(excerpt.endsWith('…')).toBe(true);
  });

  it('sondage anonyme : l’extrait d’un commentaire ne porte aucun nom ; un sondage nominatif non plus', () => {
    const q = validateQuestionnaire(fromTemplate('satisfaction'));
    if (!q.ok) throw new Error('modèle invalide');
    const questions = q.questionnaire.questions;
    const identity = <T,>(list: readonly T[]): T[] => [...list];
    const anonymous = anonymousSummary({ questions, answers: { note: [1, 2, 3, 4, 5], duree: [true, true, false, true, true], commentaire: ['a', 'b', 'c', 'REPERE-ANONYME', 'e'] }, ballots: 5, threshold: 5, closed: true, shuffle: identity });
    const named = summarize(questions, answersByQuestion(questions, [{ note: 4, duree: true, commentaire: 'TEXTE-ANA' }, { note: 2, duree: false, commentaire: 'TEXTE-BO' }]), 2);
    for (const s of [anonymous, named]) {
      for (const question of s.questions) {
        for (const pick of view.summaryPicks(question)) {
          const source = panel.proposalSource('Satisfaction du comité', pick);
          expect(source.excerpt).not.toMatch(/Ana|Bo Présent|Présente/);
          expect(source.label).toBe(`Sondage : Satisfaction du comité — question : ${question.label}`);
        }
      }
    }
    const texts = anonymous.questions.find((x) => x.kind === 'texts')!;
    expect(view.summaryPicks(texts).map((p) => p.answer)).toContain('« REPERE-ANONYME »');
  });

  it('la source remise à la fenêtre : action ou exigence (jamais une décision), libellé de l’extrait de la synthèse', () => {
    const source = panel.proposalSource('Atelier', view.summaryPicks(choice)[0]!);
    expect(source).toEqual({
      label: 'Sondage : Atelier — question : Option retenue',
      excerpt: 'Sondage « Atelier », question « Option retenue » : « Atelier en mars » : 4 réponses sur 6 (67 %)',
      excerptLabel: 'Extrait source (synthèse du sondage)',
      natures: ['action', 'requirement'],
    });
  });
});

describe('atelier — carte d’un sondage de la réunion', () => {
  const entry = (over: Partial<SurveyListEntry>): SurveyListEntry => ({
    id: 's1',
    projectId: 'p1',
    rev: 2,
    title: 'Atelier de lancement',
    mode: 'anonymous',
    state: 'closed',
    updatedAt: '2026-11-26T10:00:00.000Z',
    openedAt: '2026-11-26T09:00:00.000Z',
    closedAt: '2026-11-26T11:00:00.000Z',
    meetingId: 'm1',
    questionCount: 3,
    ...over,
  });
  const card = (over: Partial<Parameters<typeof panel.MeetingSurveyCard>[0]>) =>
    renderToStaticMarkup(
      createElement(panel.MeetingSurveyCard, { survey: entry({}), presents: null, canWrite: true, canReadResponses: true, minutes: 'hidden', onEnter: noop, onAdd: noop, ...over }),
    );

  it('garde : sondage clos et geste offert par l’écran de la réunion ; sinon rien', () => {
    const gate = (over: Partial<Parameters<typeof panel.proposeGate>[0]>) => panel.proposeGate({ survey: entry({}), offered: true, canReadResults: true, ...over });
    expect(gate({})).toBe(true);
    expect(gate({ survey: entry({ mode: 'named' }) })).toBe(true);
    for (const state of ['draft', 'open'] as const) expect(gate({ survey: entry({ state }) }), state).toBe(false);
    // Geste non offert par l'écran de la réunion (le passage n'offre `propose` qu'avec le droit de proposer, sur une réunion
    // modifiable) : rien. La garde du droit elle-même est dans le passage ; elle est essayée par l'e2e une fois intégrée.
    expect(gate({ offered: false })).toBe(false);
    // Synthèse non lisible par le compte : pas de geste mort.
    expect(gate({ canReadResults: false })).toBe(false);
  });

  it('le bouton n’apparaît que si la carte reçoit `onPropose`', () => {
    expect(card({ onPropose: noop })).toContain('Proposer une action depuis la synthèse');
    expect(card({ onPropose: noop })).toContain('data-survey-propose-from="s1"');
    expect(card({})).not.toContain('Proposer une action');
    // Garde existante tenue : jamais « Proposer comme décision ».
    expect(card({ onPropose: noop })).not.toMatch(/Proposer comme décision|décision/i);
  });

  it('le panneau n’écrit toujours rien lui-même : la proposition passe par l’écran de la réunion (`propose`)', () => {
    const code = stripComments(panelSource);
    for (const forbidden of ['createProposal', 'checkProposal', "from '../meetings"]) expect(code, forbidden).not.toContain(forbidden);
    expect(code).toContain('call(\'survey.results\'');
    expect(code).toMatch(/\.propose\b/);
    expect(code).toContain('<SummaryView summary=');
    expect(code).toContain('onPropose=');
    expect(calls).toEqual([]);
  });
});

describe('atelier — fenêtre des réunions réemployée (`ProposalDialog`, prop facultative `origin`)', () => {
  const ctx = { method: { definition: cycleV_2_3_0 }, items: [] } as unknown as Parameters<typeof ProposalDialog>[0]['ctx'];
  const render = (over: Partial<Parameters<typeof ProposalDialog>[0]>) =>
    renderToStaticMarkup(
      createElement(ToastProvider, null, createElement(ProposalDialog, { ctx, meetingId: 'm1', sourceLabel: 'Sondage : Atelier — question : Avis', excerpt: 'EXTRAIT-777', onClose: noop, ...over })),
    );

  it('sans `origin` : rendu inchangé (actions et décisions, extrait de la note de réunion)', () => {
    const html = render({});
    expect(html).toContain('Extrait source (note de réunion)');
    expect(html).toMatch(/<option value="action"[^>]*>Action<\/option>/);
    expect(html).toMatch(/<option value="decision"[^>]*>Décision<\/option>/);
  });

  it('avec `origin` : actions seulement, libellé de la synthèse, extrait prérempli', () => {
    const html = render({ origin: { excerptLabel: 'Extrait source (synthèse du sondage)', natures: ['action', 'requirement'] } });
    expect(html).toContain('Extrait source (synthèse du sondage)');
    expect(html).not.toContain('note de réunion');
    expect(html).toMatch(/<option value="action"[^>]*>Action<\/option>/);
    expect(html).not.toContain('value="decision"');
    expect(html).toContain('EXTRAIT-777');
    expect(html).toContain('Proposer depuis « Sondage : Atelier — question : Avis »');
  });

  it('rien n’est créé avant la confirmation : la création reste dans `submit` ; « Annuler » ferme sans appel', () => {
    const code = stripComments(dialogSource);
    expect(code.match(/call\('meetings\.createProposal'/g)).toHaveLength(1);
    expect(code).toMatch(/const submit = async[\s\S]*call\('meetings\.createProposal'/);
    expect(code).toContain('<Button onClick={onClose}>Annuler</Button>');
    expect(calls).toEqual([]);
  });
});
