import { describe, expect, it } from 'vitest';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import { ApiError } from '../../src/renderer/api/client';

function refus(method: string, params: unknown): ApiError {
  const schema = (API_PARAM_SCHEMAS as Record<string, { safeParse: (v: unknown) => { success: boolean; error?: { issues: { path: unknown[]; message: string }[] } } }>)[method]!;
  const r = schema.safeParse(params);
  if (r.success) throw new Error('refus attendu');
  return new ApiError('VALIDATION', 'Paramètres invalides.', r.error!.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message })));
}
describe('V2-6 — refus réels du schéma d’API', () => {
  it('rien en anglais', () => {
    const out = [
      refus('methods.createDraft', { name: '  ' }),
      refus('methods.createDraft', { name: 'x'.repeat(300) }),
      refus('methods.publish', { note: ' ' }),
      refus('methods.deprecate', { reason: ' ' }),
    ].map((e) => e.issues.map((i) => i.message));
    // g46 (revue de V2-6) : messages exacts en français, jamais une liste vide qui passerait sans rien vérifier.
    expect(out).toEqual([
      ['Ce champ ne peut pas rester vide.'],
      ['Au plus 120 caractères sont permis.'],
      ['Une information obligatoire est absente.', 'Une information obligatoire est absente.', 'Un champ inconnu a été envoyé.'],
      ['Une information obligatoire est absente.', 'Une information obligatoire est absente.', 'Ce champ ne peut pas rester vide.'],
    ]);
    for (const l of out.flat()) expect(l).not.toMatch(/Too |Invalid |expected|received/);
  });
});
