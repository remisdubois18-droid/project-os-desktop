/**
 * TABLEAU-BLANC TB-7 — contrôle des octets d'une image (`src/core/diagrams/whiteboard-image.ts`). Une image collée ou venue
 * d'un autre poste est une **entrée hostile** : son type se juge par ses octets, jamais par son nom ni par le type annoncé ;
 * ses dimensions se lisent dans l'en-tête, avant tout décodage ; au rangement, seul ce que le ré-encodage de la fenêtre
 * produit est admis (aucune métadonnée). Deux contrôles : « à l'entrée » (`input`) et « au rangement » (`stored`).
 */
import { describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import {
  checkWhiteboardImageBytes,
  inspectWhiteboardImage,
  stripJpegColorProfile,
  WHITEBOARD_IMAGE_LIMITS,
  whiteboardImageBase64,
  whiteboardImageBytes,
  whiteboardImageDataUrl,
  whiteboardImageHeader,
} from '../../src/core/diagrams/whiteboard-image';
import { base64, concat, exif, EXIF_AUTHOR, jfif, jpeg, jpegSegment, png, pngChunk, pngHeaderOnly, PNG_SIGNATURE } from '../fixtures/tableau-blanc/images';

const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));
const input = (bytes: Uint8Array) => inspectWhiteboardImage(bytes, 'input');
const stored = (bytes: Uint8Array) => inspectWhiteboardImage(bytes, 'stored');
const refusedBy = (verdict: ReturnType<typeof inspectWhiteboardImage>, message: RegExp) => {
  expect(verdict.ok).toBe(false);
  if (!verdict.ok) expect(verdict.problem).toMatch(message);
};
const refused = (bytes: Uint8Array, message: RegExp) => {
  refusedBy(input(bytes), message);
  refusedBy(stored(bytes), message);
};

describe('TB-7 — bornes', () => {
  it('bornes écrites : 1 Mio par image, 2 Mio et 20 images par tableau blanc, 4 096 de côté, 16 puis 32 millions de points', () => {
    expect(WHITEBOARD_IMAGE_LIMITS).toEqual({ images: 20, maxBytes: 1024 * 1024, totalBytes: 2 * 1024 * 1024, maxSide: 4096, maxPixels: 16 * 1024 * 1024, totalPixels: 32 * 1024 * 1024 });
  });
});

