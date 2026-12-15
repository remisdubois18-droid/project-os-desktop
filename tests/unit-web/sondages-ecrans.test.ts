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
import fileSource from '../../src/renderer/features/surveys/FileResponses.tsx?raw';
import registrySource from '../../src/renderer/features/registry.ts?raw';

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: (method: string) => Promise.reject(new Error(`appel inattendu : ${method}`)),
}));

const { PeopleContext } = await import('../../src/renderer/components/people-context');
const { AnswerForm, issuesByPath } = await import('../../src/renderer/features/surveys/AnswerForm');
const { AnonymityNotice } = await import('../../src/renderer/features/surveys/AnonymityNotice');
const { SummaryView } = await import('../../src/renderer/features/surveys/SummaryView');
const messages = await import('../../src/renderer/features/surveys/messages');
const { DuplicateDialog, sendWithDuplicateChoice } = await import('../../src/renderer/features/surveys/duplicate');
const { urnLockDelayMs, urnRefusalClearsForm } = await import('../../src/renderer/features/surveys/urn-lock');

const stripComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('SONDAGES — avertissement : ce que l’anonymat garantit, et ce qu’il ne garantit pas', () => {
  it('les limites de la fiche sont dites, sans détour (relance 1 : le réalignement garde les bulletins ; deux ouvertures en même temps)', () => {
    const html = renderToStaticMarkup(createElement(AnonymityNotice));
    expect(messages.ANONYMITY_LIMITS).toHaveLength(8);
    // Vérifié par essai (`sondages-deux-postes`) : un poste réaligné garde ses bulletins. L'écran ne dit plus le contraire.
    expect(html).not.toContain('réaligné');
    for (const needle of ['voit qui passe', 'compteur monter', 'ajouter des bulletins par la recopie', 'bulletins papier', 'la même chose', 'révéler son auteur', 'fichier de la base', 'deux sauvegardes', 'perdu avant la clôture', 'restauré depuis une sauvegarde', 'deux postes ouvrent le même sondage']) {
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

describe('SONDAGES — relance 1 : bulletins tenus sur ce poste et non comptés', () => {
  it('l’écran le dit dans les trois états, avec le nombre ; ouvrir de nouveau envoie `discardBallots` après l’avoir dit', () => {
    expect(messages.uncountedOpenNote(7)).toMatch(/^Ce poste tient 7 bulletins .*ne peuvent pas être comptés/);
    expect(messages.uncountedClosedNote(1)).toMatch(/^1 bulletin déposé sur ce poste n’a pas été compté : .*supprimés de ce poste à la clôture/);
    expect(messages.uncountedClosedNote(7)).toContain('7 bulletins déposés sur ce poste n’ont pas été comptés');
    expect(messages.uncountedDraftNote(3)).toContain('ouvrir de nouveau le sondage les supprime');
    const tab = stripComments(tabSource);
    expect(tab).toMatch(/survey\.uncounted !== null && \([\s\S]{0,200}data-survey="non-comptes"/);
    expect(tab).toMatch(/uncountedDraftNote\(held\)[\s\S]{0,400}discardBallots: true/);
    expect(tab).toContain('REMOVE_OPEN_ANONYMOUS');
  });
});

describe('SONDAGES — relance 2 : sauvegarde prise pendant un sondage anonyme ouvert (D-260, « Garder et prévenir »)', () => {
  it('l’écran du sondage ouvert le dit : la sauvegarde complète contient les bulletins, l’export des données non', () => {
    expect(messages.BACKUP_OPEN_NOTE).toBe(
      'Tant que ce sondage est ouvert, une sauvegarde complète de l’espace faite sur ce poste contient ses bulletins, sans nom ni date ; elle les garde même après la clôture. L’export des données de l’espace ne les contient pas.',
    );
    const tab = stripComments(tabSource);
    expect(tab).toMatch(/survey\.urn === 'here' \?[\s\S]{0,700}data-survey="sauvegarde"[\s\S]{0,120}BACKUP_OPEN_NOTE/);
    // La limite dite à la création et le texte de l'écran ouvert ne se contredisent pas.
    const limit = messages.ANONYMITY_LIMITS.find((l) => l.includes('sauvegarde complète'));
    expect(limit).toContain('contient les bulletins');
    expect(messages.ANONYMITY_LIMITS).toHaveLength(8);
  });
});

describe('SONDAGES — relance 2 : clôture faite sur un poste qui n’était pas le poste de l’urne', () => {
  it('le poste concerné le dit, sondage rouvert puis clos, avec le nombre quand il est connu', () => {
    expect(messages.closingUndoneNote(7, 'open')).toBe(
      'Ce poste avait clos ce sondage de son côté, mais un autre poste en est le poste de l’urne (deux postes l’avaient ouvert en même temps). ' +
        'À la synchronisation, cette clôture a été annulée et sa synthèse effacée : seule la synthèse du poste de l’urne vaudra. ' +
        'Les 7 bulletins déposés sur ce poste ont été supprimés par cette clôture et ne seront pas comptés : faites répondre de nouveau ces personnes sur le poste de l’urne.',
    );
    expect(messages.closingUndoneNote(null, 'open')).toContain('Les bulletins déposés sur ce poste (moins que le seuil) ont été supprimés par cette clôture et ne seront pas comptés');
    expect(messages.closingUndoneNote(7, 'closed')).toMatch(/^Ce poste avait clos ce sondage de son côté.*La synthèse affichée est celle du poste de l’urne : elle ne contient pas les 7 bulletins déposés sur ce poste\.$/);
    expect(messages.closingUndoneNote(null, 'closed')).toContain('elle ne contient pas les bulletins déposés sur ce poste (moins que le seuil).');
    const tab = stripComments(tabSource);
    expect(tab).toMatch(/survey\.closingUndone && \([\s\S]{0,200}data-survey="cloture-defaite"[\s\S]{0,120}closingUndoneNote\(survey\.uncounted, survey\.state\)/);
    // Un seul avertissement à la fois : celui des bulletins non comptés ne double pas celui de la clôture défaite.
    expect(tab).toMatch(/!survey\.closingUndone && survey\.uncounted !== null && \(/);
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

  it('l’ouverture et la réouverture disent ce qu’elles figent ; la clôture défaite est dite aussi quand le sondage est revenu en brouillon', () => {
    const tab = stripComments(tabSource);
    expect(tab.match(/call\('survey\.open', \{[^}]*definition: surveyDefinition\(survey\)/g)).toHaveLength(2);
    expect(messages.closingUndoneNote(6, 'draft')).toBe(
      'Ce poste avait ouvert puis clos ce sondage de son côté, sur une version que l’équipe n’a pas gardée. ' +
        'À la synchronisation, cette clôture a été annulée et sa synthèse effacée : le sondage est revenu au brouillon de l’équipe. ' +
        'Les 6 bulletins déposés sur ce poste ont été supprimés par cette clôture et ne seront pas comptés.',
    );
    expect(messages.closingUndoneNote(null, 'draft')).toContain('Les bulletins déposés sur ce poste (moins que le seuil) ont été supprimés par cette clôture et ne seront pas comptés.');
    expect(messages.uncountedDraftNote(3)).toContain('l’équipe a gardé une autre version du sondage, ou un autre poste l’a ouvert le premier');
  });
});

describe('SONDAGES — relance 4', () => {
  it('bulletins anonymes tenus par un poste quand l’équipe a passé le sondage en nominatif : dits dans les trois états, avec leur sort', () => {
    expect(messages.uncountedNamedNote(4, 'open', true)).toBe(
      'Ce poste tient 4 bulletins déposés quand il avait ouvert ce sondage en anonyme, de son côté. L’équipe a gardé une version nominative : ces bulletins ne peuvent pas être comptés. ' +
        'Ils restent sur ce poste, sans nom ni date, jusqu’à la clôture du sondage ou son retrait, qui les supprime. Faites répondre de nouveau ces personnes, sous leur nom.',
    );
    expect(messages.uncountedNamedNote(1, 'draft', true)).toMatch(/^Ce poste tient 1 bulletin déposé quand il avait ouvert/);
    expect(messages.uncountedNamedNote(4, 'closed', false)).toBe(
      '4 bulletins anonymes déposés sur ce poste n’ont pas été comptés : ce poste avait ouvert ce sondage en anonyme de son côté, et l’équipe a gardé une version nominative. ' +
        'Ces bulletins ont été supprimés de ce poste à la clôture ; la synthèse ne les contient pas.',
    );
    expect(messages.uncountedNamedNote(1, 'closed', false)).toMatch(/^1 bulletin anonyme déposé sur ce poste n’a pas été compté : /);
    expect(messages.closingUndoneNamedNote(6)).toBe(
      'Ce poste avait ouvert puis clos ce sondage en anonyme, de son côté, sur une version que l’équipe n’a pas gardée : l’équipe en a fait un sondage nominatif. ' +
        'À la synchronisation, cette clôture a été annulée et sa synthèse effacée. ' +
        'Les 6 bulletins déposés sur ce poste ont été supprimés par cette clôture et ne seront pas comptés : faites répondre de nouveau ces personnes, sous leur nom.',
    );
    expect(messages.closingUndoneNamedNote(null)).toContain('Les bulletins déposés sur ce poste (moins que le seuil) ont été supprimés par cette clôture et ne seront pas comptés');
    const tab = stripComments(tabSource);
    // Les deux avertissements choisissent leur phrase selon le mode du sondage.
    expect(tab).toMatch(/data-survey="cloture-defaite"[\s\S]{0,120}anonymous \? closingUndoneNote\(survey\.uncounted, survey\.state\) : closingUndoneNamedNote\(survey\.uncounted\)/);
    expect(tab).toMatch(/data-survey="non-comptes"[\s\S]{0,120}!anonymous \? uncountedNamedNote\(survey\.uncounted, survey\.state, survey\.uncountedRaw\)/);
    // Ouvrir un brouillon nominatif ne supprime aucun bulletin : la suppression n'est annoncée et demandée qu'en anonyme.
    expect(tab).toMatch(/const held = anonymous \? survey\.uncounted : null;/);
    // Clore dit ce que deviennent les bulletins tenus ici ; retirer les garde en corbeille avec le sondage (D-326).
    expect(messages.heldBallotsRemovedNote(3)).toBe('Les 3 bulletins anonymes tenus sur ce poste seront supprimés sans être comptés.');
    expect(messages.heldBallotsRemovedNote(1)).toBe('Le bulletin anonyme tenu sur ce poste sera supprimé sans être compté.');
    expect(tab.match(/heldBallotsRemovedNote\(heldRaw\)/g)).toHaveLength(1);
  });

  it('nominatif en équipe : l’écran dit qu’une réponse refusée par le point reste sur ce poste seulement', () => {
    expect(messages.TEAM_REFUSED_ANSWER_NOTE).toBe(
      'En équipe : une réponse saisie sur ce poste et refusée par le point de synchronisation reste sur ce poste seulement. La liste et la synthèse de ce poste peuvent alors différer de celles des autres postes ; le compte rendu de la synchronisation signale l’opération refusée. Saisissez-la de nouveau après la synchronisation.',
    );
    const tab = stripComments(tabSource);
    expect(tab).toMatch(/!anonymous && survey\.station !== null && survey\.state !== 'draft' && \([\s\S]{0,160}data-survey="equipe-refus"[\s\S]{0,80}TEAM_REFUSED_ANSWER_NOTE/);
  });
});

describe('SONDAGES — relance 5', () => {
  it('M1 — sondage nominatif clos puis rouvert : les bulletins bruts sont déjà partis ; l’écran ne dit ni « ce poste tient » ni « seront supprimés »', () => {
    // Plus aucun bulletin brut sur le poste (`uncountedRaw` faux) : la phrase dit qu'ils ont été supprimés, quel que soit l'état.
    const gone =
      '3 bulletins anonymes déposés sur ce poste n’ont pas été comptés : ce poste avait ouvert ce sondage en anonyme de son côté, et l’équipe a gardé une version nominative. ' +
      'Ces bulletins ont été supprimés de ce poste à une clôture précédente du sondage : il n’en reste que le nombre. La synthèse ne les contient pas.';
    expect(messages.uncountedNamedNote(3, 'open', false)).toBe(gone);
    expect(messages.uncountedNamedNote(3, 'open', false)).not.toMatch(/Ce poste tient|restent sur ce poste|qui les supprime/);
    expect(messages.uncountedNamedNote(1, 'open', false)).toMatch(/^1 bulletin anonyme déposé sur ce poste n’a pas été compté : /);
    // Bulletins bruts encore là : la phrase de la relance 4, inchangée.
    expect(messages.uncountedNamedNote(3, 'open', true)).toMatch(/^Ce poste tient 3 bulletins déposés quand il avait ouvert/);
    const tab = stripComments(tabSource);
    // « Seront supprimés » (clôture, retrait) n'est dit que si des bulletins bruts sont réellement sur le poste.
    expect(tab).toMatch(/const heldRaw = survey\.uncountedRaw && survey\.uncounted !== null \? survey\.uncounted : null;/);
    expect(tab).not.toMatch(/const heldRaw = survey\.uncounted !== null && !survey\.closingUndone/);
  });

  it('clôture et retrait envoient le sondage que l’écran montre (la révision est un compteur, pas une version)', () => {
    const tab = stripComments(tabSource);
    expect(tab).toMatch(/call\('survey\.close', \{ id: survey\.id, rev: survey\.rev, definition: surveyDefinition\(survey\) \}\)/);
    expect(tab).toMatch(/call\('survey\.remove', \{ id: survey\.id, rev: survey\.rev, definition: surveyDefinition\(survey\) \}\)/);
  });

  it('nominatif en équipe (choix de la coordination, D-260) : la phrase des réponses refusées reste affichée en permanence, ouvert ou clos, sur un poste inscrit', () => {
    const tab = stripComments(tabSource);
    expect(tab).toMatch(/\{!anonymous && survey\.station !== null && survey\.state !== 'draft' && \(/);
  });
});

