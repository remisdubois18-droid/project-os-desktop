/**
 * ANALYSES-DESSIN, étape AD-2 — Ishikawa dessinée : `IshikawaData` devient une carte d'idées (`mindmap`) existante, validée par
 * `checkDiagram`, dessinée par l'écrivain SVG du noyau. Positions écrites à la main ; 613 nœuds admis ; effet vide lu
 * « (sans titre) » ; `<script>` gardé en texte ; textes nettoyés par `drawingLabel` (contrôles remplacés, « … » si raccourci).
 */
import { describe, expect, it } from 'vitest';
import { checkDiagram, DIAGRAM_LIMITS } from '../../src/core/diagrams';
import { ISHIKAWA_CAUSES_MAX, ISHIKAWA_FAMILIES_MAX, ishikawaSchema, type IshikawaData } from '../../src/core/analyses/model';
import { ishikawaDrawing, ishikawaModel, ISHIKAWA_EFFECT_ID } from '../../src/core/analyses/ishikawa-drawing';
import { drawingLabel } from '../../src/core/analyses/drawing-label';

const DATA: IshikawaData = {
  effect: 'Retards de livraison',
  families: [
    { label: 'Méthodes', causes: ['Pas de revue', 'Planning flou'] },
    { label: 'Matériel', causes: ['Serveur lent'] },
    { label: 'Milieu', causes: [] },
  ],
};

describe('AD-2 : modèle de la carte d’idées', () => {
  it('positions écrites à la main : effet à droite ; familles en alternance au-dessus et au-dessous ; causes enfants de leur famille', () => {
    const { model } = ishikawaModel(DATA);
    expect(model).toEqual({
      schemaVersion: 1,
      kind: 'mindmap',
      edges: [],
      nodes: [
        { id: 'effet', label: 'Retards de livraison', x: 520, y: -48, w: 220, h: 96, color: 'red' },
        { id: 'f1', label: 'Méthodes', x: 0, y: -108, parent: 'effet', color: 'blue' },
        { id: 'f1c1', label: 'Pas de revue', x: 20, y: -164, parent: 'f1' },
        { id: 'f1c2', label: 'Planning flou', x: 20, y: -220, parent: 'f1' },
        { id: 'f2', label: 'Matériel', x: 0, y: 60, parent: 'effet', color: 'blue' },
        { id: 'f2c1', label: 'Serveur lent', x: 20, y: 116, parent: 'f2' },
        { id: 'f3', label: 'Milieu', x: 240, y: -108, parent: 'effet', color: 'blue' },
      ],
    });
    expect(ISHIKAWA_EFFECT_ID).toBe('effet');
    const checked = checkDiagram(model);
    expect(checked.kind).toBe('mindmap');
    // Effet à droite de toutes les familles et causes.
    const effect = model.nodes[0]!;
    for (const n of model.nodes.slice(1)) expect(n.x + 180).toBeLessThan(effect.x);
  });

  it('au plus 613 nœuds (12 familles × 50 causes + effet) : admis par le noyau, positions dans les bornes', () => {
    const full: IshikawaData = {
      effect: 'E',
      families: Array.from({ length: ISHIKAWA_FAMILIES_MAX }, (_, i) => ({ label: `Famille ${i + 1}`, causes: Array.from({ length: ISHIKAWA_CAUSES_MAX }, (_, k) => `Cause ${k + 1}`) })),
    };
    expect(ishikawaSchema.safeParse(full).success).toBe(true);
    const { model } = ishikawaModel(full);
    expect(model.nodes).toHaveLength(613);
    const checked = checkDiagram(model);
    expect(checked.nodes).toHaveLength(613);
    for (const n of checked.nodes) {
      expect(Math.abs(n.x)).toBeLessThanOrEqual(DIAGRAM_LIMITS.coord);
      expect(Math.abs(n.y)).toBeLessThanOrEqual(DIAGRAM_LIMITS.coord);
    }
    const d = ishikawaDrawing(full, 'Ishikawa');
    expect(d.svg.startsWith('<svg')).toBe(true);
  });

  it('effet vide lu « (sans titre) » dans le dessin et le plan', () => {
    const d = ishikawaDrawing({ effect: '', families: [{ label: 'Méthodes', causes: ['A'] }] }, 'Mon Ishikawa');
    expect(d.svg).toContain('(sans titre)');
    expect(d.outline.split('\n')[0]).toBe('- (sans titre)');
    expect(d.outline).toBe('- (sans titre)\n  - Méthodes\n    - A');
    expect(d.svg).toContain('<title>Mon Ishikawa</title>');
  });

  it('`<script>` et balises gardés en texte (échappés par l’écrivain du noyau)', () => {
    const d = ishikawaDrawing({ effect: '<script>alert(1)</script>', families: [{ label: '<img src=x onerror=alert(1)>', causes: ['" onload="x'] }] }, 'I');
    expect(d.svg).not.toContain('<script');
    expect(d.svg).not.toContain('<img');
    expect(d.svg).toContain('&lt;script&gt;');
    expect(d.outline).toContain('<script>alert(1)</script>');
  });

  it('textes nettoyés par `drawingLabel` : contrôles remplacés ; « … » et avis quand un texte est raccourci ; données inchangées', () => {
    const long = 'x'.repeat(400);
    const data: IshikawaData = { effect: 'a\u0007b\r\nc', families: [{ label: 'F\u2028G', causes: [long] }] };
    const frozen = JSON.stringify(data);
    const { model, shortened } = ishikawaModel(data);
    expect(model.nodes[0]!.label).toBe('a b c');
    expect(model.nodes[1]!.label).toBe('F G');
    expect(model.nodes[2]!.label).toBe(drawingLabel(long));
    expect(model.nodes[2]!.label.endsWith('…')).toBe(true);
    expect(model.nodes[2]!.label.length).toBeLessThanOrEqual(DIAGRAM_LIMITS.labelChars);
    expect(shortened).toBe(true);
    expect(ishikawaModel(DATA).shortened).toBe(false);
    expect(JSON.stringify(data)).toBe(frozen);
    expect(() => checkDiagram(model)).not.toThrow();
  });

  it('aucune famille : l’effet seul', () => {
    const d = ishikawaDrawing({ effect: 'E', families: [] }, 'I');
    expect(d.outline).toBe('- E');
  });
});
