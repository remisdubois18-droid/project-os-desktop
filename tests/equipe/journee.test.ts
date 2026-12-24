/**
 * Une journée d'équipe en accéléré (D-542) : trois ordinateurs travaillent en même temps, et l'on arrête net au hasard un ordinateur, le serveur ou
 * l'accès au dossier. Voir `journee.ts`.
 *
 * Plus long, à la main : `EQUIPE_MANCHES=60 EQUIPE_GRAINE=7 npx vitest run tests/equipe/journee.test.ts`.
 */
import { existsSync, renameSync } from 'node:fs';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { journee } from './journee';
import { LIEUX, retirerProgrammes, troisPostes, type Equipe } from './postes';

const MANCHES = Number(process.env.EQUIPE_MANCHES ?? 6);
const GRAINE = Number(process.env.EQUIPE_GRAINE ?? 1);

let equipe: Equipe | null = null;
afterEach(async () => {
  await equipe?.retire();
  equipe = null;
});
afterAll(retirerProgrammes);

describe.each(LIEUX)('par un %s', (lieu) => {
  it('gestes au hasard, arrêts nets et coupures : le même état partout, rien de perdu', async () => {
    const t = await troisPostes(lieu);
    const e = (equipe = t.equipe);
    const debranche = `${e.partage}-debranche`;
    await journee(e, t.projet, {
      manches: MANCHES,
      graine: GRAINE,
      async couper() {
        if (lieu === 'petit serveur') {
          await e.tueServeur();
          return () => e.demarreServeur();
        }
        renameSync(e.partage, debranche);
        return async () => {
          // Personne n'a refait le dossier à côté du vrai.
          expect(existsSync(e.partage)).toBe(false);
          renameSync(debranche, e.partage);
        };
      },
    });
  }, 180_000 + MANCHES * 10_000);
});
