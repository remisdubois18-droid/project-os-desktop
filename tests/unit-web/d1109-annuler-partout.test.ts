/** D-1109 — « Annuler » et « Rétablir » : le brouillon et sa pile ; le sondage enregistré par soi, puis par une autre personne. */
import { describe, expect, it } from 'vitest';
import type { Survey } from '../../src/core/contracts/api/surveys';
import { canRedo, canUndo, tracked, trackChange, trackStep } from '../../src/renderer/components/undo/undo-history';
import { draftDirty, followSurvey, keptOver, startDraft, type SurveyDraft } from '../../src/renderer/features/surveys/draft';

describe('D-1109 — brouillon et pile', () => {
  it('défait puis remet ; l’état de départ revient par le même objet, donc sans rien à enregistrer', () => {
    const first = { a: 1 };
    const t = trackChange(tracked(first), { a: 2 }, null, 1);
    const back = trackStep(t, 'undo');
    expect(back.now).toBe(first);
    expect(trackStep(back, 'redo').now).toEqual({ a: 2 });
    expect(canUndo(back.history)).toBe(false);
  });
  it('un geste sans effet ne compte pas, et ne fait pas perdre ce qui se rétablit', () => {
    const t = trackStep(trackChange(tracked({ a: 1, b: 2 }), { a: 5, b: 2 }, null, 1), 'undo');
    expect(trackChange(t, { b: 2, a: 1 }, null, 2)).toBe(t);
    expect(canRedo(t.history)).toBe(true);
    expect(trackStep(t, 'undo')).toBe(t);
  });
  it('une lettre tapée puis effacée ne laisse rien à annuler, et rien à enregistrer', () => {
    const first = { a: '' };
    const field = {};
    const typed = trackChange(tracked(first), { a: 'x' }, field, 1);
    const erased = trackChange(typed, { a: '' }, field, 2);
    expect(erased.now).toBe(first);
    expect(canUndo(erased.history)).toBe(false);
  });
});

describe('D-1109 — brouillon de sondage', () => {
  const survey = (title: string, rev: number) => ({ id: 's', rev, title, intro: '', info: '', mode: 'named', threshold: 5, questions: [], layout: [] }) as unknown as Survey;
  const typed = (d: SurveyDraft, title: string): SurveyDraft => {
    const { now, history } = trackChange({ now: d.values, history: d.history }, { ...d.values, questionnaire: { ...d.values.questionnaire, title } }, null, 1);
    return { ...d, values: now, history };
  };
  it('après son propre enregistrement, la personne peut encore annuler', () => {
    const d = typed(startDraft(survey('Avant', 1)), 'Après');
    const kept = followSurvey({ ...d, base: survey('Après', 2), seen: null }, survey('Après', 2));
    expect(draftDirty(kept)).toBe(false);
    expect(canUndo(kept.history)).toBe(true);
  });
  it('la version d’une autre personne vide la pile : annuler n’efface pas son travail', () => {
    const d = typed(startDraft(survey('Avant', 1)), 'Après');
    const other = followSurvey({ ...d, base: survey('Après', 2), seen: null }, survey('Titre de Paul', 3));
    expect(other.values.questionnaire.title).toBe('Titre de Paul');
    expect(canUndo(other.history)).toBe(false);
  });
  it('« garder ma saisie » vide aussi la pile : annuler ne remet pas une version que personne n’a gardée', () => {
    const kept = keptOver(typed(startDraft(survey('Avant', 1)), 'Après'), survey('Titre de Paul', 2));
    expect(kept.values.questionnaire.title).toBe('Après');
    expect(canUndo(kept.history)).toBe(false);
  });
});
