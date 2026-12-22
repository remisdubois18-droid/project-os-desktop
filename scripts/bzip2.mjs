// Lecture d'une archive `.tar.bz2` sans le `tar` du système : celui de Windows Server 2022 et de Windows 10 ne lit pas bzip2 lui-même et
// peut attendre sans fin le programme externe qu'il lance (recette Windows du 2026-12-22). Réservé à la fabrication et à des
// archives épinglées par SHA-256 : les CRC de bzip2 ne sont pas relus, l'appelant contrôle l'empreinte de ce qu'il extrait.

const BLOCK = 0x314159265359;
const END = 0x177245385090;
const MAX_BITS = 20;

/** Décompresse un fichier bzip2 entier (flux successifs compris). Lève une erreur sur une donnée non conforme. */
export function bunzip2(input) {
  let pos = 0, acc = 0, held = 0;
  const bits = (n) => {
    while (held < n) {
      if (pos >= input.length) throw new Error('bzip2 : fin de fichier inattendue');
      acc = ((acc & 0xffff) << 8) | input[pos++];
      held += 8;
    }
    held -= n;
    return (acc >>> held) & ((1 << n) - 1);
  };
  const bits48 = () => bits(16) * 2 ** 32 + bits(16) * 2 ** 16 + bits(16);
  const out = [];
  do {
    if (bits(8) !== 0x42 || bits(8) !== 0x5a || bits(8) !== 0x68) throw new Error('bzip2 : en-tête inconnu');
    const level = bits(8) - 0x30;
    if (level < 1 || level > 9) throw new Error('bzip2 : taille de bloc inconnue');
    const tt = new Uint32Array(level * 100_000);
    for (let magic = bits48(); magic !== END; magic = bits48()) {
      if (magic !== BLOCK) throw new Error('bzip2 : bloc inconnu');
      out.push(readBlock(bits, tt));
    }
    bits(16); bits(16); // CRC du flux
    held -= held % 8;
  } while (pos < input.length);
  return Buffer.concat(out);
}

function readBlock(bits, tt) {
  bits(16); bits(16); // CRC du bloc
  if (bits(1)) throw new Error('bzip2 : bloc « randomisé » non pris en charge');
  const origin = bits(16) * 256 + bits(8);
  // Octets employés par le bloc.
  const used = [];
  const ranges = bits(16);
  for (let i = 0; i < 16; i++) {
    if (!(ranges & (0x8000 >> i))) continue;
    const map = bits(16);
    for (let j = 0; j < 16; j++) if (map & (0x8000 >> j)) used.push(i * 16 + j);
  }
  if (!used.length) throw new Error('bzip2 : bloc sans octet');
  const groups = bits(3), count = bits(15);
  if (groups < 2 || groups > 6 || !count) throw new Error('bzip2 : tables de codes non conformes');
  const order = Array.from({ length: groups }, (_, i) => i);
  const selectors = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    let j = 0;
    while (bits(1)) if (++j >= groups) throw new Error('bzip2 : sélecteur non conforme');
    const [g] = order.splice(j, 1);
    order.unshift(g);
    selectors[i] = g;
  }
  const symbols = used.length + 2;
  const tables = Array.from({ length: groups }, () => codeTable(bits, symbols));
  // Symboles : répétitions (0 et 1), rang dans la liste « dernier employé », fin de bloc.
  const mtf = Uint8Array.from(used);
  const counts = new Uint32Array(256);
  const eob = symbols - 1;
  let n = 0, run = 0, weight = 1, left = 0, group = -1, table = tables[0];
  for (;;) {
    if (!left) {
      if (++group >= count) throw new Error('bzip2 : sélecteurs épuisés');
      table = tables[selectors[group]];
      left = 50;
    }
    left--;
    const s = readSymbol(bits, table);
    if (s < 2) {
      run += weight << s;
      weight *= 2;
      if (run > tt.length) throw new Error('bzip2 : répétition trop longue');
      continue;
    }
    if (run) {
      if (n + run > tt.length) throw new Error('bzip2 : bloc trop long');
      tt.fill(mtf[0], n, n + run);
      counts[mtf[0]] += run;
      n += run;
      run = 0;
      weight = 1;
    }
    if (s === eob) break;
    if (n >= tt.length) throw new Error('bzip2 : bloc trop long');
    const value = mtf[s - 1];
    mtf.copyWithin(1, 0, s - 1);
    mtf[0] = value;
    counts[value]++;
    tt[n++] = value;
  }
  if (origin >= n) throw new Error('bzip2 : origine hors du bloc');
  // Inverse de Burrows-Wheeler : octet dans les 8 bits bas, suivant dans les 24 bits hauts.
  const next = new Uint32Array(256);
  for (let i = 1; i < 256; i++) next[i] = next[i - 1] + counts[i - 1];
  for (let i = 0; i < n; i++) tt[next[tt[i] & 0xff]++] |= i << 8;
  // Quatre octets égaux de suite sont suivis du nombre de répétitions en plus.
  let out = Buffer.allocUnsafe(n * 2), size = 0, last = -1, same = 0;
  for (let i = 0, p = tt[origin] >>> 8; i < n; i++) {
    const v = tt[p];
    p = v >>> 8;
    const byte = v & 0xff;
    if (size + 256 > out.length) out = Buffer.concat([out], out.length * 2 + 256);
    if (same === 4) {
      out.fill(last, size, size + byte);
      size += byte;
      same = 0;
      last = -1;
      continue;
    }
    same = byte === last ? same + 1 : 1;
    last = byte;
    out[size++] = byte;
  }
  return out.subarray(0, size);
}

