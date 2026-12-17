/**
 * Utilitaire ZIP partagé (`src/backend/util/zip.ts`) : archive composée et lue en mémoire, sans fichier temporaire
 * (revue NOUVEAU-D-10) ; une entrée de dossier garde sa nature ; contrôles de lecture (CRC-32, taille).
 */
import { describe, expect, it } from 'vitest';
import { ZipReader, ZipWriter } from '../../src/backend/util/zip';

describe('ZIP en mémoire', () => {
  it('aller-retour : entrées, ordre, contenu ; entrée de dossier marquée comme dossier', () => {
    const w = ZipWriter.inMemory();
    w.add('[Content_Types].xml', Buffer.from('<Types/>'));
    w.add('xl/', Buffer.alloc(0));
    w.add('xl/grand.xml', Buffer.from('x'.repeat(10_000)));
    w.finish();
    const bytes = w.bytes();
    const r = ZipReader.fromBytes(new Uint8Array(bytes));
    expect(r.entries.map((e) => e.name)).toEqual(['[Content_Types].xml', 'xl/', 'xl/grand.xml']);
    expect(r.read(r.find('xl/grand.xml')!).toString()).toBe('x'.repeat(10_000));
    r.close();
    // Attributs externes du répertoire central : dossier (0o40755, attribut MS-DOS 0x10) contre fichier ordinaire.
    const attrs: number[] = [];
    for (let p = bytes.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); p >= 0; p = bytes.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]), p + 4)) attrs.push(bytes.readUInt32LE(p + 38));
    expect(attrs).toEqual([(0o100644 << 16) >>> 0, ((0o40755 << 16) | 0x10) >>> 0, (0o100644 << 16) >>> 0]);
  });

  it('stockage imposé (`store`) : entrée non compressée même quand « deflate » serait plus court (demande L-2)', () => {
    const text = Buffer.from('x'.repeat(5_000));
    const w = ZipWriter.inMemory();
    w.add('mimetype', text, new Date(), { store: true });
    w.add('libre.xml', text);
    w.finish();
    const r = ZipReader.fromBytes(new Uint8Array(w.bytes()));
    expect(r.find('mimetype')).toMatchObject({ method: 0, compressedSize: 5_000, size: 5_000 });
    expect(r.find('libre.xml')!.method).toBe(8);
    expect(r.read(r.find('mimetype')!).equals(text)).toBe(true);
    r.close();
  });

  it('expose les attributs Unix d’un lien sans suivre ni extraire sa cible', () => {
    const w = ZipWriter.inMemory();
    w.add('database/link', Buffer.from('../cible-externe'));
    w.finish();
    const bytes = Buffer.from(w.bytes());
    const central = bytes.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    expect(central).toBeGreaterThan(0);
    const mode = (0o120777 << 16) >>> 0;
    bytes.writeUInt16LE((3 << 8) | 20, central + 4);
    bytes.writeUInt32LE(mode, central + 38);
    const reader = ZipReader.fromBytes(bytes);
    try {
      const entry = reader.find('database/link')!;
      expect(entry).toMatchObject({ madeBy: (3 << 8) | 20, externalAttributes: mode });
      expect((entry.externalAttributes >>> 16) & 0o170000).toBe(0o120000);
      expect(reader.read(entry).toString()).toBe('../cible-externe');
    } finally { reader.close(); }
  });

  it('octet altéré : refus contrôlé', () => {
    const w = ZipWriter.inMemory();
    w.add('a.txt', Buffer.from('bonjour'));
    w.finish();
    const bytes = Buffer.from(w.bytes());
    const at = 30 + 'a.txt'.length;
    bytes.writeUInt8(bytes.readUInt8(at) ^ 0xff, at);
    const r = ZipReader.fromBytes(bytes);
    expect(() => r.read(r.find('a.txt')!)).toThrow(/endommagée|tronquée/);
  });

  it('archive qui gonfle au-delà de la taille déclarée : décompression arrêtée à la borne, sans tout gonfler en mémoire (QA-N04, mutation M14b)', () => {
    // 16 Mio de zéros se compressent en quelques Kio ; la taille annoncée par le répertoire central est ramenée à 16 octets.
    const w = ZipWriter.inMemory();
    w.add('piege.bin', Buffer.alloc(16 * 1024 * 1024));
    w.finish();
    const bytes = Buffer.from(w.bytes());
    expect(bytes.length).toBeLessThan(200_000);
    const central = bytes.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    bytes.writeUInt32LE(16, central + 24);
    const r = ZipReader.fromBytes(bytes);
    try {
      const entry = r.find('piege.bin')!;
      expect(entry.size).toBe(16);
      // Bornée, la décompression échoue dès que la sortie dépasse 16 octets ; sans borne, elle irait jusqu'aux 16 Mio
      // avant que le contrôle de taille ne la refuse (« taille incorrecte ») : le message distingue les deux chemins.
      let detail = '';
      try {
        r.read(entry);
      } catch (e) {
        detail = String((e as { details?: { detail?: string } }).details?.detail ?? '');
      }
      expect(detail).toMatch(/^décompression impossible \(piege\.bin\)/);
    } finally { r.close(); }
  });
});
