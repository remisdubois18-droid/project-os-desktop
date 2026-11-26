/**
 * TABLEAU-BLANC, relance 1 (m1) — taille du SVG : la borne déclarée (`WHITEBOARD_SVG_MAX_BYTES`, `whiteboard-svg.ts`) est
 * celle du pire cas trouvé aux bornes du modèle, arrondie au Mio supérieur. Essai déterministe de taille, sans mesure de
 * durée. Aucune ligne de note n'est coupée pour tenir une borne plus basse (réponse D-263 : retours à la ligne admis).
 */
import { describe, expect, it } from 'vitest';
import { DIAGRAM_LIMITS } from '../../src/core/diagrams';
import { encodeWhiteboard, WHITEBOARD_LIMITS } from '../../src/core/diagrams/whiteboard-model';
import { WHITEBOARD_SVG_MAX_BYTES, whiteboardSvg } from '../../src/core/diagrams/whiteboard-svg';
import { WORST_CASE_WIDE_NOTES, worstCaseSvgWhiteboard } from '../fixtures/tableau-blanc/models';

const MIO = 1024 * 1024;
const bytesOf = (text: string) => new TextEncoder().encode(text).byteLength;

describe('TB relance 1, m1 — taille du SVG au pire cas trouvé', () => {
  it('la borne déclarée est un nombre entier de Mio', () => {
    expect(WHITEBOARD_SVG_MAX_BYTES).toBe(34 * MIO);
  });

  it('le pire cas est aux bornes du modèle : 2 000 notes, 10 000 flèches, fichier admis juste sous 4 Mio', () => {
    const worst = worstCaseSvgWhiteboard();
    expect(worst.nodes).toHaveLength(DIAGRAM_LIMITS.nodes);
    expect(worst.edges).toHaveLength(DIAGRAM_LIMITS.edges);
    for (const n of worst.nodes) {
      expect(n.h).toBe(DIAGRAM_LIMITS.maxSize);
      expect(n.label.length).toBeLessThanOrEqual(WHITEBOARD_LIMITS.noteChars);
    }
    const { bytes } = encodeWhiteboard(worst);
    expect(bytes.byteLength).toBeLessThanOrEqual(DIAGRAM_LIMITS.maxBytes);
    expect(bytes.byteLength).toBeGreaterThan(DIAGRAM_LIMITS.maxBytes - 200);
    // Une note large de plus : le fichier n'est plus admis.
    expect(() => encodeWhiteboard(worstCaseSvgWhiteboard(WORST_CASE_WIDE_NOTES + 1))).toThrowError(/le fichier dépasse 4 Mio/);
  });

  it('le SVG du pire cas tient sous la borne, à moins d’un Mio d’elle ; chaque note dessine ses 123 lignes, une fois', () => {
    const { svg } = whiteboardSvg(encodeWhiteboard(worstCaseSvgWhiteboard()).model);
    const size = bytesOf(svg);
    expect(size).toBeLessThanOrEqual(WHITEBOARD_SVG_MAX_BYTES);
    expect(size).toBeGreaterThan(WHITEBOARD_SVG_MAX_BYTES - MIO);
    // 2 000 notes × 123 lignes, 10 000 libellés de flèche × 2 lignes.
    expect((svg.match(/<tspan /g) ?? []).length).toBe(2000 * 123 + 10_000 * 2);
  });
});
