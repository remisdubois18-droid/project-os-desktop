/** Questions posées selon la réponse à une autre (D-970), aperçu de la page (D-971) et saisie gardée (D-973) : règles, page et classeur. */
import { describe, expect, it } from 'vitest';
import { formPage } from '../../src/backend/util/form-files/page';
import { formWorkbook } from '../../src/backend/util/form-files/workbook';
import { ZipReader } from '../../src/backend/util/zip';
import { REQUEST_SLOTS, sheetRows, starterForm, validateForm } from '../../src/core/forms';
import { askedQuestions, buildFormFile, changeQuestionKind, checkAnswers, conditionChoices, conditionText, newQuestion, parseFormFile, replaceQuestion, validateQuestionnaire, type Questionnaire, type SurveyQuestion } from '../../src/core/surveys';
import { workTemplateOutline } from '../../src/core/work-templates/model';

const LIEU: SurveyQuestion = { field: { key: 'lieu', label: 'Lieu', type: 'enum', required: true, options: [{ key: 'c1', label: 'Sur place' }, { key: 'c2', label: 'À distance' }] } };
const REPAS: SurveyQuestion = { field: { key: 'repas', label: 'Repas', type: 'boolean', required: true }, askIf: { key: 'lieu', in: ['c1'] } };
const REGIME: SurveyQuestion = { field: { key: 'regime', label: 'Régime', type: 'text', required: true, max: 50 }, askIf: { key: 'repas', in: ['oui'] } };
const ALL = [LIEU, REPAS, REGIME];
const sheet = (questions: SurveyQuestion[]): Questionnaire => ({ title: 'Journée', intro: '', info: '', questions });
const said = (questions: SurveyQuestion[]): string => {
  const r = validateQuestionnaire(sheet(questions));
  return r.ok ? '' : r.issues.map((i) => i.message).join(' | ');
};
const keys = (questions: SurveyQuestion[]): string[] => questions.map((q) => q.field.key);