function codeTable(bits, symbols) {
  const lengths = new Uint8Array(symbols);
  let len = bits(5);
  for (let i = 0; i < symbols; i++) {
    for (;;) {
      if (len < 1 || len > MAX_BITS) throw new Error('bzip2 : longueur de code non conforme');
      if (!bits(1)) break;
      len += bits(1) ? -1 : 1;
    }
    lengths[i] = len;
  }
  // Codes canoniques : premier code et premier rang de chaque longueur.
  const amount = new Uint32Array(MAX_BITS + 1), first = new Uint32Array(MAX_BITS + 1), start = new Uint32Array(MAX_BITS + 1);
  for (const l of lengths) amount[l]++;
  const sorted = [];
  for (let l = 1, code = 0; l <= MAX_BITS; l++) {
    first[l] = code;
    start[l] = sorted.length;
    for (let i = 0; i < symbols; i++) if (lengths[i] === l) sorted.push(i);
    code = (code + amount[l]) * 2;
  }
  return { amount, first, start, sorted };
}

function readSymbol(bits, { amount, first, start, sorted }) {
  for (let l = 1, code = 0; l <= MAX_BITS; l++) {
    code = code * 2 + bits(1);
    const rank = code - first[l];
    if (rank >= 0 && rank < amount[l]) return sorted[start[l] + rank];
  }
  throw new Error('bzip2 : code inconnu');
}

/** Contenu du fichier ordinaire `name` d'une archive tar décompressée, ou `null`. */
export function tarMember(tar, name) {
  const text = (at, length) => tar.toString('utf8', at, at + length).replace(/\0[\s\S]*$/, '');
  for (let at = 0; at + 512 <= tar.length && tar[at] !== 0;) {
    const size = parseInt(text(at + 124, 12).trim() || '0', 8);
    if (!Number.isSafeInteger(size) || size < 0) throw new Error('tar : taille non conforme');
    const prefix = text(at + 257, 5) === 'ustar' && tar[at + 262] === 0 ? text(at + 345, 155) : '';
    const path = (prefix ? `${prefix}/` : '') + text(at, 100);
    const type = String.fromCharCode(tar[at + 156] || 0x30);
    if (type === '0' && path.replace(/^\.\//, '') === name) {
      if (at + 512 + size > tar.length) throw new Error('tar : archive tronquée');
      return tar.subarray(at + 512, at + 512 + size);
    }
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return null;
}
