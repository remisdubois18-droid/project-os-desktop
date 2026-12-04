/**
 * EQUIPE-DROITS, S3a-2a, point 4 — la constante des profils d'exemple (D-276 réponse 1, D-277) : « Contributeur »
 * (Modification sur Tâches et Risques) et « Contrôleur de budget » (Modification sur Budget) ; aucun n'a la Suppression ;
 * réglages admis par le schéma du contrat ; jamais plus que « Partage : Modification ».
 */
import { describe, expect, it } from 'vitest';
import { BASE_PROFILES, EXAMPLE_PROFILES, compileProfile, mergeProfiles, type GridTypeDef } from '../../src/core/access';
import { accessProfileSchema } from '../../src/core/contracts/api/access';

const TYPES: GridTypeDef[] = [
  { key: 'action', traits: ['action'] },
  { key: 'risque', traits: ['risk'] },
  { key: 'depense', traits: ['cost'] },
  { key: 'reunion', traits: ['meeting'] },
];

describe('S3a-2a : profils d’exemple', () => {
  it('deux exemples, leur contenu exact, admis par le schéma du contrat', () => {
    expect(EXAMPLE_PROFILES.map((e) => [e.name, e.profile.cells])).toEqual([
      ['Contributeur', { taches: 'edit', risques: 'edit' }],
      ['Contrôleur de budget', { budget: 'edit' }],
    ]);
    for (const example of EXAMPLE_PROFILES) {
      expect(accessProfileSchema.safeParse(example.profile).success, example.name).toBe(true);
      expect(example.description.length).toBeGreaterThan(0);
      expect(example.description.length).toBeLessThanOrEqual(2000);
      // Aucun des deux n'a la Suppression.
      expect(Object.values(example.profile.cells)).not.toContain('delete');
    }
    expect(new Set(EXAMPLE_PROFILES.map((e) => e.name.toLocaleLowerCase('fr'))).size).toBe(EXAMPLE_PROFILES.length);
  });

  it('jamais plus que « Partage : Modification » : fusionné avec lui, un exemple n’ajoute rien ; ses droits calculés sont compris dans les siens', () => {
    const write = new Set(compileProfile(BASE_PROFILES.write, 'p', TYPES).map((p) => JSON.stringify(p)));
    for (const example of EXAMPLE_PROFILES) {
      expect(mergeProfiles([BASE_PROFILES.write, example.profile])).toEqual(mergeProfiles([BASE_PROFILES.write]));
      const own = compileProfile(example.profile, 'p', TYPES);
      expect(own.length).toBeGreaterThan(0);
      // Un geste donné sur un type par l'exemple est donné sur le projet entier par la Modification : comparaison par méthode.
      const writeMethods = new Set([...write].map((x) => (JSON.parse(x) as { grant: { method: string } }).grant.method));
      for (const p of own) expect(writeMethods.has((p.grant as { method: string }).method), `${example.name} : ${(p.grant as { method: string }).method}`).toBe(true);
    }
  });
});
