/**
 * SM-29 (§4 de la mission, critère 4) — aucun « dérogation » affiché dans les écrans : « exception justifiée ». Les commentaires et les
 * identifiants (`isDerogation`, `row-derogation`) ne sont pas du texte affiché. Hors de ce garde, `e-methode-mots` lit les écrans de « Méthodes ».
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function fichiers(dossier: string): string[] {
  return readdirSync(dossier).flatMap((n) => {
    const p = join(dossier, n);
    return statSync(p).isDirectory() ? fichiers(p) : /\.(tsx?|css)$/.test(n) ? [p] : [];
  });
}
/** Lignes de code (ni commentaire ligne, ni début de bloc de commentaire) qui montrent le mot dans une chaîne ou un texte JSX. */
function affichages(fichier: string): string[] {
  return readFileSync(fichier, 'utf8')
    .split('\n')
    .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
    .filter((l) => /(['"`][^'"`]*|>[^<>{}]*)\bdérogations?\b/i.test(l));
}

describe('SM-29 — « dérogation » n’est affiché nulle part dans les écrans', () => {
  it('aucun texte affiché de src/renderer ne dit « dérogation »', () => {
    const trouves = fichiers('src/renderer').flatMap((f) => affichages(f).map((l) => `${f} : ${l.trim()}`));
    expect(trouves).toEqual([]);
  });
  it('l’historique d’un projet distant dit « exception justifiée »', () => {
    expect(readFileSync('src/renderer/features/projects/remote-history.tsx', 'utf8')).toMatch(/isDerogation\(ev\) \? 'exception justifiée'/);
  });
});
