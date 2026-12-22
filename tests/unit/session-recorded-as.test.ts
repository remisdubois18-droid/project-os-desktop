/**
 * MC18-R-10 : l'option `recordedAs` de `session.record()` (heure et auteur d'un autre poste) servait aux décisions reçues du
 * point de synchronisation, retirées avec lui. Contrôle statique : aucun fichier du produit ne l'emploie ; un nouvel emploi
 * demande une décision de la coordination (registre, entrée CH-44).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ALLOWED = new Set(['src/backend/workspace/session.ts']);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}

describe('`recordedAs` n’est plus employé (MC18-R-10)', () => {
  it('seul session.ts (définition) en parle', () => {
    // Emploi réel : le mot hors des commentaires, sous toute écriture (clé, abrégé `{ recordedAs }`, guillemets, crochets,
    // accès) ; une mention dans un commentaire ne compte pas (MC19-COORD-7).
    const code = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
    const users = files('src').filter((f) => /\brecordedAs\b/.test(code(f))).map((f) => f.split('\\').join('/'));
    expect(users.filter((f) => !ALLOWED.has(f))).toEqual([]);
  });
});
