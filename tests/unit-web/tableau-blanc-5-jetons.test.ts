/**
 * TABLEAU-BLANC TB-5 — thèmes clair et sombre par les jetons existants (point 6 du lancement, correction 5). Aucun jeton
 * `--whiteboard-…` n'est créé ; chaque `var(--…)` des feuilles du tableau blanc est défini dans `jetons.css` (jetons du
 * produit, blocs clair et sombre) ou, pour `--diagram-bg` et `--diagram-border`, par les classes de couleur de `diagram.css`.
 */
import { describe, expect, it } from 'vitest';
// Modules de Node chargés par leur nom (la configuration de types de l'écran ne connaît pas Node), comme `bao8-export-ecran`.
const nodeFs = 'node:fs';
const { existsSync, readFileSync } = (await import(nodeFs)) as { existsSync(p: string): boolean; readFileSync(p: string, e: string): string };

const SHEETS = ['src/renderer/components/diagram/whiteboard.css', 'src/renderer/features/diagrams/whiteboard.css'].filter((f) => existsSync(f));
const code = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '');
const defined = (text: string) => new Set([...code(text).matchAll(/(--[a-z0-9-]+)\s*:/gi)].map((m) => m[1]!));

describe('TB-5 — jetons des feuilles du tableau blanc', () => {
  const styles = readFileSync('src/renderer/jetons.css', 'utf8');
  const diagram = readFileSync('src/renderer/components/diagram/diagram.css', 'utf8');
  const known = new Set([...defined(styles), ...defined(diagram)]);

  it('la feuille du canevas existe ; l’éditeur, s’il a une feuille, est compris', () => {
    expect(SHEETS).toContain('src/renderer/components/diagram/whiteboard.css');
  });

  it('chaque `var(--…)` employé est défini (jetons du produit ou classes de couleur des schémas)', () => {
    for (const f of SHEETS) {
      const used = [...code(readFileSync(f, 'utf8')).matchAll(/var\(\s*(--[a-z0-9-]+)/gi)].map((m) => m[1]!);
      expect(used.length, f).toBeGreaterThan(0);
      for (const v of used) expect(known.has(v), `${f} : ${v}`).toBe(true);
    }
  });

  it('chaque jeton employé de `jetons.css` est défini dans les deux blocs (clair et sombre), sauf les jetons communs à un seul bloc', () => {
    const counts = new Map<string, number>();
    for (const m of code(styles).matchAll(/^\s*(--diagram-[a-z-]+)\s*:/gm)) counts.set(m[1]!, (counts.get(m[1]!) ?? 0) + 1);
    for (const f of SHEETS) for (const m of code(readFileSync(f, 'utf8')).matchAll(/var\(\s*(--diagram-[a-z-]+)/g)) if (counts.has(m[1]!)) expect(counts.get(m[1]!), m[1]).toBe(2);
  });

  it('aucun jeton `--whiteboard-` créé, ni dans `jetons.css`, ni dans les feuilles du tableau blanc', () => {
    expect(styles).not.toMatch(/--whiteboard-/);
    for (const f of SHEETS) expect(readFileSync(f, 'utf8'), f).not.toMatch(/--whiteboard-[a-z-]+\s*:/);
  });
});
