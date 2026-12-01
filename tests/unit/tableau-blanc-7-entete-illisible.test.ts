/**
 * TABLEAU-BLANC TB-7, relance 1 (B1, essai d) — une image dont l'en-tête n'est pas lu **refuse** le tableau blanc ; elle
 * n'est jamais sautée de la somme des points. Aucune image réelle ne donne aujourd'hui un en-tête illisible et un contenu
 * admis : `whiteboardImageHeader` est donc remplacée ici (remplacement partiel du module) pour rendre `null` sur une image
 * valide. Fichier à part : le remplacement vaut pour tout le fichier.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/core/diagrams/whiteboard-image', async (original) => ({
  ...(await original<typeof import('../../src/core/diagrams/whiteboard-image')>()),
  whiteboardImageHeader: () => null,
}));

import { checkDiagram } from '../../src/core/diagrams';
import { checkWhiteboard } from '../../src/core/diagrams/whiteboard-model';
import { whiteboardImageRecordProblem } from '../../src/core/diagrams/whiteboard-image';
import { jpegImage, pngImage } from '../fixtures/tableau-blanc/images';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';

const withImages = (images: unknown[]) => ({ ...sampleWhiteboard(), schemaVersion: 3, images });

describe('TB-7, relance 1 (B1) — en-tête illisible : refus, jamais une image sautée', () => {
  it('(d) image valide dont l’en-tête n’est pas lu : « Image « i1 » : en-tête illisible. »', () => {
    // L'image est valide : seul l'en-tête (remplacé) ne se lit pas.
    expect(whiteboardImageRecordProblem(pngImage('i1'))).toBeNull();
    expect(() => checkWhiteboard(withImages([pngImage('i1')]))).toThrowError(/^Schéma refusé : Image « i1 » : en-tête illisible\.$/);
    expect(() => checkDiagram(withImages([jpegImage('i1')]))).toThrowError(/^Schéma refusé : Image « i1 » : en-tête illisible\.$/);
    // La seconde image n'est pas lue : le refus nomme la première.
    expect(() => checkWhiteboard(withImages([pngImage('i1'), pngImage('i2')]))).toThrowError(/^Schéma refusé : Image « i1 » : en-tête illisible\.$/);
  });
});
