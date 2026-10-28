/**
 * D1B, étape 8 : la méthode fournie « Tableau libre » (`builtin.board@1.0.0`), qui rend le mode libre du tableau Kanban
 * atteignable sans passer par le Studio : valide, sans alerte de simulation, aucun type avec flux, tableau libre, sans
 * échéance ni encart d'avancement ; les versions déjà fournies ne bougent pas (empreintes épinglées par `builtin-frozen`).
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { boardMode } from '../../src/core/domain/board';
import { canonicalJson } from '../../src/core/domain/canonical';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { BUILTIN_METHODS, blankMethod, boardMethod_1_0_0, phasesMethod, simpleMethod } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { simulateMethod } from '../../src/core/studio/simulation';

describe('méthode fournie « Tableau libre »', () => {
  const def = boardMethod_1_0_0;

  it('est livrée avec les méthodes fournies, sous la clé builtin.board@1.0.0, et n’est pas une méthode prête à l’emploi', () => {
    expect(BUILTIN_METHODS.map((m) => `${m.key}@${m.version}`)).toContain('builtin.board@1.0.0');
    expect(METHOD_LIBRARY.map((e) => e.definition.key)).not.toContain('builtin.board');
    expect(def.name).toBe('Tableau libre');
    expect(def.description).toBe('Des cartes rangées dans des colonnes que vous créez ; aucune étape imposée.');
  });

  it('est valide et sans aucune alerte de simulation', () => {
    expect(validateMethodDefinition(def).issues).toEqual([]);
    const sim = simulateMethod(def);
    expect(sim.warnings).toBe(0);
  });

  it('un seul type « Carte » (préfixe C, trait action), sans flux, sans phase, sans échéance', () => {
    expect(def.objectTypes).toHaveLength(1);
    const card = def.objectTypes[0]!;
    expect(card).toMatchObject({ key: 'carte', label: 'Carte', refPrefix: 'C', traits: ['action'] });
    expect(card.workflow).toBeUndefined();
    expect(def.workflows).toEqual([]);
    expect(def.phases).toEqual([]);
    expect(card.fields.map((f) => f.key)).toEqual(['description']);
    expect(card.roles?.due).toBeUndefined();
    expect(card.roles?.start).toBeUndefined();
  });

  it('le tableau est libre ; vues Kanban et Liste seulement, ni Calendrier ni Planning', () => {
    const kanban = def.views.find((v) => v.kind === 'kanban')!;
    expect(boardMode(def, kanban).mode).toBe('free');
    expect(def.views.map((v) => v.kind).sort()).toEqual(['kanban', 'list']);
    expect(def.views.find((v) => v.kind === 'list')!.columns).toEqual(['ref', 'title']);
  });

  it('tableau de bord sans encart d’avancement ni de retards (rien n’y est terminé)', () => {
    const builtin = (def.dashboard?.cards ?? []).filter((c) => c.kind === 'builtin').map((c) => (c as { key: string }).key);
    expect(builtin).not.toContain('avancement');
    expect(builtin).not.toContain('retards');
    expect(builtin).not.toContain('blocages');
  });

  it('les versions déjà fournies ne sont pas modifiées : aucune ne porte le tableau libre ni ne change de numéro', () => {
    const versions = BUILTIN_METHODS.map((m) => `${m.key}@${m.version}`).sort();
    expect(versions).toEqual(['builtin.blank@1.0.0', 'builtin.board@1.0.0', 'builtin.phases@1.0.0', 'builtin.simple@1.0.0', 'builtin.simple@1.1.0', 'builtin.simple@1.2.0', 'builtin.simple@1.3.0']);
    // La version courante des autres méthodes est celle d'avant (empreintes épinglées dans builtin-frozen.test.ts).
    expect(createHash('sha256').update(canonicalJson(simpleMethod)).digest('hex')).toBe('bf95f8736bef0c60f3b81fe857a4d49577ee3cfc56f7a370b832ef2ac1e5b171');
    expect(createHash('sha256').update(canonicalJson(phasesMethod)).digest('hex')).toBe('22a5bce0acc729e2ac64252f50261f50fabc195c42f798c32f08cdb622889e72');
    expect(createHash('sha256').update(canonicalJson(blankMethod)).digest('hex')).toBe('266b9e025006d32fc30ba5a03b56c9ad7171a74f204f85269c6166da0b309023');
  });
});
