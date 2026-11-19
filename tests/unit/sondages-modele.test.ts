/**
 * SONDAGES, tranche 1 — noyau pur du questionnaire (résultats attendus 1 et 2 de la fiche).
 * Une question est un `FieldDef` restreint ; une réponse est contrôlée par les aides de `domain/fields.ts`.
 */
import { describe, expect, it } from 'vitest';
import {
  SURVEY_MIN_THRESHOLD,
  SURVEY_QUESTION_TYPES,
  SURVEY_TEMPLATES,
  SURVEY_TEXT_ANSWER_MAX,
  checkAnswers,
  effectiveThreshold,
  fromTemplate,
  generatedOptions,
  newQuestion,
  surveyTransition,
  validateQuestionnaire,
} from '../../src/core/surveys';

const base = (questions: unknown[]) => ({ title: 'Avis', intro: '', info: '', questions });
const q = (field: Record<string, unknown>, display?: string) => (display ? { field, display } : { field });

describe('SONDAGES — questionnaire : schéma strict', () => {
  it('accepte les sept types permis', () => {
    expect([...SURVEY_QUESTION_TYPES]).toEqual(['text', 'longtext', 'number', 'boolean', 'date', 'enum', 'multienum']);
    const r = validateQuestionnaire(
      base([
        q({ key: 'a', label: 'Court', type: 'text' }),
        q({ key: 'b', label: 'Long', type: 'longtext' }),
        q({ key: 'c', label: 'Nombre', type: 'number' }),
        q({ key: 'd', label: 'Oui ou non', type: 'boolean' }),
        q({ key: 'e', label: 'Date', type: 'date' }),
        q({ key: 'f', label: 'Un choix', type: 'enum', options: [{ key: 'c1', label: 'A' }, { key: 'c2', label: 'B' }] }),
        q({ key: 'g', label: 'Plusieurs', type: 'multienum', options: [{ key: 'c1', label: 'A' }, { key: 'c2', label: 'B' }] }),
      ]),
    );
    expect(r.ok).toBe(true);
  });

  it.each(['person', 'reference', 'url'])('refuse le type %s', (type) => {
    const r = validateQuestionnaire(base([q({ key: 'a', label: 'Qui', type })]));
    expect(r.ok).toBe(false);
  });

  it.each([
    ['formula', { formula: { op: 'value', value: 1 } }],
    ['refType', { refType: 'action' }],
    ['defaultValue', { defaultValue: 'oui' }],
  ])('refuse la clé %s', (_name, extra) => {
    const r = validateQuestionnaire(base([q({ key: 'a', label: 'Texte', type: 'text', ...extra })]));
    expect(r.ok).toBe(false);
  });

  it('refuse deux questions de même clé, un choix sans option, un questionnaire vide', () => {
    expect(validateQuestionnaire(base([q({ key: 'a', label: 'A', type: 'text' }), q({ key: 'a', label: 'B', type: 'text' })])).ok).toBe(false);
    expect(validateQuestionnaire(base([q({ key: 'a', label: 'A', type: 'enum' })])).ok).toBe(false);
    expect(validateQuestionnaire(base([q({ key: 'a', label: 'A', type: 'enum', options: [{ key: 'c1', label: 'X' }, { key: 'c1', label: 'Y' }] })])).ok).toBe(false);
    expect(validateQuestionnaire(base([])).ok).toBe(false);
  });

  it('échelle de note : un nombre à bornes entières avec l’affichage « scale », rien d’autre', () => {
    const ok = validateQuestionnaire(base([q({ key: 'n', label: 'Note', type: 'number', min: 1, max: 5 }, 'scale')]));
    expect(ok.ok).toBe(true);
    expect(validateQuestionnaire(base([q({ key: 'n', label: 'Note', type: 'number', min: 1.5, max: 5 }, 'scale')])).ok).toBe(false);
    expect(validateQuestionnaire(base([q({ key: 'n', label: 'Note', type: 'number' }, 'scale')])).ok).toBe(false);
    expect(validateQuestionnaire(base([q({ key: 'n', label: 'Note', type: 'number', min: 5, max: 1 }, 'scale')])).ok).toBe(false);
    expect(validateQuestionnaire(base([q({ key: 'n', label: 'Note', type: 'number', min: 0, max: 100 }, 'scale')])).ok).toBe(false);
    expect(validateQuestionnaire(base([q({ key: 't', label: 'Texte', type: 'text' }, 'scale')])).ok).toBe(false);
    expect(validateQuestionnaire(base([q({ key: 't', label: 'Texte', type: 'text' }, 'etoiles')])).ok).toBe(false);
  });

  it('clés d’option générées (c1, c2…) : une date ou un créneau reste un libellé', () => {
    const options = generatedOptions(['Lundi 4 mai, 9 h', 'Mardi 5 mai, 14 h', '2026-05-06']);
    expect(options).toEqual([
      { key: 'c1', label: 'Lundi 4 mai, 9 h' },
      { key: 'c2', label: 'Mardi 5 mai, 14 h' },
      { key: 'c3', label: '2026-05-06' },
    ]);
    // Ajout après un retrait : jamais une clé déjà prise.
    expect(generatedOptions(['Nouveau'], ['c1', 'c3'])).toEqual([{ key: 'c4', label: 'Nouveau' }]);
  });

  it('refuse toute clé inconnue au premier niveau et dans une question (schéma strict)', () => {
    expect(validateQuestionnaire({ ...base([q({ key: 'a', label: 'A', type: 'text' })]), projectId: 'x' }).ok).toBe(false);
    expect(validateQuestionnaire(base([{ field: { key: 'a', label: 'A', type: 'text' }, respondent: 'x' }])).ok).toBe(false);
  });

  it('nouvelle question : clé unique, échelle 1 à 5 par défaut, commentaire borné à 2 000 signes', () => {
    const first = newQuestion([], 'Votre note', 'scale');
    expect(first).toEqual({ field: { key: 'votre_note', label: 'Votre note', type: 'number', min: 1, max: 5 }, display: 'scale' });
    const second = newQuestion([first], 'Votre note', 'longtext');
    expect(second.field.key).toBe('votre_note_2');
    expect(second.field.max).toBe(SURVEY_TEXT_ANSWER_MAX);
    const choice = newQuestion([first, second], 'Option retenue', 'enum');
    expect(choice.field.options?.map((o) => o.key)).toEqual(['c1', 'c2']);
  });
});

