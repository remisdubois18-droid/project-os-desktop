/**
 * Chantier S2 de l'audit du 18/12/2026, FIC-01 — marque « venu d'Internet » posée par le processus principal avant de montrer
 * un fichier dans son dossier (`shell.showItemInFolder`), sans dépendre de l'écran ; double du disque qui imite Windows.
 *
 * - Fichier de l'espace (ou du dossier des documents) que l'application n'ouvre pas : marqué (zone 3) avant d'être montré.
 * - Fichier que l'application ouvre (bureautique, PDF…) : jamais touché ici (sa marque suit son origine).
 * - Aperçu produit par l'application (dossier temporaire) : jamais marqué.
 * - Magasin des contenus : `keepMode`, jamais de changement de droits (un fichier en lecture seule reste sans marque).
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const showItemInFolder = vi.hoisted(() => vi.fn());
vi.mock('electron', () => ({ clipboard: {}, ClipboardItem: class {}, dialog: {}, shell: { openPath: vi.fn(), showItemInFolder } }));

import { SecretClipboard } from '../../src/main/secret-clipboard';
import { createShellHandlers, markShownInFolder } from '../../src/main/shell-handlers';
import { writeZoneMark, zoneMarkIo, type ZoneMarkIo } from '../../src/backend/util/zone-mark';

const workspace = mkdtempSync(join(tmpdir(), 'pos-s2-espace-'));
const documents = mkdtempSync(join(tmpdir(), 'pos-s2-documents-'));
const outside = mkdtempSync(join(tmpdir(), 'pos-s2-dehors-'));
mkdirSync(join(workspace, 'files', 'cards'), { recursive: true });
const put = (dir: string, name: string) => {
  const p = join(dir, name);
  writeFileSync(p, 'x');
  return p;
};

function fakeWindows(opts: { readOnly?: boolean } = {}) {
  const streams = new Map<string, string>();
  const chmods: number[] = [];
  const io: ZoneMarkIo = {
    platform: 'win32',
    read: (p) => {
      const v = streams.get(p);
      if (v === undefined) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
      return v;
    },
    write: (p, text) => {
      if (opts.readOnly && chmods.length === 0) throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
      streams.set(p, text);
    },
    mode: () => 0o100444,
    chmod: (_p, mode) => void chmods.push(mode),
  };
  return { io, streams, chmods };
}

describe('FIC-01 : marque posée avant « Afficher dans le dossier »', () => {
  it.each(['aide.py', 'page.html', 'archive.7z', 'maquette.iso', 'outil.exe'])('%s de l’espace : marqué zone 3', (name) => {
    const { io, streams } = fakeWindows();
    const path = put(join(workspace, 'files', 'cards'), name);
    expect(markShownInFolder(path, workspace, null, io)).toBe(true);
    expect(streams.get(`${path}:Zone.Identifier`)).toBe('[ZoneTransfer]\r\nZoneId=3\r\n');
  });

  it('dossier des documents réglé sur ce poste : marqué aussi', () => {
    const { io, streams } = fakeWindows();
    const path = put(documents, 'schema.svg');
    expect(markShownInFolder(path, workspace, documents, io)).toBe(true);
    expect(streams.size).toBe(1);
  });

  it.each(['cr.docx', 'note.pdf', 'photo.png'])('%s (ouvert par l’application) : jamais touché ici', (name) => {
    const { io, streams } = fakeWindows();
    expect(markShownInFolder(put(join(workspace, 'files', 'cards'), name), workspace, null, io)).toBe(false);
    expect(streams.size).toBe(0);
  });

  it('hors de l’espace (aperçu produit par l’application) : jamais marqué ; hors de Windows : rien', () => {
    const { io, streams } = fakeWindows();
    expect(markShownInFolder(put(outside, 'apercu.html'), workspace, null, io)).toBe(false);
    expect(streams.size).toBe(0);
    expect(markShownInFolder(put(join(workspace, 'files'), 'b.html'), workspace, null, { ...io, platform: 'linux' })).toBe(false);
  });

  it('le gestionnaire du processus principal marque avant de montrer', () => {
    const saved = { ...zoneMarkIo };
    const { io, streams } = fakeWindows();
    Object.assign(zoneMarkIo, { platform: io.platform, read: io.read, write: io.write });
    try {
      const clipboard = new SecretClipboard({ readText: () => '', writeText: () => undefined, clear: () => undefined }, { setTimeout: () => 0, clearTimeout: () => undefined });
      const handlers = createShellHandlers(() => null, () => workspace, clipboard);
      const path = put(join(workspace, 'files', 'cards'), 'complement.xlam');
      handlers['shell.showItemInFolder']!({ path } as never);
      expect(streams.has(`${path}:Zone.Identifier`)).toBe(true);
      expect(showItemInFolder).toHaveBeenCalledTimes(1);
    } finally {
      Object.assign(zoneMarkIo, saved);
    }
  });
});

describe('writeZoneMark : keepMode (magasin des contenus)', () => {
  it('fichier en lecture seule : sans keepMode, rendu inscriptible le temps de l’écriture ; avec keepMode, aucun changement de droits', () => {
    const a = fakeWindows({ readOnly: true });
    expect(writeZoneMark('/x/a.txt', 3, a.io)).toBe(true);
    expect(a.chmods.length).toBe(2);
    const b = fakeWindows({ readOnly: true });
    expect(writeZoneMark('/x/b.txt', 3, b.io, { keepMode: true })).toBe(false);
    expect(b.chmods).toEqual([]);
    expect(b.streams.size).toBe(0);
  });
});
