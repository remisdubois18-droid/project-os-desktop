/** D-1376 : la date demandée à la création sert ensuite : tableau de bord et fin de l'étape qui la reprend. */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { diffMethods } from '../../src/core/domain/method-diff';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { countdownText, projectTarget, targetText } from '../../src/core/domain/project-target';
import { METHOD_LIBRARY } from '../../src/core/methods/library';

const version = (key: string, v: string): MethodDefinition => METHOD_LIBRARY.map((e) => e.definition).find((d) => d.key === key && d.version === v)!;
const event = version('pret.evenement', '1.2.0');

describe('D-1376 — date visée du projet', () => {
  it('la date que reprend une étape passe d’abord ; sinon une date de fin de la fiche ; une date réelle ou de début jamais', () => {
    expect(projectTarget(event, { date_fin: '2027-03-12' })).toMatchObject({ date: '2027-03-12' });
    expect(projectTarget(event, {})).toBeNull();
    expect(projectTarget(event, { date_fin: 'bientôt' })).toBeNull();
    const sheet = (...keys: string[]) => ({ phases: [], projectFields: keys.map((key) => ({ key, label: key, type: 'date' as const })) });
    const dates = { date_debut: '2027-01-01', date_fin_reelle: '2027-02-02', date_fin_prevue: '2027-03-03' };
    expect(projectTarget(sheet('date_debut', 'date_fin_reelle'), dates)).toBeNull();
    expect(projectTarget(sheet('date_debut', 'date_fin_reelle', 'date_fin_prevue'), dates)).toEqual({ label: 'date_fin_prevue', date: '2027-03-03' });
  });
  it('la phrase et le temps qui reste', () => {
    expect(targetText({ label: 'Date de l’événement', date: '2027-03-12' })).toBe('Date de l’événement : 12/03/2027');
    expect(targetText({ label: 'Dernier site prêt le', date: '2027-03-12' })).toBe('Dernier site prêt le 12/03/2027');
    expect(['2027-03-12', '2027-03-13', '2027-03-20', '2027-03-11', '2027-03-01'].map((d) => countdownText(d, '2027-03-12'))).toEqual(['aujourd’hui', 'demain', 'dans 8 jours', 'date passée depuis hier', 'date passée depuis 11 jours']);
  });
  it('une étape ne reprend qu’une date de la fiche ; la comparaison de deux versions le dit', () => {
    expect(validateMethodDefinition(event).ok).toBe(true);
    const wrong = { ...event, phases: event.phases.map((p) => (p.endField ? { ...p, endField: 'inconnu' } : p)) };
    expect(validateMethodDefinition(wrong).ok).toBe(false);
    expect(JSON.stringify(diffMethods(version('pret.evenement', '1.1.0'), event))).toContain('date reprise de la fiche du projet');
  });
});
