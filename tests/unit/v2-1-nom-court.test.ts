/**
 * V2-1 (D1 d’AUD-1) : le glossaire des méthodes (`docs/ergonomie/GLOSSAIRE_METHODES.md`) dit « nom court » pour la clé technique d’une
 * méthode, d’un type, d’un champ ou d’une option. Les écrans et les refus du Studio et des packs écrivaient encore « clé ». Seule
 * exception : la clé de signature du poste (« Signer avec la clé de ce poste »), qui est une clé de chiffrement, pas un nom court.
 * L’essai lit les textes (hors commentaires) des fichiers du domaine.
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
const IGNORES = ['migrations.ts']; // description de migration : jamais montrée
const EXCEPTIONS = ['la clé de ce poste'];

const fichiers = (p: string): string[] => (statSync(p).isDirectory() ? readdirSync(p).flatMap((f) => fichiers(join(p, f))) : /\.tsx?$/.test(p) && !IGNORES.some((i) => p.endsWith(i)) ? [p] : []);
const MOT = /(^|[^\p{L}_.])cl[ée]s?([^\p{L}_]|$)/iu;

describe('V2-1 : « nom court » et non « clé » dans les textes du Studio et des packs', () => {
  it('aucune ligne de texte ne dit « clé »', () => {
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