describe('TB-7 — type jugé par les octets', () => {
  it('PNG et JPEG valides : acceptés aux deux contrôles, type et dimensions lus dans les octets', () => {
    expect(input(png(40, 30))).toEqual({ ok: true, mime: 'image/png', width: 40, height: 30 });
    expect(stored(png(40, 30))).toEqual({ ok: true, mime: 'image/png', width: 40, height: 30 });
    expect(input(jpeg(640, 480))).toEqual({ ok: true, mime: 'image/jpeg', width: 640, height: 480 });
    expect(stored(jpeg(640, 480))).toEqual({ ok: true, mime: 'image/jpeg', width: 640, height: 480 });
    expect(checkWhiteboardImageBytes(png(2, 3), 'stored')).toEqual({ mime: 'image/png', width: 2, height: 3 });
  });

  it('Marc colle un PNG renommé « .jpg » : jugé PNG ; un JPEG renommé « .png » : jugé JPEG (le contrôle ne reçoit que des octets)', () => {
    // Le noyau ne reçoit ni nom ni type annoncé : seuls les octets entrent. Le chemin de l'écran, qui reçoit un fichier nommé
    // et typé, est éprouvé par `tests/unit-web/tableau-blanc-7-entree.test.ts` (sonde sur le moteur de décodage).
    expect(inspectWhiteboardImage.length).toBe(2);
    expect(input(png(40, 30))).toMatchObject({ ok: true, mime: 'image/png' });
    expect(input(jpeg(40, 30))).toMatchObject({ ok: true, mime: 'image/jpeg' });
  });

  it('SVG, GIF, WebP, BMP, ICO, PDF, texte, fichier vide : refusés, quel que soit le contrôle', () => {
    const others: Uint8Array[] = [
      ascii('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
      ascii('GIF89a\u0001\u0000\u0001\u0000'),
      concat(ascii('RIFF'), [4, 0, 0, 0], ascii('WEBPVP8 ')),
      ascii('BM\u0000\u0000'),
      Uint8Array.from([0, 0, 1, 0, 1, 0]),
      ascii('%PDF-1.7'),
      ascii('bonjour'),
      new Uint8Array(0),
    ];
    for (const bytes of others) refused(bytes, /seules les images PNG et JPEG sont reçues/);
  });

  it('HTML qui commence comme un PNG, PNG tronqué, somme de contrôle fausse, octets après la fin : refusés', () => {
    refused(concat(PNG_SIGNATURE, ascii('<html><img src=x onerror=alert(1)>')), /PNG incomplet|ce n’est pas un PNG/);
    const good = png(40, 30);
    refused(good.slice(0, good.length - 5), /PNG incomplet/);
    refused(concat(PNG_SIGNATURE, pngChunk('IHDR', [0, 0, 0, 40, 0, 0, 0, 30, 8, 6, 0, 0, 0], true), pngChunk('IEND')), /somme de contrôle fausse/);
    refused(concat(good, [0]), /des octets suivent la fin de l’image/);
    refused(concat(good, ascii('<script>')), /des octets suivent la fin de l’image/);
    // Un PNG sans données d'image n'est pas une image.
    refused(concat(PNG_SIGNATURE, pngChunk('IHDR', [0, 0, 0, 40, 0, 0, 0, 30, 8, 6, 0, 0, 0]), pngChunk('IEND')), /PNG sans données d’image/);
  });

  it('PNG animé (`acTL`) : refusé aux deux contrôles', () => {
    refused(png(40, 30, { extra: [pngChunk('acTL', [0, 0, 0, 2, 0, 0, 0, 0])] }), /PNG animé/);
  });
});

describe('TB-7 — au rangement, seul ce que le ré-encodage produit', () => {
  it('Hugo : un PNG avec `iTXt`, `tEXt`, `eXIf`, `zTXt`, `iCCP` ou `tIME` est admis à l’entrée, refusé au rangement', () => {
    for (const type of ['iTXt', 'tEXt', 'eXIf', 'zTXt', 'iCCP', 'tIME', 'sRGB', 'gAMA', 'cHRM', 'pHYs', 'bKGD', 'prIv']) {
      const bytes = png(40, 30, { extra: [pngChunk(type, ascii(`Auteur ${EXIF_AUTHOR}`))] });
      expect(input(bytes), type).toEqual({ ok: true, mime: 'image/png', width: 40, height: 30 });
      refusedBy(stored(bytes), new RegExp(`morceau « ${type} » non admis au rangement`));
    }
  });

  it('PNG : `PLTE` et `tRNS` admis à l’entrée, refusés au rangement (relance 2 : la fenêtre n’en écrit pas)', () => {
    const bytes = png(40, 30, { extra: [pngChunk('PLTE', [0, 0, 0]), pngChunk('tRNS', [0])] });
    expect(input(bytes)).toEqual({ ok: true, mime: 'image/png', width: 40, height: 30 });
    expect(stored(bytes)).toEqual({ ok: false, problem: 'morceau « PLTE » non admis au rangement.' });
    expect(stored(png(40, 30, { extra: [pngChunk('tRNS', [0])] }))).toEqual({ ok: false, problem: 'morceau « tRNS » non admis au rangement.' });
  });

  it('JPEG avec `APP1` (Exif) ou `COM` : admis à l’entrée, refusé au rangement', () => {
    const withExif = jpeg(40, 30, { extra: [exif()] });
    expect(input(withExif)).toEqual({ ok: true, mime: 'image/jpeg', width: 40, height: 30 });
    refusedBy(stored(withExif), /métadonnées \(segment APP1\) non admises au rangement/);
    const withComment = jpeg(40, 30, { extra: [jpegSegment(0xfe, ascii(EXIF_AUTHOR))] });
    expect(input(withComment).ok).toBe(true);
    refusedBy(stored(withComment), /commentaire \(segment COM\) non admis au rangement/);
    for (let n = 1; n <= 15; n++) refusedBy(stored(jpeg(40, 30, { extra: [jpegSegment(0xe0 + n, ascii('x'))] })), new RegExp(`segment APP${n}\\) non admises au rangement`));
  });

  it('Paul : un JPEG progressif (`SOF2`) est admis à l’entrée, refusé au rangement', () => {
    const progressive = jpeg(40, 30, { sof: 0xc2, scans: 3 });
    expect(input(progressive)).toEqual({ ok: true, mime: 'image/jpeg', width: 40, height: 30 });
    refusedBy(stored(progressive), /JPEG progressif non admis au rangement/);
    // Relance 2 (point 2) : la trame `FFC1` (ligne de base étendue), admise au rangement jusque-là, ne l'est plus.
    expect(input(jpeg(40, 30, { sof: 0xc1 }))).toEqual({ ok: true, mime: 'image/jpeg', width: 40, height: 30 });
    expect(stored(jpeg(40, 30, { sof: 0xc1 }))).toEqual({ ok: false, problem: 'trame JPEG non admise au rangement (ligne de base de 8 bits seulement).' });
  });

  it('Claire : un JPEG `SOF3` (sans perte) et toute autre trame : refusés aux deux contrôles', () => {
    for (const sof of [0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]) refused(jpeg(40, 30, { sof }), /trame JPEG non admise/);
  });

  it('Éva : un `APP0` qui porte une vignette, un second `APP0`, un `APP0` qui n’est pas JFIF : refusés au rangement', () => {
    expect(input(jpeg(40, 30, { app0: jfif(2) })).ok).toBe(true);
    refusedBy(stored(jpeg(40, 30, { app0: jfif(2) })), /segment APP0 inattendu/);
    refusedBy(stored(jpeg(40, 30, { extra: [jfif()] })), /segment APP0 inattendu/);
    refusedBy(stored(jpeg(40, 30, { app0: jpegSegment(0xe0, ascii('JFXX\u0000 données cachées')) })), /segment APP0 inattendu/);
    // Sans `APP0` du tout : rien n'est porté, admis.
    expect(stored(jpeg(40, 30, { app0: null })).ok).toBe(true);
  });

  it('segment JPEG inattendu : refusé aux deux contrôles, rien n’est admis', () => {
    for (const marker of [0x02, 0xbf, 0xc8, 0xcc, 0xdc, 0xde, 0xdf, 0xf0, 0xf7, 0xfd]) refused(jpeg(40, 30, { extra: [jpegSegment(marker, [0, 0])] }), /segment JPEG inattendu/);
  });

  it('JPEG mal formé : tronqué, octets après `FF D9`, sans trame, sans données, deux trames, longueur fausse, remplissage', () => {
    const good = jpeg(40, 30);
    refused(good.slice(0, good.length - 2), /JPEG incomplet/);
    refused(good.slice(0, 30), /JPEG incomplet/);
    refused(concat(good, [0]), /des octets suivent la fin de l’image/);
    refused(concat(good, ascii('<script>')), /des octets suivent la fin de l’image/);
    refused(Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]), /JPEG sans trame/);
    refused(concat([0xff, 0xd8], jfif(), jpegSegment(0xc0, [8, 0, 30, 0, 40, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]), [0xff, 0xd9]), /JPEG sans données d’image/);
    refused(jpeg(40, 30, { extra: [jpegSegment(0xc0, [8, 0, 30, 0, 40, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1])] }), /JPEG à plusieurs trames/);
    refused(concat([0xff, 0xd8, 0xff, 0xdb, 0, 1], [0xff, 0xd9]), /JPEG incomplet|JPEG mal formé/);
    refused(concat([0xff, 0xd8, 0xff, 0xdb, 0xff, 0xff], [0xff, 0xd9]), /JPEG incomplet/);
    refused(concat([0xff, 0xd8], jfif(), [0x00, 0x01], [0xff, 0xd9]), /JPEG mal formé/);
    refused(jpeg(0, 30), /dimensions/);
    refused(jpeg(40, 0), /dimensions/);
    // Octets de remplissage `FF` avant un marqueur : tolérés à l'entrée, refusés au rangement.
    const filled = concat([0xff, 0xd8], jfif(), [0xff], good.slice(2 + jfif().length));
    expect(input(filled).ok).toBe(true);
    refusedBy(stored(filled), /JPEG mal formé/);
  });

  it('données d’image : `FF 00` et les marqueurs de reprise `RST0` à `RST7` sont lus sans être décodés', () => {
    const scan = [0x01, 0xff, 0x00, 0xff, 0xd0, 0x02, 0xff, 0xd7, 0x03];
    expect(stored(jpeg(40, 30, { scan })).ok).toBe(true);
    expect(stored(jpeg(40, 30, { extra: [jpegSegment(0xdd, [0, 4])], scan })).ok).toBe(true);
  });
});

