/**
 * CH-80 / SEC-01, constat D-3 : la somme des tailles décompressées **déclarées** est bornée par
 * `BACKUP_MAX_TOTAL_BYTES` — une archive qui annonce davantage est refusée avant toute extraction.
 * L'essai fabrique une archive ZIP minimale dont les entrées déclarent ~320 Go d'octets utiles sans
 * jamais les contenir (STORE, données vides) : seule la lecture du répertoire central est nécessaire.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { BACKUP_MAX_TOTAL_BYTES, verifyArchive } from '../../src/backend/modules/backup/archive';

let dir = '';
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = '';
});

/* --- CRC-32 (table fixe) : l'entrée du manifeste est réellement lue, les autres jamais. --- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (buf: Buffer): number => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

interface RawEntry {
  name: string;
  /** Octets réellement présents dans l'archive (compressés, STORE = identiques). */
  data: Buffer;
  /** Taille utile déclarée au répertoire central. */
  declared: number;
}

/** Archive ZIP minimale (STORE, sans ZIP64 : chaque taille déclarée tient en uint32). */
function writeRawZip(path: string, entries: RawEntry[]): void {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // noms UTF-8
    local.writeUInt16LE(0, 8); // méthode STORE
    local.writeUInt32LE(crc32(e.data), 14);
    local.writeUInt32LE(e.data.length, 18); // taille compressée réelle
    local.writeUInt32LE(e.data.length, 22); // taille utile locale (le répertoire central fait foi)
    local.writeUInt16LE(name.length, 26); // longueur du nom — reprise par le lecteur (nom local = nom central)
    parts.push(local, name, e.data);
    const rec = Buffer.alloc(46);
    rec.writeUInt32LE(0x02014b50, 0);
    rec.writeUInt16LE(20, 4);
    rec.writeUInt16LE(20, 6);
    rec.writeUInt16LE(0x0800, 8);
    rec.writeUInt16LE(0, 10);
    rec.writeUInt32LE(crc32(e.data), 16);
    rec.writeUInt32LE(e.data.length, 20);
    rec.writeUInt32LE(e.declared, 24); // taille utile **déclarée** — l'attaque est ici
    rec.writeUInt16LE(name.length, 28);
    rec.writeUInt32LE(offset, 42);
    central.push(Buffer.concat([rec, name]));
    offset += 30 + name.length + e.data.length;
  }
  const cd = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  writeFileSync(path, Buffer.concat([...parts, cd, eocd]));
}

const SHA = '0'.repeat(64);
const manifestFor = (entries: { path: string; size: number }[]): Buffer =>
  Buffer.from(
    JSON.stringify({
      format: 'project-os/backup',
      formatVersion: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      createdBy: null,
      appVersion: '0.0.0-test',
      reason: 'manual',
      workspace: { id: 'ws-1', name: 'Espace', formatVersion: 1, createdAt: '2026-01-01T00:00:00.000Z' },
      migrations: [],
      pendingMigrations: [],
      summary: { projects: 0, items: 0, links: 0, proposals: 0, methods: 0, events: 0, lastEventSeq: 0, files: entries.length },
      entries: entries.map((e) => ({ ...e, sha256: SHA })),
    }),
    'utf8',
  );

describe('taille décompressée déclarée bornée (D-3)', () => {
  it('borne de produit : total déclaré au-delà de BACKUP_MAX_TOTAL_BYTES refusé avant extraction', async () => {
    dir = mkdtempSync(join(tmpdir(), 'pos-d3-'));
    const ws = Buffer.from(JSON.stringify({ format: 'project-os/workspace', formatVersion: 1, id: 'ws-1', name: 'Espace', createdAt: '2026-01-01T00:00:00.000Z' }), 'utf8');
    // ~80 entrées de 4 Go déclarés : ~320 Go utiles, quelques octets réels.
    const pads = Array.from({ length: 80 }, (_, i) => `files/pad-${String(i).padStart(3, '0')}`);
    const big = 4_000_000_000;
    const manifest = manifestFor([
      { path: 'project-os-workspace.json', size: ws.length },
      { path: 'workspace.sqlite', size: 0 },
      ...pads.map((p) => ({ path: p, size: big })),
    ]);
    const zip = join(dir, 'piege.posbackup');
    writeRawZip(zip, [
      { name: 'project-os-workspace.json', data: ws, declared: ws.length },
      { name: 'workspace.sqlite', data: Buffer.alloc(0), declared: 0 },
      ...pads.map((p) => ({ name: p, data: Buffer.alloc(0), declared: big })),
      { name: 'project-os-backup.json', data: manifest, declared: manifest.length },
    ]);
    expect(80 * big).toBeGreaterThan(BACKUP_MAX_TOTAL_BYTES);
    let caught: unknown = null;
    try {
      await verifyArchive(zip, { known: [], workDir: join(dir, 'travail') });
    } catch (e) {
      caught = e;
    }
    expect(PosError.is(caught)).toBe(true);
    expect((caught as PosError).code).toBe('VALIDATION');
    expect((caught as PosError).message).toMatch(/maximale|déclar/i);
  });
});