describe('question posée selon une autre réponse', () => {
  it('suit la réponse, et celle qui dépend d’une question non posée ne l’est pas non plus', () => {
    expect(keys(askedQuestions(ALL, {}))).toEqual(['lieu']);
    expect(keys(askedQuestions(ALL, { lieu: 'c1' }))).toEqual(['lieu', 'repas']);
    expect(keys(askedQuestions(ALL, { lieu: 'c1', repas: true }))).toEqual(['lieu', 'repas', 'regime']);
    expect(keys(askedQuestions(ALL, { lieu: 'c2', repas: true }))).toEqual(['lieu']);
    expect(keys(askedQuestions(ALL, { lieu: 'c1', repas: false }))).toEqual(['lieu', 'repas']);
  });

  it('marche avec plusieurs choix et avec une note', () => {
    const many: SurveyQuestion = { field: { ...LIEU.field, type: 'multienum' } };
    const note: SurveyQuestion = { field: { key: 'note', label: 'Note', type: 'number', min: 0, max: 5 }, display: 'scale' };
    const why: SurveyQuestion = { field: { key: 'pourquoi', label: 'Pourquoi', type: 'longtext' }, askIf: { key: 'note', in: ['0', '1'] } };
    expect(keys(askedQuestions([many, REPAS], { lieu: ['c2', 'c1'] }))).toEqual(['lieu', 'repas']);
    expect(keys(askedQuestions([note, why], { note: 0 }))).toEqual(['note', 'pourquoi']);
    expect(keys(askedQuestions([note, why], { note: 3 }))).toEqual(['note']);
    expect(conditionChoices(note)!.map((c) => c.key)).toEqual(['0', '1', '2', '3', '4', '5']);
    expect(conditionChoices({ field: { ...note.field, max: 1e9 }, display: 'scale' })).toBeNull();
    expect(conditionChoices(REGIME)).toBeNull();
  });

  it('n’est obligatoire que posée ; une réponse à une question non posée n’est pas gardée, et c’est dit', () => {
    expect(checkAnswers(ALL, { lieu: 'c2' })).toEqual({ values: { lieu: 'c2' }, issues: [], notAsked: [] });
    expect(checkAnswers(ALL, { lieu: 'c1' }).issues.map((i) => i.path)).toEqual(['fields.repas']);
    const r = checkAnswers(ALL, { lieu: 'c2', repas: true, regime: 'x'.repeat(80) });
    expect(r.values).toEqual({ lieu: 'c2' });
    expect(r.issues).toEqual([]);
    expect(keys(r.notAsked)).toEqual(['repas', 'regime']);
  });

  it('refuse une condition qui ne peut pas servir, et retire les réponses disparues', () => {
    expect(said(ALL)).toBe('');
    expect(said([REPAS, REGIME])).toContain('n’existe plus');
    expect(said([REPAS, LIEU])).toContain('placée après elle');
    expect(said([{ ...REPAS, askIf: { key: 'repas', in: ['oui'] } }])).toContain('placée après elle');
    expect(said([{ field: { key: 'lieu', label: 'Lieu', type: 'text' } }, REPAS])).toContain('qui n’a plus de réponse à choisir');
    expect(said([LIEU, { ...REPAS, askIf: { key: 'lieu', in: ['c9'] } }])).toContain('choisissez la réponse');
    const r = validateQuestionnaire(sheet([LIEU, { ...REPAS, askIf: { key: 'lieu', in: ['c9', 'c1', 'c1'] } }]));
    expect(r.ok && r.questionnaire.questions[1]!.askIf).toEqual({ key: 'lieu', in: ['c1'] });
  });

  it('régler une question garde ou vide les conditions qui en dépendent, sans jamais viser autre chose', () => {
    const three: SurveyQuestion = { field: { ...LIEU.field, options: [...LIEU.field.options!, { key: 'c3', label: 'Mixte' }] } };
    const both: SurveyQuestion = { ...REPAS, askIf: { key: 'lieu', in: ['c1', 'c3'] } };
    expect(replaceQuestion([three, both], 0, LIEU)[1]!.askIf).toEqual({ key: 'lieu', in: ['c1'] });
    expect(replaceQuestion([three, both], 0, { field: { ...three.field, label: 'Où' } })[1]).toBe(both);
    expect(replaceQuestion([LIEU, REPAS], 0, changeQuestionKind(LIEU, 'multienum'))[1]!.askIf).toEqual({ key: 'lieu', in: [] });
    expect(changeQuestionKind(REPAS, 'text').askIf).toEqual(REPAS.askIf);
    // « Lieu » retirée puis recréée : sa clé, encore citée, n'est pas reprise.
    expect(newQuestion([REPAS], 'Lieu', 'enum').field.key).not.toBe('lieu');
  });

  it('se dit en clair, et voyage dans le fichier du questionnaire', () => {
    expect(conditionText(ALL, REPAS)).toBe('si « Lieu » : Sur place');
    expect(conditionText(ALL, LIEU)).toBeNull();
    const outline = (questions: SurveyQuestion[]) => workTemplateOutline({ kind: 'survey', questionnaire: sheet(questions) });
    expect(outline(ALL)).toContain('posée si « Repas » : Oui');
    expect(outline(ALL)).not.toBe(outline([LIEU, { field: REPAS.field }, REGIME]));
    const read = parseFormFile(buildFormFile({ mode: 'named', formKey: '0190aaaa-bbbb-4ccc-8ddd-eeeeffff0000', questionnaire: sheet(ALL) }));
    expect(read.ok && read.file.questionnaire.questions).toEqual(ALL);
  });

  it('la question de l’intitulé d’un formulaire est toujours posée', () => {
    const start = starterForm({ kind: 'request' }, REQUEST_SLOTS);
    const [title, ...rest] = start.questionnaire.questions;
    const choice: SurveyQuestion = { ...LIEU };
    const r = validateForm({ ...start, places: { ...start.places, lieu: 'more' }, questionnaire: { ...start.questionnaire, questions: [choice, { ...title!, askIf: { key: 'lieu', in: ['c1'] } }, ...rest] } }, REQUEST_SLOTS);
    expect(r.ok ? '' : r.issues.map((i) => i.message).join()).toContain('est toujours posée');
  });
});

describe('page et classeur', () => {
  const KEY = '0190aaaa-bbbb-4ccc-8ddd-eeeeffff0000';

  it('la page cache la question au départ et porte sa condition, échappée', () => {
    const page = formPage({ formKey: KEY, questionnaire: sheet(ALL) });
    expect(page).toContain('data-key="repas" data-type="boolean" data-required data-when="lieu" data-in="[&quot;c1&quot;]" hidden');
    expect(page).not.toMatch(/data-key="lieu"[^>]*hidden/);
    expect(page).not.toContain('data-preview>');
    expect(page).not.toContain('class="preview"');
  });

  it('l’aperçu est la même page, avec son bandeau et la même règle de sécurité', () => {
    const [page, preview] = [false, true].map((p) => formPage({ formKey: KEY, questionnaire: sheet(ALL) }, 'cards', { preview: p })) as [string, string];
    const csp = (html: string) => /Content-Security-Policy" content="([^"]+)"/.exec(html)![1];
    expect(csp(preview)).toBe(csp(page));
    expect(preview).toContain('rien n’est enregistré');
    expect(preview.replace(/<p class="preview".*?<\/p>\n/, '').replace(' data-preview', '')).toBe(page);
  });

  it('le classeur dit quand remplir la question', () => {
    expect(sheetRows(ALL).map((r) => r.when)).toEqual([undefined, undefined, 'si « Lieu » : Sur place', 'si « Repas » : Oui']);
    const xml = ZipReader.fromBytes(formWorkbook({ formKey: KEY, questionnaire: sheet(ALL) }));
    expect(xml.read(xml.find('xl/worksheets/sheet1.xml')!).toString('utf8')).toContain('À remplir seulement si « Lieu » : Sur place. Obligatoire dans ce cas.');
  });
});
