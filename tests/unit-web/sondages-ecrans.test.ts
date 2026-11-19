/**
 * SONDAGES, tranche 3 — écrans (résultats attendus 8 à 10). Rendu statique (les effets ne s'exécutent pas) et gardes de source ;
 * les parcours réels sont dans `tests/e2e/sondages-*.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SurveySummary } from '../../src/core/surveys';
import { INSUFFICIENT_MESSAGE, fromTemplate, validateQuestionnaire } from '../../src/core/surveys';
import urnSource from '../../src/renderer/features/surveys/Urn.tsx?raw';
import tabSource from '../../src/renderer/features/surveys/SurveysTab.tsx?raw';
import formSource from '../../src/renderer/features/surveys/AnswerForm.tsx?raw';
import editorSource from '../../src/renderer/features/surveys/QuestionsEditor.tsx?raw';
import summarySource from '../../src/renderer/features/surveys/SummaryView.tsx?raw';
import indexSource from '../../src/renderer/features/surveys/index.tsx?raw';
import registrySource from '../../src/renderer/features/registry.ts?raw';

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: (method: string) => Promise.reject(new Error(`appel inattendu : ${method}`)),
}));

const { PeopleContext } = await import('../../src/renderer/components/people-context');
const { AnswerForm, issuesByPath } = await import('../../src/renderer/features/surveys/AnswerForm');
const { AnonymityNotice } = await import('../../src/renderer/features/surveys/AnonymityNotice');
const { SummaryView } = await import('../../src/renderer/features/surveys/SummaryView');
const messages = await import('../../src/renderer/features/surveys/messages');

const stripComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('SONDAGES — avertissement : ce que l’anonymat garantit, et ce qu’il ne garantit pas', () => {
  it('les sept limites de la fiche sont dites, sans détour', () => {
    const html = renderToStaticMarkup(createElement(AnonymityNotice));
    expect(messages.ANONYMITY_LIMITS).toHaveLength(7);
    for (const needle of ['voit qui passe', 'compteur monter', 'ajouter des bulletins par la recopie', 'bulletins papier', 'la même chose', 'révéler son auteur', 'fichier de la base', 'deux sauvegardes', 'perdu, restauré ou réaligné']) {
      expect(html, needle).toContain(needle);
    }
    expect(html).toContain('Ce que l’anonymat ne garantit pas');
    expect(html).toContain('Ce que l’anonymat garantit');
    // L'avertissement de l'urne, pour la personne qui répond, dit les trois limites qui la concernent.
    for (const needle of ['voit qui répond', 'révéler son auteur', 'la même chose']) expect(messages.URN_NOTICE).toContain(needle);
    // L'accusé ne recopie rien : aucune variable dans le message.
    expect(messages.URN_RECORDED).not.toMatch(/\$\{|%s|\d/);
  });
});

describe('SONDAGES — formulaire de réponse', () => {
  const q = validateQuestionnaire(fromTemplate('satisfaction'));
  if (!q.ok) throw new Error('modèle invalide');
  const render = (people: { name: string; accountId: string | null }[] | null) =>
    renderToStaticMarkup(
      createElement(PeopleContext.Provider, { value: people }, createElement(AnswerForm, { idPrefix: 'essai', questions: q.questionnaire.questions, layout: null, values: {}, onChange: () => undefined })),
    );

  it('aucun nom de la liste des personnes n’apparaît, même sous le contexte du cadre de l’espace', () => {
    const html = render([{ name: 'Jean Martin', accountId: null }, { name: 'Carla Dupont', accountId: 'acc-1' }]);
    expect(html).not.toContain('Jean Martin');
    expect(html).not.toContain('Carla Dupont');
    expect(html).not.toContain('<datalist');
    expect(html).toBe(render(null));
  });

  it('échelle en boutons, « oui ou non » à trois états, question obligatoire dite, borne du commentaire dite', () => {
    const html = render(null);
    expect(html).toContain('data-survey-scale="note"');
    expect((html.match(/type="radio" name="essai-note"/g) ?? []).length).toBe(5);
    expect(html).toContain('Sans réponse');
    expect(html).toContain('(obligatoire)');
    expect(html).toContain('2000 caractères au plus.');
    // Aucune valeur préremplie.
    expect(html).not.toMatch(/<textarea[^>]*>[^<]+<\/textarea>/);
  });

  it('`autocomplete="off"` est posé sur chaque champ après le rendu, et sur les formulaires', () => {
    expect(formSource).toContain(`querySelectorAll('input, textarea, select').forEach((el) => el.setAttribute('autocomplete', 'off'))`);
    for (const source of [urnSource, tabSource]) expect(source).toMatch(/<form[^>]*autoComplete="off"/);
  });

  it('les refus du serveur sont rangés par question, sans rien d’autre', () => {
    expect(issuesByPath([{ path: 'fields.note', message: 'Obligatoire.' }, { path: 'fields.note', message: 'Second.' }, { nope: 1 }, null])).toEqual({ 'fields.note': 'Obligatoire.' });
    expect(issuesByPath({ reason: 'x' })).toEqual({});
  });
});

describe('SONDAGES — synthèse à l’écran', () => {
  const summary: SurveySummary = {
    status: 'ok',
    responses: 6,
    message: null,
    questions: [
      { key: 'choix', label: 'Option', type: 'enum', kind: 'choice', answered: 6, options: [{ key: 'c1', label: 'A', count: 4, share: 0.67 }, { key: 'c2', label: 'B', count: 2, share: 0.33 }], top: ['c1'] },
      { key: 'duree', label: 'Durée', type: 'boolean', kind: 'withheld', message: INSUFFICIENT_MESSAGE },
      { key: 'avis', label: 'Avis', type: 'longtext', kind: 'texts', answered: 5, texts: ['Un <b>texte</b>'] },
    ],
  };

  it('barres doublées d’un texte ; option la plus choisie mise en avant, jamais retenue', () => {
    const html = renderToStaticMarkup(createElement(SummaryView, { summary }));
    expect(html).toContain('<td>4</td><td>67 %</td>');
    expect(html).toMatch(/class="survey-bar" aria-hidden="true"><span class="survey-bar-fill" style="width:67%"/);
    expect(html).toContain('le plus choisi');
    expect(html).not.toMatch(/retenu|décidé/);
    // Un texte reçu est montré comme du texte, jamais interprété.
    expect(html).toContain('Un &lt;b&gt;texte&lt;/b&gt;');
    expect(html).toContain(messages.VOTE_NOT_DECISION);
  });

  it('question sous le seuil : la phrase, aucun chiffre ; sondage sous le seuil : la phrase seule', () => {
    const html = renderToStaticMarkup(createElement(SummaryView, { summary }));
    const withheld = html.slice(html.indexOf('data-survey-result="duree"'), html.indexOf('data-survey-result="avis"'));
    expect(withheld).toContain('pas assez de réponses');
    expect(withheld.replace(/<[^>]+>/g, '')).not.toMatch(/\d/);
    const none = renderToStaticMarkup(createElement(SummaryView, { summary: { status: 'insufficient', responses: null, message: INSUFFICIENT_MESSAGE, questions: [] } }));
    expect(none.replace(/<[^>]+>/g, '')).toBe(INSUFFICIENT_MESSAGE);
  });

  it('l’écran ne recalcule rien : aucune fonction de calcul du noyau n’est importée', () => {
    expect(summarySource).not.toMatch(/summarize|anonymousSummary|answersByQuestion/);
    expect(tabSource).not.toMatch(/summarize|anonymousSummary|answersByQuestion/);
  });
});

describe('SONDAGES — gardes de source', () => {
  it('onglet « Sondages », famille « Pilotage », toujours disponible ; inscrit au registre des écrans', () => {
    expect(indexSource).toMatch(/key: 'surveys',\s+label: 'Sondages',[\s\S]*group: 'pilotage',\s+isAvailable: \(\) => true/);
    expect(registrySource).toContain("import { surveysFeature } from './surveys';");
    expect(registrySource).toMatch(/peopleFeature,\n\s+surveysFeature,/);
  });

  it('urne : le code n’est gardé qu’en mémoire ; aucune « Annuler » ; aucun appel d’ouverture ou de fermeture', () => {
    const code = stripComments(urnSource);
    expect(code).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie/);
    expect(code).not.toMatch(/>\s*Annuler/);
    // Le seul appel au serveur est le dépôt du bulletin : ouvrir et fermer l'urne sont des gestes de l'écran.
    expect(code.match(/call\('([a-zA-Z.]+)'/g)).toEqual(["call('survey.castBallot'"]);
    // Formulaire détruit à chaque réponse : clé React qui change.
    expect(code).toMatch(/<Ballot\s+key=\{turn\}/);
    expect(code).toContain("setAttribute('inert', '')");
    expect(code).toContain('registerClosePresenter');
    expect(code).toContain('setLeaveGuard?.(() => false)');
  });

  it('lectures facultatives par `callIfAllowed` ; l’urne vérifie le droit et le projet avant de s’ouvrir', () => {
    const code = stripComments(tabSource);
    for (const read of ['survey.list', 'survey.get', 'survey.results', 'survey.responses']) {
      expect(code, read).toContain(`callIfAllowed('${read}'`);
      expect(code, read).not.toContain(`call('${read}'`);
    }
    expect(code).toMatch(/permissionFor\('survey\.castBallot', projectId\)[\s\S]{0,400}call\('survey\.checkUrn'/);
  });

  it('un vote n’est jamais une décision : aucun appel n’écrit une décision ni un élément', () => {
    for (const source of [tabSource, urnSource, editorSource, summarySource]) {
      expect(stripComments(source)).not.toMatch(/call\('(items|proposals|phases|meetings)\./);
    }
  });

  it('l’éditeur n’importe pas un autre module d’interface ; il appelle les fonctions pures du noyau', () => {
    for (const source of [editorSource, tabSource, urnSource, formSource]) expect(source).not.toMatch(/from '\.\.\/(?!types')[a-z-]+\//);
    expect(editorSource).toContain("from '../../../core/studio/editing'");
    for (const fn of ['newQuestion', 'changeQuestionKind', 'generatedOptions', 'validateQuestionnaire']) expect(editorSource).toContain(fn);
  });
});
