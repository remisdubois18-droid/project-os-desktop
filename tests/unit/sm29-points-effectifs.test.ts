/**
 * SM-29 (Demande D2 de SM-23) — les points « effectifs » (ajoutés ou retirés par une règle de la méthode) sont calculés par UNE fonction du
 * noyau (`domain/obligations.ts`), appelée par le moteur (`PhaseService.stepPoints`) et par l’essai (`trial.ts`).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { PointModel } from '../../src/core/domain/method-reader';
import * as obligations from '../../src/core/domain/obligations';

const point = (id: string | null, appliesByDefault: boolean): PointModel => ({
  kind: id === null ? 'exit' : 'point',
  phaseKey: 'etude',
  id,
  label: id,
  description: null,
  level: 'required',
  appliesByDefault,
  derogable: false,
  deciderRole: null,
  checks: [],
});
/** Une règle de la méthode qui ajoute `ajoute` et retire `retire`. */
const regles = (ajoute: string[], retire: string[]) => ({ pointApplies: (id: string, base: boolean) => (ajoute.includes(id) ? true : retire.includes(id) ? false : base) });

describe('SM-29 / SM-23 D2 — effectivePoints (noyau)', () => {
  const { effectivePoints } = obligations as unknown as { effectivePoints: (points: readonly PointModel[], rules: ReturnType<typeof regles> | null) => PointModel[] };
  it('sans règle, les points sont rendus tels quels (même tableau)', () => {
    const pts = [point('a', true), point('b', false)];
    expect(effectivePoints(pts, null)).toBe(pts);
  });
  it('une règle qui ajoute un point absent par défaut le fait appliquer ; une règle qui retire un point appliqué le fait cesser', () => {
    const out = effectivePoints([point('a', true), point('b', false), point('c', true)], regles(['b'], ['a']));
    expect(out.map((p) => [p.id, p.appliesByDefault])).toEqual([['a', false], ['b', true], ['c', true]]);
  });
  it('une sortie ou une clôture sans identifiant n’est jamais changée', () => {
    const exit = point(null, true);
    expect(effectivePoints([exit], regles([], ['x']))[0]).toBe(exit);
  });
  it('le moteur et l’essai appellent cette fonction, sans la recopier', () => {
    const moteur = readFileSync('src/backend/modules/core/phases.ts', 'utf8');
    const essai = readFileSync('src/core/studio/trial.ts', 'utf8');
    expect(moteur).toMatch(/effectivePoints\(/);
    expect(essai).toMatch(/effectivePoint\(/);
    expect(moteur).not.toMatch(/!p\.appliesByDefault \}/);
    expect(essai).not.toMatch(/rules\.pointApplies\(/);
  });
});
