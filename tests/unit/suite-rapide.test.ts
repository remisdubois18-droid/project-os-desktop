/**
 * US-024 — suite rapide (`npm run test:rapide`, `tests/helpers/vitest.rapide.config.mts`) : elle n'est qu'un sous-ensemble
 * de la suite complète. Chaque fichier qu'elle nomme existe (un fichier renommé ne doit pas sortir en silence de la
 * suite rapide), chaque fichier écarté existe et reste dans la suite complète, et la configuration complète n'est pas
 * touchée par la suite rapide.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXCLURE_RAPIDE, INCLUDE, INCLUDE_RAPIDE, construireConfig } from '../helpers/config-essais.mjs';
import { profilEssais } from '../helpers/profil-essais.mjs';

const RACINE = join(__dirname, '..', '..');
const motifs = (liste: readonly string[]) => liste.filter((f) => f.includes('*'));
const fichiers = (liste: readonly string[]) => liste.filter((f) => !f.includes('*'));
const couvertPar = (fichier: string, liste: readonly string[]) =>
  liste.some((m) => m === fichier || (m.endsWith('/**/*.test.ts') && fichier.startsWith(m.slice(0, -'**/*.test.ts'.length)) && fichier.endsWith('.test.ts')));

describe('US-024 — suite rapide', () => {
  it('chaque fichier nommé (gardé ou écarté) existe', () => {
    for (const f of [...fichiers(INCLUDE_RAPIDE), ...EXCLURE_RAPIDE]) expect(existsSync(join(RACINE, f)), f).toBe(true);
  });

  it('sous-ensemble de la suite complète : motifs et fichiers gardés, comme les écartés, appartiennent à la suite complète', () => {
    for (const m of motifs(INCLUDE_RAPIDE)) expect(INCLUDE, m).toContain(m);
    for (const f of [...fichiers(INCLUDE_RAPIDE), ...EXCLURE_RAPIDE]) expect(couvertPar(f, INCLUDE), f).toBe(true);
    for (const f of EXCLURE_RAPIDE) expect(couvertPar(f, motifs(INCLUDE_RAPIDE)), `${f} : écarter un fichier que la suite rapide ne prend pas ne sert à rien`).toBe(true);
  });

  it('la configuration complète n’écarte rien : seule la suite rapide porte des exclusions', () => {
    const complete = construireConfig(profilEssais(), { racine: RACINE }).test as { include: string[]; exclude?: string[] };
    expect(complete.include).toEqual([...INCLUDE]);
    expect(complete.exclude).toBeUndefined();
    const rapide = construireConfig(profilEssais(), { racine: RACINE, include: INCLUDE_RAPIDE, exclude: EXCLURE_RAPIDE }).test as { exclude: string[] };
    for (const f of EXCLURE_RAPIDE) expect(rapide.exclude, f).toContain(f);
    expect(rapide.exclude).toContain('**/node_modules/**');
  });
});
