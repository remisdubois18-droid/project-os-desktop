/**
 * ATQ-01 (audit du 21/12/2026) — une présentation de quelques Mo qui déclare une partie `[Content_Types].xml` de plusieurs Gio
 * n'est plus décompressée à l'aperçu fidèle ni à l'export PDF : refus avant toute décompression, et refus dès l'import (seul le
 * répertoire de l'archive est lu). `ZipReader.read` accepte un plafond de taille déclarée, vérifié avant de lire.
 *
 * Fichiers piégés de l'essai : (1) une vraie archive dont la partie de types se décompresse en 48 Mio de zéros (taille réelle :
 * quelques dizaines de Kio) ; (2) la même archive dont la taille déclarée est portée à 3,5 Gio dans les en-têtes, comme le fichier
 * de l'audit (aucune décompression n'est tentée : rien à attendre ni à allouer).
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { ZipReader, ZipWriter } from '../../src/backend/util/zip';
import { CONTENT_TYPES_MAX_BYTES, INFLATED_PRESENTATION_REFUSAL, refuseInflatedPresentation, withOutboundSource } from '../../src/backend/modules/documents/pptx-outbound';

const dir = mkdtempSync(join(tmpdir(), 'atq01-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const TYPES_OK = '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>';
const SLIDE = '<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>';

function pptx(name: string, types: Buffer): string {
  const file = join(dir, name);
  const w = new ZipWriter(file);
  w.add('[Content_Types].xml', types);
  w.add('ppt/slides/slide1.xml', Buffer.from(SLIDE));
  w.finish();
  return file;
}

/** Porte la taille déclarée (non compressée) de la première entrée à `size`, dans l'en-tête local ET le répertoire central. */
function declareSize(file: string, size: number): void {
  const buf = readFileSync(file);
  buf.writeUInt32LE(size, 22); // en-tête local de la première entrée (offset 0)
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const cd = buf.readUInt32LE(end + 16);
  buf.writeUInt32LE(size, cd + 24);
  writeFileSync(file, buf);
}

const bomb48 = pptx('bombe-48.pptx', Buffer.alloc(48 * 1024 * 1024, 0x20));
const bomb35 = pptx('bombe-3-5.pptx', Buffer.from(TYPES_OK));
declareSize(bomb35, 0xe0000000); // 3,5 Gio annoncés
const sane = pptx('saine.pptx', Buffer.from(TYPES_OK));

describe('ATQ-01 — ZipReader.read borne la taille déclarée avant de lire', () => {
  it('au-delà du plafond : refus VALIDATION « entry_too_large », rien n’est décompressé', () => {
    const zip = ZipReader.open(bomb35);
    try {
      const types = zip.find('[Content_Types].xml')!;
      expect(types.size).toBe(0xe0000000);
      const started = Date.now();
      let caught: unknown;
      try {
        zip.read(types, { maxBytes: CONTENT_TYPES_MAX_BYTES });
      } catch (e) {
        caught = e;
      }
      expect(PosError.is(caught)).toBe(true);
      expect((caught as PosError).code).toBe('VALIDATION');
      expect((caught as PosError).details).toMatchObject({ reason: 'entry_too_large', maxBytes: CONTENT_TYPES_MAX_BYTES });
      expect(Date.now() - started).toBeLessThan(200);
    } finally {
      zip.close();
    }
  });
  it('sous le plafond, et sans plafond : lecture d’avant, contrôlée', () => {
    const zip = ZipReader.open(sane);
    try {
      expect(zip.read(zip.find('[Content_Types].xml')!, { maxBytes: CONTENT_TYPES_MAX_BYTES }).toString('utf8')).toBe(TYPES_OK);
      expect(zip.read(zip.find('ppt/slides/slide1.xml')!).toString('utf8')).toBe(SLIDE);
    } finally {
      zip.close();
    }
  });
});

describe('ATQ-01 — aperçu fidèle et export PDF : refus avant décompression', () => {
  for (const [label, file] of [
    ['types annoncés à 3,5 Gio (fichier de l’audit)', bomb35],
    ['vraie bombe : 48 Mio de types réellement compressés', bomb48],
  ] as const) {
    it(`${label} : refus « présentation illisible », la tâche n’est jamais lancée, sans pic de mémoire`, async () => {
      const before = process.memoryUsage().rss;
      const started = Date.now();
      let ran = false;
      await expect(
        withOutboundSource({ path: file, fileName: 'x.pptx' }, 'Export PDF', async () => {
          ran = true;
          return null;
        }),
      ).rejects.toThrow(/Export PDF : cette présentation n’a pas pu être lue.*démesurée/);
      expect(ran).toBe(false);
      expect(Date.now() - started).toBeLessThan(1000);
      // Rien n'a été décompressé : la mémoire ne grimpe pas de la taille annoncée (48 Mio ou 3,5 Gio).
      expect(process.memoryUsage().rss - before).toBeLessThan(32 * 1024 * 1024);
    });
  }
  it('témoin : une présentation saine sans repère passe telle quelle', async () => {
    await expect(withOutboundSource({ path: sane, fileName: 'x.pptx' }, 'Export PDF', async (p) => p)).resolves.toBe(sane);
  });
});

describe('ATQ-01 — à l’import : refus clair, seul le répertoire est lu', () => {
  it('types démesurés : refusée, phrase claire', () => {
    for (const file of [bomb35, bomb48]) {
      expect(() => refuseInflatedPresentation(file)).toThrow(INFLATED_PRESENTATION_REFUSAL);
    }
  });
  it('somme des parties XML au-delà de 200 Mio (types sages) : refusée', () => {
    const file = pptx('somme.pptx', Buffer.from(TYPES_OK));
    // La diapositive (deuxième entrée) annonce 250 Mio : on réécrit sa taille dans le répertoire central seulement (le répertoire
    // est tout ce que lit le contrôle d'import).
    const buf = readFileSync(file);
    const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    let p = buf.readUInt32LE(end + 16);
    p += 46 + buf.readUInt16LE(p + 28) + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
    buf.writeUInt32LE(250 * 1024 * 1024, p + 24);
    writeFileSync(file, buf);
    expect(() => refuseInflatedPresentation(file)).toThrow(INFLATED_PRESENTATION_REFUSAL);
  });
  it('témoins : présentation saine, autre format, fichier qui n’est pas une archive : rien n’est refusé ici', () => {
    expect(() => refuseInflatedPresentation(sane)).not.toThrow();
    expect(() => refuseInflatedPresentation(bomb35, 'note.docx')).not.toThrow();
    const notZip = join(dir, 'pas-une-archive.pptx');
    writeFileSync(notZip, 'bonjour');
    expect(() => refuseInflatedPresentation(notZip)).not.toThrow();
  });
});
