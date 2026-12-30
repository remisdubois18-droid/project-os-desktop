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
import formSource from '../../src/renderer/components/forms/AnswerForm.tsx?raw';
import listSource from '../../src/renderer/components/forms/QuestionList.tsx?raw';
import rowSource from '../../src/renderer/components/forms/QuestionRow.tsx?raw';
import editorSource from '../../src/renderer/features/surveys/QuestionsEditor.tsx?raw';
import summarySource from '../../src/renderer/features/surveys/SummaryView.tsx?raw';
import indexSource from '../../src/renderer/features/surveys/index.tsx?raw';
import fileSource from '../../src/renderer/features/surveys/FileResponses.tsx?raw';
import registrySource from '../../src/renderer/features/registry.ts?raw';
import { withoutTags } from '../helpers/texte-html';

vi.mock('../../src/renderer/api/client', async () => ({
  call: (method: string) => Promise.reject(new Error(`appel inattendu : ${method}`)),
}));

const { PeopleContext } = await import('../../src/renderer/components/people-context');
const { AnswerForm, issuesByPath } = await import('../../src/renderer/components/forms/AnswerForm');
const { AnonymityNotice } = await import('../../src/renderer/features/surveys/AnonymityNotice');
const { SummaryView } = await import('../../src/renderer/features/surveys/SummaryView');
const messages = await import('../../src/renderer/features/surveys/messages');
const { DuplicateDialog, sendWithDuplicateChoice } = await import('../../src/renderer/features/surveys/duplicate');
const { urnLockDelayMs, urnRefusalClearsForm } = await import('../../src/renderer/features/surveys/urn-lock');

const stripComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('SONDAGES — avertissement : ce que l’anonymat garantit, et ce qu’il ne garantit pas', () => {
  it('les limites de la fiche sont dites, sans détour (relance 1 : le réalignement garde les bulletins ; deux ouvertures en même temps)', () => {
    const html = renderToStaticMarkup(createElement(AnonymityNotice));
    expect(messages.ANONYMITY_LIMITS).toHaveLength(7);
    // Vérifié par essai (`sondages-deux-postes`) : un poste réaligné garde ses bulletins. L'écran ne dit plus le contraire.
    expect(html).not.toContain('réaligné');
    for (const needle of ['voit qui passe', 'compteur monter', 'ajouter des bulletins par la recopie', 'bulletins papier', 'la même chose', 'révéler son auteur', 'fichier de la base', 'deux sauvegardes', 'perdu avant la clôture', 'restauré depuis une sauvegarde']) {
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
  const render = (people: { name: string }[] | null) =>
    renderToStaticMarkup(
      createElement(PeopleContext.Provider, { value: people }, createElement(AnswerForm, { idPrefix: 'essai', questions: q.questionnaire.questions, layout: null, values: {}, onChange: () => undefined })),
    );

  it('aucun nom de la liste des personnes n’apparaît, même sous le contexte du cadre de l’espace', () => {
    const html = render([{ name: 'Jean Martin' }, { name: 'Carla Dupont' }]);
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
    expect(withoutTags(withheld)).not.toMatch(/\d/);
    const none = renderToStaticMarkup(createElement(SummaryView, { summary: { status: 'insufficient', responses: null, message: INSUFFICIENT_MESSAGE, questions: [] } }));
    expect(withoutTags(none)).toBe(INSUFFICIENT_MESSAGE);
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

  it('lectures simples (V1 locale sans droits, D-428) ; l’urne vérifie le projet avant de s’ouvrir', () => {
    const code = stripComments(tabSource);
    for (const read of ['survey.list', 'survey.get', 'survey.results', 'survey.responses']) expect(code, read).toContain(`call('${read}'`);
    expect(code).toMatch(/call\('survey\.checkUrn'[\s\S]{0,200}openUrn\(/);
  });

  it('un vote n’est jamais une décision : aucun appel n’écrit une décision ni un élément', () => {
    for (const source of [tabSource, urnSource, editorSource, summarySource]) {
      expect(stripComments(source)).not.toMatch(/call\('(items|proposals|phases|meetings)\./);
    }
  });

  it('l’éditeur n’importe pas un autre module d’interface ; il appelle les fonctions pures du noyau', () => {
    for (const source of [editorSource, tabSource, urnSource, formSource]) expect(source).not.toMatch(/from '\.\.\/(?!types')[a-z-]+\//);
    // Les questions se règlent dans la liste commune aux sondages, à leurs modèles et aux formulaires (D-972).
    expect(listSource).toContain("from '../../../core/studio/editing'");
    const questions = listSource + rowSource;
    for (const fn of ['newQuestion', 'replaceQuestion', 'changeQuestionKind', 'generatedOptions']) expect(questions).toContain(fn);
    expect(editorSource).toContain('validateQuestionnaire');
  });
});

describe('SONDAGES — relance 1 : doublon de nom, choix explicite', () => {
  const duplicate = () => Object.assign(new Error('doublon'), { code: 'CONFLICT', details: { reason: 'duplicate_respondent' } });

  it('la phrase dit que fermer la fenêtre annule l’envoi', () => {
    expect(messages.DUPLICATE_MESSAGE).toContain('Fermer cette fenêtre annule l’envoi : rien n’est enregistré.');
  });

  it('trois gestes nommés ; le bouton sûr (focus) est « Annuler l’envoi »', () => {
    const html = renderToStaticMarkup(createElement(DuplicateDialog, { onChoice: () => undefined }));
    for (const label of ['Remplacer la réponse', 'Garder les deux', 'Annuler l’envoi']) expect(html, label).toContain(label);
    expect(html.match(/<button[^>]*data-autofocus[^>]*>([^<]+)</)?.[1]).toBe('Annuler l’envoi');
  });

  it('sans la Suppression, remplacer est grisé et dit pourquoi ; garder les deux reste possible', () => {
    const html = renderToStaticMarkup(createElement(DuplicateDialog, { onChoice: () => undefined, replaceNote: 'Raison du refus' }));
    expect(html.match(/<button[^>]*>Remplacer la réponse</)?.[0]).toMatch(/disabled=""[^>]*title="Raison du refus"|title="Raison du refus"[^>]*disabled=""/);
    expect(html.match(/<button[^>]*>Garder les deux</)?.[0]).not.toContain('disabled');
  });

  it('fenêtre fermée sans choix (Échap, croix, fond) : aucun second envoi, rien n’est enregistré', async () => {
    const sent: (string | undefined)[] = [];
    const send = (onDuplicate?: 'replace' | 'keep') => {
      sent.push(onDuplicate);
      return onDuplicate ? Promise.resolve('enregistré') : Promise.reject(duplicate());
    };
    expect(await sendWithDuplicateChoice(send, () => Promise.resolve(null))).toBeNull();
    expect(sent).toEqual([undefined]);
    expect(await sendWithDuplicateChoice(send, () => Promise.resolve('keep'))).toBe('enregistré');
    expect(await sendWithDuplicateChoice(send, () => Promise.resolve('replace'))).toBe('enregistré');
    expect(sent).toEqual([undefined, undefined, 'keep', undefined, 'replace']);
  });

  it('pas de doublon : aucun choix demandé ; un autre refus remonte sans rien demander', async () => {
    const ask = vi.fn(() => Promise.resolve<'keep' | null>('keep'));
    expect(await sendWithDuplicateChoice(() => Promise.resolve('ok'), ask)).toBe('ok');
    await expect(sendWithDuplicateChoice(() => Promise.reject(Object.assign(new Error('autre'), { code: 'CONFLICT', details: { reason: 'already_imported' } })), ask)).rejects.toThrow('autre');
    expect(ask).not.toHaveBeenCalled();
  });

  it('les deux écrans passent par ce choix ; la confirmation à deux boutons n’y sert plus pour un doublon', () => {
    for (const source of [tabSource, fileSource]) {
      const code = stripComments(source);
      expect(code).toContain('sendWithDuplicateChoice(');
      expect(code).not.toMatch(/DUPLICATE_TITLE|cancelLabel: 'Garder les deux'/);
    }
  });
});

describe('SONDAGES — relance 1 : urne', () => {
  it('délai après un code faux : 1 s, 2 s, 4 s… plafonné à 30 s ; aucun délai sans échec', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 50, 5000].map(urnLockDelayMs)).toEqual([0, 1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000, 30000]);
    expect(urnLockDelayMs(Number.NaN)).toBe(0);
  });

  it('l’urne est montée à part, sur une copie figée du sondage, sans aucune lecture rechargée', () => {
    const urn = stripComments(urnSource);
    expect(urn).not.toMatch(/useQuery|callIfAllowed|useToast/);
    expect(urn).toContain('createRoot(');
    expect(urn).toMatch(/structuredClone\(/);
    // L'onglet ne rend plus l'urne dans son arbre : il la pose, et rien de ce qu'il recharge ne peut la démonter.
    const tab = stripComments(tabSource);
    expect(tab).not.toMatch(/<Urn\b/);
    expect(tab).toContain('openUrn(');
  });

  it('copier, couper, coller, glisser et menu contextuel sont refusés dans l’urne ; Ctrl+C, X, V ne passent plus', () => {
    const urn = stripComments(urnSource);
    for (const type of ['copy', 'cut', 'paste', 'drop', 'dragstart', 'contextmenu']) expect(urn, type).toContain(`'${type}'`);
    expect(urn).toMatch(/\['a', 'z', 'y'\]/);
  });
});

describe('SONDAGES — relance 2 : sauvegarde prise pendant un sondage anonyme ouvert (D-260, « Garder et prévenir »)', () => {
  it('l’écran du sondage ouvert le dit : la sauvegarde complète contient les bulletins, l’export des données non', () => {
    expect(messages.BACKUP_OPEN_NOTE).toBe(
      'Tant que ce sondage est ouvert, une sauvegarde complète de l’Espace de travail faite sur ce poste contient ses bulletins, sans nom ni date ; elle les garde même après la clôture. L’export des données de l’Espace de travail ne les contient pas.',
    );
    const tab = stripComments(tabSource);
    expect(tab).toMatch(/survey\.urn === 'here' \?[\s\S]{0,700}data-survey="sauvegarde"[\s\S]{0,120}BACKUP_OPEN_NOTE/);
    // La limite dite à la création et le texte de l'écran ouvert ne se contredisent pas.
    const limit = messages.ANONYMITY_LIMITS.find((l) => l.includes('sauvegarde complète'));
    expect(limit).toContain('contient les bulletins');
    expect(messages.ANONYMITY_LIMITS).toHaveLength(7);
  });
});

describe('SONDAGES — relance 2 : urne', () => {
  it('sondage retiré ou droit perdu pendant l’urne : formulaire vidé, phrase neutre ; les autres refus gardent la saisie', () => {
    expect(['NOT_FOUND', 'FORBIDDEN'].map((code) => urnRefusalClearsForm(code, [{ path: 'fields.note', message: 'x' }]))).toEqual([true, true]);
    expect(messages.URN_REFUSED).toBe('Votre réponse n’a pas pu être enregistrée, et rien n’en a été gardé. Prévenez la personne qui tient l’urne.');
    expect(messages.URN_REFUSED).not.toMatch(/introuvable|retiré|droit|poste|\$\{/);
    const urn = stripComments(urnSource);
    expect(urn).toMatch(/urnRefusalClearsForm\(api\.code, api\.details\)\) \{\s*onRefused\(\);\s*return;/);
    // Le refus démonte le formulaire (nouvelle clé) et retire l'accusé de la réponse précédente.
    expect(urn).toMatch(/onRefused=\{\(\) => \{\s*setRecorded\(false\);\s*setRefused\(true\);\s*setTurn\(\(n\) => n \+ 1\);/);
    expect(urn).toMatch(/data-survey="urne-refus">\s*\{URN_REFUSED\}/);
  });

  it('délai du code : champ en lecture seule et `aria-disabled`, jamais `disabled` ; annonce unique ; focus rendu à la fin', () => {
    const urn = stripComments(urnSource);
    const input = urn.match(/<input id="survey-urn-code"[^\n]*/)?.[0] ?? '';
    expect(input).toContain('readOnly={locked}');
    expect(input).toContain('aria-disabled={locked || undefined}');
    expect(input).not.toMatch(/(?<![-\w])disabled=/);
    expect(urn).not.toMatch(/(?<![-\w])disabled=\{locked\}/);
    // Une seule annonce : l'erreur (role="alert") porte le délai entier ; le décompte qui change n'est pas annoncé.
    expect(urn).toMatch(/role="alert" id="survey-urn-code-error">\s*\{URN_CODE_WRONG\}[\s\S]{0,160}\{lockSeconds > 0 && <span className="sr-only"> \{urnRetryNotice\(lockSeconds\)\}<\/span>\}/);
    expect(urn.match(/urnRetryNotice\(/g)).toHaveLength(2);
    expect(urn).toMatch(/aria-hidden="true" data-survey="urne-delai"/);
    expect(urn).not.toMatch(/role="status" data-survey="urne-delai"/);
    expect(urn).toMatch(/wasLocked\.current && !locked\) codeInput\.current\?\.focus\(\)/);
  });
});

describe('SONDAGES — relance 3', () => {
  it('urne : tout refus qui ne dit rien à corriger vide le formulaire ; seule une liste de réponses à corriger garde la saisie', () => {
    const issues = [{ path: 'fields.note', message: '« Note » est obligatoire.' }];
    // Refus qui tient à la saisie : le serveur dit quelles réponses corriger.
    expect(urnRefusalClearsForm('VALIDATION', issues)).toBe(false);
    // Tout autre refus, quel que soit son code : le répondant n'y peut rien, rien de sa réponse ne reste affiché.
    for (const code of ['VALIDATION', 'CONFLICT', 'INTERNAL', 'IMMUTABLE', 'UNSUPPORTED', '']) {
      for (const details of [undefined, null, [], { reason: 'autre' }, 'texte']) expect([code, details, urnRefusalClearsForm(code, details)]).toEqual([code, details, true]);
    }
    // Sondage retiré ou droit perdu : vidé même si le refus portait des détails.
    expect([urnRefusalClearsForm('NOT_FOUND', issues), urnRefusalClearsForm('FORBIDDEN', issues)]).toEqual([true, true]);
  });

  it('l’ouverture et la réouverture disent ce qu’elles figent', () => {
    const tab = stripComments(tabSource);
    expect(tab.match(/call\('survey\.open', \{[^}]*definition: surveyDefinition\(survey\)/g)).toHaveLength(2);
  });
});

describe('SONDAGES — relance 5', () => {
  it('clôture et retrait envoient le sondage que l’écran montre (la révision est un compteur, pas une version)', () => {
    const tab = stripComments(tabSource);
    expect(tab).toMatch(/call\('survey\.close', \{ id: survey\.id, rev: survey\.rev, definition: surveyDefinition\(survey\) \}\)/);
    expect(tab).toMatch(/call\('survey\.remove', \{ id: survey\.id, rev: survey\.rev, definition: surveyDefinition\(survey\) \}\)/);
  });
});

