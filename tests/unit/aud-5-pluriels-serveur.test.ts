/**
 * AUD-5 (D-216) : aucun pluriel « (s) » dans les textes produits par le serveur du domaine plateforme (messages, résumés du journal,
 * avertissements). Exception : « malgré n alerte(s) à vérifier », écrit par le module des réunions (hors domaine) et relu à
 * l'identique par `backup/audit.ts` et `access/service.ts` (Demande dans la fiche). Le serveur des droits (grille, rôles : `src/core/access`, `src/backend/modules/access`) est hors du périmètre (Demande dans la fiche). Règle commune : `plural()` (`src/core/domain/text.ts`). Un texte est une chaîne ou un gabarit qui contient `x(s)`.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ZONES: Record<string, string[]> = {
  extensions: ['src/core/extensions', 'src/backend/modules/extensions'],
  fournisseurs: ['src/core/providers', 'src/backend/modules/providers'],
  coffre: ['src/backend/app'],
  sauvegarde: ['src/core/backup', 'src/backend/modules/backup'],
  autres: ['src/backend/workspace', 'src/main', 'src/preload', 'src/backend/modules/hosting', 'src/backend/modules/projectfile', 'src/backend/modules/shell'],
};

function fichiers(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? fichiers(p) : /\.tsx?$/.test(n) ? [p] : [];
  });
}

describe('AUD-5 : pas de « (s) » dans les textes du serveur', () => {
  it.each(Object.entries(ZONES))('%s', (_nom, dirs) => {
    const trouves: string[] = [];
    for (const dir of dirs) {
      for (const f of fichiers(dir)) {
        readFileSync(f, 'utf8').split('\n').forEach((ligne, i) => {
          if (/^\s*(\/\/|\*|\/\*)/.test(ligne)) return;
          if (/['"`][^'"`]*([a-zàâçéèêëîïôûù]\((s|es)\)|(inattendu|attendu|modifié|absent)\(e\))[^'"`]*['"`]/i.test(ligne) && !/http\(s\)/.test(ligne) && !/alerte\(s\) à vérifier/.test(ligne)) trouves.push(`${f}:${i + 1}`);
        });
      }
    }
    expect(trouves).toEqual([]);
  });
});
