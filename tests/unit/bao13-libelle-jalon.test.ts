/**
 * BAO-13 D8 (CH-280, D-274) — une seule aide du libellé du jalon de sortie d'une étape (`phaseMilestoneLabel`,
 * `src/core/domain/phases.ts`) ; garde de source (CH-12) : le texte « Fin de l’étape « … » » n'est écrit qu'une fois
 * dans `src/`. UC-09, UC-20, UC-21, UC-25. Valeurs attendues écrites à la main.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { phaseMilestoneLabel } from '../../src/core/domain/phases';
import { computeRoadmapRow } from '../../src/core/portfolio/roadmap';
import type { ProjectStatus } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { roadmapMethod } from '../fixtures/bao17/methods';

describe('BAO-13 D8 — phaseMilestoneLabel', () => {
  it('sans libellé de sortie : « Fin de l’étape « Cadrage » » (apostrophe et guillemets d’aujourd’hui)', () => {
    expect(phaseMilestoneLabel('Cadrage')).toBe('Fin de l’étape « Cadrage »');
    expect(phaseMilestoneLabel('Cadrage', null)).toBe('Fin de l’étape « Cadrage »');
    expect(phaseMilestoneLabel('Cadrage', undefined)).toBe('Fin de l’étape « Cadrage »');
  });

  it('avec libellé de sortie : ce libellé, tel quel (même vide : `??`, jamais `||`)', () => {
    expect(phaseMilestoneLabel('Cadrage', 'Validation du cadrage')).toBe('Validation du cadrage');
    expect(phaseMilestoneLabel('Cadrage', '')).toBe('');
  });
});

describe('BAO-13 D8 — feuille de route : libellé de l’étape pris dans la vue', () => {
  it('étape sans libellé de sortie : le libellé de la vue des étapes, pas celui de la méthode', () => {
    const base = roadmapMethod();
    const def: MethodDefinition = {
      ...base,
      phases: base.phases.map((p) => (p.key === 'cadrage' && p.exit ? { ...p, exit: { ...p.exit, label: undefined } } : p)),
    };
    const row = computeRoadmapRow(
      {
        project: { id: 'p-1', code: 'P1', name: 'Projet 1', status: 'active' as ProjectStatus },
        def,
        items: [],
        phases: {
          phases: def.phases.map((p) => ({ key: p.key, label: p.key === 'cadrage' ? 'Cadrage (vue)' : p.label, plannedEnd: null })),
          current: 'cadrage',
          milestoneLabel: null,
        },
        card: true,
        dependencyConflicts: 0,
      },
      '2026-06-15',
    );
    expect(row.phases.applicable && row.phases.value.map((p) => p.milestoneLabel)).toEqual(['Fin de l’étape « Cadrage (vue) »', 'Fin de réalisation', 'Validation de la clôture']);
  });
});

const ROOT = join(__dirname, '..', '..');
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx|mts|js|mjs)$/.test(name) ? [path] : [];
  });
}

describe('BAO-13 D8 — garde de source (CH-12)', () => {
  it('« Fin de l’étape « » n’est écrit dans src/ que dans src/core/domain/phases.ts', () => {
    const hits = sources(join(ROOT, 'src'))
      .filter((f) => readFileSync(f, 'utf8').includes('Fin de l’étape «'))
      .map((f) => relative(ROOT, f).split(sep).join('/'));
    expect(hits).toEqual(['src/core/domain/phases.ts']);
  });
});
