/**
 * AUD-8 — textes d’erreur communs : les problèmes de validation rendus par `ApiError.issues` (et donc par `ErrorBanner` et les
 * champs des formulaires) sont en français ; les formes anglaises de la bibliothèque de schémas (zod) sont remplacées, un message
 * déjà français reste tel quel. Preuve : unitaire, avec les messages réels de la version de zod du dépôt.
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ApiError } from '../../src/renderer/api/client';

function issuesOf(schema: z.ZodType, value: unknown): ApiError['issues'] {
  const r = schema.safeParse(value);
  if (r.success) throw new Error('le schéma devait refuser');
  return new ApiError('VALIDATION', 'Paramètres invalides.', r.error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message }))).issues;
}
const texts = (schema: z.ZodType, value: unknown): string[] => issuesOf(schema, value).map((i) => i.message);

describe('AUD-8 — problèmes de validation en français', () => {
  it('aucun message anglais de zod n’arrive à l’écran', () => {
    const cas: [z.ZodType, unknown][] = [
      [z.object({ name: z.string().trim().min(1) }), { name: '  ' }],
      [z.object({ name: z.string().max(5) }), { name: 'trop long' }],
      [z.object({ name: z.string().min(3) }), { name: 'a' }],
      [z.object({ n: z.number().min(1) }), { n: 0 }],
      [z.object({ n: z.number().max(10) }), { n: 11 }],
      [z.object({ l: z.array(z.string()).min(1) }), { l: [] }],
      [z.object({ l: z.array(z.string()).max(2) }), { l: ['a', 'b', 'c'] }],
      [z.object({ s: z.string() }), {}],
      [z.object({ s: z.string() }), { s: 3 }],
      [z.object({ s: z.enum(['a', 'b']) }), { s: 'c' }],
      [z.object({ s: z.string().regex(/^a+$/) }), { s: 'b' }],
      [z.object({ s: z.string().email() }), { s: 'b' }],
      [z.strictObject({ s: z.string() }), { s: 'a', autre: 1 }],
      [z.object({ s: z.union([z.literal('a'), z.literal('b')]) }), { s: 'c' }],
    ];
    for (const [schema, valeur] of cas) {
      for (const t of texts(schema, valeur)) {
        expect(t, t).not.toMatch(/Too |Invalid |Unrecognized|expected|received/);
        expect(t.length).toBeGreaterThan(5);
      }
    }
  });

  it('un champ vide dit « vide », une limite dit son nombre', () => {
    expect(texts(z.object({ name: z.string().trim().min(1) }), { name: '  ' })).toEqual(['Ce champ ne peut pas rester vide.']);
    expect(texts(z.object({ name: z.string().max(5) }), { name: 'trop long' })).toEqual(['Au plus 5 caractères sont permis.']);
    expect(texts(z.object({ l: z.array(z.string()).min(1) }), { l: [] })).toEqual(['Au moins un élément est attendu.']);
  });

  it('un message déjà français reste tel quel', () => {
    const e = new ApiError('VALIDATION', 'Paramètres invalides.', [{ path: 'name', message: 'Ce nom est déjà pris.' }]);
    expect(e.issues.map((i) => i.message)).toEqual(['Ce nom est déjà pris.']);
    expect(e.issues[0]!.path).toBe('name');
  });
});
