/** D-832 : quand une étape de déroulé s'annonce. L'heure est donnée, jamais lue. */
import { describe, expect, it } from 'vitest';
import { nextStepNotice, stepNoticeKey, stepsToTell, type UpcomingStep } from '../../src/core/runsheets/upcoming';

const NOW = Date.parse('2026-12-29T19:00:00.000Z');
const at = (min: number) => new Date(NOW + min * 60_000).toISOString();
const etape = (min: number, plus: Partial<UpcomingStep> = {}): UpcomingStep => ({
  projectId: 'p', projectName: 'Essai', projectCode: null, sheetId: 'r', sheetTitle: 'Bascule', stepId: `s${min}`, title: `Étape ${min}`, kind: 'step', assignee: 'Camille Roy',
  at: at(min), planned: at(min), until: at(min + 30), running: false, live: false, ...plus,
});

describe('étapes à annoncer', () => {
  it('de dix minutes avant à dix minutes après l’heure attendue ; jamais une étape commencée', () => {
    const steps = [-30, -10, 0, 10, 11].map((m) => etape(m));
    expect(stepsToTell([...steps, etape(5, { running: true })], NOW).map((s) => s.title)).toEqual(['Étape -10', 'Étape 0', 'Étape 10']);
  });
  it('une étape en retard d’un déroulé lancé s’annonce à son heure attendue, pas à son heure prévue', () => {
    expect(stepsToTell([etape(0, { at: at(45), live: true })], NOW)).toEqual([]);
    expect(stepsToTell([etape(-60, { at: at(0), live: true })], NOW)).toHaveLength(1);
  });
  it('un déroulé lancé que personne n’a terminé ne s’annonce plus douze heures après', () => {
    expect(stepsToTell([etape(-11 * 60, { at: at(0), live: true }), etape(-13 * 60, { at: at(0), live: true })], NOW)).toHaveLength(1);
  });
  it('annoncée une fois : le retard qui la fait glisser ne change pas sa clé, un décalage de l’heure prévue si', () => {
    const s = etape(5);
    const [glissee, decalee]: UpcomingStep[] = [{ ...s, at: at(20) }, { ...s, planned: at(20) }];
    expect(stepNoticeKey(glissee!)).toBe(stepNoticeKey(s));
    expect(stepNoticeKey(decalee!)).not.toBe(stepNoticeKey(s));
  });
  it('prochaine annonce : dix minutes avant la première étape encore loin', () => {
    expect(nextStepNotice([etape(5), etape(90), etape(40), etape(20, { running: true })], NOW)).toBe(at(30));
    expect(nextStepNotice([etape(5)], NOW)).toBeNull();
    expect(nextStepNotice([], NOW)).toBeNull();
  });
});
