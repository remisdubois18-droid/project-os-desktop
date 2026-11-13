/**
 * AUD-1 : « Dupliquer l’étape » d’une méthode au format 2 ne doit pas copier les identifiants de ses points et de son jalon de sortie
 * (uniques dans toute la méthode, ADR-0019) : sinon le brouillon est refusé à la publication pour « deux éléments au même identifiant »
 * et la personne ne peut rien corriger (l’identifiant n’est jamais montré).
 */
import { describe, expect, it } from 'vitest';
import { validateMethodDraft } from '../../src/core/domain/method-validation';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { duplicateStep } from '../../src/core/studio/editing';
import { methodElementIds } from '../../src/core/studio/ids';

const v2 = METHOD_LIBRARY.map((e) => e.definition).filter((d) => d.formatVersion === 2);

describe('AUD-1 : dupliquer une étape', () => {
  it('chaque méthode fournie au format 2 : la copie d’une étape qui a des points garde des identifiants tous différents', () => {
    let essayees = 0;
    for (const d of v2) {
      for (const phase of d.phases.filter((p) => (p.exit && (p.exit as { id?: string }).id) || ((p as { points?: unknown[] }).points ?? []).length > 0)) {
        essayees++;
        const out = duplicateStep(d, phase.key);
        const ids = methodElementIds(out);
        expect(new Set(ids).size, `${d.key} ${d.version} / ${phase.key}`).toBe(ids.length);
        expect(validateMethodDraft(out).issues ?? [], `${d.key} ${d.version} / ${phase.key}`).toEqual([]);
        // L’original est intact et la copie a le même nombre d’éléments.
        expect(out.phases.find((p) => p.key === phase.key)).toEqual(phase);
      }
    }
    expect(essayees).toBeGreaterThan(10);
  });
});
