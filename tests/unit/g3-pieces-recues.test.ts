/**
 * Lot G3 de l'audit du 17/12/2026 — pièces reçues (pièce d'une carte, pièce jointe d'une réunion ou de sa copie invitée).
 *
 * - SEC-N17 : `prepareReceivedFileOpen` (appel `documents.prepareFileOpen`) pose la marque « venu d'Internet » sur Windows
 *   (double du disque) et rend le contenu actif pour l'avis ; refus hors de l'espace ouvert.
 * - SEC-R01 : l'aide d'écran `openReceivedFile` montre dans son dossier un type non ouvrable au lieu d'un refus qui renvoie à un
 *   bouton absent (essai d'écran : tests/unit-web/g3-ouverture-pieces.test.ts).
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { prepareReceivedFileOpen } from '../../src/backend/modules/documents/origin-mark';
import { ZipWriter } from '../../src/backend/util/zip';
import type { ZoneMarkIo } from '../../src/backend/util/zone-mark';

const workspace = mkdtempSync(join(tmpdir(), 'pos-g3-'));
mkdirSync(join(workspace, 'files', 'cards'), { recursive: true });
const outside = mkdtempSync(join(tmpdir(), 'pos-g3-dehors-'));

function fakeWindows(platform: NodeJS.Platform = 'win32') {
  const streams = new Map<string, string>();
  const io: ZoneMarkIo = {
    platform,
    read: (p) => {
      const v = streams.get(p);
      if (v === undefined) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
      return v;
    },
    write: (p, text) => void streams.set(p, text),
    mode: () => 0o100644,
    chmod: () => undefined,
  };
  return { io, streams };
}

function macroDocx(path: string): string {
  const w = ZipWriter.inMemory();
  w.add('[Content_Types].xml', Buffer.from('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.ms-word.document.macroEnabled.main+xml"/></Types>'));
  w.add('word/document.xml', Buffer.from('<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>pièce</w:t></w:r></w:p></w:body></w:document>'));
  w.add('word/vbaProject.bin', Buffer.from('VBA'));
  w.finish();
  writeFileSync(path, w.bytes());
  return path;
}

describe('SEC-N17 (lot G3) : pièce reçue préparée pour l’ouverture', () => {
  it('Windows : marque « venu d’Internet » posée sur la pièce de l’espace ; macros rendues pour l’avis', () => {
    const { io, streams } = fakeWindows();
    const path = macroDocx(join(workspace, 'files', 'cards', 'piece.docx'));
    const r = prepareReceivedFileOpen(workspace, path, io);
    expect(r.protectedView).toBe(true);
    expect(streams.get(`${path}:Zone.Identifier`)).toBe('[ZoneTransfer]\r\nZoneId=3\r\n');
    expect(r.activeContent.some((a) => a.startsWith('Macros'))).toBe(true);
  });

  it('pièce ordinaire : aucun avis ; hors de Windows, aucune marque', () => {
    const { io, streams } = fakeWindows('linux');
    const path = join(workspace, 'files', 'cards', 'note.txt');
    writeFileSync(path, 'texte');
    expect(prepareReceivedFileOpen(workspace, path, io)).toEqual({ path, protectedView: false, activeContent: [] });
    expect(streams.size).toBe(0);
  });

  it('refus hors de l’espace ouvert, chemin relatif ou dossier de l’espace lui-même', () => {
    const { io, streams } = fakeWindows();
    const foreign = join(outside, 'f.docx');
    writeFileSync(foreign, 'x');
    for (const p of [foreign, join(workspace, '..', 'f.docx'), 'files/cards/piece.docx', workspace]) {
      expect(() => prepareReceivedFileOpen(workspace, p, io), p).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    }
    expect([...streams.keys()].some((k) => k.startsWith(outside))).toBe(false);
  });
});
