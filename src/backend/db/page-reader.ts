/**
 * Lecture d'une base abîmée, page par page (D-1403). SQLite refuse toute la base dès qu'une page ne se déchiffre plus ; ici, chaque page est
 * lue, authentifiée et déchiffrée seule (schéma SQLCipher 4, celui de `sqlite.ts`), et une page perdue ne retire que ce qu'elle portait.
 * Rien n'est deviné : une page dont l'empreinte est fausse n'est pas lue du tout. Lecture seule, sans verrou, sans écrire à côté du fichier.
 * Formats : https://sqlite.org/fileformat2.html et https://www.zetetic.net/sqlcipher/design/.
 */
import { createDecipheriv, createHmac, pbkdf2Sync, timingSafeEqual } from 'node:crypto';
import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import type { SqlValue } from './sqlite';

const PAGE = 4096;
const IV = 16;
const HMAC = 64;
const SALT = 16;
/** Octets d'une page qui portent des données : le reste est le vecteur et l'empreinte. */
const USABLE = PAGE - IV - HMAC;

const LEAF = 0x0d;
const INTERIOR = 0x05;
const INDEX_LEAF = 0x0a;
const INDEX_INTERIOR = 0x02;
/** SQLite ne descend jamais plus bas : au-delà, les pages se citent en rond ou ont été forgées. */
const MAX_DEPTH = 20;

/** Une valeur, ou la page qui en porte la suite, ne se lit plus. */
class Unreadable extends Error {}
/** `null` : illisible, y compris une page authentique mais incohérente (écriture perdue lors d'une coupure), dont un renvoi sort de la page. */
function readable<T>(read: () => T): T | null {
  try {
    return read();
  } catch (e) {
    if (e instanceof Unreadable || e instanceof RangeError) return null;
    throw e;
  }
}

export interface TableRow {
  rowid: number | bigint;
  /** Valeurs dans l'ordre des colonnes ; moins de valeurs que de colonnes : la ligne date d'avant les dernières. */
  values: SqlValue[];
}

/** Morceau d'une table qui ne se lit pas : ses lignes ont un numéro plus grand que `after` et au plus `upTo`. */
export interface Hole {
  after: bigint | null;
  upTo: bigint | null;
}

const fits = (n: bigint): number | bigint => (n >= BigInt(Number.MIN_SAFE_INTEGER) && n <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : n);

/** Entier de longueur variable : sa valeur et l'octet qui suit. */
function varint(page: Buffer, at: number): [bigint, number] {
  let value = 0n;
  for (let i = 0; i < 9; i++) {
    const byte = page[at + i];
    if (byte === undefined) throw new Unreadable();
    if (i === 8) return [BigInt.asIntN(64, (value << 8n) | BigInt(byte)), at + 9];
    value = (value << 7n) | BigInt(byte & 0x7f);
    if (byte < 0x80) return [value, at + i + 1];
  }
  throw new Unreadable();
}

/** Valeurs d'un enregistrement. */
function decode(record: Buffer): SqlValue[] {
  const [headerSize, start] = varint(record, 0);
  const types: number[] = [];
  let at = start;
  while (at < Number(headerSize)) {
    const [type, next] = varint(record, at);
    types.push(Number(type));
    at = next;
  }
  return types.map((type) => {
    const size = type >= 12 ? (type - (type % 2 === 0 ? 12 : 13)) / 2 : ([0, 1, 2, 3, 4, 6, 8, 8, 0, 0][type] ?? 0);
    const from = at;
    at += size;
    if (at > record.length) throw new Unreadable();
    if (type === 0) return null;
    if (type === 7) return record.readDoubleBE(from);
    if (type === 8 || type === 9) return type - 8;
    if (type === 6) return fits(record.readBigInt64BE(from));
    if (type < 7) return record.readIntBE(from, size);
    return type % 2 === 0 ? new Uint8Array(record.subarray(from, at)) : record.toString('utf8', from, at);
  });
}

export class PageReader {
  readonly pages: number;
  /** Nombre de pages que la base dit avoir ; 0 si sa première page est perdue. Plus grand que `pages` : la fin du fichier manque. */
  readonly declared: number;
  /** Pages qui ne se déchiffrent plus, relevées par `scan`. */
  readonly damaged = new Set<number>();
  /** Toutes les pages mises au rebut sont connues ; sinon, un morceau détaché est peut-être l'une d'elles. Relevé par `scan`. */
  freeListWhole = false;
  private readonly fd: number;
  private readonly macKey: Buffer;
  /** Pages de table déjà rattachées, ou mises au rebut par SQLite. */
  private readonly seen = new Set<number>();
  /** Pages de table du fichier, et ce qui en part ; relevées par `scan`. */
  private readonly trees = new Map<number, number[]>();
  /** Case à qui appartient chaque page de suite : une page n'en sert qu'une, sinon une base forgée ferait relire la même sans fin. */
  private readonly owners = new Map<number, number>();

