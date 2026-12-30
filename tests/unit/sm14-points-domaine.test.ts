/**
 * SM-14 — points de validation, partie pure du moteur (D-139 Q-VALIDATIONS ; critères (2), (6) du plan).
 * Fonctions de `src/core/domain/phases.ts` : état d'un point (sa dernière décision), points « obligatoires » manquants d'une étape,
 * évaluation des prérequis d'un point (jamais bloquants pour un point « pour information »). Aucun écran, aucune base.
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { evaluatePoint, isPointSatisfied, missingRequiredPoints, pointState, type PointDecisionLike } from '../../src/core/domain/phases';
import { interpretMethod, type PointModel } from '../../src/core/domain/method-reader';
import { BUILTIN_METHODS, phasesMethod } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';

type Souple = any;

const CHECK = { kind: 'min_items', typeKeys: ['livrable'], scope: 'phase', min: 1, message: 'Au moins un livrable.' };

function methode(points: Souple[]): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = 'user.sm14_domaine';
  d.formatVersion = 2;
  d.phases[0].points = points;
  return d as MethodDefinition;
}
const points = (def: MethodDefinition): readonly PointModel[] => interpretMethod(def).phases[0]!.points;
const ctx = (def: MethodDefinition, items: Item[] = []) => ({ def, items, projectName: 'Projet', projectFields: {}, phaseKey: 'cadrage' });
const decision = (pointKey: string | null, kind: PointDecisionLike['kind']): PointDecisionLike => ({ pointKey, kind });

describe('SM-14 — état d’un point : sa dernière décision', () => {
  it('sans décision : non décidé ; la plus récente d’abord fait l’état ; les autres points et la sortie sont ignorés', () => {
    expect(pointState([], 'pt_a')).toBe('undecided');
    expect(pointState([decision('pt_a', 'approved'), decision('pt_a', 'rejected')], 'pt_a')).toBe('approved');
    expect(pointState([decision('pt_a', 'rejected'), decision('pt_a', 'approved')], 'pt_a')).toBe('refused');
    expect(pointState([decision('pt_b', 'approved'), decision(null, 'approved')], 'pt_a')).toBe('undecided');
    expect(pointState([decision('pt_a', 'approved_with_reserves')], 'pt_a')).toBe('approved_with_reserves');
    expect(pointState([decision('pt_a', 'derogation')], 'pt_a')).toBe('derogated');
  });

  it('« refusé » et « non décidé » ne satisfont pas le passage ; validé, validé avec réserves et exception justifiée le satisfont', () => {
    expect(isPointSatisfied('undecided')).toBe(false);
    expect(isPointSatisfied('refused')).toBe(false);
    for (const s of ['approved', 'approved_with_reserves', 'derogated'] as const) expect(isPointSatisfied(s), s).toBe(true);
  });
});

describe('SM-14 — points obligatoires manquants d’une étape', () => {
  const def = methode([
    { id: 'pt_info', label: 'Pour information', level: 'info', checks: [] },
    { id: 'pt_a', label: 'Premier obligatoire', level: 'required', checks: [] },
    { id: 'pt_b', label: 'Second obligatoire', level: 'required', checks: [] },
    { id: 'pt_off', label: 'Ne s’applique pas', level: 'required', appliesByDefault: false, checks: [] },
  ]);

  it('(1) seuls les points « obligatoires » qui s’appliquent et ne sont pas satisfaits comptent, dans l’ordre de la méthode', () => {
    expect(missingRequiredPoints(points(def), []).map((p) => p.id)).toEqual(['pt_a', 'pt_b']);
    expect(missingRequiredPoints(points(def), [decision('pt_a', 'approved')]).map((p) => p.id)).toEqual(['pt_b']);
    expect(missingRequiredPoints(points(def), [decision('pt_a', 'rejected')]).map((p) => p.id)).toEqual(['pt_a', 'pt_b']);
    expect(missingRequiredPoints(points(def), [decision('pt_b', 'derogation'), decision('pt_a', 'approved_with_reserves')])).toEqual([]);
  });

  it('une étape sans point : rien ne manque', () => {
    expect(missingRequiredPoints(points(methode([])), [])).toEqual([]);
  });
});

describe('SM-14 — évaluation des prérequis d’un point', () => {
  const def = methode([
    { id: 'pt_info', label: 'Pour information', level: 'info', checks: [CHECK] },
    { id: 'pt_req', label: 'Obligatoire', level: 'required', derogable: true, checks: [CHECK] },
  ]);
  const [info, req] = points(def) as [PointModel, PointModel];

  it('(1) un point « obligatoire » ne se valide pas tant qu’un prérequis manque ; un point « pour information » se valide toujours, ses prérequis restant montrés', () => {
    const e = evaluatePoint(req, ctx(def));
    expect(e.checks).toHaveLength(1);
    expect(e.checks[0]).toMatchObject({ ok: false, message: 'Au moins un livrable.' });
    expect(e.canApprove).toBe(false);
    const i = evaluatePoint(info, ctx(def));
    expect(i.checks[0]).toMatchObject({ ok: false });
    expect(i.canApprove).toBe(true);
  });

  it('un prérequis rempli rend un point « obligatoire » validable', () => {
    const livrable = { id: 'i1', ref: 'L-1', typeKey: 'livrable', title: 'Note', state: null, phase: 'cadrage', fields: {}, deletedAt: null } as unknown as Item;
    expect(evaluatePoint(req, ctx(def, [livrable])).canApprove).toBe(true);
  });
});

describe('SM-14 (2) — les méthodes fournies : chaque sortie est un point « obligatoire » avec son réglage d’exception', () => {
  // Témoin des méthodes d'avant le format 2 : les 2.0.0 (SM-31, SM-32) et AgilePM, SAFe (SM-36) ont des points d'étape, vérifiés par leurs essais sm31-* et sm36-*.
  const FOURNIES: readonly MethodDefinition[] = [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((e) => e.definition).filter((d) => d.formatVersion === 1)];
  it('niveau « obligatoire », exception et décideur d’avant, aucun point d’étape (témoin, vert à l’écriture)', () => {
    expect(FOURNIES).toHaveLength(60); // + Tableau libre 1.3.0 (D-1231) ; + phases 1.17.0 et Agile itératif 1.7.0 (D-870, D-871) ; + Agile itératif 1.6.0 et Hybride 1.6.0 (D-803) ; + simple 1.17.0 et phases 1.15.0 (revue du 28/12) ; + Scrum 2.5.0, Agile itératif 1.5.0 et Hybride 1.5.0 (D-709) ; + builtin.simple 1.16.0 et builtin.phases 1.14.0 (D-674) ; + builtin.simple 1.15.0 et builtin.phases 1.13.0 (mots-finaux) ; + agile 1.4.0, hybride 1.4.0 et builtin.blank 1.2.0 (suite de STU-08) ; + builtin.phases 1.12.0 (STU-08) ; + builtin.simple 1.14.0 (STU-08) ; + builtin.simple 1.13.0 et builtin.phases 1.11.0 (S6, D-443) ; + builtin.simple 1.12.0 et builtin.phases 1.10.0 (D-393) ; + builtin.simple 1.11.0 et builtin.phases 1.9.0 (D-386) ; 23 + agile 1.3.0, hybride 1.3.0 et builtin.phases 1.4.0, + builtin.simple 1.7.0 et builtin.phases 1.5.0 (audit du 2026-12-11), + builtin.simple 1.8.0 et builtin.phases 1.6.0 (D-335), + builtin.simple 1.9.0 et builtin.phases 1.7.0 (D-352), + builtin.simple 1.10.0 et builtin.phases 1.8.0 (D-362) (format 1, D-294, tranche CH-RD-M)
    for (const def of FOURNIES) {
      const model = interpretMethod(def);
      model.phases.forEach((p, i) => {
        const exit = def.phases[i]!.exit;
        if (exit) {
          expect(p.exit?.level, `${def.key} ${p.key}`).toBe('required');
          expect(p.exit?.derogable, `${def.key} ${p.key}`).toBe(exit.derogable ?? false);
          expect(p.exit?.deciderRole, `${def.key} ${p.key}`).toBe(exit.deciderRole ?? null);
        }
        expect(p.points, `${def.key} ${p.key}`).toHaveLength(0);
      });
      if (def.closure) {
        expect(model.closure?.level, def.key).toBe('required');
        expect(model.closure?.derogable, def.key).toBe(def.closure.derogable ?? false);
        expect(model.closure?.deciderRole, def.key).toBe(def.closure.deciderRole ?? null);
      }
    }
  });
});

describe('SM-14 (6) — un point se calcule en 100 ms au plus (ARB-R-12)', () => {
  it('20 points de 20 prérequis sur un projet de 1 000 éléments : chaque point ≤ 100 ms (plus long : recherche indexée)', () => {
    const checks = Array.from({ length: 20 }, (_, k) => ({ ...CHECK, min: k + 1, message: `Prérequis ${k + 1}.` }));
    const pts = Array.from({ length: 20 }, (_, k) => ({ id: `pt_${k}`, label: `Point ${k}`, level: k % 2 ? 'info' : 'required', checks }));
    const def = methode(pts);
    const items = Array.from({ length: 1000 }, (_, k) => ({ id: `i${k}`, ref: `L-${k}`, typeKey: 'livrable', title: `Livrable ${k}`, state: null, phase: 'cadrage', fields: {}, deletedAt: null }) as unknown as Item);
    const models = points(def);
    expect(models).toHaveLength(20);
    let pire = 0;
    for (const m of models) {
      const t0 = performance.now();
      const e = evaluatePoint(m, ctx(def, items));
      pire = Math.max(pire, performance.now() - t0);
      expect(e.checks).toHaveLength(20);
    }
    console.info(`CONSTAT SM-14 : pire point mesuré ${pire.toFixed(1)} ms (20 prérequis, 1 000 éléments)`);
    expect(pire).toBeLessThanOrEqual(100);
    const t1 = performance.now();
    missingRequiredPoints(models, []);
    expect(performance.now() - t1).toBeLessThanOrEqual(100);
  });
});
