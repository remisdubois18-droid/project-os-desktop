/**
 * MC18-R-10 : l'option `recordedAs` de `session.record()` (heure et auteur d'un autre poste) est réservée à
 * l'enregistrement d'une décision reçue du point de synchronisation (K-15, méthodes du noyau dans
 * `src/backend/modules/core/proposals.ts`). Contrôle statique : aucun autre fichier du produit ne l'emploie ; un nouvel
 * emploi demande une décision de la coordination (registre, entrée CH-44).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ALLOWED = new Set(['src/backend/workspace/session.ts', 'src/backend/modules/core/proposals.ts']);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}

describe('`recordedAs` réservé aux décisions reçues du point (MC18-R-10)', () => {
  it('seuls session.ts (définition) et proposals.ts (K-15) l’emploient', () => {
    // Emploi réel : le mot hors des commentaires, sous toute écriture (clé, abrégé `{ recordedAs }`, guillemets, crochets,
    // accès) ; une mention dans un commentaire ne compte pas (MC19-COORD-7).
    const code = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
    const users = files('src').filter((f) => /\brecordedAs\b/.test(code(f))).map((f) => f.split('\\').join('/'));
    expect(users.filter((f) => !ALLOWED.has(f))).toEqual([]);
    expect(users).toContain('src/backend/modules/core/proposals.ts');
  });
});
