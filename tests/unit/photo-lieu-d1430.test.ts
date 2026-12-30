/** D-1430 : le lieu de la prise de vue quitte la photo ; tout le reste du fichier est gardé, et un fichier mal formé n'est pas touché. */
import { describe, expect, it } from 'vitest';
import { photoKind, photoPlaceRemoved, withoutPhotoPlace } from '../../src/core/documents/photo-place';
import { inflateBounded } from '../../src/backend/util/photo-place';
import { readPngChunks } from '../../src/core/diagrams/whiteboard-image';
import { DEVICE, heic, heifTable, jpeg, LAT_SECONDS, LON_SECONDS, motionTail, png, pngTexts, tiff, webp, XMP } from '../helpers/photo-lieu';

const u32 = (v: number, little: boolean) => {
  const b = Buffer.alloc(4);
  if (little) b.writeUInt32LE(v);
  else b.writeUInt32BE(v);
  return b;
};
const clean = (bytes: Buffer) => {
  const out = withoutPhotoPlace(bytes, inflateBounded);
  return out === null ? null : Buffer.from(out);
};
/** Plus aucune trace du lieu, sous aucune forme. */
function expectNoPlace(out: Buffer, little: boolean) {
  for (const s of [LAT_SECONDS, LON_SECONDS]) expect(out.includes(u32(s, little))).toBe(false);
  expect(out.toString('latin1')).not.toMatch(/gps|10,20\.1N|11,30\.2E|120\/1/i);
}

