/**
 * AUD-5 (D-216) : aucun pluriel « (s) » dans les textes d'écran du domaine plateforme. La règle commune est `plural()`
 * (`src/renderer/components/text.ts`). `PermissionsTable.tsx` (grille des droits) est hors du périmètre de AUD-5.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DOSSIERS: Record<string, string> = {
  coffre: 'src/renderer/features/vault',
  extensions: 'src/renderer/features/extensions',
  fournisseurs: 'src/renderer/features/providers',
  acces: 'src/renderer/features/access',
  equipe: 'src/renderer/features/team-setup',
  hebergement: 'src/renderer/features/hosting',
  sauvegarde: 'src/renderer/features/backup',
  partage: 'src/renderer/features/sharing',
};

function fichiers(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? fichiers(p) : /\.tsx?$/.test(n) ? [p] : [];
  });
}

describe('AUD-5 : pas de « (s) » à l’écran', () => {
  it.each(Object.entries(DOSSIERS))('%s', (_nom, dir) => {
    const trouves: string[] = [];
    for (const f of fichiers(dir)) {
      if (f.endsWith('PermissionsTable.tsx')) continue;
      readFileSync(f, 'utf8').split('\n').forEach((ligne, i) => {
        if (/^\s*(\/\/|\*|\/\*)/.test(ligne)) return;
        if (/\w\(s\)/.test(ligne)) trouves.push(`${f}:${i + 1}`);
      });
    }
    expect(trouves).toEqual([]);
  });
});
