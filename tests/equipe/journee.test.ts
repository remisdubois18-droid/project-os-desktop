/**
 * Une journée d'équipe en accéléré (D-542) : trois ordinateurs travaillent en même temps, et l'on arrête net au hasard un ordinateur, le serveur ou
 * l'accès au dossier. Voir `journee.ts`.
 *
 * Plus long, à la main : `EQUIPE_MANCHES=60 EQUIPE_GRAINE=7 npx vitest run tests/equipe/journee.test.ts`.
 */
import { existsSync, renameSync } from 'node:fs';
import { setTimeout as attendre } from 'node:timers/promises';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { journee } from './journee';
import { LIEUX, retirerEquipes, retirerProgrammes, troisPostes } from './postes';

const MANCHES = Number(process.env.EQUIPE_MANCHES ?? 6);
const GRAINE = Number(process.env.EQUIPE_GRAINE ?? 1);

afterEach(retirerEquipes);

/** Windows refuse un instant de renommer un dossier où un programme arrêté net avait un fichier ouvert. */
async function deplacer(de: string, vers: string): Promise<void> {
  for (let essai = 1; ; essai++) {
    try {
      return renameSync(de, vers);
    } catch (e) {
      if (essai === 50 || !['EPERM', 'EBUSY', 'EACCES'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e;
      await attendre(100);
    }
  }
}
afterAll(retirerProgrammes);

describe.each(LIEUX)('par un %s', (lieu) => {
  it('gestes au hasard, arrêts nets et coupures : le même état partout, rien de perdu', async () => {
    const t = await troisPostes(lieu, {}, null, true);
    const e = t.equipe;
    const debranche = `${e.partage}-debranche`;
    await journee(e, t.projet, {
      manches: MANCHES,
      graine: GRAINE,
      async couper() {
        if (lieu === 'petit serveur') {
          await e.tueServeur();
          return { touches: e.postes, retablir: () => e.demarreServeur() };
        }
        await deplacer(e.partage, debranche);
        const retablir = async (): Promise<void> => {
          // Personne n'a refait le dossier à côté du vrai.
          expect(existsSync(e.partage)).toBe(false);
          await deplacer(debranche, e.partage);
        };
        return { touches: e.postes, retablir };
      },
    });
  }, 180_000 + MANCHES * 10_000);
});