describe('lieu de la prise de vue', () => {
  it.each([true, false])('JPEG (petit-boutiste : %s) : le bloc GPS part, l’appareil, la vignette et l’image restent', (little) => {
    const before = jpeg(tiff(little), XMP);
    const out = clean(before)!;
    expect(out.length).toBe(before.length);
    expectNoPlace(out, little);
    expect(out.toString('latin1')).toContain(DEVICE);
    expect(out.toString('latin1')).toContain('<dc:title>Chantier</dc:title>');
    // L'image, après les blocs, est la même octet pour octet.
    const scan = before.indexOf(Buffer.from([0xff, 0xda]));
    expect(out.subarray(scan).equals(before.subarray(scan))).toBe(true);
    // Le premier bloc compte une ligne de moins, garde ses deux autres et mène toujours au second.
    const start = 12;
    const u16 = (at: number) => (little ? out.readUInt16LE(start + at) : out.readUInt16BE(start + at));
    const long = (at: number) => (little ? out.readUInt32LE(start + at) : out.readUInt32BE(start + at));
    expect([u16(8), u16(10), u16(22), long(30), long(34), u16(60)]).toEqual([2, 0x010f, 0x9999, 77, 60, 1]);
    // Déjà nettoyée : plus rien à faire.
    expect(clean(out)).toBeNull();
    // L'original n'est pas modifié.
    expect(before.includes(u32(LAT_SECONDS, little))).toBe(true);
  });

  it('seconde image rangée derrière la première, et vidéo d’une photo animée', () => {
    const out = clean(jpeg(tiff(true), null, Buffer.concat([jpeg(tiff(false)), motionTail()])))!;
    expectNoPlace(out, true);
    expectNoPlace(out, false);
    expect(out.toString('latin1')).not.toContain('+10.3456');
    expect(out.toString('latin1')).toContain('suite');
  });

  it('PNG (sommes de contrôle refaites), WebP, HEIC et TIFF', () => {
    const p = clean(png(tiff(false)))!;
    expectNoPlace(p, false);
    expect(readPngChunks(p).types).toEqual(['IHDR', 'eXIf', 'iTXt', 'IDAT', 'IEND']);
    expectNoPlace(clean(webp(tiff(true)))!, true);
    expectNoPlace(clean(heic(tiff(false)))!, false);
    expectNoPlace(clean(tiff(true))!, true);
    expect([jpeg(null), png(tiff(true)), webp(tiff(true)), heic(tiff(true)), tiff(false), Buffer.from('%PDF-1.7 texte')].map((b) => photoKind(b))).toEqual(['jpeg', 'png', 'webp', 'heif', 'tiff', null]);
  });

  it('HEIC et AVIF : bloc Exif sans en-tête, trouvé par la table du fichier', () => {
    for (const inIdat of [false, true]) {
      const before = heifTable(tiff(true), inIdat);
      const out = clean(before)!;
      expect(out.length).toBe(before.length);
      expectNoPlace(out, true);
      expect(out.toString('latin1')).toContain(DEVICE);
      expect(clean(heifTable(tiff(false, 'none'), inIdat))).toBeNull();
    }
  });

  it('PNG converti par un logiciel : lieu en textes, clairs ou compressés', () => {
    const out = clean(pngTexts(tiff(true)))!;
    // Un texte clair est vidé ; un texte compressé qui dit le lieu part ; les autres restent.
    expect(readPngChunks(out).types).toEqual(['IHDR', 'tEXt', 'tEXt', 'zTXt', 'IDAT', 'IEND']);
    expect(out.toString('latin1')).toContain('exif:Make\0Appareil');
    expect(out.toString('latin1')).not.toContain('20.1');
    expect(clean(out)).toBeNull();
    expect(readPngChunks(clean(pngTexts(tiff(true, 'none')))!).types).toEqual(['IHDR', 'tEXt', 'tEXt', 'zTXt', 'zTXt', 'IDAT', 'IEND']);
  });

  it('XMP sans son enveloppe', () => {
    const bare = `<rdf:RDF>${XMP.replace(/<\/?x:xmpmeta[^>]*>/g, '')}</rdf:RDF>`;
    expectNoPlace(clean(jpeg(null, bare))!, true);
  });

  it('fichier piégé, plein de blocs Exif : lu sans attendre', () => {
    const block = Buffer.from('Exif\0\0II*\0\x08\0\0\0', 'latin1');
    const evil = Buffer.alloc(16e6, 1);
    Buffer.from('\0\0\0\x18ftypheic', 'latin1').copy(evil);
    for (let at = 40; at < evil.length - 40; at += 40) block.copy(evil, at);
    const start = performance.now();
    clean(evil);
    expect(performance.now() - start).toBeLessThan(2000);
  });

  it('rien à retirer : aucun lieu, un bloc GPS sans position, un autre fichier', () => {
    expect(clean(jpeg(null))).toBeNull();
    expect(clean(jpeg(tiff(true, 'none')))).toBeNull();
    expect(clean(jpeg(tiff(true, 'version')))).toBeNull();
    expect(clean(Buffer.concat([Buffer.from('%PDF-1.7 '), tiff(true)]))).toBeNull();
    expect(clean(Buffer.alloc(0))).toBeNull();
  });

  it('fichier coupé ou abîmé n’importe où : jamais d’erreur, jamais une autre taille', () => {
    for (const whole of [jpeg(tiff(true), XMP, motionTail()), png(tiff(false)), webp(tiff(true)), heic(tiff(false)), heifTable(tiff(true)), tiff(true)]) {
      for (let n = 0; n < whole.length; n++) {
        const cut = clean(whole.subarray(0, n));
        if (cut) expect(cut.length).toBe(n);
        const bent = Buffer.from(whole);
        bent[n] = 0xff;
        const out = clean(bent);
        if (out) expect(out.length).toBe(whole.length);
      }
    }
    // Un texte compressé part en entier : ce PNG peut raccourcir, jamais grandir.
    const texts = pngTexts(tiff(true));
    for (let n = 0; n < texts.length; n++) {
      const bent = Buffer.from(texts);
      bent[n] = 0xff;
      expect(clean(bent)?.length ?? 0).toBeLessThanOrEqual(texts.length);
    }
  });

  it('la phrase dite après l’ajout', () => {
    expect([0, 1, 3].map(photoPlaceRemoved)).toEqual(['', ' Le lieu de la prise de vue a été retiré de la photo jointe.', ' Le lieu de la prise de vue a été retiré de 3 photos jointes.']);
  });
});