  constructor(path: string, private readonly key: Uint8Array) {
    this.fd = openSync(path, 'r');
    this.pages = Math.floor(fstatSync(this.fd).size / PAGE);
    const salt = Buffer.alloc(SALT);
    readSync(this.fd, salt, 0, SALT, 0);
    this.macKey = pbkdf2Sync(key, salt.map((b) => b ^ 0x3a), 2, 32, 'sha512');
    this.declared = this.page(1)?.readUInt32BE(28) ?? 0;
  }

  close(): void {
    closeSync(this.fd);
  }

  /** Page `n`, comptée depuis 1 ; `null` : absente du fichier, illisible sur le disque, ou abîmée. */
  page(n: number): Buffer | null {
    if (!Number.isInteger(n) || n < 1 || n > this.pages) return null;
    const raw = Buffer.alloc(PAGE);
    try {
      if (readSync(this.fd, raw, 0, PAGE, (n - 1) * PAGE) !== PAGE) return null;
    } catch (e) {
      // Secteur abîmé du disque : cette page seule est perdue.
      if ((e as NodeJS.ErrnoException).code === 'EIO') return null;
      throw e;
    }
    const from = n === 1 ? SALT : 0;
    const number = Buffer.alloc(4);
    number.writeUInt32LE(n);
    const mac = createHmac('sha512', this.macKey).update(raw.subarray(from, USABLE + IV)).update(number).digest();
    if (!timingSafeEqual(mac, raw.subarray(USABLE + IV))) return null;
    const decipher = createDecipheriv('aes-256-cbc', this.key, raw.subarray(USABLE, USABLE + IV)).setAutoPadding(false);
    const plain = Buffer.concat([decipher.update(raw.subarray(from, USABLE)), decipher.final()]);
    return n === 1 ? Buffer.concat([Buffer.alloc(SALT), plain]) : plain;
  }

  /** Parcourt tout le fichier : relève les pages perdues, et celles que SQLite a mises au rebut (rien n'y est repris). Un pas par page. */
  *scan(): Generator<number> {
    for (let n = 1; n <= this.pages; n++) {
      const page = this.page(n);
      if (page === null) this.damaged.add(n);
      else if (n > 1 && (page[0] === LEAF || page[0] === INTERIOR)) this.trees.set(n, page[0] === LEAF ? [] : (readable(() => PageReader.children(page, n)) ?? []));
      yield n;
    }
    const first = this.page(1);
    this.freeListWhole = first !== null;
    for (let trunk = first?.readUInt32BE(32) ?? 0; trunk !== 0 && !this.seen.has(trunk); ) {
      this.seen.add(trunk);
      const page = this.page(trunk);
      if (!page) {
        this.freeListWhole = false;
        break;
      }
      const count = Math.min(page.readUInt32BE(4), USABLE / 4 - 2);
      for (let i = 0; i < count; i++) this.seen.add(page.readUInt32BE(8 + i * 4));
      trunk = page.readUInt32BE(0);
    }
  }

  /** Contenu d'une case (`owner` la nomme), suite comprise : `max` et `min`, bornes de ce qui tient dans la page elle-même. */
  private payload(page: Buffer, owner: number, at: number, size: number, max: number): Buffer {
    if (size < 0 || size > this.pages * PAGE) throw new Unreadable();
    const min = Math.floor(((USABLE - 12) * 32) / 255) - 23;
    const wanted = min + ((size - min) % (USABLE - 4));
    const local = size <= max ? size : wanted <= max ? wanted : min;
    if (at + local > USABLE) throw new Unreadable();
    const parts = [page.subarray(at, at + local)];
    let left = size - local;
    const chain = new Set<number>();
    for (let next = left > 0 ? page.readUInt32BE(at + local) : 0; left > 0; ) {
      const more = chain.has(next) || (this.owners.get(next) ?? owner) !== owner ? null : this.page(next);
      if (!more) throw new Unreadable();
      chain.add(next);
      this.owners.set(next, owner);
      const take = Math.min(left, USABLE - 4);
      parts.push(more.subarray(4, 4 + take));
      left -= take;
      next = more.readUInt32BE(0);
    }
    return Buffer.concat(parts);
  }

