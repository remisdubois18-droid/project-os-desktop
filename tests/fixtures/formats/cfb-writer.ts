/**
 * Écriture d'un fichier composé OLE (MS-CFB, version 3, secteurs de 512 octets) pour les essais (mission 4 de L,
 * FMT-6 : messages `.msg`). Tous les flux font moins de 4 096 octets : ils sont rangés dans le mini-flux, comme le fait
 * Outlook pour les petites propriétés. Arbre du répertoire dégénéré (frères chaînés à droite), accepté par les
 * lecteurs ; aucun fichier n'est produit par Outlook lui-même (recette).
 */

export interface CfbNode {
  name: string;
  /** Contenu d'un flux ; absent pour un stockage. */
  data?: Uint8Array;
  children?: CfbNode[];
}

const SECTOR = 512;
const MINI = 64;
const END = 0xfffffffe;
const FREE = 0xffffffff;
const FATSECT = 0xfffffffd;
const NOSTREAM = 0xffffffff;

export function writeCfb(children: CfbNode[]): Uint8Array {
  // Répertoire : racine, puis tous les nœuds en largeur.
  interface Dir {
    node: CfbNode;
    type: 1 | 2 | 5;
    child: number;
    right: number;
    start: number;
    size: number;
  }
  const dirs: Dir[] = [{ node: { name: 'Root Entry', children }, type: 5, child: NOSTREAM, right: NOSTREAM, start: END, size: 0 }];
  const queue = [0];
  while (queue.length) {
    const id = queue.shift()!;
    const kids = dirs[id]!.node.children ?? [];
    let previous = -1;
    for (const k of kids) {
      const n = dirs.push({ node: k, type: k.data ? 2 : 1, child: NOSTREAM, right: NOSTREAM, start: END, size: k.data?.length ?? 0 }) - 1;
      if (previous < 0) dirs[id]!.child = n;
      else dirs[previous]!.right = n;
      previous = n;
      if (!k.data) queue.push(n);
    }
  }
  // Mini-flux : chaque flux dans ses mini-secteurs contigus.
  const miniFat: number[] = [];
  const miniChunks: Uint8Array[] = [];
  for (const d of dirs) {
    if (d.type !== 2) continue;
    const data = d.node.data!;
    if (data.length >= 4096) throw new Error('flux trop grand pour cet écrivain d’essai');
    const count = Math.max(1, Math.ceil(data.length / MINI));
    d.start = data.length ? miniFat.length : END;
    if (!data.length) continue;
    for (let k = 0; k < count; k++) miniFat.push(k === count - 1 ? END : miniFat.length + 1);
    const padded = new Uint8Array(count * MINI);
    padded.set(data);
    miniChunks.push(padded);
  }
  const miniStream = concat(miniChunks);
  const sectorsOf = (n: number) => Math.ceil(n / SECTOR);
  const miniStreamSectors = sectorsOf(miniStream.length);
  const miniFatSectors = sectorsOf(miniFat.length * 4);
  const dirSectors = sectorsOf(dirs.length * 128);
  let fatSectors = 1;
  while ((miniStreamSectors + miniFatSectors + dirSectors + fatSectors) > fatSectors * (SECTOR / 4)) fatSectors++;
  // Disposition : mini-flux, mini-FAT, répertoire, FAT.
  const fat: number[] = [];
  const run = (count: number): number => {
    const start = fat.length;
    for (let k = 0; k < count; k++) fat.push(k === count - 1 ? END : fat.length + 1);
    return count ? start : END;
  };
  const miniStreamStart = run(miniStreamSectors);
  const miniFatStart = run(miniFatSectors);
  const dirStart = run(dirSectors);
  const fatStart = fat.length;
  for (let k = 0; k < fatSectors; k++) fat.push(FATSECT);
  dirs[0]!.start = miniStreamStart;
  dirs[0]!.size = miniStream.length;

  const header = new Uint8Array(SECTOR);
  const hv = new DataView(header.buffer);
  header.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  hv.setUint16(0x18, 0x003e, true);
  hv.setUint16(0x1a, 0x0003, true);
  hv.setUint16(0x1c, 0xfffe, true);
  hv.setUint16(0x1e, 9, true);
  hv.setUint16(0x20, 6, true);
  hv.setUint32(0x2c, fatSectors, true);
  hv.setUint32(0x30, dirStart, true);
  hv.setUint32(0x38, 4096, true);
  hv.setUint32(0x3c, miniFatStart, true);
  hv.setUint32(0x40, miniFatSectors, true);
  hv.setUint32(0x44, END, true);
  for (let k = 0; k < 109; k++) hv.setUint32(0x4c + k * 4, k < fatSectors ? fatStart + k : FREE, true);

  const body = new Uint8Array(fat.length * SECTOR);
  body.set(miniStream, miniStreamStart * SECTOR);
  const mfv = new DataView(body.buffer, miniFatStart * SECTOR, miniFatSectors * SECTOR);
  for (let k = 0; k < miniFatSectors * (SECTOR / 4); k++) mfv.setUint32(k * 4, k < miniFat.length ? miniFat[k]! : FREE, true);
  const dv = new DataView(body.buffer, dirStart * SECTOR, dirSectors * SECTOR);
  for (let k = 0; k < dirSectors * 4; k++) {
    const o = k * 128;
    const d = dirs[k];
    if (!d) {
      dv.setUint32(o + 0x44, NOSTREAM, true);
      dv.setUint32(o + 0x48, NOSTREAM, true);
      dv.setUint32(o + 0x4c, NOSTREAM, true);
      continue;
    }
    const name = d.node.name.slice(0, 31);
    for (let j = 0; j < name.length; j++) dv.setUint16(o + j * 2, name.charCodeAt(j), true);
    dv.setUint16(o + 0x40, (name.length + 1) * 2, true);
    dv.setUint8(o + 0x42, d.type);
    dv.setUint8(o + 0x43, 1);
    dv.setUint32(o + 0x44, NOSTREAM, true);
    dv.setUint32(o + 0x48, d.right, true);
    dv.setUint32(o + 0x4c, d.child, true);
    dv.setUint32(o + 0x74, d.start, true);
    dv.setUint32(o + 0x78, d.size, true);
  }
  const fv = new DataView(body.buffer, fatStart * SECTOR, fatSectors * SECTOR);
  for (let k = 0; k < fatSectors * (SECTOR / 4); k++) fv.setUint32(k * 4, k < fat.length ? fat[k]! : FREE, true);
  return concat([header, body]);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Chaîne UTF-16 petit-boutiste (propriétés `…001F` d'un `.msg`). */
export function utf16le(text: string): Uint8Array {
  const out = new Uint8Array(text.length * 2);
  for (let k = 0; k < text.length; k++) {
    out[k * 2] = text.charCodeAt(k) & 0xff;
    out[k * 2 + 1] = text.charCodeAt(k) >> 8;
  }
  return out;
}
