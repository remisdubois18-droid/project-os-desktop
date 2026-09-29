/**
 * Panneaux d'extension (ADR-N8) : schéma fermé de la description (T1, T5) et garde-fous de rendu de l'interface (T16,
 * test statique : aucun HTML injecté, aucun attribut alimenté par le texte de l'extension).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PANEL_LIMITS, panelDescriptionSchema, panelElementCount, panelTextProblem, panelValuesProblem } from '../../src/core/extensions/panel';

describe('schéma fermé de la description', () => {
  it('textes : contrôles, bidirectionnels, invisibles, non NFC refusés (aucun retrait silencieux) ; saut de ligne seulement dans un paragraphe', () => {
    for (const c of [0x0, 0x7, 0x1f, 0x7f, 0x85, 0x9f, 0x61c, 0x200b, 0x200f, 0x2028, 0x2029, 0x202a, 0x202e, 0x2066, 0x2069, 0xfeff]) {
      expect(panelTextProblem(`a${String.fromCharCode(c)}b`, 100), c.toString(16)).toMatch(/caractère interdit/);
    }
    expect(panelTextProblem('a\nb', 100)).toMatch(/caractère interdit/);
    expect(panelTextProblem('a\nb', 100, true)).toBeNull();
    expect(panelTextProblem('é', 100)).toMatch(/NFC/);
    expect(panelTextProblem('é <b>', 100)).toBeNull();
    expect(panelTextProblem('', 100)).toMatch(/vide/);
    expect(panelTextProblem('x'.repeat(101), 100)).toMatch(/trop long/);
  });

  it('bornes, identifiants uniques, décompte ; objets stricts', () => {
    const table = { kind: 'table', columns: Array.from({ length: 8 }, (_, i) => `c${i}`), rows: Array.from({ length: 100 }, () => Array.from({ length: 8 }, () => 'v')) };
    const ok = panelDescriptionSchema.safeParse({ blocks: [table] });
    expect(ok.success).toBe(true);
    expect(panelElementCount(ok.data!)).toBe(1 + 8 + 800);
    expect(panelDescriptionSchema.safeParse({ blocks: [table, table, table] }).success).toBe(false); // > PANEL_LIMITS.total
    expect(PANEL_LIMITS.total).toBe(2000);
    expect(panelDescriptionSchema.safeParse({ blocks: [], extra: 1 }).success).toBe(false);
    expect(panelDescriptionSchema.safeParse({ blocks: [{ kind: 'link', itemId: '../x' }] }).success).toBe(false);
    expect(panelDescriptionSchema.safeParse({ blocks: Array.from({ length: 51 }, (_, i) => ({ kind: 'link', itemId: `i${i}` })) }).success).toBe(false);
  });

  it('valeurs d’une action : champs déclarés seulement, choix dans la liste, texte borné et sans contrôle', () => {
    const d = panelDescriptionSchema.parse({ blocks: [], fields: [{ kind: 'text', id: 'note', label: 'Note' }, { kind: 'choice', id: 'niveau', label: 'Niveau', options: ['bas', 'haut'] }] });
    expect(panelValuesProblem(d, { note: 'x', niveau: 'haut' })).toBeNull();
    expect(panelValuesProblem(d, { note: '' })).toBeNull();
    expect(panelValuesProblem(d, { autre: 'x' })).toMatch(/inconnu/);
    expect(panelValuesProblem(d, JSON.parse('{"__proto__":"x"}') as Record<string, unknown>)).toMatch(/inconnu/);
    expect(panelValuesProblem(d, { niveau: 'moyen' })).toMatch(/hors des choix/);
    expect(panelValuesProblem(d, { note: 'x'.repeat(501) })).toMatch(/trop long/);
    expect(panelValuesProblem(d, { note: 3 })).toMatch(/texte attendu/);
  });
});

describe('garde-fous de rendu de l’interface (T16, test statique)', () => {
  const source = readFileSync('src/renderer/features/extensions/ExtensionPanels.tsx', 'utf8');
  it('aucun HTML injecté ; aucun attribut alimenté par le texte de la description ; revalidation avant rendu', () => {
    expect(source).not.toMatch(/dangerouslySetInnerHTML|innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
    // Attributs sensibles : jamais alimentés par la description (bloc, légende, libellé, texte, nom).
    const attr = /\b(href|src|style|className|id|data-[a-z-]+|aria-[a-z]+)=\{([^}]*)\}/g;
    for (const m of source.matchAll(attr)) {
      expect(m[2], m[0]).not.toMatch(/\b(block|description|caption|b\.text|a\.label|f\.label|c\b|t\b|o\b|view\.name|name\b)/);
    }
    expect(source).toContain('panelDescriptionSchema.safeParse(view.description)');
    expect(source).not.toMatch(/<a\s|<img|<iframe|<script|window\.open/);
  });
});
