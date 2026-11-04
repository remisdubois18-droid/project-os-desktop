/** Sonde Phase 0 (étape E, relecture) : alertes de la simulation sur les brouillons que produit l'assistant actuel. Lecture seule. */
import { describe, expect, it } from 'vitest';
import { buildGuidedDraft, emptyAnswers, type GuidedAnswers } from '/home/user/project-os-desktop/src/core/studio/guided';
import { simulateMethod } from '/home/user/project-os-desktop/src/core/studio/simulation';
import { validateMethodDefinition } from '/home/user/project-os-desktop/src/core/domain/method-validation';

const cases: Record<string, Partial<GuidedAnswers>> = {
  'actions seules, liste+kanban': { genres: ['action'], views: ['list', 'kanban'] },
  'actions + documents, liste+kanban': { genres: ['action', 'document'], views: ['list', 'kanban'] },
  'actions + documents + reunions, liste+kanban': { genres: ['action', 'document', 'reunion'] as never, views: ['list', 'kanban'] },
};

describe('alertes de simulation des brouillons de l’assistant', () => {
  for (const [name, part] of Object.entries(cases)) {
    it(name, () => {
      const a: GuidedAnswers = { ...emptyAnswers(), name: 'Méthode Atelier', ...part };
      const def = buildGuidedDraft(a);
      const v = validateMethodDefinition(def);
      const r = simulateMethod(def);
      const warnings = r.findings.filter((f) => f.severity === 'warning').map((f) => `${f.rule}: ${f.message}`);
      const infos = r.findings.filter((f) => f.severity !== 'warning').map((f) => `${f.rule}`);
      console.log(`[${name}] erreurs=${JSON.stringify(v).slice(0, 120)} warnings=${warnings.length} ${JSON.stringify(warnings)} infos=${JSON.stringify(infos)} phases=${def.phases.length}`);
      expect(warnings.length).toBeGreaterThanOrEqual(0);
    });
  }
});