describe('TB-7 — profil de couleur d’un JPEG ré-encodé (segment `APP2` « ICC_PROFILE », écrit par Chromium)', () => {
  const icc = (part = 1) => jpegSegment(0xe2, concat(ascii('ICC_PROFILE\u0000'), [part, 2], ascii('profil sRGB de la fenêtre')));

  it('au rangement, un `APP2` reste refusé, profil de couleur compris : rien n’est admis', () => {
    refusedBy(stored(jpeg(40, 30, { extra: [icc()] })), /métadonnées \(segment APP2\) non admises au rangement/);
    expect(input(jpeg(40, 30, { extra: [icc()] })).ok).toBe(true);
  });

  it('`stripJpegColorProfile` retire les segments de profil, et eux seuls ; le reste est recopié octet pour octet', () => {
    const clean = jpeg(40, 30);
    expect(stripJpegColorProfile(jpeg(40, 30, { extra: [icc()] }))).toEqual(clean);
    expect(stripJpegColorProfile(jpeg(40, 30, { extra: [icc(1), icc(2)] }))).toEqual(clean);
    expect(stored(stripJpegColorProfile(jpeg(40, 30, { extra: [icc()] })))).toEqual({ ok: true, mime: 'image/jpeg', width: 40, height: 30 });
    // Sans profil : les mêmes octets, le même objet.
    expect(stripJpegColorProfile(clean)).toBe(clean);
    // Tout autre segment reste en place, et reste refusé au rangement : Exif, commentaire, `APP2` d'une autre sorte.
    for (const other of [exif(), jpegSegment(0xfe, ascii('Auteur')), jpegSegment(0xe2, ascii('MPF\u0000données')), jpegSegment(0xe2, ascii('FPXR\u0000')), jpegSegment(0xe2, ascii('ICC_PROFILE')), jpegSegment(0xee, ascii('Adobe'))]) {
      const kept = jpeg(40, 30, { extra: [icc(), other] });
      expect(stripJpegColorProfile(kept)).toEqual(jpeg(40, 30, { extra: [other] }));
      expect(stored(stripJpegColorProfile(kept)).ok).toBe(false);
    }
    // Un profil placé après les données d'image n'est pas cherché : la suite du premier `SOS` n'est jamais touchée.
    const late = concat(clean.slice(0, clean.length - 2), icc(), [0xff, 0xd9]);
    expect(stripJpegColorProfile(late)).toBe(late);
    // Octets qui ne sont pas un JPEG lisible : rendus tels quels.
    for (const bytes of [png(4, 4), new Uint8Array(0), Uint8Array.from([0xff, 0xd8, 0xff]), clean.slice(0, 30), Uint8Array.from([0xff, 0xd8, 0xff, 0xe2, 0xff, 0xff])]) expect(stripJpegColorProfile(bytes)).toBe(bytes);
  });
});

