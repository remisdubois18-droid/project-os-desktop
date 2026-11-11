/**
 * SM-22 (7) — (J) : une règle de la méthode impossible à évaluer n’a aucun effet, est signalée au journal technique, et ne laisse rien
 * passer des textes de l’utilisateur (nom de la règle, valeur d’une question, titre, personne, chemin).
 */
import { describe, expect, it } from 'vitest';
import { reportUnevaluableRules } from '../../src/backend/modules/core/phases';
import { sanitizeTechEvent, type TechEvent } from '../../src/backend/app/tech-log';
import { expectNoSensitive, INJECTION } from '../helpers/journal-technique';

const impossible = (ruleId: string) => ({ ruleId, label: INJECTION.valeur, reason: `La question « ${INJECTION.titre} » n’existe plus dans la méthode. ${INJECTION.message}` });

describe('SM-22 (7) — (J) journal technique d’une règle impossible à évaluer', () => {
  it('une ligne, sans le nom de la règle ni la raison : code, version de la méthode, nombre', () => {
    const lignes: TechEvent[] = [];
    reportUnevaluableRules('proj-1', 'user.atelier@1.0.0', [impossible('regle_a'), impossible('regle_b')], (e) => lignes.push(e));
    expect(lignes).toEqual([{ code: 'RULE_UNEVALUABLE', ref: 'user.atelier@1.0.0', count: 2 }]);
    const ecrit = JSON.stringify(sanitizeTechEvent(lignes[0]!));
    expect(ecrit).toContain('RULE_UNEVALUABLE');
    expectNoSensitive(ecrit);
    expectNoSensitive(JSON.stringify(lignes));
  });
  it('une seule fois par règle et par projet : relire la vue n’inonde pas le journal ; une règle nouvelle ou un autre projet sont signalés', () => {
    const lignes: TechEvent[] = [];
    const log = (e: TechEvent) => lignes.push(e);
    reportUnevaluableRules('proj-2', 'user.m@1.0.0', [impossible('regle_a')], log);
    reportUnevaluableRules('proj-2', 'user.m@1.0.0', [impossible('regle_a')], log);
    expect(lignes).toHaveLength(1);
    reportUnevaluableRules('proj-2', 'user.m@1.0.0', [impossible('regle_a'), impossible('regle_b')], log);
    expect(lignes.at(-1)).toMatchObject({ count: 1 });
    reportUnevaluableRules('proj-3', 'user.m@1.0.0', [impossible('regle_a')], log);
    expect(lignes).toHaveLength(3);
    reportUnevaluableRules('proj-3', 'user.m@1.0.0', [], log);
    expect(lignes).toHaveLength(3);
  });
});
