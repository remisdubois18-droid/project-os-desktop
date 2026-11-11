/**
 * SM-26 (4) — comparaison de deux projets (E18, ARB-R-14) : calcul pur `core/domain/projects-compare.ts`. Deux projets de l’Atelier, l’un en 1.0.0
 * l’autre en 1.1.0 : ce qu’ils attendent, et « ce qui change entre leurs versions » (le calcul de SM-16). Un projet complexe (×3, v2) reste sous le seuil
 * de SM-02 (100 ms, médiane de cinq passes). Aucune écriture, aucune lecture : deux projets déjà lus.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ExpectedObligationView } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { compareProjects, type CompareSide } from '../../src/core/domain/projects-compare';
import { summaryLine } from '../../src/core/studio/diff';
import { atelier } from '../fixtures/studio-diff/atelier';
import { methodeVolumineuse } from '../fixtures/studio-volumineuse';

const side = (name: string, definition: MethodDefinition, expected?: CompareSide['expected']): CompareSide => ({ name, methodName: definition.name, methodKey: definition.key, version: definition.version, definition, expected });
const row = (c: ReturnType<typeof compareProjects>, key: string) => c.rows.find((r) => r.key === key)!;

describe('SM-26 (4) — comparer le projet A (1.0.0) et le projet B (1.1.0)', () => {
  const a = side('Projet A', atelier('1.0.0'));
  const b = side('Projet B', atelier('1.1.0'));
  const c = compareProjects(a, b);

  it('une ligne par sujet : version, étapes, points, documents obligatoires, réunions obligatoires', () => {
    expect(c.rows.map((r) => r.key)).toEqual(['version', 'steps', 'points', 'documents', 'meetings']);
    expect(row(c, 'version')).toMatchObject({ a: expect.stringContaining('1.0.0'), b: expect.stringContaining('1.1.0'), same: false });
  });
  it('« ce qui change entre leurs versions » est le calcul de SM-16, de la plus ancienne à la plus récente', () => {
    expect(c.changes).not.toBeNull();
    expect(summaryLine(c.changes!)).toBe('+ 2 nouveaux documents, − 1 réunion supprimée, ~ 3 règles de la méthode modifiées, ~ 1 validation modifiée');
    expect(c.note).toMatch(/de la version 1\.0\.0 à la version 1\.1\.0/);
  });
  it('le sens ne dépend pas de l’ordre choisi : B puis A donne la même différence 1.0.0 → 1.1.0', () => {
    const inverse = compareProjects(b, a);
    expect(summaryLine(inverse.changes!)).toBe(summaryLine(c.changes!));
  });
  it('mêmes version : la même ligne des deux côtés, aucune différence à montrer', () => {
    const same = compareProjects(a, side('Projet A bis', atelier('1.0.0')));
    expect(same.changes).toBeNull();
    expect(same.note).toBe('Les deux projets suivent la même version de la méthode.');
    expect(same.rows.every((r) => r.same)).toBe(true);
  });
  it('deux méthodes différentes : pas de « ce qui change », la phrase le dit', () => {
    const autre = structuredClone(atelier('1.0.0'));
    autre.key = 'user.autre';
    autre.name = 'Autre méthode';
    const d = compareProjects(a, side('Projet C', autre));
    expect(d.changes).toBeNull();
    expect(d.note).toMatch(/deux méthodes différentes/);
  });
  it('les documents obligatoires comptent l’obligation EFFECTIVE du noyau quand elle est donnée (règles de la méthode comprises)', () => {
    const vue = (id: string, label: string, required: boolean): ExpectedObligationView => ({ id, label, phase: null, required, checkpoint: { kind: 'closure', phaseKey: null, pointId: null }, becameRequiredOn: null, late: false });
    const avec = compareProjects(
      side('A', atelier('1.0.0'), { documents: [vue('d1', 'Fiche de risques', true), vue('d2', 'Planning', false)], meetings: [] }),
      side('B', atelier('1.0.0'), { documents: [vue('d1', 'Fiche de risques', false), vue('d2', 'Planning', false)], meetings: [] }),
    );
    expect(row(avec, 'documents')).toMatchObject({ a: '1, dont Fiche de risques', b: '0', same: false });
  });
});

describe('SM-26 (4) — projet complexe sous le seuil de SM-02', () => {
  it('×3 en v2 : 100 ms au plus (médiane de cinq passes)', () => {
    const x = methodeVolumineuse({ types: 'options', facteur: 3, v2: true });
    const y = structuredClone(x);
    y.version = '1.1.0';
    y.deliverables = y.deliverables!.slice(5).concat({ id: 'doc_neuf_n1', label: 'Neuf', phase: null, typeKey: x.objectTypes[0]!.key, obligation: 'required' });
    y.phases[2]!.label = 'Renommée';
    const times: number[] = [];
    let c = compareProjects(side('A', x), side('B', y));
    for (let i = 0; i < 5; i++) {
      const t0 = performance.now();
      c = compareProjects(side('A', x), side('B', y));
      times.push(performance.now() - t0);
    }
    times.sort((p, q) => p - q);
    expect(c.changes).not.toBeNull();
    expect(times[2]!).toBeLessThanOrEqual(100);
  });
});

describe('SM-26 — pureté', () => {
  it('ni React, ni client de l’API, ni zod', () => {
    const src = readFileSync('src/core/domain/projects-compare.ts', 'utf8');
    expect(src).not.toMatch(/from ['"](react|zod)/);
    expect(src).not.toMatch(/api\/client|renderer\//);
  });
});
