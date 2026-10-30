/**
 * TL1, étape 1 : la méthode fournie « Tableau libre » 1.2.0 = 1.0.0 + responsable, début et échéance facultatifs, vues
 * Calendrier et Planning. L'échéance est rangée en date, jamais en échéance de tâche : D-66, voir TL1 constat 6.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { boardMode } from '../../src/core/domain/board';
import { canonicalJson } from '../../src/core/domain/canonical';
import { maxSemver } from '../../src/core/domain/semver';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { BUILTIN_METHODS, boardMethod_1_0_0, boardMethod_1_2_0, simpleMethod_1_6_0 } from '../../src/core/methods/builtin';
import { simulateMethod } from '../../src/core/studio/simulation';

const hash = (m: unknown) => createHash('sha256').update(canonicalJson(m)).digest('hex');

describe('méthode fournie « Tableau libre » 1.2.0', () => {
  const def = boardMethod_1_2_0;
  const card = def.objectTypes[0]!;

  it('(a) est valide et sans alerte de simulation', () => {
    expect(validateMethodDefinition(def).issues).toEqual([]);
    const sim = simulateMethod(def);
    expect(sim.warnings).toBe(0);
    expect(def.key).toBe('builtin.board');
    expect(def.version).toBe('1.2.0');
  });

  it('(b) = 1.0.0 + trois champs facultatifs ; rôles exacts, aucun « due » (D-66, voir TL1 constat 6)', () => {
    expect(def.name).toBe(boardMethod_1_0_0.name);
    expect(def.objectTypes).toHaveLength(1);
    expect(card).toMatchObject({ key: 'carte', label: 'Carte', pluralLabel: 'Cartes', refPrefix: 'C', traits: ['action'] });
    expect(card.fields.map((f) => [f.key, f.type])).toEqual([
      ['description', 'longtext'],
      ['responsable', 'person'],
      ['debut', 'date'],
      ['echeance', 'date'],
    ]);
    expect(card.fields.every((f) => !(f as { required?: boolean }).required)).toBe(true);
    expect(card.fields[0]).toEqual(boardMethod_1_0_0.objectTypes[0]!.fields[0]);
    expect(card.roles, 'D-66, voir TL1 constat 6').toEqual({ description: 'description', assignee: 'responsable', start: 'debut', date: 'echeance' });
    expect(card.roles?.due, 'D-66, voir TL1 constat 6').toBeUndefined();
    expect(card.workflow).toBeUndefined();
    expect(def.workflows).toEqual([]);
    expect(def.phases).toEqual([]);
    expect((def as { rules?: unknown[] }).rules ?? []).toEqual([]);
    expect(def.modules ?? []).toEqual([]);
    expect(def.projectFields).toEqual([]);
    expect(def.description).toBe(
      'Des cartes rangées dans des colonnes que vous créez ; aucune étape imposée. Chaque carte peut avoir un responsable, un début et une échéance.',
    );
  });

  it('(c) vues exactes, tableau libre, tableau de bord identique à la 1.0.0', () => {
    expect(def.views.map((v) => [v.key, v.kind, v.label, v.typeKeys])).toEqual([
      ['kanban', 'kanban', 'Kanban', ['carte']],
      ['liste', 'list', 'Liste', ['carte']],
      ['calendrier', 'calendar', 'Calendrier', ['carte']],
      ['planning', 'timeline', 'Planning', ['carte']],
    ]);
    expect(def.views.find((v) => v.key === 'liste')!.columns).toEqual(['ref', 'title', 'responsable', 'debut', 'echeance']);
    expect(boardMode(def, def.views.find((v) => v.kind === 'kanban')!).mode).toBe('free');
    expect(def.dashboard).toEqual(boardMethod_1_0_0.dashboard);
  });

  it('(d) la 1.0.0 est intacte et reste dans le catalogue', () => {
    expect(hash(boardMethod_1_0_0)).toBe('3b356150ba189c5c5cc2ac3b921a2028f3359006377a2fc25ff26c79c2ea6d20');
    const ids = BUILTIN_METHODS.map((m) => `${m.key}@${m.version}`);
    expect(ids).toContain('builtin.board@1.0.0');
    expect(ids).toContain('builtin.board@1.2.0');
  });

  it('(e) la plus récente est la 1.2.0 ; la 1.1.0 n’a jamais existé', () => {
    const versions = BUILTIN_METHODS.filter((m) => m.key === 'builtin.board').map((m) => m.version);
    expect(maxSemver(versions)).toBe('1.2.0');
    expect(versions).not.toContain('1.1.0');
  });

  it('(f) un projet à étapes n’est pas touché (Méthode simple 1.6.0)', () => {
    expect(hash(simpleMethod_1_6_0)).toBe('ccdcc7dcdf711cccaead6185afdefc54c2ba3c182fb03191a3bbe0a8335e16ec');
  });
});
