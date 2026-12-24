/**
 * TABLEAU-BLANC TB-7 — champ `images` du modèle du tableau blanc. Un tableau blanc **avec au moins une image** s'écrit en
 * version 3 ; sans image, il reste en version 2, octet pour octet (un poste sans TB-7 lit alors « écrit par une version plus
 * récente » pour un tableau blanc à image, jamais « champ inconnu »). Le noyau ne choisit jamais la version à la place de
 * l'appelant. Nombre, poids et total des points des images sont jugés **avant** l'analyse des éléments ; chaque image est
 * ensuite revalidée par le contrôle « au rangement » (octets, type, dimensions de l'en-tête).
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { checkDiagram, checkPngBytes, encodeDiagram, newerDiagramFormat, parseDiagramBytes, readPngChunks } from '../../src/core/diagrams';
import { checkWhiteboard, emptyWhiteboard, encodeWhiteboard, parseWhiteboardBytes, WHITEBOARD_IMAGE_SCHEMA_VERSION, WHITEBOARD_SCHEMA_VERSION } from '../../src/core/diagrams/whiteboard-model';
import { WHITEBOARD_IMAGE_LIMITS } from '../../src/core/diagrams/whiteboard-image';
import { base64, concat, exif, imageOf, jpeg, jpegImage, png, pngChunk, pngHeaderOnly, pngImage, PNG_SIGNATURE } from '../fixtures/tableau-blanc/images';
import { hostileWhiteboard, sampleWhiteboard } from '../fixtures/tableau-blanc/models';

const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const withImages = (images: unknown[], extra: Record<string, unknown> = {}) => ({ ...sampleWhiteboard(), schemaVersion: 3, images, ...extra });
const refusalOf = (value: unknown): PosError => {
  try {
    checkWhiteboard(value);
  } catch (error) {
    expect(error).toBeInstanceOf(PosError);
    return error as PosError;
  }
  throw new Error('refus attendu');
};
const refused = (value: unknown, message: RegExp | string) => {
  const refusal = refusalOf(value);
  expect(refusal.code).toBe('VALIDATION');
  expect(refusal.message).toMatch(/^Schéma refusé : /);
  if (typeof message === 'string') expect(refusal.message).toBe(`Schéma refusé : ${message}`);
  else expect(refusal.message).toMatch(message);
  expect(() => checkDiagram(value)).toThrowError(refusal.message);
};

describe('TB-7 — version du format', () => {
  it('avec une image : version 3 ; sans image : version 2, octets identiques à ceux de la tête', () => {
    expect(WHITEBOARD_SCHEMA_VERSION).toBe(2);
    expect(WHITEBOARD_IMAGE_SCHEMA_VERSION).toBe(3);
    // Empreintes relevées sur la tête (avant TB-7) : un tableau blanc sans image ne change pas d'un octet.
    expect(sha(encodeWhiteboard(sampleWhiteboard()).bytes)).toBe(HEAD_SAMPLE);
    expect(sha(encodeWhiteboard(emptyWhiteboard()).bytes)).toBe(HEAD_EMPTY);
    expect(sha(encodeWhiteboard(hostileWhiteboard()).bytes)).toBe(HEAD_HOSTILE);
    expect(new TextDecoder().decode(encodeWhiteboard(emptyWhiteboard()).bytes)).toBe('{"schemaVersion":2,"kind":"whiteboard","nodes":[],"edges":[],"strokes":[]}');

    const model = checkWhiteboard(withImages([pngImage('i1', 40, 30, { label: 'Capture de l’atelier' }), jpegImage('i2')]));
    expect(model.schemaVersion).toBe(3);
    expect(model.images).toHaveLength(2);
    expect(parseWhiteboardBytes(encodeWhiteboard(model).bytes)).toEqual(model);
    expect(parseDiagramBytes(encodeDiagram(model).bytes)).toEqual(model);
  });

  it('ordre des clés écrites : celui du format, `images` en dernier', () => {
    const image = pngImage('i1', 2, 2);
    const shuffled = { images: [{ label: 'L', h: 20, w: 20, y: 2, x: 1, height: 2, width: 2, data: image.data, mime: 'image/png', id: 'i1' }], strokes: [], edges: [], nodes: [], kind: 'whiteboard', schemaVersion: 3 };
    expect(new TextDecoder().decode(encodeWhiteboard(shuffled).bytes)).toBe(
      `{"schemaVersion":3,"kind":"whiteboard","nodes":[],"edges":[],"strokes":[],"images":[{"id":"i1","mime":"image/png","data":"${image.data}","width":2,"height":2,"x":1,"y":2,"w":20,"h":20,"label":"L"}]}`,
    );
  });

  it('version 3 sans image, version 2 avec `images` : refusées (le noyau ne choisit pas la version à la place de l’appelant)', () => {
    refused({ ...sampleWhiteboard(), schemaVersion: 3 }, 'Version de format : un tableau blanc sans image s’écrit en version 2.');
    refused({ ...sampleWhiteboard(), schemaVersion: 3, images: [] }, 'Version de format : un tableau blanc sans image s’écrit en version 2.');
    refused({ ...sampleWhiteboard(), images: [pngImage('i1')] }, 'Version de format : un tableau blanc qui porte des images s’écrit en version 3.');
    refused({ ...sampleWhiteboard(), images: [] }, 'Tableau blanc : liste d’images vide (un tableau blanc sans image ne porte pas le champ « images »).');
    refused({ ...sampleWhiteboard(), schemaVersion: 1, images: [pngImage('i1')] }, /un tableau blanc qui porte des images s’écrit en version 3/);
    expect(newerDiagramFormat(refusalOf({ ...sampleWhiteboard(), schemaVersion: 3 }).details)).toBeNull();
  });

  it('`schemaVersion: 5` : « écrit par une version plus récente », marqué, avant la forme stricte', () => {
    const refusal = refusalOf({ schemaVersion: 5, kind: 'whiteboard', champFutur: true });
    expect(refusal.message).toBe('Schéma refusé : écrit par une version plus récente de l’application (format 5 ; ce poste lit le format 4). Mettez l’application à jour pour le modifier.');
    expect(refusal.details).toEqual({ newerFormat: 5 });
    expect(newerDiagramFormat(refusal.details)).toBe(5);
  });
});

describe('TB-7 — bornes jugées avant l’analyse des éléments', () => {
  it('20 images admises ; la 21e refusée, sans qu’une seule soit lue', () => {
    const twenty = Array.from({ length: 20 }, (_v, k) => pngImage(`i${k + 1}`, 4, 4));
    expect(checkWhiteboard(withImages(twenty)).images).toHaveLength(20);
    // Sonde : 21 valeurs qui ne sont pas des images. Le refus est celui du nombre, pas celui de la forme.
    refused(withImages(Array.from({ length: 21 }, () => 42)), 'Tableau blanc : plus de 20 images.');
    refused(withImages([...twenty, pngImage('i21', 4, 4)]), 'Tableau blanc : plus de 20 images.');
  });

  it('2 Mio pour toutes les images : admis ; 2 Mio + 1 octet : refusé avant l’analyse', () => {
    const limit = WHITEBOARD_IMAGE_LIMITS.totalBytes;
    const smallest = jpeg(40, 30, { scan: [] }).length;
    const heavy = (id: string, total: number) => imageOf(id, 'image/jpeg', jpeg(40, 30, { scan: new Array<number>(total - smallest).fill(0x11) }), 40, 30);
    expect(checkWhiteboard(withImages([heavy('i1', limit / 2), heavy('i2', limit / 2 - smallest), heavy('i3', smallest)])).images).toHaveLength(3);
    refused(withImages([heavy('i1', limit / 2), heavy('i2', limit / 2 - smallest + 1), heavy('i3', smallest)]), 'Tableau blanc : les images pèsent plus de 2 Mio en tout.');
    // Sonde : le poids se lit sur la longueur du texte, sans le décoder (texte hors alphabet, refusé pour son poids).
    const junk = (id: string, bytes: number) => ({ id, mime: 'image/png', data: '*'.repeat((bytes / 3) * 4), width: 1, height: 1, x: 0, y: 0, w: 20, h: 20 });
    refused(withImages([junk('i1', 699_051), junk('i2', 699_051), junk('i3', 699_051)]), 'Tableau blanc : les images pèsent plus de 2 Mio en tout.');
    refused(withImages([junk('i1', WHITEBOARD_IMAGE_LIMITS.maxBytes + 3)]), 'Image « i1 » : l’image dépasse 1 Mio.');
  });

  it('environ 33 millions de points (32 × 1 024 × 1 024) pour toutes les images : 3 images de 4 096 × 3 906 refusées, sonde : aucun décodage', () => {
    // Sonde : chaque image porte un en-tête exact suivi d'un contenu **altéré** (somme de contrôle fausse). Si le contenu
    // était parcouru avant la somme des points, le refus dirait « PNG altéré » ; il dit le total, lu dans les seuls en-têtes.
    const broken = (id: string) => {
      const bytes = concat(PNG_SIGNATURE, pngChunk('IHDR', [0, 0, 0x10, 0, 0, 0, 0x0f, 0x42, 8, 0, 0, 0, 0]), pngChunk('IDAT', [1, 2, 3], true), pngChunk('IEND'));
      return imageOf(id, 'image/png', bytes, 4096, 3906);
    };
    refused(withImages([broken('i1'), broken('i2'), broken('i3')]), 'Tableau blanc : les images dépassent environ 33 millions de points en tout (deux images de 4 096 × 4 096).');
    // Deux suffisent à tenir sous la borne : le contenu est alors lu, et son défaut dit.
    refused(withImages([broken('i1'), broken('i2')]), /Image « i1 » : PNG altéré \(somme de contrôle fausse\)/);
    // Mêmes dimensions, images entières : deux admises (31 997 952 points), trois refusées.
    const big = (id: string) => pngImage(id, 4096, 3906);
    expect(checkWhiteboard(withImages([big('i1'), big('i2')])).images).toHaveLength(2);
    refused(withImages([big('i1'), big('i2'), big('i3')]), 'Tableau blanc : les images dépassent environ 33 millions de points en tout (deux images de 4 096 × 4 096).');
    // JPEG : la trame est lue dans le texte, sans décoder ce qui la suit.
    refused(withImages([jpegImage('i1', 4096, 3906), jpegImage('i2', 4096, 3906), jpegImage('i3', 4096, 3906)]), 'Tableau blanc : les images dépassent environ 33 millions de points en tout (deux images de 4 096 × 4 096).');
  });
});

describe('TB-7 — chaque image est revalidée', () => {
  const one = (extra: Record<string, unknown>, base = pngImage('i1')) => withImages([{ ...base, ...extra }]);

  it('`width` ou `height` différent de l’en-tête, `mime` différent du type jugé par les octets : refusés', () => {
    refused(one({ width: 41 }), 'Image « i1 » : dimensions annoncées (41 × 30) différentes de celles de l’en-tête (40 × 30).');
    refused(one({ height: 31 }), /Image « i1 » : dimensions annoncées \(40 × 31\) différentes de celles de l’en-tête \(40 × 30\)/);
    refused(one({ mime: 'image/jpeg' }), 'Image « i1 » : type annoncé (image/jpeg) différent du type des octets (image/png).');
    refused(one({ mime: 'image/png' }, jpegImage('i1')), 'Image « i1 » : type annoncé (image/png) différent du type des octets (image/jpeg).');
    refused(one({ mime: 'image/svg+xml' }), /Image : type inconnu \(PNG ou JPEG attendu\)/);
    refused(one({ mime: 'image/gif' }), /Image : type inconnu/);
  });

  it('octets : métadonnées, type étranger, base64 non canonique, contenu vide : refusés', () => {
    refused(one({ data: base64(png(40, 30, { extra: [pngChunk('tEXt', [65, 0, 66])] })) }), 'Image « i1 » : morceau « tEXt » non admis au rangement.');
    refused(one({ data: base64(jpeg(40, 30, { extra: [exif()] })), mime: 'image/jpeg' }), /Image « i1 » : métadonnées \(segment APP1\) non admises au rangement/);
    refused(one({ data: base64(Uint8Array.from('GIF89a', (c) => c.charCodeAt(0))) }), /Image « i1 » : seules les images PNG et JPEG sont reçues/);
    refused(one({ data: `${pngImage('i1').data.slice(0, -4)}A*==` }), /Image « i1 » : contenu qui n’est pas du base64/);
    refused(one({ data: '' }), /Image « i1 » : /);
    refused(one({ data: 42 }), /Image : contenu attendu/);
    refused(one({ data: base64(pngHeaderOnly(100_000, 100_000)), width: 100_000, height: 100_000 }), /dimensions|points/);
  });

  it('forme stricte : champ inconnu (adresse, lien), identifiant, position, taille, description', () => {
    refused(one({ src: 'https://exemple.invalid/x.png' }), 'Image : champ inconnu « src ».');
    refused(one({ href: 'file:///c:/x.png' }), 'Image : champ inconnu « href ».');
    refused(one({ url: 'x' }), 'Image : champ inconnu « url ».');
    refused(one({ id: 'a b' }), /Image : identifiant invalide/);
    refused(one({ x: 100_001 }), /Image : position hors des bornes/);
    refused(one({ w: 19 }), /Image : taille hors des bornes/);
    refused(one({ h: 2001 }), /Image : taille hors des bornes/);
    refused(one({ w: undefined }), /Image : nombre attendu/);
    refused(one({ label: 'a\nb' }), /Image : le libellé ne peut contenir ni saut de ligne/);
    refused(one({ label: 'x'.repeat(301) }), /Image : libellé de plus de 300 caractères/);
    refused(one({ width: 40.5 }), /Image : dimensions de l’en-tête attendues/);
    // Relance 1 (m3) : un côté annoncé au-delà de 4 096 nomme la borne ; les autres défauts gardent leur phrase.
    refused(one({ width: 4097 }), 'Image : 4 096 points de côté au plus.');
    refused(one({ height: 4097 }), 'Image : 4 096 points de côté au plus.');
    refused(one({ height: 100_000 }), 'Image : 4 096 points de côté au plus.');
    refused(one({ data: base64(pngHeaderOnly(4097, 30)), width: 4097 }), 'Image : 4 096 points de côté au plus.');
    refused(one({ width: 0 }), 'Image : dimensions de l’en-tête attendues (nombres entiers).');
    refused(one({ width: -4097 }), 'Image : dimensions de l’en-tête attendues (nombres entiers).');
    refused(one({ width: 4096.5 }), 'Image : dimensions de l’en-tête attendues (nombres entiers).');
    // Relance 2 (m4) : un côté non entier **et** au-delà de 4 096 ne dit qu'un défaut pour ce champ (le premier contrôle arrête le second).
    const both = refusalOf(one({ width: 5000.5 }));
    expect(both.message).toBe('Schéma refusé : Image : dimensions de l’en-tête attendues (nombres entiers).');
    const issues = (both.details as { issues: { path: string; message: string }[] }).issues;
    expect(issues.filter((i) => i.path === 'images.0.width')).toEqual([{ path: 'images.0.width', message: 'Image : dimensions de l’en-tête attendues (nombres entiers).' }]);
    expect(issues.filter((i) => i.message === 'Image : 4 096 points de côté au plus.')).toEqual([]);
    refused(one({ width: '4097' }), 'Image : dimensions de l’en-tête attendues (nombres entiers).');
    refused(one({ width: 4096 }), 'Image « i1 » : dimensions annoncées (4096 × 30) différentes de celles de l’en-tête (40 × 30).');
    refused(withImages('oui' as never), /Tableau blanc : liste d’images attendue/);
    expect(checkWhiteboard(one({ label: 'Capture de Bernard' })).images![0]!.label).toBe('Capture de Bernard');
  });

  it('identifiant unique parmi éléments, tracés et images ; aucune flèche vers une image', () => {
    refused(withImages([pngImage('i1'), pngImage('i1')]), 'Image « i1 » en double.');
    refused(withImages([pngImage('e4')]), 'Image « e4 » : identifiant déjà porté par un élément.');
    refused(withImages([pngImage('t1')]), 'Image « t1 » : identifiant déjà porté par un tracé.');
    refused(withImages([pngImage('i1')], { edges: [{ from: 'e1', to: 'i1' }] }), 'Flèche vers un élément absent « i1 ».');
  });
});

describe('TB-7 — `readPngChunks` (passage CH-287) : différentiel avec l’ancien `checkPngBytes`', () => {
  // Phrases relevées sur la tête, avant l'extraction : `checkPngBytes` rend les mêmes, dans le même ordre.
  const cases: [string, Uint8Array, string | { width: number; height: number }][] = [
    ['PNG valide', png(40, 30), { width: 40, height: 30 }],
    ['pas un PNG', Uint8Array.from([1, 2, 3]), 'Image refusée : ce n’est pas un PNG. Rien n’a été écrit.'],
    ['signature seule', Uint8Array.from(PNG_SIGNATURE), 'Image refusée : PNG incomplet. Rien n’a été écrit.'],
    ['tronqué', png(40, 30).slice(0, 40), 'Image refusée : PNG incomplet. Rien n’a été écrit.'],
    ['somme fausse', concat(PNG_SIGNATURE, pngChunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0, 0, 0], true), pngChunk('IEND')), 'Image refusée : PNG altéré (somme de contrôle fausse). Rien n’a été écrit.'],
    ['premier morceau qui n’est pas IHDR', concat(PNG_SIGNATURE, pngChunk('IDAT', [1]), pngChunk('IEND')), 'Image refusée : ce n’est pas un PNG. Rien n’a été écrit.'],
    ['octets après la fin', concat(png(40, 30), [0]), 'Image refusée : des octets suivent la fin de l’image (octets après la fin du PNG). Rien n’a été écrit.'],
    ['dimensions nulles', pngHeaderOnly(0, 5), 'Image refusée : dimensions hors des bornes (16384 points de côté au plus). Rien n’a été écrit.'],
    ['côté trop grand', pngHeaderOnly(16_385, 5), 'Image refusée : dimensions hors des bornes (16384 points de côté au plus). Rien n’a été écrit.'],
  ];

  it.each(cases)('%s', (_name, bytes, expected) => {
    if (typeof expected === 'string') expect(() => checkPngBytes(bytes)).toThrowError(expected);
    else expect(checkPngBytes(bytes)).toEqual(expected);
  });

  it('`readPngChunks` rend les types des morceaux dans l’ordre et les dimensions de l’en-tête, sans borne de dimensions', () => {
    expect(readPngChunks(png(40, 30, { extra: [pngChunk('tEXt', [65, 0, 66])] }))).toEqual({ types: ['IHDR', 'tEXt', 'IDAT', 'IEND'], width: 40, height: 30 });
    expect(readPngChunks(pngHeaderOnly(100_000, 7))).toMatchObject({ width: 100_000, height: 7 });
    expect(() => readPngChunks(Uint8Array.from([1, 2, 3]))).toThrowError('Image refusée : ce n’est pas un PNG. Rien n’a été écrit.');
  });
});

// Empreintes SHA-256 des octets écrits par `encodeWhiteboard` sur la tête `4a8039523` (avant TB-7).
// Le texte d’exemple a changé (D-512) : empreintes relevées de nouveau sur cette même tête, avec le nouveau texte.
const HEAD_SAMPLE = '16efbb736b4bb83301b408e82a4dacbace8170346f2115f6012a74fc8633bfbf';
const HEAD_EMPTY = '9b5f0c87d66ab57dc9956eee0a8ab307ffaa40cbb862273d90989828a4ef3659';
const HEAD_HOSTILE = '12645bd95f4e86651c62161ec0274940785e883b2ffcb48d0f85740cf7382c0b';
