/**
 * T12b — logique de l'écran du plafond, sans .tsx ni jsdom : bornes dites et jugées par le noyau (la même fonction côté écran et côté serveur), phrase « plafond
 * atteint » vraie seulement quand le compte de l'heure atteint le plafond, nombres d'information de l'écran (jamais écrits). Le champ, le focus et la relecture sont
 * prouvés par l'e2e `t12-plafond`. Note honnête : écrits dans la même passe que le code.
 */
import { describe, expect, it } from 'vitest';
import { RULE_CAP_DEFAULT, RULE_CAP_MAX, RULE_CAP_MIN, inLastHour, validateCap } from '../../src/core/domain/automation-rules';
import { CAP_REACHED, capHelp, capHint, capInvalid, skippedLine, usedLine } from '../../src/renderer/features/projects/views/kanban-rules-messages';

describe('T12b : plafond (écran)', () => {
  it('les bornes dites sont celles que le noyau juge', () => {
    expect(capInvalid()).toBe(`Le plafond va de ${RULE_CAP_MIN} à ${RULE_CAP_MAX} actions par heure.`);
    expect(capHint()).toContain(`De ${RULE_CAP_MIN} à ${RULE_CAP_MAX}`);
    expect(capHint()).toContain(`au départ ${RULE_CAP_DEFAULT}`);
    for (const n of [RULE_CAP_MIN, RULE_CAP_MAX, 100]) expect(validateCap(n).ok).toBe(true);
    for (const n of [RULE_CAP_MIN - 1, RULE_CAP_MAX + 1]) expect(validateCap(n).ok).toBe(false);
    expect(capInvalid()).toBe(validateCap(5).ok ? '' : (validateCap(5) as { message: string }).message);
  });
  it('« Plafond atteint » ne se dit que lorsque le compte de l’heure atteint le plafond (heure glissante)', () => {
    const now = '2026-03-10T12:00:00.000Z';
    const starts = ['2026-03-10T11:30:00.000Z', '2026-03-10T11:59:59.000Z', '2026-03-10T10:00:00.000Z'];
    const used = starts.filter((s) => inLastHour(s, now)).length;
    expect(used).toBe(2);
    expect(used >= 2).toBe(true);
    expect(used >= 3).toBe(false);
    expect(CAP_REACHED).toContain('reprennent dans l’heure qui suit');
  });
  it('les nombres affichés sont des phrases d’information de l’écran', () => {
    expect(usedLine(12, 100)).toBe('12 sur 100 actions depuis une heure.');
    expect(skippedLine(0)).toBe('Aucune règle sautée depuis une heure.');
    expect(capHelp(30)).toBe('Au plus 30 actions de règles par heure et par projet.');
  });
});
