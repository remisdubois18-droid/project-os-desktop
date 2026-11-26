/**
 * SONDAGES-REUNIONS, étape 3 — aide pure « présents et réponses » d'un sondage **nominatif** : qui, parmi les participants
 * présents d'une réunion, a déjà une réponse. Rapprochement par le compte relié, sinon par la règle unique des noms (`sameName`).
 */
import { describe, expect, it } from 'vitest';
import { presentRespondents, respondentAccountFor } from '../../src/core/surveys';

const P = (name: string, attendance: 'unknown' | 'present' | 'excused' | 'absent', accountId: string | null = null) => ({ name, attendance, accountId });
const R = (respondentName: string, respondentAccountId: string | null = null) => ({ respondentName, respondentAccountId });

describe('SONDAGES-REUNIONS — présents proposés comme répondants', () => {
  it('seuls les présents sont proposés, dans l’ordre des participants', () => {
    const out = presentRespondents([P('Ana', 'present'), P('Bo', 'excused'), P('Cy', 'absent'), P('Dee', 'unknown'), P('Eli', 'present', 'acc-eli')], []);
    expect(out).toEqual([
      { name: 'Ana', accountId: null, answered: false },
      { name: 'Eli', accountId: 'acc-eli', answered: false },
    ]);
  });

  it('compte relié : rapproché par le compte, même si le nom a changé ; jamais par le nom quand deux comptes diffèrent', () => {
    const out = presentRespondents([P('Eli Nouveau', 'present', 'acc-eli'), P('Sam', 'present', 'acc-sam-1')], [R('Eli Ancien', 'acc-eli'), R('Sam', 'acc-sam-2')]);
    expect(out.map((p) => p.answered)).toEqual([true, false]);
  });

  it('sans compte d’un côté ou de l’autre : règle unique des noms (espaces de bord seulement, casse gardée)', () => {
    const out = presentRespondents([P('  Ana ', 'present'), P('Bo', 'present', 'acc-bo'), P('cy', 'present'), P('Dee', 'present')], [R('Ana'), R('Bo'), R('Cy'), R('Autre', 'acc-x')]);
    expect(out.map((p) => [p.name, p.answered])).toEqual([
      ['  Ana ', true],
      ['Bo', true],
      ['cy', false],
      ['Dee', false],
    ]);
  });

  it('un nom vide ne rapproche rien', () => {
    expect(presentRespondents([P('', 'present')], [R('')])).toEqual([{ name: '', accountId: null, answered: false }]);
  });
});

describe('SONDAGES-REUNIONS, relance 1 — compte relié transmis à la saisie', () => {
  const bo = { name: 'Bo Présent', accountId: 'acc-bo' };

  it('transmis tant que le nom saisi reste celui du présent (règle unique des noms)', () => {
    expect(respondentAccountFor(bo, 'Bo Présent')).toBe('acc-bo');
    expect(respondentAccountFor(bo, '  Bo Présent ')).toBe('acc-bo');
  });

  it('jamais transmis quand le nom saisi a changé : la réponse d’une autre personne ne porte pas le compte du présent', () => {
    expect(respondentAccountFor(bo, 'Ana Présente')).toBeNull();
    expect(respondentAccountFor(bo, 'Bo')).toBeNull();
    expect(respondentAccountFor(bo, 'bo présent')).toBeNull();
    expect(respondentAccountFor(bo, '')).toBeNull();
  });

  it('sans présent de départ, ou présent sans compte : aucun compte', () => {
    expect(respondentAccountFor(null, 'Bo Présent')).toBeNull();
    expect(respondentAccountFor(undefined, 'Bo Présent')).toBeNull();
    expect(respondentAccountFor({ name: 'Bo Présent', accountId: null }, 'Bo Présent')).toBeNull();
    expect(respondentAccountFor({ name: '', accountId: 'acc-vide' }, '')).toBeNull();
  });
});
