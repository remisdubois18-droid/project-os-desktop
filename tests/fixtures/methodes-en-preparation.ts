/**
 * Versions de méthodes fournies encore en préparation sur la branche `version-2` : plusieurs chantiers y ajoutent des champs. Elles n'ont
 * ni empreinte figée ni fichier de référence, qui changeraient à chaque demande. À la remise d'un installateur (0.10.5) : vider cette
 * liste, ajouter les empreintes dans `tests/unit/builtin-frozen.test.ts` et lancer `scripts/fixtures/regenerer-reference-studio.mjs`.
 */
export const METHODES_EN_PREPARATION: readonly string[] = ['builtin.simple@1.18.0', 'builtin.phases@1.16.0'];