  private static cells(page: Buffer, n: number): { type: number; at: number[]; right: number } {
    const head = n === 1 ? 100 : 0;
    const type = page[head]!;
    const inner = type === INTERIOR || type === INDEX_INTERIOR;
    const start = head + (inner ? 12 : 8);
    const count = Math.min(page.readUInt16BE(head + 3), Math.floor((USABLE - start) / 2));
    return { type, at: Array.from({ length: count }, (_, i) => page.readUInt16BE(start + i * 2)), right: inner ? page.readUInt32BE(head + 8) : 0 };
  }

  private row(page: Buffer, n: number, cell: number): TableRow {
    const [size, afterSize] = varint(page, cell);
    const [rowid, body] = varint(page, afterSize);
    return { rowid: fits(rowid), values: decode(this.payload(page, n * PAGE + cell, body, Number(size), USABLE - 35)) };
  }

  /** Première ligne d'un morceau de table, sans le rattacher ; `null` : aucune. */
  first(root: number): TableRow | null {
    for (let n = root, hops = 0; hops < MAX_DEPTH; hops++) {
      const page = this.page(n);
      const cells = page && readable(() => PageReader.cells(page, n));
      const cell = cells?.at[0];
      if (!page || !cells || cell === undefined) return null;
      if (cells.type === LEAF) return readable(() => this.row(page, n, cell));
      n = readable(() => page.readUInt32BE(cell)) ?? 0;
    }
    return null;
  }

  private static children(page: Buffer, n: number): number[] {
    const { at, right } = PageReader.cells(page, n);
    return [...at.map((cell) => page.readUInt32BE(cell)), right];
  }

  /** Lignes lisibles de la table dont l'arbre part de la page `root` ; ce qui manque est ajouté à `holes`. */
  *rows(root: number, holes: Hole[], after: bigint | null = null, upTo: bigint | null = null, depth = 1): Generator<TableRow> {
    const page = this.seen.has(root) || depth > MAX_DEPTH ? null : this.page(root);
    const { type, at, right } = page ? PageReader.cells(page, root) : { type: 0, at: [], right: 0 };
    if (!page || (type !== LEAF && type !== INTERIOR)) {
      holes.push({ after, upTo });
      return;
    }
    this.seen.add(root);
    let from = after;
    for (const cell of at) {
      if (type === INTERIOR) {
        const child = readable(() => ({ page: page.readUInt32BE(cell), last: varint(page, cell + 4)[0] }));
        if (child) yield* this.rows(child.page, holes, from, child.last, depth + 1);
        else holes.push({ after: from, upTo });
        from = child?.last ?? from;
        continue;
      }
      const row = readable(() => this.row(page, root, cell));
      if (row) yield row;
      else holes.push({ after, upTo });
    }
    if (type === INTERIOR) yield* this.rows(right, holes, from, upTo, depth + 1);
  }

  /** Enregistrements d'un index (ses colonnes, puis le numéro de ligne) ; `null` : une partie de l'index ne se lit pas. */
  *entries(root: number, visited: Set<number> = new Set(), depth = 1): Generator<SqlValue[] | null> {
    const page = visited.has(root) || depth > MAX_DEPTH ? null : this.page(root);
    const { type, at, right } = page ? PageReader.cells(page, root) : { type: 0, at: [], right: 0 };
    if (!page || (type !== INDEX_LEAF && type !== INDEX_INTERIOR)) {
      yield null;
      return;
    }
    visited.add(root);
    for (const cell of at) {
      if (type === INDEX_INTERIOR) yield* this.entries(readable(() => page.readUInt32BE(cell)) ?? 0, visited, depth + 1);
      yield readable(() => {
        const [size, body] = varint(page, type === INDEX_INTERIOR ? cell + 4 : cell);
        return decode(this.payload(page, root * PAGE + cell, body, Number(size), Math.floor(((USABLE - 12) * 64) / 255) - 23));
      });
    }
    if (type === INDEX_INTERIOR) yield* this.entries(right, visited, depth + 1);
  }

  /** Pages de table qu'aucun arbre lu n'a atteintes : la page qui y menait est perdue. Une page par morceau, la plus haute. Après `scan`. */
  orphans(): number[] {
    const left = [...this.trees].filter(([n]) => !this.seen.has(n));
    const inner = new Set(left.flatMap(([, children]) => children));
    return left.flatMap(([n]) => (inner.has(n) ? [] : [n]));
  }
}
