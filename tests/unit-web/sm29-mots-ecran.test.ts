/**
 * SM-29 (§4 de la mission, critère 4) — aucun « dérogation » affiché dans les écrans : « exception justifiée ». Les commentaires et les
 * identifiants (`isDerogation`, `row-derogation`) ne sont pas du texte affiché. Hors de ce garde, `e-methode-mots` lit les écrans de « Méthodes ».
 */
import { describe, expect, it } from 'vitest';
import historyTable from '../../src/renderer/features/projects/history-events-table.tsx?raw';

const SOURCES = import.meta.glob('../../src/renderer/**/*.{ts,tsx,css}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Lignes de code (ni commentaire ligne, ni début de bloc de commentaire) qui montrent le mot dans une chaîne ou un texte JSX. */
function affichages(source: string): string[] {
  return source
    .split('\n')
    .filter((l: string) => !/^\s*(\/\/|\*|\/\*)/.test(l))
    .filter((l: string) => /(['"`][^'"`]*|>[^<>{}]*)\bdérogations?\b/i.test(l));
}

describe('SM-29 — « dérogation » n’est affiché nulle part dans les écrans', () => {
  it('aucun texte affiché de src/renderer ne dit « dérogation »', () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(200);
    const trouves = Object.entries(SOURCES).flatMap(([f, source]) => affichages(source).map((l) => `${f} : ${l.trim()}`));
    expect(trouves).toEqual([]);
  });
  it('la table des événements de l’historique dit « exception justifiée »', () => {
    expect(historyTable).toMatch(/isDerogation\(ev\) \? 'exception justifiée'/);
  });
});
