/**
 * Lecture d'un fichier composé OLE (Compound File Binary, MS-CFB) — conteneur des messages Outlook `.msg` (mission 4 de
 * L, FMT-6). Logique pure, lecture seule, sans dépendance : en-tête, table d'allocation (FAT et DIFAT), répertoire,
 * mini-flux. Bornes : chaînes de secteurs contrôlées (boucle ou secteur hors fichier : refus), 100 000 entrées de
 * répertoire au plus, flux bornés à la taille du fichier.
 */
import { PosError } from '../contracts/errors';

const SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const END_OF_CHAIN = 0xfffffffe;
const FREE = 0xffffffff;
const NO_STREAM = 0xffffffff;
export const MAX_CFB_ENTRIES = 100_000;

export interface CfbEntry {
  name: string;
  type: 'storage' | 'stream' | 'root';
  children: CfbEntry[];
  /** Contenu d'un flux (vide pour un stockage). */
  read(): Uint8Array;
}

const invalid = (detail: string) => new PosError('VALIDATION', `Ce fichier n’est pas un fichier composé OLE exploitable : ${detail}.`, { detail });

/** Ouvre un fichier composé ; rend son entrée racine. */
export function openCfb(bytes: Uint8Array): CfbEntry {
  if (bytes.length < 512 || !SIGNATURE.every((b, k) => bytes[k] === b)) throw invalid('signature absente');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (o: number) => view.getUint16(o, true);
  const u32 = (o: number) => view.getUint32(o, true);
  const sectorShift = u16(0x1e);
  const miniShift = u16(0x20);
  if (sectorShift !== 9 && sectorShift !== 12) throw invalid(`taille de secteur 2^${sectorShift}`);
  if (miniShift !== 6) throw invalid(`taille de mini-secteur 2^${miniShift}`);
  const sectorSize = 1 << sectorShift;
  const miniSize = 1 << miniShift;
  const sectorCount = Math.floor((bytes.length - sectorSize) / sectorSize) + 1;
  const offset = (n: number) => {
    if (n >= sectorCount) throw invalid(`secteur ${n} hors du fichier`);
    return (n + 1) * sectorSize;
  };
  const sector = (n: number) => bytes.subarray(offset(n), offset(n) + sectorSize);

  // Secteurs de la FAT : 109 dans l'en-tête, puis la chaîne DIFAT.
  const fatSectors: number[] = [];
  for (let k = 0; k < 109; k++) {
    const s = u32(0x4c + k * 4);
    if (s !== FREE) fatSectors.push(s);
  }
  let difat = u32(0x44);
  const seenDifat = new Set<number>();
  while (difat !== END_OF_CHAIN && difat !== FREE) {
    if (seenDifat.has(difat) || seenDifat.size > sectorCount) throw invalid('chaîne DIFAT en boucle');
    seenDifat.add(difat);
    const d = new DataView(bytes.buffer, bytes.byteOffset + offset(difat), sectorSize);
    for (let k = 0; k < sectorSize / 4 - 1; k++) {
      const s = d.getUint32(k * 4, true);
      if (s !== FREE) fatSectors.push(s);
    }
    difat = d.getUint32(sectorSize - 4, true);
  }
  const fat = new Uint32Array(fatSectors.length * (sectorSize / 4));
  fatSectors.forEach((s, k) => {
    const d = new DataView(bytes.buffer, bytes.byteOffset + offset(s), sectorSize);
    for (let j = 0; j < sectorSize / 4; j++) fat[k * (sectorSize / 4) + j] = d.getUint32(j * 4, true);
  });

  /** `needed` : secteurs utiles au flux ; la suite de la chaîne n'est pas parcourue (SEC-N19). */
  const chain = (start: number, table: Uint32Array, limit: number, needed = Infinity): number[] => {
    const out: number[] = [];
    const seen = new Set<number>();
    let s = start;
    while (s !== END_OF_CHAIN && s !== FREE && out.length < needed) {
      if (seen.has(s) || s >= table.length || out.length > limit) throw invalid('chaîne de secteurs en boucle ou hors de la table');
      seen.add(s);
      out.push(s);
      s = table[s]!;
    }
    return out;
  };
  /** Flux lu en suivant sa chaîne ; `size` négatif : toute la chaîne (répertoire, mini-FAT). */
  const readChain = (start: number, size: number): Uint8Array => {
    if (size > bytes.length) throw invalid('flux plus grand que le fichier');
    const sectors = chain(start, fat, sectorCount, size < 0 ? Infinity : Math.ceil(size / sectorSize));
    const out = new Uint8Array(sectors.length * sectorSize);
    sectors.forEach((s, k) => out.set(sector(s), k * sectorSize));
    return size < 0 ? out : out.subarray(0, Math.min(size, out.length));
  };

  // Répertoire.
  const dir = readChain(u32(0x30), -1);
  const count = Math.floor(dir.length / 128);
  if (count > MAX_CFB_ENTRIES) throw invalid(`plus de ${MAX_CFB_ENTRIES} entrées de répertoire`);
  const dv = new DataView(dir.buffer, dir.byteOffset, dir.byteLength);
  interface Raw {
    name: string;
    type: number;
    left: number;
    right: number;
    child: number;
    start: number;
    size: number;
  }
  const raws: Raw[] = [];
  for (let k = 0; k < count; k++) {
    const o = k * 128;
    const nameLength = Math.min(64, dv.getUint16(o + 0x40, true));
    let name = '';
    for (let j = 0; j + 1 < nameLength - 1; j += 2) name += String.fromCharCode(dv.getUint16(o + j, true));
    raws.push({ name, type: dv.getUint8(o + 0x42), left: dv.getUint32(o + 0x44, true), right: dv.getUint32(o + 0x48, true), child: dv.getUint32(o + 0x4c, true), start: dv.getUint32(o + 0x74, true), size: dv.getUint32(o + 0x78, true) });
  }
  const root = raws[0];
  if (!root || root.type !== 5) throw invalid('entrée racine absente');

  // Mini-flux (porté par la racine) et mini-FAT.
  const miniCutoff = u32(0x38);
  let mini: Uint8Array | null = null;
  let miniFat: Uint32Array | null = null;
  const miniStream = () => (mini ??= readChain(root.start, root.size));
  const miniTable = () => {
    if (!miniFat) {
      const raw = u32(0x3c) === END_OF_CHAIN ? new Uint8Array() : readChain(u32(0x3c), -1);
      miniFat = new Uint32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength - (raw.byteLength % 4)));
    }
    return miniFat;
  };
  const readMini = (start: number, size: number): Uint8Array => {
    const stream = miniStream();
    const sectors = chain(start, miniTable(), Math.ceil(stream.length / miniSize), Math.ceil(size / miniSize));
    const out = new Uint8Array(sectors.length * miniSize);
    sectors.forEach((s, k) => {
      if ((s + 1) * miniSize > stream.length) throw invalid('mini-secteur hors du mini-flux');
      out.set(stream.subarray(s * miniSize, (s + 1) * miniSize), k * miniSize);
    });
    return out.subarray(0, Math.min(size, out.length));
  };

  const built = new Map<number, CfbEntry>();
  const build = (id: number, depth: number): CfbEntry => {
    if (depth > 64) throw invalid('répertoire imbriqué sur plus de 64 niveaux');
    const r = raws[id]!;
    const entry: CfbEntry = {
      name: r.name,
      type: r.type === 5 ? 'root' : r.type === 1 ? 'storage' : 'stream',
      children: [],
      read: () => (r.type !== 2 ? new Uint8Array() : r.size < miniCutoff ? readMini(r.start, r.size) : readChain(r.start, r.size)),
    };
    built.set(id, entry);
    // Enfants : arbre binaire (frères gauche et droit) sous `child`, parcouru dans l'ordre.
    const visited = new Set<number>();
    const walk = (n: number) => {
      if (n === NO_STREAM || n >= raws.length) return;
      if (visited.has(n) || built.has(n)) throw invalid('répertoire en boucle');
      visited.add(n);
      walk(raws[n]!.left);
      entry.children.push(build(n, depth + 1));
      walk(raws[n]!.right);
    };
    if (r.type === 1 || r.type === 5) walk(r.child);
    return entry;
  };
  return build(0, 0);
}