describe('SONDAGES — contrôle d’une réponse par les aides existantes', () => {
  const questionnaire = (() => {
    const r = validateQuestionnaire(
      base([
        q({ key: 'note', label: 'Note', type: 'number', min: 1, max: 5, required: true }, 'scale'),
        q({ key: 'avis', label: 'Commentaire', type: 'longtext', max: 20 }),
        q({ key: 'choix', label: 'Choix', type: 'enum', options: [{ key: 'c1', label: 'A' }, { key: 'c2', label: 'B' }] }),
        q({ key: 'quand', label: 'Créneaux', type: 'multienum', options: [{ key: 'c1', label: 'Lundi' }, { key: 'c2', label: 'Mardi' }] }),
      ]),
    );
    if (!r.ok) throw new Error('questionnaire d’essai invalide');
    return r.questionnaire;
  })();

  it('normalise une réponse valide', () => {
    const r = checkAnswers(questionnaire.questions, { note: 4, avis: '  utile  ', choix: 'c2', quand: ['c1', 'c1', 'c2'] });
    expect(r.issues).toEqual([]);
    expect(r.values).toEqual({ note: 4, avis: '  utile', choix: 'c2', quand: ['c1', 'c2'] });
  });

  it('question obligatoire manquante : phrase de `missingRequired`', () => {
    const r = checkAnswers(questionnaire.questions, { avis: 'x' });
    expect(r.issues).toEqual([{ path: 'fields.note', message: 'Le champ « Note » est obligatoire.' }]);
  });

  it('borne, option inconnue, clé inconnue : refusées par `normalizeFieldValue` et `applyFieldPatch`', () => {
    expect(checkAnswers(questionnaire.questions, { note: 6 }).issues.map((i) => i.message)).toEqual(['« Note » doit être ≤ 5.']);
    expect(checkAnswers(questionnaire.questions, { note: 3, choix: 'c9' }).issues.map((i) => i.message)).toEqual(['« Choix » : option inconnue.']);
    expect(checkAnswers(questionnaire.questions, { note: 3, nom: 'Jean' }).issues.map((i) => i.path)).toEqual(['fields.nom']);
  });

  it('échelle : une note entière seulement ; commentaire : la borne `max` de la question', () => {
    expect(checkAnswers(questionnaire.questions, { note: 3.5 }).issues.map((i) => i.path)).toEqual(['fields.note']);
    expect(checkAnswers(questionnaire.questions, { note: 3, avis: 'x'.repeat(21) }).issues.map((i) => i.path)).toEqual(['fields.avis']);
    expect(checkAnswers(questionnaire.questions, { note: 3, avis: 'x'.repeat(20) }).issues).toEqual([]);
  });
});

describe('SONDAGES — états, mode et seuil', () => {
  it('brouillon → ouvert → clos ; un sondage anonyme clos ne se rouvre pas', () => {
    expect(surveyTransition('draft', 'named', 'open')).toEqual({ ok: true, state: 'open' });
    expect(surveyTransition('open', 'anonymous', 'close')).toEqual({ ok: true, state: 'closed' });
    expect(surveyTransition('closed', 'named', 'open')).toEqual({ ok: true, state: 'open' });
    expect(surveyTransition('closed', 'anonymous', 'open').ok).toBe(false);
    expect(surveyTransition('draft', 'named', 'close').ok).toBe(false);
    expect(surveyTransition('open', 'named', 'open').ok).toBe(false);
    expect(surveyTransition('closed', 'named', 'close').ok).toBe(false);
  });

  it('le seuil ne descend jamais sous 5', () => {
    expect(SURVEY_MIN_THRESHOLD).toBe(5);
    expect(effectiveThreshold(0)).toBe(5);
    expect(effectiveThreshold(3)).toBe(5);
    expect(effectiveThreshold(8)).toBe(8);
    expect(effectiveThreshold(Number.NaN)).toBe(5);
  });
});

describe('SONDAGES — quatre modèles neutres', () => {
  it('satisfaction, retour d’expérience, choix d’une date, vote : chacun produit un questionnaire valide', () => {
    expect(SURVEY_TEMPLATES.map((t) => t.key)).toEqual(['satisfaction', 'retour_experience', 'choix_date', 'vote']);
    for (const t of SURVEY_TEMPLATES) {
      const built = fromTemplate(t.key);
      const r = validateQuestionnaire(built);
      expect(r.ok, t.key).toBe(true);
    }
  });

  it('aucun modèle ne nomme une méthode ni un livrable d’une méthodologie', () => {
    const text = JSON.stringify(SURVEY_TEMPLATES.map((t) => [t, fromTemplate(t.key)])).toLowerCase();
    for (const word of ['exempleville', 'exempleville', 'cadrage', 'dat ', 'mep', 'expression_besoin']) expect(text).not.toContain(word);
  });
});
