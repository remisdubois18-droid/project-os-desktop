/**
 * V2-1 (D2 d’AUD-1) : SM-27 (Q-MOT [D]) fixe « Statut » pour l’état d’une carte ou d’un élément (`docs/ergonomie/GLOSSAIRE_METHODES.md`,
 * section « Étape, Statut, État »). « État » ne reste que pour la colonne des versions du catalogue et pour l’état d’une méthode prête
 * à l’emploi dans la bibliothèque. L’essai lit les textes (hors commentaires) des fichiers du domaine : plus de « état » ni « états ».
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const RACINES = [
  'src/renderer/features/studio',
  'src/renderer/features/packs',
  'src/core/studio',
  'src/core/packs',
  'src/backend/modules/studio',
  'src/backend/modules/packs',
  'src/backend/modules/core/methods.ts',
  'src/core/domain/method-validation.ts',
  'src/core/domain/method-reader.ts',
];
/** Les deux seuls « État » voulus : colonne des versions (SM-27) et état d’une méthode prête dans la bibliothèque. */
const EXCEPTIONS = ['<th scope="col">État</th>', "text: 'État inconnu'"];

const fichiers = (p: string): string[] => (statSync(p).isDirectory() ? readdirSync(p).flatMap((f) => fichiers(join(p, f))) : /\.tsx?$/.test(p) ? [p] : []);
const MOT = /(^|[^\p{L}_.])[ée]tats?([^\p{L}_]|$)/iu;

describe('V2-1 : « statut » et non « état » dans les textes du Studio et des packs', () => {
  it('aucune ligne de texte ne dit « état » ni « états »', () => {
    const trouves: string[] = [];
    for (const f of RACINES.flatMap(fichiers)) {
      readFileSync(f, 'utf8').split('\n').forEach((ligne, i) => {
        const t = ligne.trim();
        if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
        let l = ligne.replace(/\s\/\/ .*$/, '');
        for (const e of EXCEPTIONS) l = l.split(e).join('');
        if (MOT.test(l)) trouves.push(`${f}:${i + 1}`);
      });
    }
    expect(trouves).toEqual([]);
  });
});