describe('TB-7 — taille et dimensions, lues avant tout décodage', () => {
  it('4 096 × 4 096 accepté ; 4 097 de côté refusé', () => {
    expect(stored(png(4096, 4096))).toEqual({ ok: true, mime: 'image/png', width: 4096, height: 4096 });
    refused(pngHeaderOnly(4097, 1), /dimensions hors des bornes \(4097 × 1 ; 4096 points de côté au plus\)/);
    refused(pngHeaderOnly(1, 4097), /dimensions hors des bornes/);
    refused(pngHeaderOnly(0, 10), /dimensions hors des bornes/);
    expect(stored(jpeg(4096, 4096)).ok).toBe(true);
    refused(jpeg(4097, 10), /dimensions hors des bornes \(4097 × 10/);
    refused(jpeg(10, 4097), /dimensions hors des bornes/);
  });

  it('Nadia : un en-tête qui annonce 100 000 × 100 000 est refusé à la lecture de l’en-tête (la sonde « aucun appel au décodeur » est dans `unit-web`)', () => {
    refused(pngHeaderOnly(100_000, 100_000), /dimensions hors des bornes \(100000 × 100000/);
    // JPEG : la trame est jugée dès qu'elle est lue ; ce qui la suit (ici, rien de lisible) n'est pas parcouru.
    const head = concat([0xff, 0xd8], jfif(), jpegSegment(0xc0, [8, 0xff, 0xff, 0xff, 0xff, 1, 1, 0x11, 0]), ascii('suite illisible'));
    refused(head, /dimensions hors des bornes \(65535 × 65535/);
  });

  it('1 Mio accepté, 1 Mio + 1 octet refusé avant toute lecture', () => {
    const limit = WHITEBOARD_IMAGE_LIMITS.maxBytes;
    const pad = (total: number) => {
      const base = jpeg(40, 30, { scan: [] });
      return jpeg(40, 30, { scan: new Array<number>(total - base.length).fill(0x11) });
    };
    expect(pad(limit)).toHaveLength(limit);
    expect(stored(pad(limit)).ok).toBe(true);
    refused(pad(limit + 1), /l’image dépasse 1 Mio/);
    // Borne jugée avant le type : des octets quelconques trop lourds disent la taille.
    refused(new Uint8Array(limit + 1), /l’image dépasse 1 Mio/);
  });

  it('`checkWhiteboardImageBytes` lève un refus en français', () => {
    try {
      checkWhiteboardImageBytes(ascii('GIF89a'), 'input');
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(PosError);
      expect((error as PosError).code).toBe('VALIDATION');
      expect((error as PosError).message).toBe('Image refusée : seules les images PNG et JPEG sont reçues (type jugé par les octets du fichier).');
    }
  });
});

describe('TB-7 — base64 canonique', () => {
  it('aller-retour : octets → base64 → octets, à l’identique de Node', () => {
    for (const n of [0, 1, 2, 3, 4, 5, 255, 8190, 8191, 70_000]) {
      const bytes = Uint8Array.from({ length: n }, (_v, k) => (k * 31 + 7) & 0xff);
      const text = whiteboardImageBase64(bytes);
      expect(text).toBe(base64(bytes));
      expect(whiteboardImageBytes(text)).toEqual({ ok: true, bytes });
    }
  });

  it('base64 hors alphabet, mal bourré, non canonique : refusé', () => {
    const bad = ['A', 'AA', 'AAA', 'AA=A', '=AAA', 'A===', 'AAAA=', 'AA==AAAA', 'AAA*', 'AA A', 'AAAA\n', 'QUJD-_8=', 'data:image/png;base64,AAAA', 'AB==', 'AAB=', 'é'.repeat(4)];
    for (const text of bad) {
      const result = whiteboardImageBytes(text);
      expect(result.ok, JSON.stringify(text)).toBe(false);
      if (!result.ok) expect(result.problem).toMatch(/base64/);
    }
    expect(whiteboardImageBytes('AA==')).toEqual({ ok: true, bytes: Uint8Array.from([0]) });
    expect(whiteboardImageBytes('AAA=')).toEqual({ ok: true, bytes: Uint8Array.from([0, 0]) });
  });

  it('base64 de 8 Mio : refusé à sa longueur, en temps linéaire (aucune expression régulière ne le parcourt)', () => {
    const huge = 'A'.repeat(8 * 1024 * 1024);
    const hostile = `${'A'.repeat(8 * 1024 * 1024 - 1)}*`;
    const started = performance.now();
    for (let k = 0; k < 200; k++) {
      expect(whiteboardImageBytes(huge)).toEqual({ ok: false, problem: 'l’image dépasse 1 Mio.' });
      expect(whiteboardImageBytes(hostile)).toEqual({ ok: false, problem: 'l’image dépasse 1 Mio.' });
      expect(whiteboardImageHeader(hostile)).toBeNull();
      expect(whiteboardImageDataUrl({ mime: 'image/png', data: hostile })).toBeNull();
    }
    // 400 refus de 8 Mio : s'ils parcouraient le texte, ils liraient 3,2 Gio ; refusés à la longueur, ils ne lisent rien.
    expect(performance.now() - started).toBeLessThan(2000);
  });

  it('en-tête lu dans le base64 sans le décoder en entier : type et dimensions, PNG et JPEG', () => {
    expect(whiteboardImageHeader(base64(png(40, 30)))).toEqual({ mime: 'image/png', width: 40, height: 30 });
    expect(whiteboardImageHeader(base64(jpeg(640, 480)))).toEqual({ mime: 'image/jpeg', width: 640, height: 480 });
    // Le reste du texte n'est pas lu : un en-tête suivi de signes hors alphabet rend quand même ses dimensions.
    expect(whiteboardImageHeader(`${base64(png(4096, 3906)).slice(0, 64)}****`)).toEqual({ mime: 'image/png', width: 4096, height: 3906 });
    expect(whiteboardImageHeader(`${base64(jpeg(4096, 3906)).slice(0, 400)}****`)).toEqual({ mime: 'image/jpeg', width: 4096, height: 3906 });
    for (const text of ['', 'AAAA', '****', base64(ascii('GIF89a')), base64(Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]))]) expect(whiteboardImageHeader(text)).toBeNull();
  });

  it('adresse `data:` : écrite par le code pour les deux types seulement, base64 contrôlé', () => {
    expect(whiteboardImageDataUrl({ mime: 'image/png', data: 'AAAA' })).toBe('data:image/png;base64,AAAA');
    expect(whiteboardImageDataUrl({ mime: 'image/jpeg', data: 'AA==' })).toBe('data:image/jpeg;base64,AA==');
    for (const hostile of [
      { mime: 'image/svg+xml', data: 'AAAA' },
      { mime: 'text/html', data: 'AAAA' },
      { mime: 'image/png', data: '" onload="alert(1)' },
      { mime: 'image/png', data: 'AAAA"/><script>' },
      { mime: 'image/png;base64,AAAA" x="', data: 'AAAA' },
      { mime: 'image/png', data: 42 },
      { mime: 'image/png', data: '' },
    ]) {
      expect(whiteboardImageDataUrl(hostile as never)).toBeNull();
    }
  });
});
