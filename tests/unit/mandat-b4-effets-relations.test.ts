/**
 * Mandat D-288, tranche B-4 (L2bis-D10, réserve R5 de la relecture) — un média relevé par sa seule **relation** :
 * diapositive sans élément `a:videoFile` ni `a:audioFile`, qui ne porte qu'une relation de vidéo ou de son, liée
 * (`TargetMode="External"`) ou embarquée. Règle unique `slideEffects` (`documents/pptx.ts`), lue sans LibreOffice.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { slideEffects } from '../../src/backend/modules/documents/pptx';
import { slide1, slide2, writePptx } from '../fixtures/formats/pptx-builder';

let dir: string | undefined;
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
});
const file = (name: string) => join((dir ??= mkdtempSync(join(tmpdir(), 'b4-effets-'))), name);

describe('L2bis-D10 : média porté par une relation seule', () => {
  it('son lié hors du fichier (relation externe, aucun élément a:audioFile) : « son » sur la diapositive 1', () => {
    // Identifiant « rIdX… » : le constructeur pose TargetMode="External" (relations de la diapositive 1).
    const src = writePptx(file('son-lie.pptx'), { slides: [slide1(), slide2()], extraRels: [['rIdXson', 'audio', 'file:///C:/Sons/annonce.wav']] });
    expect(slideEffects(src)).toEqual([{ slide: 1, kinds: ['audio'] }]);
  });

  it('vidéo embarquée portée par sa seule relation (aucun élément a:videoFile) : « vidéo » sur la diapositive 1', () => {
    const src = writePptx(file('video-rel.pptx'), { slides: [slide1(), slide2()], extraRels: [['rIdV1', 'video', '../media/media1.mp4']] });
    expect(slideEffects(src)).toEqual([{ slide: 1, kinds: ['video'] }]);
  });

  it('relation d’un autre type (image, lien hypertexte externe) : aucun effet', () => {
    const src = writePptx(file('sobre.pptx'), { slides: [slide1(), slide2()], extraRels: [['rIdI1', 'image', '../media/image1.png'], ['rIdXweb', 'hyperlink', 'https://exemple.invalid/']] });
    expect(slideEffects(src)).toEqual([]);
  });
});
